/**
 * Telegram Bot Client Service
 * Proxies all Telegram Bot API calls through authenticated server-side /api/telegram/* routes
 * so the bot token is never exposed in the browser bundle.
 */
import { ensureAuth } from '../firebase/auth';

export interface TelegramOrderPayload {
  orderId: string;
  storeName?: string;
  totalAmount: number;
  paymentMethod: string;
}

export interface TelegramSendResult {
  success: boolean;
  messageId?: number;
  chatId?: string | number;
  error?: string;
}

export interface TelegramBotStatusResult {
  configured: boolean;
  botOk: boolean;
  botUsername?: string | null;
  chatOk: boolean;
  chatTitle?: string | null;
  chatType?: string | null;
  memberStatus?: string | null;
  canDeleteMessages: boolean;
  error?: string;
}

const REQUEST_TIMEOUT_MS = 6000;

async function getAuthHeaders(): Promise<Record<string, string> | null> {
  try {
    const user = await ensureAuth();
    if (!user) return null;
    const idToken = await user.getIdToken();
    if (!idToken) return null;
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
  } catch (error) {
    console.warn('Failed to acquire auth token for Telegram proxy:', error);
    return null;
  }
}

async function fetchProxyJson(
  url: string,
  options: RequestInit,
  retries = 1
): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        ...options,
        credentials: 'same-origin',
        signal: controller.signal,
      });
      clearTimeout(timer);

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const host = typeof window !== 'undefined' ? window.location.host : 'unknown';
        const msg = `Non-JSON (${response.status}, ${contentType || 'no-ct'}) at ${host}${response.redirected ? ' [redirected]' : ''}`;
        console.warn(`Telegram proxy ${url}: ${msg}`);
        return { ok: false, status: response.status, data: null, error: msg };
      }

      const data = await response.json().catch(() => null);
      if (response.ok) {
        return { ok: true, status: response.status, data };
      }

      // Retry only on transient 5xx responses
      if (response.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }

      return {
        ok: false,
        status: response.status,
        data,
        error: data?.error || `HTTP ${response.status}`,
      };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

  const errMsg = lastError instanceof Error ? lastError.message : 'Network error';
  console.warn(`Telegram proxy request failed (${url}):`, lastError);
  return { ok: false, status: 0, data: null, error: errMsg };
}

/**
 * Sends a concise new order alert to the Telegram group via server proxy.
 * Strictly adheres to privacy requirements:
 * Order ID, Store Name, Total Amount, Payment Method (No private customer info).
 */
export async function sendTelegramNewOrderAlert({
  orderId,
  storeName = "Noma'lum do'kon",
  totalAmount,
  paymentMethod,
}: TelegramOrderPayload): Promise<TelegramSendResult> {
  try {
    const headers = await getAuthHeaders();
    if (!headers) {
      return { success: false, error: 'Missing auth token' };
    }

    const { ok, status, data, error } = await fetchProxyJson('/api/telegram/send-order', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        storeName,
        totalAmount,
        paymentMethod,
      }),
    });

    if (!ok || !data?.success) {
      const reason = error || data?.error || `HTTP ${status}`;
      console.warn('Telegram proxy send error:', reason);
      return { success: false, error: reason };
    }

    return {
      success: true,
      messageId: data.messageId,
      chatId: data.chatId,
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unexpected client error';
    console.warn('Failed to send Telegram notification:', error);
    return { success: false, error: reason };
  }
}

/**
 * Deletes a previously sent Telegram order alert message from the group
 * via server proxy once accepted by both Courier and Store or closed/cancelled.
 */
export async function deleteTelegramOrderAlert(
  chatId?: string | number,
  messageId?: number | string
): Promise<boolean> {
  if (!messageId) return false;
  try {
    const headers = await getAuthHeaders();
    if (!headers) {
      return false;
    }

    const { ok, status, data } = await fetchProxyJson('/api/telegram/delete-order', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        chatId,
        messageId: Number(messageId),
      }),
    });

    if (!ok || !data?.success) {
      console.warn('Telegram proxy delete error:', data?.error || status);
      return false;
    }

    return true;
  } catch (error) {
    console.warn('Failed to delete Telegram message:', error);
    return false;
  }
}

/**
 * Checks live Telegram bot & group status via the server-side proxy.
 */
export async function getTelegramBotStatus(): Promise<TelegramBotStatusResult | null> {
  try {
    const headers = await getAuthHeaders();
    if (!headers) return null;

    const { data } = await fetchProxyJson('/api/telegram/status', {
      method: 'GET',
      headers,
    }, 0);
    return data as TelegramBotStatusResult | null;
  } catch (error) {
    console.warn('Failed to fetch Telegram bot status:', error);
    return null;
  }
}
