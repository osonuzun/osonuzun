// Firebase types

// Transport Types constants and types
export const TRANSPORT_TYPES = [
  'Velo',
  'Skuter',
  'Moto',
  'Avto',
  'Labo',
  'Isuzu',
  'Zil',
  'Kamaz'
] as const;

export type TransportType = typeof TRANSPORT_TYPES[number];

export interface Category {
  id?: string;
  storeId: string;
  name: string;      // 2. Kategoriya nomi
  listName: string;  // 3. Listdagi nomi
  createdAt?: Date;
}

export interface Product {
  id?: string;
  productCode?: string; // 5 xonali ID raqami
  name: string;
  description: string;
  price: number | string;
  type: 'ovqat' | 'ichimlik' | 'desert' | string;
  imageUrl?: string;
  imageFileName?: string;
  storeId?: string;
  categoryId?: string;
  categoryName?: string;
  comment?: string;
  isAvailable?: boolean; // 1 = True (Savatga qo'shish mumkin), 0 = False (Tugagan)
  pendingEdit?: {
    price?: number;
    isAvailable?: boolean;
    requestedAt?: any;
  } | null;
  createdAt?: Date;
}

export interface CourierUser {
  id?: string;
  username: string;   // 5-16 char
  password: string;   // 8-16 char
  email?: string;     // Uniform @ou.uz system email
  name?: string;      // max 32 char
  birthDate?: string; // Tug'ilgan sanasi (YYYY-MM-DD)
  phone?: string;     // Tel
  regNumber?: string; // Regist raqami (max 8)
  transportType?: TransportType | string; // Transport turi (Velo, Skuter, Moto, Avto, Labo, Isuzu, Zil, Kamaz)
  avatarUrl?: string; // 1:1 rasm (max 5mb)
  comment?: string;   // Izoh (majburiy emas)
  isPro?: boolean;    // Prokuryer profili (bir nechta buyurtma qabul qilish va maxsus imkoniyatlar)
  role: 'courier' | 'user';
  createdAt?: Date;
}

export type ProductType = 'hammasi' | 'ovqat' | 'ichimlik' | 'desert';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName?: string | null;
}

// Cart
export interface CartItem {
  id?: string;
  productId: string;
  name: string;
  price: number;
  imageUrl?: string;
  type: string;
  categoryName?: string;
  quantity: number;
  storeId?: string;
  storeName?: string;
  preparationStatus?: 'pending' | 'preparing' | 'ready';
}

export interface UserProfile {
  uid: string;
  firstName: string;
  lastName: string;
  phone: string;
  cleanPhone: string;
  email: string;
  password?: string;
  address?: string;
  location?: { lat: number; lng: number };
  isBlocked?: boolean;
  forgotPasswordRequested?: boolean;
  forgotPasswordDate?: any;
  oldFirstName?: string;
  oldLastName?: string;
  oldPhone?: string;
  oldPassword?: string;
  hasPendingEdits?: boolean;
  updatedAt?: any;
  createdAt?: any;
  role?: 'admin' | 'user' | string;
}

// Order
export interface Order {
  id?: string;
  userId: string;
  userName: string;
  userPhone: string;
  userPhone2?: string;
  accountPhone?: string;
  userLocation: {
    lat: number;
    lng: number;
    address: string;
  };
  comment: string;
  items: CartItem[];
  deliveryFee?: number;
  totalPrice: number;
  status: 'awaiting_payment' | 'pending' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled' | 'purged';
  preparationStatus?: 'pending' | 'preparing' | 'ready';
  preparationNote?: string;
  courierId?: string;
  courierName?: string;
  courierPhone?: string;
  courierUsername?: string;
  estimatedTime?: number;
  storeId?: string;
  storeName?: string;
  address?: string;
  createdAt?: Date;
  acceptedAt?: Date;
  deliveredAt?: Date;
  arrivedAtStore?: boolean;
  cashReceived?: boolean;
  // Payment fields
  paymentMethod?: 'cash' | 'card';
  receiptUrl?: string;
  receiptStatus?: 'unread' | 'read';
  paymentNote?: string;
  // Rating fields
  rating?: number;
  ratingComment?: string;
  isRated?: boolean;
  ratedAt?: any;
  // Financial Snapshot Fields (Buyurtma yaratilgan vaqtdagi doimiy muzlatilgan tariflar)
  storeCommissionPercent?: number; // Yaratilgan paytdagi do'kon foizi (%)
  courierCommissionPercent?: number; // Yaratilgan paytdagi kuryer foizi (%)
  storeCommissionAmount?: number; // Yaratilgan paytdagi do'kon komissiyasi summasi (so'm)
  courierCommissionAmount?: number; // Yaratilgan paytdagi kuryer komissiyasi summasi (so'm)
  storeNetSum?: number; // Do'konga to'lanadigan sof summa (so'm)
  courierNetSum?: number; // Kuryerga to'lanadigan sof summa (so'm)
  systemFee?: number; // Tizim summasi (so'm)
  pricingSnapshotDate?: any; // Tariflar fiksatsiya qilingan vaqt
  // Telegram Bot integration tracking
  telegramMessageId?: number;
  telegramChatId?: string | number;
  telegramDeleted?: boolean;
  telegramDeletedAt?: any;
}

