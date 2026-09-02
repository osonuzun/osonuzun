/**
 * Telegram Bot Service
 * Sends concise, privacy-safe notifications to Store & Courier Telegram Groups
 * on new orders and status updates.
 */

export const TELEGRAM_CONFIG = {
  BOT_TOKEN: '8952030171:AAEQhVPc5tHSA5f0zYr7RUy2wK9wQndPUIA',
  CHAT_ID: '-1003995967445',
  BOT_USERNAME: 'Uzun_Shop_bot',
};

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

/**
 * Sends a concise new order alert to the Telegram group.
 * Strictly adheres to the privacy requirements:
 * Order ID, Store Name, Total Amount, Payment Method (No private customer info).
 */
export async function sendTelegramNewOrderAlert({
  orderId,
  storeName = "Noma'lum do'kon",
  totalAmount,
  paymentMethod,
}: TelegramOrderPayload): Promise<TelegramSendResult> {
  try {
    const formattedAmount = (totalAmount || 0).toLocaleString('uz-UZ') + " so'm";
    const paymentText = paymentMethod === 'cash' ? '💵 Naqd pul' : '💳 Karta orqali';

    const cleanId = String(orderId || '').trim();
    const last4 = cleanId.length >= 4 ? cleanId.slice(-4) : cleanId;
    const formattedOrderId = `#...${last4}`;

    const cleanStoreName = (storeName && storeName.trim() && storeName !== "Noma'lum do'kon") ? storeName.trim() : "Do'kon";

    const message = 
`📦 <b>Yangi buyurtma!</b>

🆔 <b>Buyurtma ID:</b> ${formattedOrderId}
🏪 <b>Do'kon:</b> ${cleanStoreName}
💰 <b>Jami summa:</b> ${formattedAmount}
💳 <b>To'lov turi:</b> ${paymentText}`;

    const url = `https://api.telegram.org/bot${TELEGRAM_CONFIG.BOT_TOKEN}/sendMessage`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: TELEGRAM_CONFIG.CHAT_ID,
        text: message,
        parse_mode: 'HTML',
      }),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.ok) {
      console.warn('Telegram send error:', data);
      return { success: false };
    }

    return {
      success: true,
      messageId: data.result?.message_id,
      chatId: data.result?.chat?.id || TELEGRAM_CONFIG.CHAT_ID,
    };
  } catch (error) {
    console.warn('Failed to send Telegram notification:', error);
    return { success: false };
  }
}

/**
 * Deletes a previously sent Telegram order alert message from the group
 * once the order is accepted by both the Courier and the Store.
 */
export async function deleteTelegramOrderAlert(
  chatId?: string | number,
  messageId?: number | string
): Promise<boolean> {
  if (!messageId) return false;
  try {
    const targetChatId = chatId || TELEGRAM_CONFIG.CHAT_ID;
    const url = `https://api.telegram.org/bot${TELEGRAM_CONFIG.BOT_TOKEN}/deleteMessage`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: targetChatId,
        message_id: Number(messageId),
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      console.warn('Telegram deleteMessage error:', data);
      return false;
    }

    return true;
  } catch (error) {
    console.warn('Failed to delete Telegram message:', error);
    return false;
  }
}

