import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  initializeFirestore,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || 'osonuzun1').trim();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const FIREBASE_WEB_CONFIG = {
  apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyDXtqQiUlfl7FO5b8OYU7YBE5J4zAEKHeo',
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'osonuzun1.firebaseapp.com',
  projectId: FIREBASE_PROJECT_ID,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'osonuzun1.firebasestorage.app',
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '48275177804',
  appId: process.env.FIREBASE_APP_ID || '1:48275177804:web:7711d411086daa74844fe9',
};

interface FirebaseTokenPayload {
  iss?: string;
  aud?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  email?: string;
  user_id?: string;
}

interface AuthenticatedRequest extends Request {
  firebaseUser?: FirebaseTokenPayload;
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

// In-memory locks to prevent duplicate Telegram sends/deletes between HTTP routes and Firestore watcher
const activeSendLocks = new Set<string>();
const activeDeleteLocks = new Set<string>();
const scheduledFallbackTimers = new Map<string, ReturnType<typeof setTimeout>>();

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public certificates (${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = certs;
  certsExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseTokenPayload> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as FirebaseTokenPayload;

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }

  const certs = await getGooglePublicCerts();
  let cert = certs[header.kid];
  if (!cert) {
    certsExpiresAt = 0;
    const freshCerts = await getGooglePublicCerts();
    cert = freshCerts[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown token key id');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64Url(signatureB64);
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at time');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Invalid token subject');
  }

  return payload;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Missing Authorization header' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ success: false, error: 'Empty bearer token' });
    return;
  }

  try {
    req.firebaseUser = await verifyFirebaseIdToken(token);
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired authentication token' });
  }
}

const PRIMARY_ADMIN_EMAILS = new Set([
  'osonuzun@gmail.com',
  'osonuzun@ou.uz',
]);

function isSubAdminAuthEmail(email: string): boolean {
  return /^subadmin_[a-z0-9._-]+@(ou\.uz|online-market\.uz)$/i.test(email.trim());
}

function isProtectedAdminEmail(email: string): boolean {
  return PRIMARY_ADMIN_EMAILS.has(email.trim().toLowerCase());
}

function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const callerEmail = String(req.firebaseUser?.email || '').trim().toLowerCase();
  if (!callerEmail || (!PRIMARY_ADMIN_EMAILS.has(callerEmail) && !isSubAdminAuthEmail(callerEmail))) {
    res.status(403).json({ success: false, error: 'Admin permission required' });
    return;
  }
  next();
}

let cachedServiceAccessToken: { token: string; expiresAt: number } | null = null;

