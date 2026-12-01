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
      return { success: false };
    }

    const response = await fetch('/api/telegram/send-order', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        storeName,
        totalAmount,
        paymentMethod,
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      console.warn('Telegram proxy send error:', data?.error || response.status);
      return { success: false };
    }

    return {
      success: true,
      messageId: data.messageId,
      chatId: data.chatId,
    };
  } catch (error) {
    console.warn('Failed to send Telegram notification:', error);
    return { success: false };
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

    const response = await fetch('/api/telegram/delete-order', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        chatId,
        messageId: Number(messageId),
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      console.warn('Telegram proxy delete error:', data?.error || response.status);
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

    const response = await fetch('/api/telegram/status', {
      method: 'GET',
      headers,
    });
    const data = await response.json().catch(() => null);
    return data as TelegramBotStatusResult | null;
  } catch (error) {
    console.warn('Failed to fetch Telegram bot status:', error);
    return null;
  }
}