// Store (Do'kon)
export interface Store {
  id?: string;
  login?: string;        // 1. Login (unikal login)
  password?: string;     // 2. Parol
  email?: string;        // Uniform @ou.uz system email
  name: string;          // 3. nomi (max 64)
  owner?: string;        // 4. egasi (max 32)
  phone?: string;        // 5. tel [+998]xxx-xx-xx
  comment?: string;      // 6. izoh (max 128)
  address: string;       // 7. joyi (max 64)
  joyi?: string;         // joyi alias
  kodi?: string;         // 8. kodi (max 2)
  listName?: string;     // 9. list nomi (max 16)
  idStart?: string;      // 10. ID start (5 xonali son SSSSS)
  idStop?: string;       // 11. ID stop (5 xonali son SSSSS)
  allowCash?: boolean;   // 12. Naqd (on/off)
  allowCard?: boolean;   // 13. Karta (on/off)
  cardNumber?: string;   // Karta raqami (16 xonali)
  cardHolderName?: string; // Karta egasi (F.I.SH)
  location: {            // 14. Lokatsiya (xaritadan tanlanadi)
    lat: number;
    lng: number;
  };
  imageUrl?: string;     // store main image URL
  type?: 'restaurant' | 'cafe' | 'shop';
  hours?: string;
  manualStatus?: 'open' | 'closed' | 'auto';
  isForceClosed?: boolean; // Do'konni majburlab yopish (mijozlarga login/nologin ko'rinmaydi)
  sortOrder?: number;    // Tartib raqami (admin belgilaydi)
  deliveryFee?: number;  // Alohida yetkazib berish narxi (so'm)
  useStandardDelivery?: boolean; // Standart narxdan foydalanish (true = tizim standart narxi bilan tenglashadi)
  storeCommissionPercent?: number; // Alohida do'kon foizi (%)
  useStandardPercent?: boolean; // Standart foizdan foydalanish (true = tizim standart foizi bilan tenglashadi)
  minOrderAmount?: number | null; // Min summa: mijoz sotib olish eng kam narx chegarasi (null / undefined / '-' = cheklov yo'q)
  useStandardMinOrder?: boolean; // Standart min summadan foydalanish (true = tizim standart min summasi bilan tenglashadi)
  maxOrderAmount?: number | null; // Max summa: mijoz sotib olish eng yuqori narx chegarasi (null / undefined / '-' = cheklov yo'q)
  useStandardMaxOrder?: boolean; // Standart max summadan foydalanish (true = tizim standart max summasi bilan tenglashadi)
  transportTypes?: string[]; // Qabul qilinadigan transport turlari (Velo, Skuter, Moto, Avto, Labo, Isuzu, Zil, Kamaz)
  images?: string[];     // 15. rasmlar (max 5MB)
  description?: string;
  createdAt?: Date;
}

// Store session (localStorage)
export interface StoreSession {
  id: string;
  login: string;
  name: string;
  role: 'store';
  owner?: string;
  phone?: string;
}

// Courier session (localStorage)
export interface CourierSession {
  id: string;
  username: string;
  role: 'courier';
  name?: string;
  avatarUrl?: string;
  transportType?: TransportType | string;
  isPro?: boolean;
}

// Chat system
export interface Message {
  id?: string;
  chatId: string;
  sender: 'user' | 'admin';
  text: string;
  imageUrl?: string;
  createdAt?: Date;
}

