import { TRANSPORT_TYPES, TransportType } from '../types';

export interface TransportOption {
  id: TransportType;
  label: string;
  emoji: string;
  description: string;
}

export const TRANSPORT_OPTIONS: TransportOption[] = [
  { id: 'Velo', label: 'Velo', emoji: '🚲', description: 'Velosiped (kichik yuklar, tez yetkazish)' },
  { id: 'Skuter', label: 'Skuter', emoji: '🛴', description: 'Skuter (oziq-ovqat, shahar ichi)' },
  { id: 'Moto', label: 'Moto', emoji: '🏍️', description: 'Motosikl (tezkor yetkazib berish)' },
  { id: 'Avto', label: 'Avto', emoji: '🚗', description: 'Yengil avtomobil (standart buyurtmalar)' },
  { id: 'Labo', label: 'Labo', emoji: '🛻', description: 'Labo (o‘rta va og‘irroq yuklar)' },
  { id: 'Isuzu', label: 'Isuzu', emoji: '🚚', description: 'Isuzu (katta hajmdagi yuklar)' },
  { id: 'Zil', label: 'Zil', emoji: '🚛', description: 'Zil (og‘ir qurilish mollari)' },
  { id: 'Kamaz', label: 'Kamaz', emoji: '🚛', description: 'Kamaz (katta og‘ir yuklar, sement/qum)' },
];

export const getTransportEmoji = (transport?: string | null): string => {
  if (!transport) return '🚴';
  const found = TRANSPORT_OPTIONS.find(t => t.id.toLowerCase() === transport.toLowerCase());
  return found ? found.emoji : '🚴';
};

export const getTransportIcon = getTransportEmoji;

export const getTransportLabel = (transport?: string | null): string => {
  if (!transport) return 'Belgilanmagan';
  const found = TRANSPORT_OPTIONS.find(t => t.id.toLowerCase() === transport.toLowerCase());
  return found ? `${found.emoji} ${found.label}` : transport;
};

/**
 * Checks if a courier's transport type is compatible with a store's allowed transport types.
 * 
 * Can accept either:
 * - (storeObject, courierTransport)
 * - or (courierTransport, storeTransportTypes)
 */
export const isCourierEligibleForStore = (
  storeOrCourier: any,
  courierOrStoreTypes: any,
  isPro?: boolean
): boolean => {
  // Prokuryerlar transport turidan qat'i nazar barcha buyurtmalarni ko'ra oladi va qabul qila oladi
  if (
    isPro === true ||
    (storeOrCourier && typeof storeOrCourier === 'object' && storeOrCourier.isPro === true) ||
    (courierOrStoreTypes && typeof courierOrStoreTypes === 'object' && courierOrStoreTypes.isPro === true)
  ) {
    return true;
  }

  let storeTransportTypes: string[] | undefined;
  let courierTransport: string | undefined;

  // Case 1: First argument is Store object or object with transportTypes
  if (storeOrCourier && typeof storeOrCourier === 'object') {
    storeTransportTypes = storeOrCourier.transportTypes;
    courierTransport = typeof courierOrStoreTypes === 'string' ? courierOrStoreTypes : courierOrStoreTypes?.transportType;
  }
  // Case 2: First argument is string (courierTransport) and second is array (storeTransportTypes)
  else if (Array.isArray(courierOrStoreTypes)) {
    courierTransport = typeof storeOrCourier === 'string' ? storeOrCourier : undefined;
    storeTransportTypes = courierOrStoreTypes;
  }
  // Case 3: First argument is string (courierTransport) and second is Store object
  else if (courierOrStoreTypes && typeof courierOrStoreTypes === 'object' && 'transportTypes' in courierOrStoreTypes) {
    courierTransport = typeof storeOrCourier === 'string' ? storeOrCourier : undefined;
    storeTransportTypes = courierOrStoreTypes.transportTypes;
  }

  // If store doesn't limit transport types, everyone can deliver
  if (!storeTransportTypes || storeTransportTypes.length === 0) {
    return true;
  }

  // If courier doesn't have a transport type set, allow for compatibility
  if (!courierTransport || !courierTransport.trim()) {
    return true;
  }

  const cleanCourierTransport = courierTransport.trim().toLowerCase();
  return storeTransportTypes.some(
    st => st && st.trim().toLowerCase() === cleanCourierTransport
  );
};
