/**
 * Notification and Background Alert Helper
 * Ensures Stores (Do'kon) and Couriers (Kuryer) receive audible, vibrated,
 * and system pop-up notifications even when the browser is in the background,
 * another app (Calculator, Instagram, etc.) is open, or phone is on lock screen.
 */

import { playOrderNotificationSound, stopOrderNotificationSound } from './audioAlert';

export { stopOrderNotificationSound };

// Register Service Worker for background notifications
export const registerServiceWorker = async () => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch (err) {
    console.warn('Service worker registration error:', err);
    return null;
  }
};

// Check if browser notifications are supported
export const isNotificationSupported = () => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

// Get current permission status
export const getNotificationPermission = (): NotificationPermission => {
  if (!isNotificationSupported()) return 'denied';
  return Notification.permission;
};

// Request Notification Permission from user
export const requestNotificationPermission = async (): Promise<boolean> => {
  if (!isNotificationSupported()) return false;

  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      // Also register service worker
      await registerServiceWorker();
      return true;
    }
    return false;
  } catch (err) {
    console.error('Notification permission request error:', err);
    return false;
  }
};

// Trigger device vibration
export const triggerVibration = (pattern: number[] = [500, 200, 500, 200, 800, 200, 800]) => {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch (e) {
    console.warn('Vibration error:', e);
  }
};

interface OrderNotificationOptions {
  title: string;
  body: string;
  orderId?: string;
  url?: string;
  soundDuration?: number;
}

// Master notification trigger (Sound + Vibration + System Banner)
export const sendOrderSystemNotification = async ({
  title,
  body,
  orderId,
  url = window.location.pathname,
  soundDuration = 30,
}: OrderNotificationOptions) => {
  // 1. Play sound alert
  try {
    playOrderNotificationSound(soundDuration);
  } catch (err) {
    console.warn('Sound alert error:', err);
  }

  // 2. Vibrate phone
  triggerVibration([500, 200, 500, 200, 800, 200, 800]);

  // 3. Display OS System Notification (via Service Worker or Notification API)
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }

  const notificationTag = orderId ? `order-${orderId}` : `market-alert-${Date.now()}`;
  const notificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: notificationTag,
    renotify: true,
    requireInteraction: true,
    data: { url },
    vibrate: [500, 200, 500, 200, 800, 200, 800],
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, notificationOptions);
        return;
      }
    }
  } catch (err) {
    console.warn('SW notification error, falling back to direct Notification:', err);
  }

  try {
    new Notification(title, notificationOptions);
  } catch (err) {
    console.warn('Direct notification error:', err);
  }
};

// Test notification utility for Store and Courier to verify their device is ready
export const testDeviceNotification = async (roleName: string = 'Do\'kon') => {
  const granted = await requestNotificationPermission();
  await sendOrderSystemNotification({
    title: `🔔 Test bildirishnoma (${roleName})`,
    body: "Ovoz va bildirishnoma to'g'ri ishlamoqda! Yangi buyurtmalar doimo ovoz bilan yetib keladi.",
    soundDuration: 3,
  });
  return granted;
};