export interface SubAdminPermissions {
  addStore: boolean;       // Do'kon qo'shish / tahrirlash / o'chirish
  addProduct: boolean;     // Mahsulot qo'shish / tahrirlash / o'chirish
  manageOrders: boolean;   // Buyurtmalarni boshqarish (status o'zgartirish)
  manageUsers: boolean;    // Kuryerlarni boshqarish (qo'shish/o'chirish)
  manageReceipts: boolean; // Cheklarni tasdiqlash
  manageChats: boolean;    // Support chatlarni boshqarish va javob berish
  viewRatings: boolean;    // Mahsulot sifatini ko'rish
  manageSettings: boolean; // Sozlamalarga kirish va yordamchi adminlarni boshqarish
  manageBanners?: boolean; // Reklama va aksiyalarni boshqarish
  manageServiceSystem?: boolean; // Servis tizimi va xarita chegarasini boshqarish
  manageFinance?: boolean; // Moliya va do'kon komissiya foizlarini boshqarish
  manageKirimChiqim?: boolean; // Kirim/Chiqim kunlik hisob-kitobini boshqarish
}

export interface SubAdmin {
  id?: string;
  username: string;
  password: string;
  email?: string;
  name: string;
  phone: string;
  permissions: SubAdminPermissions;
  createdAt?: Date;
}

export interface AdminSettings {
  id?: string;
  username: string; // Admin Login
  password: string; // Admin Password
  phone?: string;   // Admin phone number
  name?: string;    // Admin full name / title
  email?: string;   // Admin email
  deletePin?: string; // PIN for quick actions
  deliveryFee?: number; // Yetkazib berish narxi (so'm)
  defaultStoreCommission?: number; // Standart do'kon foizi (%)
  defaultCourierCommission?: number; // Standart kuryer foizi (%)
  allowCash?: boolean; // Naqd pul to'lovi aktivligi
  allowCard?: boolean; // Karta to'lovi aktivligi
  cashOrderLimit?: number | null | string; // Mijozlarga ruxsat etilgan naqd pul limiti (masalan 500000 yoki '-' cheksiz)
  standardMinOrderAmount?: number | null; // Standart min buyurtma summasi (so'm), null = cheklovsiz
  standardMaxOrderAmount?: number | null; // Standart max buyurtma summasi (so'm), null = cheklovsiz
  serviceFee?: number | null; // Servis summasi (so'm), null = '-' (olinmaydi)
  updatedAt?: Date;
}

export interface Chat {
  id?: string;
  userId: string;
  userName: string;
  lastMessage: string;
  unreadCountAdmin: number;
  unreadCountUser: number;
  updatedAt?: Date;
}

export interface BannerItem {
  id?: string;
  type: 'reklama' | 'aksiya';
  tag: string;
  title: string;
  caption: string;
  image: string;         // Rasm 1: Panoramada ko'rinadigan rasm
  detailImage?: string;  // Rasm 2: Bosinganda to'liq ochiladigan rasm
  url?: string;          // Havola link
  discount?: string;     // Chegirma ma'lumoti (-50%, 1+1, etc)
  sortOrder?: number;
  viewsCount?: number;   // Ko'rishlar soni (indikator)
  showViewsCounter?: boolean; // Indikatorni mijozlarga ko'rsatish (on/off)
  createdAt?: any;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface ServiceBoundaryConfig {
  id?: string;
  name: string;
  city?: string;
  enabled: boolean;
  polygon: LatLngPoint[];
  center?: LatLngPoint;
  zoom?: number;
  updatedAt?: Date;
  updatedBy?: string;
  notes?: string;
}

export interface StoreSettlement {
  id?: string;
  recordType?: 'kirim_chiqim';
  storeId: string;
  storeName: string;
  storeLogin?: string;
  dateKey: string; // YYYY-MM-DD
  status: 'settled' | 'unsettled';
  orderCount: number;
  foodSum: number;
  deliverySum: number;
  systemFeeSum: number;
  totalCollected: number;
  commissionPercent: number;
  commissionAmount: number;
  totalToReturn: number;
  receivedAmount: number;
  cashTotal?: number;
  cardTotal?: number;
  note?: string;
  settledAt?: Date;
  settledBy?: string;
  updatedAt?: Date;
}

export interface CourierSettlement {
  id?: string;
  recordType?: 'kirim_chiqim_courier';
  courierId: string;
  courierName: string;
  courierUsername?: string;
  dateKey: string; // YYYY-MM-DD
  status: 'settled' | 'unsettled';
  orderCount: number;
  totalOrderSum: number;
  deliverySum: number;
  commissionPercent: number;
  adminCommissionAmount: number;
  courierEarnedSum: number;
  paidAmount: number;
  cashTotal?: number;
  cardTotal?: number;
  note?: string;
  settledAt?: Date;
  settledBy?: string;
  updatedAt?: Date;
}




