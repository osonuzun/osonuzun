import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || 'osonuzun1').trim();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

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

    const rawStoreName =
      typeof body?.storeName === 'string' &&
      body.storeName.trim() &&
      body.storeName.trim() !== "Noma'lum do'kon"
        ? body.storeName.trim().slice(0, 120)
        : "Do'kon";

    const numericAmount = Number(body?.totalAmount ?? 0);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      res.status(400).json({ success: false, error: 'Invalid totalAmount' });
      return;
    }

    const paymentMethod = body?.paymentMethod === 'cash' ? 'cash' : 'card';
    const paymentText = paymentMethod === 'cash' ? '💵 Naqd pul' : '💳 Karta orqali';
    const formattedAmount = `${Math.round(numericAmount).toLocaleString('uz-UZ')} so'm`;
    const last4 = rawOrderId.length >= 4 ? rawOrderId.slice(-4) : rawOrderId;
    const formattedOrderId = `#...${escapeHtml(last4)}`;
    const safeStoreName = escapeHtml(rawStoreName);

    const message =
      `📦 <b>Yangi buyurtma!</b>\n\n` +
      `🆔 <b>Buyurtma ID:</b> ${formattedOrderId}\n` +
      `🏪 <b>Do'kon:</b> ${safeStoreName}\n` +
      `💰 <b>Jami summa:</b> ${formattedAmount}\n` +
      `💳 <b>To'lov turi:</b> ${paymentText}`;

    try {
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
        console.warn('Telegram sendMessage failed:', tgRes.status, data?.description || 'unknown error');
        res.status(502).json({ success: false, error: data?.description || 'Telegram sendMessage failed' });
        return;
      }

      res.json({
        success: true,
        messageId: data.result?.message_id,
        chatId: data.result?.chat?.id ? String(data.result.chat.id) : chatId,
      });
    } catch (err) {
      console.warn('Telegram sendMessage network error:', err instanceof Error ? err.message : 'unknown');
      res.status(502).json({ success: false });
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
      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/deleteMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: parsedMessageId,
        }),
      });

      const data = (await tgRes.json().catch(() => null)) as {
        ok?: boolean;
        description?: string;
      } | null;

      if (!tgRes.ok || !data?.ok) {
        const desc = (data?.description || '').toLowerCase();
        if (desc.includes('message to delete not found') || desc.includes('message identifier is not specified')) {
          res.json({ success: true, alreadyDeleted: true });
          return;
        }
        console.warn('Telegram deleteMessage failed:', tgRes.status, data?.description || 'unknown error');
        res.status(502).json({ success: false, error: data?.description || 'Telegram deleteMessage failed' });
        return;
      }

      res.json({ success: true });
    } catch (err) {
      console.warn('Telegram deleteMessage network error:', err instanceof Error ? err.message : 'unknown');
      res.status(502).json({ success: false });
    }
  });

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
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