function encodeBase64UrlJson(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getFirebaseServiceAccountAccessToken(): Promise<string | null> {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;

  const now = Date.now();
  if (cachedServiceAccessToken && now < cachedServiceAccessToken.expiresAt - 60_000) {
    return cachedServiceAccessToken.token;
  }

  try {
    const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string };
    if (!parsed?.client_email || !parsed?.private_key) return null;

    const iat = Math.floor(now / 1000);
    const exp = iat + 3600;
    const header = encodeBase64UrlJson({ alg: 'RS256', typ: 'JWT' });
    const claimSet = encodeBase64UrlJson({
      iss: parsed.client_email,
      scope: 'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    });

    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${claimSet}`);
    signer.end();
    const signature = signer
      .sign(parsed.private_key)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

    const assertion = `${header}.${claimSet}.${signature}`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });

    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json().catch(() => null)) as {
      access_token?: string;
      expires_in?: number;
    } | null;
    if (!tokenData?.access_token) return null;

    cachedServiceAccessToken = {
      token: tokenData.access_token,
      expiresAt: now + Math.max(300, Number(tokenData.expires_in || 3600)) * 1000,
    };
    return cachedServiceAccessToken.token;
  } catch {
    return null;
  }
}

interface DeleteAccountPayload {
  uid?: string;
  emails?: string[];
  passwords?: string[];
}

async function deleteFirebaseAuthAccountRecord(
  payload: DeleteAccountPayload
): Promise<{ deletedCount: number; usedAdminSdk: boolean }> {
  const uid = typeof payload.uid === 'string' ? payload.uid.trim().slice(0, 128) : '';
  const emails = Array.from(
    new Set(
      (Array.isArray(payload.emails) ? payload.emails : [])
        .filter((e): e is string => typeof e === 'string')
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.length >= 5 && e.length <= 120 && e.includes('@') && !isProtectedAdminEmail(e))
    )
  ).slice(0, 10);

  const passwords = Array.from(
    new Set(
      (Array.isArray(payload.passwords) ? payload.passwords : [])
        .filter((p): p is string => typeof p === 'string')
        .map((p) => p.trim())
        .filter((p) => p.length >= 6 && p.length <= 128)
    )
  ).slice(0, 5);

  let deletedCount = 0;
  let usedAdminSdk = false;

  // 1. Admin Identity Toolkit API (if FIREBASE_SERVICE_ACCOUNT_JSON is configured on server)
  const adminToken = await getFirebaseServiceAccountAccessToken();
  if (adminToken) {
    usedAdminSdk = true;
    const projectBase = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}`;
    const targetUids = new Set<string>();

    if (uid) {
      // Verify uid does not belong to a protected admin before adding
      try {
        const lookupRes = await fetch(`${projectBase}/accounts:lookup`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ localId: [uid] }),
        });
        const lookupData = (await lookupRes.json().catch(() => null)) as {
          users?: Array<{ localId?: string; email?: string }>;
        } | null;
        for (const u of lookupData?.users || []) {
          if (u.localId && (!u.email || !isProtectedAdminEmail(u.email))) {
            targetUids.add(u.localId);
          }
        }
      } catch {
        // continue
      }
    }

    if (emails.length > 0) {
      try {
        const lookupRes = await fetch(`${projectBase}/accounts:lookup`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email: emails }),
        });
        const lookupData = (await lookupRes.json().catch(() => null)) as {
          users?: Array<{ localId?: string; email?: string }>;
        } | null;
        for (const u of lookupData?.users || []) {
          if (u.localId && (!u.email || !isProtectedAdminEmail(u.email))) {
            targetUids.add(u.localId);
          }
        }
      } catch {
        // continue
      }
    }

    for (const localId of targetUids) {
      try {
        const delRes = await fetch(`${projectBase}/accounts:delete`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ localId }),
        });
        if (delRes.ok) {
          deletedCount++;
        }
      } catch {
        // continue
      }
    }

    if (deletedCount > 0) {
      return { deletedCount, usedAdminSdk };
    }
  }

  // 2. Zero-config Identity Toolkit REST sign-in + immediate self-delete on server (does not disturb browser Admin session)
  if (emails.length > 0 && passwords.length > 0) {
    const apiKey = encodeURIComponent(FIREBASE_WEB_CONFIG.apiKey);
    for (const email of emails) {
      for (const password of passwords) {
        try {
          const signInRes = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, password, returnSecureToken: true }),
            }
          );
          if (!signInRes.ok) continue;

          const signInData = (await signInRes.json().catch(() => null)) as {
            idToken?: string;
            email?: string;
          } | null;

          if (signInData?.idToken && (!signInData.email || !isProtectedAdminEmail(signInData.email))) {
            const delRes = await fetch(
              `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${apiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idToken: signInData.idToken }),
              }
            );
            if (delRes.ok) {
              deletedCount++;
            }
            break; // Done with this email
          }
        } catch {
          // continue trying next candidate
        }
      }
    }
  }

  return { deletedCount, usedAdminSdk };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTelegramConfig(): { botToken: string; chatId: string } {
  return {
    botToken: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: (process.env.TELEGRAM_CHAT_ID || '').trim(),
  };
}

function buildOrderAlertMessage(params: {
  orderId: string;
  storeName?: string;
  totalAmount: number;
  paymentMethod: string;
}): string {
  const rawStoreName =
    params.storeName && params.storeName.trim() && params.storeName.trim() !== "Noma'lum do'kon"
      ? params.storeName.trim().slice(0, 120)
      : "Do'kon";
  const paymentMethod = params.paymentMethod === 'cash' ? 'cash' : 'card';
  const paymentText = paymentMethod === 'cash' ? '💵 Naqd pul' : '💳 Karta orqali';
  const formattedAmount = `${Math.round(params.totalAmount).toLocaleString('uz-UZ')} so'm`;
  const last4 = params.orderId.length >= 4 ? params.orderId.slice(-4) : params.orderId;
  const formattedOrderId = `#...${escapeHtml(last4)}`;
  const safeStoreName = escapeHtml(rawStoreName);

  return (
    `📦 <b>Yangi buyurtma!</b>\n\n` +
    `🆔 <b>Buyurtma ID:</b> ${formattedOrderId}\n` +
    `🏪 <b>Do'kon:</b> ${safeStoreName}\n` +
    `💰 <b>Jami summa:</b> ${formattedAmount}\n` +
    `💳 <b>To'lov turi:</b> ${paymentText}`
  );
}

async function sendTelegramMessageApi(
  botToken: string,
  chatId: string,
  message: string
): Promise<{ success: boolean; messageId?: number; chatId?: string; error?: string }> {
  const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      parse_mode: 'HTML',
    }),
  });

  const data = (await tgRes.json().catch(() => null)) as {
    ok?: boolean;
    description?: string;
    result?: { message_id?: number; chat?: { id?: number | string } };
  } | null;

  if (!tgRes.ok || !data?.ok) {
    return { success: false, error: data?.description || `HTTP ${tgRes.status}` };
  }

  return {
    success: true,
    messageId: data.result?.message_id,
    chatId: data.result?.chat?.id ? String(data.result.chat.id) : chatId,
  };
}

