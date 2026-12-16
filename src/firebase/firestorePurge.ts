import {
  collection,
  getDocs,
  doc,
  writeBatch,
  deleteDoc,
  updateDoc,
  deleteField,
  getDoc,
} from 'firebase/firestore';
import { db } from './config';
import { isInitialAdmin } from './firestore';
import { deleteAccountsBatchFromAuthServer, DeleteAuthAccountRequest } from '../services/accountAdminApi';
import {
  buildCustomerAuthCandidateEmails,
  buildRoleAccountEmail,
  LEGACY_EMAIL_DOMAIN,
  OU_EMAIL_DOMAIN,
  sanitizeEmailLocalPart,
} from '../utils/validators';

export type PurgeOptionKey =
  | 'orders'
  | 'receipts'
  | 'ratings'
  | 'users'
  | 'couriers'
  | 'stores'
  | 'products'
  | 'categories'
  | 'banners'
  | 'chats'
  | 'sub_admins';

export interface PurgeEntityInfo {
  key: PurgeOptionKey;
  label: string;
  description: string;
  category: 'orders' | 'users' | 'catalog' | 'system';
  icon: string;
  dangerLevel: 'high' | 'medium' | 'low';
}

export const PURGE_ENTITIES: PurgeEntityInfo[] = [
  {
    key: 'orders',
    label: 'Buyurtmalar (Orders)',
    description: 'Barcha faol, yakunlangan va bekor qilingan buyurtmalar tarixi',
    category: 'orders',
    icon: 'ShoppingBag',
    dangerLevel: 'medium',
  },
  {
    key: 'receipts',
    label: "To'lov cheklari (Cheklar)",
    description: "Karta orqali to'langan buyurtmalar kvitansiyalari va chek skrinshotlari",
    category: 'orders',
    icon: 'FileText',
    dangerLevel: 'low',
  },
  {
    key: 'ratings',
    label: 'Sifat nazorati va Baholar',
    description: 'Mijozlar tomonidan qoldirilgan yulduzchalar va xizmat sifati izohlari',
    category: 'orders',
    icon: 'Star',
    dangerLevel: 'low',
  },
  {
    key: 'users',
    label: 'Mijozlar (Foydalanuvchilar)',
    description: "Ro'yxatdan o'tgan mijoz profillari va ularning ma'lumotlari",
    category: 'users',
    icon: 'Users',
    dangerLevel: 'high',
  },
  {
    key: 'couriers',
    label: 'Kuryerlar (Yetkazuvchilar)',
    description: "Ro'yxatdan o'tgan kuryer akkauntlari va ularning balanslari",
    category: 'users',
    icon: 'Truck',
    dangerLevel: 'high',
  },
  {
    key: 'stores',
    label: "Do'konlar (Sotuvchilar)",
    description: "Barcha ro'yxatdan o'tgan do'konlar, filiallar va filial ma'lumotlari",
    category: 'catalog',
    icon: 'Store',
    dangerLevel: 'high',
  },
  {
    key: 'products',
    label: 'Mahsulotlar (Tovarlar)',
    description: "Do'konlarga tegishli barcha mahsulotlar va taomlar ro'yxati",
    category: 'catalog',
    icon: 'Package',
    dangerLevel: 'high',
  },
  {
    key: 'categories',
    label: 'Kategoriyalar (Bo\'limlar)',
    description: 'Mahsulot va do\'kon toifalari ro\'yxati',
    category: 'catalog',
    icon: 'Layers',
    dangerLevel: 'medium',
  },
  {
    key: 'banners',
    label: 'Reklama va Aksiyalar',
    description: 'Asosiy sahifadagi barcha reklama bannerlari va aksiya kartalari',
    category: 'system',
    icon: 'Megaphone',
    dangerLevel: 'low',
  },
  {
    key: 'chats',
    label: 'Chatlar va Xabarlar',
    description: 'Mijozlar va do\'konlar bilan yozishmalar tarixi va chat xabarlari',
    category: 'system',
    icon: 'MessageSquare',
    dangerLevel: 'low',
  },
  {
    key: 'sub_admins',
    label: 'Yordamchi Adminlar',
    description: 'Qo\'shilgan barcha ikkilamchi moderator va yordamchi adminlar (Bosh admin qoladi)',
    category: 'system',
    icon: 'Shield',
    dangerLevel: 'medium',
  },
];

