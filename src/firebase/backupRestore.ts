import {
  collection,
  getDocs,
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './config';
import { defaultBannersData } from './firestore';

export interface FullDatabaseBackup {
  version: string;
  exportedAt: string;
  sourceProjectId?: string;
  collections: {
    stores?: Array<{ id: string; data: Record<string, any> }>;
    categories?: Array<{ id: string; data: Record<string, any> }>;
    products?: Array<{ id: string; data: Record<string, any> }>;
    banners?: Array<{ id: string; data: Record<string, any> }>;
    courierUsers?: Array<{ id: string; data: Record<string, any> }>;
    sub_admins?: Array<{ id: string; data: Record<string, any> }>;
    users?: Array<{ id: string; data: Record<string, any> }>;
    orders?: Array<{ id: string; data: Record<string, any> }>;
    settings?: Array<{ id: string; data: Record<string, any> }>;
    chats?: Array<{
      id: string;
      data: Record<string, any>;
      messages?: Array<{ id: string; data: Record<string, any> }>;
    }>;
  };
}

/**
 * 1. Barcha Firestore kolleksiyalarini JSON formatida to'liq nusxalash (Export)
 */
export const exportFullDatabaseBackup = async (
  onProgress?: (statusText: string, percent: number) => void
): Promise<FullDatabaseBackup> => {
  const backup: FullDatabaseBackup = {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    collections: {
      stores: [],
      categories: [],
      products: [],
      banners: [],
      courierUsers: [],
      sub_admins: [],
      users: [],
      orders: [],
      settings: [],
      chats: [],
    },
  };

  const steps = [
    { name: 'stores', label: "Do'konlar" },
    { name: 'categories', label: 'Kategoriyalar' },
    { name: 'products', label: 'Mahsulotlar' },
    { name: 'banners', label: 'Bannerlar va Aksiyalar' },
    { name: 'courierUsers', label: 'Kuryerlar' },
    { name: 'sub_admins', label: 'Yordamchi Adminlar' },
    { name: 'users', label: 'Mijozlar' },
    { name: 'orders', label: 'Buyurtmalar' },
    { name: 'settings', label: 'Sozlamalar' },
    { name: 'chats', label: 'Chatlar va Xabarlar' },
  ];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const pct = Math.round(((i + 1) / steps.length) * 100);
    onProgress?.(`${step.label} o'qilmoqda...`, pct);

    try {
      if (step.name === 'chats') {
        const chatsSnap = await getDocs(collection(db, 'chats'));
        for (const chatDoc of chatsSnap.docs) {
          const chatData = chatDoc.data();
          const msgsSnap = await getDocs(collection(db, `chats/${chatDoc.id}/messages`));
          const messages = msgsSnap.docs.map((m) => ({ id: m.id, data: m.data() }));

          backup.collections.chats!.push({
            id: chatDoc.id,
            data: chatData,
            messages,
          });
        }
      } else {
        const snap = await getDocs(collection(db, step.name));
        const list = snap.docs.map((d) => ({
          id: d.id,
          data: d.data(),
        }));
        (backup.collections as any)[step.name] = list;
      }
    } catch (err) {
      console.warn(`"${step.name}" kolleksiyasini eksport qilishda xato:`, err);
    }
  }

  return backup;
};

/**
 * Zaxira faylini brauzerdan .json fayl sifatida yuklab berish
 */