async function deleteTelegramMessageApi(
  botToken: string,
  chatId: string,
  messageId: number
): Promise<{ success: boolean; alreadyDeleted?: boolean; error?: string }> {
  const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/deleteMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
    }),
  });

  const data = (await tgRes.json().catch(() => null)) as {
    ok?: boolean;
    description?: string;
  } | null;

  if (!tgRes.ok || !data?.ok) {
    const desc = (data?.description || '').toLowerCase();
    if (
      desc.includes('message to delete not found') ||
      desc.includes('message identifier is not specified') ||
      desc.includes("message can't be deleted")
    ) {
      return { success: true, alreadyDeleted: true };
    }
    return { success: false, error: data?.description || `HTTP ${tgRes.status}` };
  }

  return { success: true };
}

function isOrderReadyForTelegramDeletion(data: Record<string, any>): boolean {
  const status = String(data?.status || '');
  const prep = String(data?.preparationStatus || '');
  const hasCourier = Boolean(data?.courierId);

  const isCourierAccepted =
    hasCourier && (status === 'accepted' || status === 'picked_up' || status === 'delivered');
  const isStoreAccepted = prep === 'preparing' || prep === 'ready';
  const isOrderClosed = status === 'cancelled' || status === 'purged' || status === 'delivered';

  return (isCourierAccepted && isStoreAccepted) || isOrderClosed;
}

function toTimestampMs(val: any): number | null {
  if (!val) return null;
  if (typeof val?.toMillis === 'function') {
    const ms = val.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof val?.seconds === 'number') {
    return val.seconds * 1000;
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.getTime();
  }
  return null;
}