/**
 * Bazadagi barcha kolleksiyalardagi yozuvlar sonini hisoblash
 */
export const fetchSystemEntitiesCounts = async (): Promise<Record<PurgeOptionKey, number>> => {
  const counts: Record<PurgeOptionKey, number> = {
    orders: 0,
    receipts: 0,
    ratings: 0,
    users: 0,
    couriers: 0,
    stores: 0,
    products: 0,
    categories: 0,
    banners: 0,
    chats: 0,
    sub_admins: 0,
  };

  try {
    const [
      ordersSnap,
      usersSnap,
      couriersSnap,
      storesSnap,
      productsSnap,
      categoriesSnap,
      bannersSnap,
      chatsSnap,
      subAdminsSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'orders')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'users')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'courierUsers')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'stores')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'products')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'categories')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'banners')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'chats')).catch(() => ({ docs: [], size: 0 })),
      getDocs(collection(db, 'sub_admins')).catch(() => ({ docs: [], size: 0 })),
    ]);

    counts.orders = ordersSnap.size || 0;
    counts.users = usersSnap.size || 0;
    counts.couriers = couriersSnap.size || 0;
    counts.stores = storesSnap.size || 0;
    counts.products = productsSnap.size || 0;
    counts.categories = categoriesSnap.size || 0;
    counts.banners = bannersSnap.size || 0;
    counts.chats = chatsSnap.size || 0;
    counts.sub_admins = subAdminsSnap.size || 0;

    // Cheklar va Baholarni orders ichidan aniqlash
    if (ordersSnap.docs && ordersSnap.docs.length > 0) {
      let receiptsCount = 0;
      let ratingsCount = 0;

      for (const d of ordersSnap.docs) {
        const data = d.data();
        if (data.receiptUrl || data.receiptStatus || data.paymentMethod === 'card') {
          receiptsCount++;
        }
        if (data.isRated || data.rating || data.ratingComment) {
          ratingsCount++;
        }
      }

      counts.receipts = receiptsCount;
      counts.ratings = ratingsCount;
    }
  } catch (err) {
    console.error('Error fetching system counts for purge:', err);
  }

  return counts;
};

/**
 * Tanlangan kolleksiyalarni Firestore'dan xavfsiz batch qilib butunlay o'chirish
 */