export const downloadBackupAsJsonFile = (backupData: FullDatabaseBackup, fileNamePrefix = 'online_market_backup') => {
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `${fileNamePrefix}_${dateStr}.json`;
  const jsonStr = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

/**
 * 2. Zaxira JSON faylini yangi ulangan Firestore bazasiga to'liq tiklash (Import / Migration)
 */
export const importFullDatabaseBackup = async (
  backup: FullDatabaseBackup,
  onProgress?: (statusText: string, percent: number) => void
): Promise<{ success: boolean; stats: Record<string, number>; errors: string[] }> => {
  const stats: Record<string, number> = {
    stores: 0,
    categories: 0,
    products: 0,
    banners: 0,
    courierUsers: 0,
    sub_admins: 0,
    users: 0,
    orders: 0,
    settings: 0,
    chats: 0,
    messages: 0,
  };
  const errors: string[] = [];

  const cols = backup.collections || {};
  const collectionKeys = Object.keys(cols) as (keyof typeof cols)[];
  let totalItems = 0;
  collectionKeys.forEach((key) => {
    totalItems += cols[key]?.length || 0;
  });

  let processedCount = 0;

  for (const colName of collectionKeys) {
    const items = cols[colName];
    if (!items || !Array.isArray(items)) continue;

    for (const item of items) {
      processedCount++;
      const pct = Math.min(99, Math.round((processedCount / Math.max(1, totalItems)) * 100));
      onProgress?.(`${colName} tiklanmoqda (${processedCount}/${totalItems})...`, pct);

      try {
        if (!item.id) continue;

        if (colName === 'chats') {
          const chatItem = item as { id: string; data: Record<string, any>; messages?: Array<{ id: string; data: any }> };
          await setDoc(doc(db, 'chats', chatItem.id), chatItem.data || {}, { merge: true });
          stats.chats++;

          if (chatItem.messages && Array.isArray(chatItem.messages)) {
            for (const msg of chatItem.messages) {
              if (msg.id) {
                await setDoc(doc(db, `chats/${chatItem.id}/messages`, msg.id), msg.data || {}, { merge: true });
                stats.messages++;
              }
            }
          }
        } else {
          await setDoc(doc(db, colName, item.id), item.data || {}, { merge: true });
          stats[colName] = (stats[colName] || 0) + 1;
        }
      } catch (err: any) {
        console.error(`Xato: ${colName}/${item.id} tiklanmadi:`, err);
        errors.push(`${colName}/${item.id}: ${err?.message || 'Xato'}`);
      }
    }
  }

  // Ensure default admin settings exist if not imported
  try {
    const adminSnap = await getDoc(doc(db, 'settings', 'admin_credentials'));
    if (!adminSnap.exists()) {
      await setDoc(doc(db, 'settings', 'admin_credentials'), {
        username: 'admin3',
        password: 'admin3',
        phone: '+998 90 123 45 67',
        name: 'Bosh Administrator',
        email: 'azizbekf19@gmail.com',
        deletePin: 'admin3',
        deliveryFee: 15000,
        allowCash: true,
        allowCard: true,
        updatedAt: serverTimestamp(),
      });
      stats.settings++;
    }
  } catch (err) {
    console.warn("Admin settings auto-init xatolik:", err);
  }

  onProgress?.("Barcha ma'lumotlar muvaffaqiyatli tiklandi! ✅", 100);

  return {
    success: errors.length === 0,
    stats,
    errors,
  };
};

/**
 * 3. Bo'sh yangi bazani avtomatik dastlabki ma'lumotlar bilan ishga tushirish (A holati)
 */
export const initializeEmptyDatabase = async (): Promise<void> => {
  try {
    // 1. Admin sozlamalarini yaratish
    const adminSnap = await getDoc(doc(db, 'settings', 'admin_credentials'));
    if (!adminSnap.exists()) {
      await setDoc(doc(db, 'settings', 'admin_credentials'), {
        username: 'admin3',
        password: 'admin3',
        phone: '+998 90 123 45 67',
        name: 'Bosh Administrator',
        email: 'azizbekf19@gmail.com',
        deletePin: 'admin3',
        deliveryFee: 15000,
        allowCash: true,
        allowCard: true,
        updatedAt: serverTimestamp(),
      });
    }

    // 2. Dastlabki bannerlar va aksiyalarni kiritish
    const bannerSnap = await getDocs(collection(db, 'banners'));
    if (bannerSnap.empty) {
      for (const b of defaultBannersData) {
        await setDoc(doc(collection(db, 'banners')), {
          ...b,
          viewsCount: 0,
          showViewsCounter: true,
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    console.warn("Baza initsializatsiyasida ogohlantirish:", err);
  }
};
