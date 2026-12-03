import { Order, Store } from '../types';

/**
 * Generates custom Order ID in format: YYMMDD-XXXXHHMMSS
 * Part 1: YYMMDD (e.g., 260804 = 4-Aug-2026)
 * Part 2: Last 4 digits of phone + HHMMSS time
 * Example: 260804-5019181348
 */
export const generateCustomOrderId = (phone: string, date: Date = new Date()): string => {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const datePart = `${yy}${mm}${dd}`;

  const cleanDigits = (phone || '').replace(/\D/g, '');
  const last4 = cleanDigits.length >= 4 ? cleanDigits.slice(-4) : cleanDigits.padStart(4, '0');

  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const timePart = `${hh}${min}${ss}`;

  return `${datePart}-${last4}${timePart}`;
};

/**
 * Formats an order ID for display.
 * Uses order.id if already in format YYMMDD-XXXXHHMMSS,
 * otherwise constructs it from order createdAt and userPhone.
 */
export const formatOrderId = (order: Order): string => {
  if (order.id && /^\d{6}-\d{10}$/.test(order.id)) {
    return order.id;
  }
  const date = order.createdAt ? new Date(order.createdAt) : new Date();
  const phone = order.accountPhone || order.userPhone || '';
  return generateCustomOrderId(phone, date);
};

/**
 * Order status categories:
 * 1. To'lov tekshirilmoqda (if card payment)
 * 2. Tayyorlanmoqda (order placed until courier picks up)
 * 3. Yetkazilmoqda (courier picked up until delivered to customer)
 * 4. Mijozga berilgan (delivered & closed)
 */
export const getOrderStatusCategory = (order: Order): { label: string; color: string; bg: string } => {
  if (order.status === 'awaiting_payment') {
    return {
      label: "To'lov tekshirilmoqda",
      color: '#8b5cf6',
      bg: 'rgba(139, 92, 246, 0.12)'
    };
  }
  if (order.status === 'pending') {
    return {
      label: 'Kuryer qidirilmoqda',
      color: '#0ea5e9',
      bg: 'rgba(14, 165, 233, 0.12)'
    };
  }
  if (order.status === 'accepted') {
    return {
      label: 'Tayyorlanmoqda',
      color: '#f59e0b',
      bg: 'rgba(245, 158, 11, 0.12)'
    };
  }
  if (order.status === 'picked_up') {
    return {
      label: 'Yetkazilmoqda',
      color: '#f59e0b',
      bg: 'rgba(245, 158, 11, 0.12)'
    };
  }
  if (order.status === 'delivered') {
    return {
      label: 'Mijozga berilgan',
      color: '#22c55e',
      bg: 'rgba(34, 197, 94, 0.12)'
    };
  }
  if (order.status === 'cancelled') {
    return {
      label: 'Bekor qilingan',
      color: '#ef4444',
      bg: 'rgba(239, 68, 68, 0.12)'
    };
  }
  if (order.status === 'purged') {
    return {
      label: 'Butunlay o\'chirilgan',
      color: '#94a3b8',
      bg: 'rgba(148, 163, 184, 0.12)'
    };
  }
  return {
    label: 'Tayyorlanmoqda',
    color: '#0ea5e9',
    bg: 'rgba(14, 165, 233, 0.12)'
  };
};

/**
 * Calculates store items total price for a specific order and store.
 */
export const getOrderStoreItemsPrice = (order: Order, storeId?: string): number => {
  if (order.items && order.items.length > 0) {
    const itemsForStore = storeId 
      ? order.items.filter(item => !item.storeId || item.storeId === storeId)
      : order.items;
    if (itemsForStore.length > 0) {
      return itemsForStore.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
    }
  }
  const total = Number(order.totalPrice) || 0;
  const delivery = Number(order.deliveryFee) || 0;
  return Math.max(0, total - delivery);
};

export const isStoreUsingStandardMin = (
  store?: Pick<Store, 'useStandardMinOrder' | 'minOrderAmount'> | null
): boolean => {
  if (!store) return true;
  if (store.useStandardMinOrder !== undefined) {
    return store.useStandardMinOrder === true;
  }
  return !(store.minOrderAmount !== undefined && store.minOrderAmount !== null && Number(store.minOrderAmount) > 0);
};

export const isStoreUsingStandardMax = (
  store?: Pick<Store, 'useStandardMaxOrder' | 'maxOrderAmount'> | null
): boolean => {
  if (!store) return true;
  if (store.useStandardMaxOrder !== undefined) {
    return store.useStandardMaxOrder === true;
  }
  return !(store.maxOrderAmount !== undefined && store.maxOrderAmount !== null && Number(store.maxOrderAmount) > 0);
};

export const getEffectiveMinOrderAmount = (
  store?: Pick<Store, 'useStandardMinOrder' | 'minOrderAmount'> | null,
  standardMin?: number | null
): number | null => {
  const useStd = isStoreUsingStandardMin(store);
  const raw = useStd ? standardMin : store?.minOrderAmount;
  if (raw === undefined || raw === null) return null;
  const num = Number(raw);
  return !isNaN(num) && num > 0 ? num : null;
};

export const getEffectiveMaxOrderAmount = (
  store?: Pick<Store, 'useStandardMaxOrder' | 'maxOrderAmount'> | null,
  standardMax?: number | null
): number | null => {
  const useStd = isStoreUsingStandardMax(store);
  const raw = useStd ? standardMax : store?.maxOrderAmount;
  if (raw === undefined || raw === null) return null;
  const num = Number(raw);
  return !isNaN(num) && num > 0 ? num : null;
};