async function startFirestoreTelegramWatcher() {
  const { botToken, chatId } = getTelegramConfig();
  if (!botToken || !chatId) {
    console.warn('Firestore Telegram watcher skipped: missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID');
    return;
  }

  try {
    const fbApp = initializeApp(FIREBASE_WEB_CONFIG, 'server-telegram-watcher');
    const fbAuth = getAuth(fbApp);
    await signInAnonymously(fbAuth);
    const db = initializeFirestore(fbApp, { experimentalForceLongPolling: true });
    const watcherBootMs = Date.now();

    // 1. Watch all orders with an active (undeleted) Telegram post and delete when accepted/closed
    const undeletedQuery = query(collection(db, 'orders'), where('telegramDeleted', '==', false));
    onSnapshot(
      undeletedQuery,
      (snapshot) => {
        for (const docSnap of snapshot.docs) {
          const orderId = docSnap.id;
          const data = docSnap.data() as Record<string, any>;
          const messageId = Number(data?.telegramMessageId);
          if (!Number.isInteger(messageId) || messageId <= 0) continue;
          if (!isOrderReadyForTelegramDeletion(data)) continue;
          if (activeDeleteLocks.has(orderId)) continue;

          activeDeleteLocks.add(orderId);
          (async () => {
            try {
              const targetChatId =
                data?.telegramChatId && String(data.telegramChatId).trim() === chatId
                  ? String(data.telegramChatId).trim()
                  : chatId;
              const result = await deleteTelegramMessageApi(botToken, targetChatId, messageId);
              if (result.success) {
                await updateDoc(doc(db, 'orders', orderId), {
                  telegramDeleted: true,
                  telegramDeletedAt: serverTimestamp(),
                });
              } else {
                console.warn(`Watcher delete failed for order ${orderId}:`, result.error);
              }
            } catch (err) {
              console.warn(`Watcher delete error for order ${orderId}:`, err);
            } finally {
              activeDeleteLocks.delete(orderId);
            }
          })();
        }
      },
      (err) => {
        console.warn('Telegram delete watcher warning:', err?.message || err);
      }
    );

    // 2. Fallback watcher for brand-new orders whose client could not reach /api/telegram/send-order
    const newOrdersQuery = query(
      collection(db, 'orders'),
      where('status', 'in', ['pending', 'awaiting_payment'])
    );
    onSnapshot(
      newOrdersQuery,
      (snapshot) => {
        for (const change of snapshot.docChanges()) {
          if (change.type !== 'added') continue;
          const orderId = change.doc.id;
          const data = change.doc.data() as Record<string, any>;

          if (data?.telegramMessageId || data?.telegramDeleted) continue;

          const createdMs = toTimestampMs(data?.createdAt);
          // Only handle orders created around or after server startup (within last 3 minutes)
          if (!createdMs || createdMs < watcherBootMs - 60_000 || Date.now() - createdMs > 180_000) {
            continue;
          }

          if (scheduledFallbackTimers.has(orderId) || activeSendLocks.has(orderId)) continue;

          const timer = setTimeout(async () => {
            scheduledFallbackTimers.delete(orderId);
            if (activeSendLocks.has(orderId)) return;
            activeSendLocks.add(orderId);

            try {
              const freshSnap = await getDoc(doc(db, 'orders', orderId));
              if (!freshSnap.exists()) return;
              const freshData = freshSnap.data() as Record<string, any>;

              if (freshData?.telegramMessageId || freshData?.telegramDeleted) return;
              if (isOrderReadyForTelegramDeletion(freshData)) return;

              const message = buildOrderAlertMessage({
                orderId,
                storeName: typeof freshData?.storeName === 'string' ? freshData.storeName : "Do'kon",
                totalAmount: Number(freshData?.totalPrice ?? freshData?.totalAmount ?? 0),
                paymentMethod: String(freshData?.paymentMethod || 'card'),
              });

              const sendRes = await sendTelegramMessageApi(botToken, chatId, message);
              if (sendRes.success && sendRes.messageId) {
                await updateDoc(doc(db, 'orders', orderId), {
                  telegramMessageId: sendRes.messageId,
                  telegramChatId: sendRes.chatId || chatId,
                  telegramDeleted: false,
                });
              } else {
                console.warn(`Watcher fallback send failed for order ${orderId}:`, sendRes.error);
              }
            } catch (err) {
              console.warn(`Watcher fallback send error for order ${orderId}:`, err);
            } finally {
              activeSendLocks.delete(orderId);
            }
          }, 4500);

          scheduledFallbackTimers.set(orderId, timer);
        }
      },
      (err) => {
        console.warn('Telegram new-order watcher warning:', err?.message || err);
      }
    );

    console.log('Firestore Telegram watcher active');
  } catch (err) {
    console.warn('Failed to initialize Firestore Telegram watcher:', err);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/telegram/status', requireFirebaseAuth, async (_req: AuthenticatedRequest, res: Response) => {
    const { botToken, chatId } = getTelegramConfig();
    if (!botToken || !chatId) {
      res.json({
        configured: false,
        botOk: false,
        chatOk: false,
        canDeleteMessages: false,
        error: 'Serverda TELEGRAM_BOT_TOKEN yoki TELEGRAM_CHAT_ID sozlanmagan',
      });
      return;
    }

    try {
      const meRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
      const meData = (await meRes.json().catch(() => null)) as {
        ok?: boolean;
        result?: { id?: number; username?: string };
        description?: string;
      } | null;

      if (!meRes.ok || !meData?.ok || !meData.result?.id) {
        res.status(502).json({
          configured: true,
          botOk: false,
          chatOk: false,
          canDeleteMessages: false,
          error: meData?.description || 'Telegram bot token yaroqsiz',
        });
        return;
      }

      const [chatRes, memberRes] = await Promise.all([
        fetch(`https://api.telegram.org/bot${botToken}/getChat?chat_id=${encodeURIComponent(chatId)}`),
        fetch(
          `https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(
            chatId
          )}&user_id=${meData.result.id}`
        ),
      ]);

      const chatData = (await chatRes.json().catch(() => null)) as {
        ok?: boolean;
        result?: { title?: string; type?: string };
        description?: string;
      } | null;
      const memberData = (await memberRes.json().catch(() => null)) as {
        ok?: boolean;
        result?: { status?: string; can_delete_messages?: boolean };
        description?: string;
      } | null;

      res.json({
        configured: true,
        botOk: true,
        botUsername: meData.result.username || null,
        chatOk: Boolean(chatRes.ok && chatData?.ok),
        chatTitle: chatData?.result?.title || null,
        chatType: chatData?.result?.type || null,
        memberStatus: memberData?.result?.status || null,
        canDeleteMessages: Boolean(
          memberData?.result?.status === 'creator' ||
            (memberData?.result?.status === 'administrator' && memberData?.result?.can_delete_messages)
        ),
        error: !chatData?.ok ? chatData?.description : !memberData?.ok ? memberData?.description : undefined,
      });
    } catch {
      res.status(502).json({
        configured: true,
        botOk: false,
        chatOk: false,
        canDeleteMessages: false,
        error: 'Telegram API bilan bog‘lanib bo‘lmadi',
      });
    }
  });

  app.post('/api/telegram/send-order', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { botToken, chatId } = getTelegramConfig();
    if (!botToken || !chatId) {
      res.status(503).json({
        success: false,
        configured: false,
        error: 'Telegram bot sozlanmagan',
      });
      return;
    }

    const body = req.body as {
      orderId?: unknown;
      storeName?: unknown;
      totalAmount?: unknown;
      paymentMethod?: unknown;
    };

    const rawOrderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
    if (!rawOrderId || rawOrderId.length > 64) {
      res.status(400).json({ success: false, error: 'Invalid orderId' });
      return;
    }

    const numericAmount = Number(body?.totalAmount ?? 0);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      res.status(400).json({ success: false, error: 'Invalid totalAmount' });
      return;
    }

    if (activeSendLocks.has(rawOrderId)) {
      res.json({ success: true });
      return;
    }

    activeSendLocks.add(rawOrderId);
    const pendingTimer = scheduledFallbackTimers.get(rawOrderId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      scheduledFallbackTimers.delete(rawOrderId);
    }

    const message = buildOrderAlertMessage({
      orderId: rawOrderId,
      storeName: typeof body?.storeName === 'string' ? body.storeName : undefined,
      totalAmount: numericAmount,
      paymentMethod: body?.paymentMethod === 'cash' ? 'cash' : 'card',
    });

    try {
      const result = await sendTelegramMessageApi(botToken, chatId, message);
      if (!result.success) {
        console.warn('Telegram sendMessage failed:', result.error);
        res.status(502).json({ success: false, error: result.error || 'Telegram sendMessage failed' });
        return;
      }

      res.json({
        success: true,
        messageId: result.messageId,
        chatId: result.chatId,
      });
    } catch (err) {
      console.warn('Telegram sendMessage network error:', err instanceof Error ? err.message : 'unknown');
      res.status(502).json({ success: false });
    } finally {
      activeSendLocks.delete(rawOrderId);
    }
  });

  app.post('/api/telegram/delete-order', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { botToken, chatId } = getTelegramConfig();
    if (!botToken || !chatId) {
      res.status(503).json({
        success: false,
        configured: false,
        error: 'Telegram bot sozlanmagan',
      });
      return;
    }

    const body = req.body as {
      chatId?: unknown;
      messageId?: unknown;
    };

    const parsedMessageId = Number(body?.messageId);
    if (!Number.isInteger(parsedMessageId) || parsedMessageId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid messageId' });
      return;
    }

    const requestedChatId =
      body?.chatId !== undefined && body?.chatId !== null ? String(body.chatId).trim() : '';
    if (requestedChatId && requestedChatId !== chatId) {
      res.status(403).json({ success: false, error: 'Chat ID mismatch' });
      return;
    }

    try {
      const result = await deleteTelegramMessageApi(botToken, chatId, parsedMessageId);
      if (!result.success) {
        console.warn('Telegram deleteMessage failed:', result.error);
        res.status(502).json({ success: false, error: result.error || 'Telegram deleteMessage failed' });
        return;
      }

      res.json({ success: true, ...(result.alreadyDeleted ? { alreadyDeleted: true } : {}) });
    } catch (err) {
      console.warn('Telegram deleteMessage network error:', err instanceof Error ? err.message : 'unknown');
      res.status(502).json({ success: false });
    }
  });

  app.post(
    '/api/admin/delete-account',
    requireFirebaseAuth,
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as DeleteAccountPayload;
        const result = await deleteFirebaseAuthAccountRecord(body);
        res.json({ success: true, ...result });
      } catch (err) {
        console.warn('Admin delete-account error:', err instanceof Error ? err.message : 'unknown');
        res.status(500).json({ success: false, error: 'Failed to delete auth account' });
      }
    }
  );

  app.post(
    '/api/admin/delete-accounts-batch',
    requireFirebaseAuth,
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as { accounts?: DeleteAccountPayload[] };
        const accounts = Array.isArray(body.accounts) ? body.accounts.slice(0, 100) : [];
        let totalDeleted = 0;
        let usedAdminSdk = false;

        for (const acc of accounts) {
          const r = await deleteFirebaseAuthAccountRecord(acc || {});
          totalDeleted += r.deletedCount;
          if (r.usedAdminSdk) usedAdminSdk = true;
        }

        res.json({ success: true, deletedCount: totalDeleted, usedAdminSdk });
      } catch (err) {
        console.warn('Admin delete-accounts-batch error:', err instanceof Error ? err.message : 'unknown');
        res.status(500).json({ success: false, error: 'Failed to delete auth accounts batch' });
      }
    }
  );

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    startFirestoreTelegramWatcher();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