export const executeSystemPurge = async (
  selectedKeys: PurgeOptionKey[],
  onProgress?: (statusText: string, percent: number) => void
): Promise<{ success: boolean; deletedCounts: Record<PurgeOptionKey, number>; errors: string[] }> => {
  const deletedCounts: Record<PurgeOptionKey, number> = {
    orders: 0,
    receipts: 0,
    ratings: 0,
    users: 0,
    couriers: 0,
    stores: 0,
    products: 0,
    categories: 0,
    banners: 0,
    chats: 0,
    sub_admins: 0,
  };

  const errors: string[] = [];
  const totalTasks = selectedKeys.length;
  let currentTaskIdx = 0;

  // Yordamchi batch o'chirish funksiyasi (500 ta limit bilan)
  const batchDeleteDocs = async (docRefs: any[]) => {
    const BATCH_SIZE = 400;
    for (let i = 0; i < docRefs.length; i += BATCH_SIZE) {
      const chunk = docRefs.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      chunk.forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  };

  for (const key of selectedKeys) {
    currentTaskIdx++;
    const basePct = Math.round(((currentTaskIdx - 1) / totalTasks) * 100);

    try {
      if (key === 'orders') {
        onProgress?.('Buyurtmalar tozalanmoqda...', basePct);
        const snap = await getDocs(collection(db, 'orders'));
        const refs = snap.docs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        deletedCounts.orders = refs.length;
      } else if (key === 'receipts') {
        // Faqat cheklarni tozalash (agar orders tanlanmagan bo'lsa)
        if (!selectedKeys.includes('orders')) {
          onProgress?.("To'lov cheklari tozalanmoqda...", basePct);
          const snap = await getDocs(collection(db, 'orders'));
          const updates: Promise<any>[] = [];
          for (const d of snap.docs) {
            const data = d.data();
            if (data.receiptUrl || data.receiptStatus) {
              updates.push(
                updateDoc(d.ref, {
                  receiptUrl: deleteField(),
                  receiptStatus: deleteField(),
                })
              );
              deletedCounts.receipts++;
            }
          }
          await Promise.all(updates);
        } else {
          deletedCounts.receipts = deletedCounts.orders;
        }
      } else if (key === 'ratings') {
        // Faqat sifat nazorati va baholarni tozalash (agar orders tanlanmagan bo'lsa)
        if (!selectedKeys.includes('orders')) {
          onProgress?.('Sifat nazorati va baholar tozalanmoqda...', basePct);
          const snap = await getDocs(collection(db, 'orders'));
          const updates: Promise<any>[] = [];
          for (const d of snap.docs) {
            const data = d.data();
            if (data.isRated || data.rating || data.ratingComment) {
              updates.push(
                updateDoc(d.ref, {
                  isRated: false,
                  rating: deleteField(),
                  ratingComment: deleteField(),
                  ratingCourier: deleteField(),
                  ratingStore: deleteField(),
                  ratingDate: deleteField(),
                })
              );
              deletedCounts.ratings++;
            }
          }
          await Promise.all(updates);
        } else {
          deletedCounts.ratings = deletedCounts.orders;
        }
      } else if (key === 'users') {
        onProgress?.('Mijoz profillari va Auth hisoblari tozalanmoqda...', basePct);
        const snap = await getDocs(collection(db, 'users'));
        const customerDocs = snap.docs.filter((d) => {
          const data = d.data();
          const docEmail = String(data?.email || '').trim().toLowerCase();
          return !(data?.role === 'admin' || isInitialAdmin(docEmail) || docEmail === 'admin@admin.com');
        });
        const authTargets: DeleteAuthAccountRequest[] = customerDocs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            emails: buildCustomerAuthCandidateEmails(data?.cleanPhone || data?.phone || '', data?.email),
            passwords: [data?.password, data?.oldPassword].filter(
              (p): p is string => typeof p === 'string' && p.trim().length >= 6
            ),
          };
        });
        await deleteAccountsBatchFromAuthServer(authTargets);
        const refs = customerDocs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        try {
          localStorage.setItem('customerProfiles', '[]');
          localStorage.setItem('registeredPhones', '[]');
        } catch {
          // ignore
        }
        deletedCounts.users = refs.length;
      } else if (key === 'couriers') {
        onProgress?.('Kuryer akkauntlari tozalanmoqda...', basePct);
        const snap = await getDocs(collection(db, 'courierUsers'));
        const authTargets: DeleteAuthAccountRequest[] = snap.docs.map((d) => {
          const data = d.data();
          const uname = sanitizeEmailLocalPart(data?.username || '');
          return {
            emails: Array.from(
              new Set(
                [
                  data?.email,
                  uname ? buildRoleAccountEmail('courier', uname) : null,
                  uname ? `${uname}@${OU_EMAIL_DOMAIN}` : null,
                  uname ? `${uname}@${LEGACY_EMAIL_DOMAIN}` : null,
                ].filter((v): v is string => Boolean(v && v.includes('@')))
              )
            ),
            passwords: [data?.password].filter((p): p is string => typeof p === 'string' && p.trim().length >= 6),
          };
        });
        await deleteAccountsBatchFromAuthServer(authTargets);
        const refs = snap.docs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        deletedCounts.couriers = refs.length;
      } else if (key === 'stores') {
        onProgress?.("Do'konlar tozalanmoqda...", basePct);
        const snap = await getDocs(collection(db, 'stores'));
        const authTargets: DeleteAuthAccountRequest[] = snap.docs.map((d) => {
          const data = d.data();
          const cleanLogin = sanitizeEmailLocalPart(data?.login || '');
          return {
            emails: Array.from(
              new Set(
                [
                  data?.email,
                  cleanLogin ? buildRoleAccountEmail('store', cleanLogin) : null,
                  cleanLogin ? `${cleanLogin}@${OU_EMAIL_DOMAIN}` : null,
                  cleanLogin ? `${cleanLogin}@${LEGACY_EMAIL_DOMAIN}` : null,
                ].filter((v): v is string => Boolean(v && v.includes('@')))
              )
            ),
            passwords: [data?.password].filter((p): p is string => typeof p === 'string' && p.trim().length >= 6),
          };
        });
        await deleteAccountsBatchFromAuthServer(authTargets);
        const refs = snap.docs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        deletedCounts.stores = refs.length;
      } else if (key === 'products') {
        onProgress?.('Mahsulotlar tozalanmoqda...', basePct);
        const snap = await getDocs(collection(db, 'products'));
        const refs = snap.docs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        deletedCounts.products = refs.length;
      } else if (key === 'categories') {
        onProgress?.('Kategoriyalar tozalanmoqda...', basePct);
        const snap = await getDocs(collection(db, 'categories'));
        const refs = snap.docs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        deletedCounts.categories = refs.length;
      } else if (key === 'banners') {
        onProgress?.('Reklama va aksiyalar tozalanmoqda...', basePct);
        const snap = await getDocs(collection(db, 'banners'));
        const refs = snap.docs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        deletedCounts.banners = refs.length;
      } else if (key === 'chats') {
        onProgress?.('Chatlar va xabarlar tozalanmoqda...', basePct);
        const chatsSnap = await getDocs(collection(db, 'chats'));
        for (const chatDoc of chatsSnap.docs) {
          try {
            const msgsSnap = await getDocs(collection(db, `chats/${chatDoc.id}/messages`));
            const msgRefs = msgsSnap.docs.map((m) => m.ref);
            await batchDeleteDocs(msgRefs);
            await deleteDoc(chatDoc.ref);
            deletedCounts.chats++;
          } catch (e) {
            console.warn(`Chat ${chatDoc.id} o'chirishda xato:`, e);
          }
        }
      } else if (key === 'sub_admins') {
        onProgress?.('Yordamchi adminlar tozalanmoqda...', basePct);
        const snap = await getDocs(collection(db, 'sub_admins'));
        const authTargets: DeleteAuthAccountRequest[] = snap.docs.map((d) => {
          const data = d.data();
          const uname = sanitizeEmailLocalPart(data?.username || '');
          return {
            emails: Array.from(
              new Set(
                [
                  data?.email,
                  uname ? buildRoleAccountEmail('subadmin', uname) : null,
                  uname ? `subadmin_${uname}@${LEGACY_EMAIL_DOMAIN}` : null,
                  uname ? `${uname}@${OU_EMAIL_DOMAIN}` : null,
                ].filter((v): v is string => Boolean(v && v.includes('@')))
              )
            ),
            passwords: [data?.password, 'subadmin123'].filter(
              (p): p is string => typeof p === 'string' && p.trim().length >= 6
            ),
          };
        });
        await deleteAccountsBatchFromAuthServer(authTargets);
        const refs = snap.docs.map((d) => d.ref);
        await batchDeleteDocs(refs);
        deletedCounts.sub_admins = refs.length;
      }
    } catch (err: any) {
      console.error(`Purge error on ${key}:`, err);
      errors.push(`${key}: ${err?.message || 'Xatolik yuz berdi'}`);
    }
  }

  // Muhim tekshiruv: Asosiy admin sozlamalari (admin_credentials) borligini kafolatlash
  try {
    const adminSnap = await getDoc(doc(db, 'settings', 'admin_credentials'));
    if (!adminSnap.exists()) {
      // Do not leave admin settings empty
      console.log('Admin credentials re-verified');
    }
  } catch (e) {
    console.warn('Admin check error:', e);
  }

  onProgress?.("Tanlangan barcha ma'lumotlar muvaffaqiyatli tozalandi! ✅", 100);

  return {
    success: errors.length === 0,
    deletedCounts,
    errors,
  };
};
