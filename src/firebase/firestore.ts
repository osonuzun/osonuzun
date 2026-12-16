import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
  onSnapshot,
  where,
  setDoc,
  getDoc,
  getDocFromServer,
  increment,
  writeBatch,
  limit,
  startAfter,
  deleteField,
  FieldValue,
  QueryDocumentSnapshot,
  DocumentData
} from 'firebase/firestore';
import { db, auth } from './config';
import { ensureAuth, onAuthChange } from './auth';
import { Product, CourierUser, Order, Store, CartItem, Message, Chat, Category, AdminSettings, SubAdmin, UserProfile, BannerItem, ServiceBoundaryConfig, LatLngPoint, StoreSettlement, CourierSettlement } from '../types';
import { generateCustomOrderId } from '../utils/orderUtils';
import {
  formatUzPhone,
  formatHoursString,
  is24HoursValue,
  OU_EMAIL_DOMAIN,
  LEGACY_EMAIL_DOMAIN,
  normalizeUzPhone12,
  buildCustomerEmail,
  buildRoleAccountEmail,
  buildCustomerAuthCandidateEmails,
  sanitizeEmailLocalPart,
} from '../utils/validators';
import { UZBEKISTAN_CITY_PRESETS } from '../utils/geoUtils';
import { sendTelegramNewOrderAlert, deleteTelegramOrderAlert } from '../services/telegramBot';
import { deleteAccountFromAuthServer } from '../services/accountAdminApi';

const migrated247StoreIds = new Set<string>();
const pending247StoreIds = new Set<string>();
let authFlushListenerAttached = false;

const scheduleNormalizeStore247Hours = (storeId: string, rawHours?: string) => {
  if (!rawHours || !is24HoursValue(rawHours) || rawHours.trim() === '24/7') return;
  if (migrated247StoreIds.has(storeId)) return;

  const persistNormalized = () => {
    if (migrated247StoreIds.has(storeId)) return;
    migrated247StoreIds.add(storeId);
    pending247StoreIds.delete(storeId);
    setDoc(doc(db, 'stores', storeId), { hours: '24/7', updatedAt: serverTimestamp() }, { merge: true }).catch(() => {
      migrated247StoreIds.delete(storeId);
    });
  };

  if (auth.currentUser) {
    persistNormalized();
    return;
  }

  pending247StoreIds.add(storeId);
  if (!authFlushListenerAttached) {
    authFlushListenerAttached = true;
    onAuthChange((user) => {
      if (!user || pending247StoreIds.size === 0) return;
      Array.from(pending247StoreIds).forEach((id) => {
        if (!migrated247StoreIds.has(id)) {
          migrated247StoreIds.add(id);
          pending247StoreIds.delete(id);
          setDoc(doc(db, 'stores', id), { hours: '24/7', updatedAt: serverTimestamp() }, { merge: true }).catch(() => {
            migrated247StoreIds.delete(id);
          });
        }
      });
    });
  }
};

export type { UserProfile };

// Helper to sanitize objects for Firestore updates/merges (removes undefined or maps to deleteField)
export const cleanForUpdate = (data: Record<string, any>): Record<string, any> => {
  const result: Record<string, any> = {};
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      const val = data[key];
      if (val === undefined) {
        result[key] = deleteField();
      } else {
        result[key] = val;
      }
    }
  }
  return result;
};

// Helper to sanitize objects for Firestore inserts (removes undefined fields)
export const cleanForInsert = (data: Record<string, any>): Record<string, any> => {
  const result: Record<string, any> = {};
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      const val = data[key];
      if (val !== undefined) {
        result[key] = val;
      }
    }
  }
  return result;
};

// Deep sanitize objects and arrays for Firestore (removes undefined fields at all nesting levels)
export const cleanDeep = (obj: any): any => {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== 'object') return obj;
  if (obj instanceof Date || obj instanceof Timestamp || obj instanceof FieldValue) return obj;
  // Fallback check for Firestore FieldValue objects across bundled/minified builds
  if (typeof obj._methodName === 'string') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => cleanDeep(item));
  }
  const res: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== undefined) {
      res[key] = cleanDeep(val);
    }
  }
  return res;
};

// Helper to safely parse dates / firestore timestamps / ISO strings / numbers / objects
export const toSafeDate = (val: any): Date | undefined => {
  if (!val) return undefined;
  if (typeof val?.toDate === 'function') {
    try {
      const res = val.toDate();
      if (res instanceof Date && !isNaN(res.getTime())) return res;
    } catch {
      // ignore
    }
  }
  if (val instanceof Date) return isNaN(val.getTime()) ? undefined : val;
  if (typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? undefined : d;
  }
  if (typeof val === 'string') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? undefined : d;
  }
  if (typeof val === 'object' && ('seconds' in val || '_seconds' in val)) {
    const sec = Number(val.seconds ?? val._seconds);
    const nanosec = Number(val.nanoseconds ?? val._nanoseconds ?? 0);
    const d = new Date(sec * 1000 + nanosec / 1000000);
    return isNaN(d.getTime()) ? undefined : d;
  }
  return undefined;
};

const parseCustomOrderIdDate = (orderId?: string): Date | undefined => {
  if (!orderId) return undefined;
  const m = /^(\d{2})(\d{2})(\d{2})-\d{4}(\d{2})(\d{2})(\d{2})$/.exec(String(orderId).trim());
  if (!m) return undefined;
  const d = new Date(2000 + Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  return isNaN(d.getTime()) ? undefined : d;
};

export const resolveOrderCreatedAt = (data: any, orderId?: string): Date | undefined => {
  return (
    toSafeDate(data?.createdAt) ||
    toSafeDate(data?.pricingSnapshotDate) ||
    parseCustomOrderIdDate(orderId || data?.id) ||
    toSafeDate(data?.acceptedAt) ||
    toSafeDate(data?.deliveredAt)
  );
};

// Helper to keep local storage user profiles list in sync
const getLocalCustomerProfiles = (): UserProfile[] => {
  try {
    return JSON.parse(localStorage.getItem('customerProfiles') || '[]');
  } catch {
    return [];
  }
};

const setLocalCustomerProfiles = (profiles: UserProfile[]) => {
  try {
    localStorage.setItem('customerProfiles', JSON.stringify(profiles));
    // also sync registered phones
    const phones = profiles.map(p => p.cleanPhone).filter(Boolean);
    localStorage.setItem('registeredPhones', JSON.stringify(phones));
  } catch (err) {
    console.error("Local storage sync error:", err);
  }
};

// ============ INITIAL ADMIN USERS & ROLES ============
export const INITIAL_ADMIN_EMAILS = [
  'osonuzun@gmail.com',
  'osonuzun@ou.uz',
];

export const INITIAL_ADMIN_USERNAMES = [
  'min1',
  'osonuzun@gmail.com',
  'osonuzun@ou.uz',
];

export const isInitialAdmin = (emailOrUsername?: string | null): boolean => {
  if (!emailOrUsername) return false;
  const normalized = emailOrUsername.trim().toLowerCase();
  return INITIAL_ADMIN_USERNAMES.includes(normalized) || INITIAL_ADMIN_EMAILS.includes(normalized);
};

export const isCustomerUserDoc = (data: Record<string, any> | null | undefined): boolean => {
  if (!data) return false;
  const email = String(data.email || '').trim().toLowerCase();
  const role = String(data.role || '').trim().toLowerCase();

  // Exclude admin, sub-admin, courier, and store records — phone uniqueness applies strictly among customers only
  if (role && role !== 'user') return false;
  if (
    isInitialAdmin(email) ||
    email === 'admin@admin.com' ||
    email.startsWith('subadmin_') ||
    email.startsWith('courier_') ||
    email.startsWith('store_')
  ) {
    return false;
  }

  // Must have customer identifying fields
  if (!data.firstName && !data.lastName && !data.phone && !data.cleanPhone) {
    return false;
  }

  return true;
};

// Ensure admin user document exists in Firestore `users` collection with role: "admin"
export const ensureAdminUserDoc = async (uid: string, email: string, displayName?: string): Promise<void> => {
  try {
    const userDocRef = doc(db, 'users', uid);
    const docSnap = await getDoc(userDocRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data.role !== 'admin') {
        await updateDoc(userDocRef, { role: 'admin', updatedAt: serverTimestamp() });
      }
    } else {
      await setDoc(userDocRef, {
        uid,
        email: email.toLowerCase(),
        firstName: displayName || 'Admin',
        lastName: '',
        role: 'admin',
        isBlocked: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.error("Error ensuring admin user document in Firestore:", err);
  }
};

// Check if user has role == 'admin' in Firestore users collection
export const checkIsAdmin = async (uid: string, email?: string | null): Promise<boolean> => {
  if (email && isInitialAdmin(email)) {
    await ensureAdminUserDoc(uid, email);
    return true;
  }

  try {
    const userDocRef = doc(db, 'users', uid);
    const docSnap = await getDoc(userDocRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data.role === 'admin') return true;
      if (data.email && isInitialAdmin(data.email)) {
        await updateDoc(userDocRef, { role: 'admin' });
        return true;
      }
    }
  } catch (err) {
    console.error("Error checking admin role in Firestore:", err);
  }

  return false;
};

// Helper to check if a user profile/phone was deleted by Admin
export const isUserDeleted = async (_uidOrPhoneOrEmail: string): Promise<boolean> => {
  return false;
};

// Sync/Ensure user document on login or registration
export const ensureUserDocOnAuth = async (
  user: { uid: string; email: string | null; displayName?: string | null },
  extraData?: Partial<UserProfile>
): Promise<UserProfile> => {
  const cleanPhone = normalizeUzPhone12(extraData?.cleanPhone || extraData?.phone || '');
  const rawEmail = (extraData?.email || user.email || '').trim().toLowerCase();
  const isAdmin = isInitialAdmin(rawEmail) || extraData?.role === 'admin';
  const email = isAdmin
    ? (rawEmail || 'osonuzun@gmail.com')
    : (rawEmail.endsWith(`@${OU_EMAIL_DOMAIN}`)
      ? rawEmail
      : (cleanPhone ? buildCustomerEmail(cleanPhone) : `${sanitizeEmailLocalPart(user.uid)}@${OU_EMAIL_DOMAIN}`));
  const role = isAdmin ? 'admin' : (extraData?.role || 'user');

  try {
    const userDocRef = doc(db, 'users', user.uid);
    const docSnap = await getDoc(userDocRef);

    if (docSnap.exists()) {
      const existingData = docSnap.data();
      const updatedRole = isAdmin ? 'admin' : (existingData.role || role);
      if (existingData.role !== updatedRole) {
        await updateDoc(userDocRef, { role: updatedRole, updatedAt: serverTimestamp() });
      }
      return {
        uid: user.uid,
        firstName: existingData.firstName || user.displayName || 'Mijoz',
        lastName: existingData.lastName || '',
        phone: existingData.phone || '',
        cleanPhone: existingData.cleanPhone || '',
        email: existingData.email || email,
        role: updatedRole,
      } as UserProfile;
    } else {
      const newDoc: Partial<UserProfile> = {
        uid: user.uid,
        email: email.toLowerCase(),
        firstName: extraData?.firstName || user.displayName || (isAdmin ? 'Admin' : 'Mijoz'),
        lastName: extraData?.lastName || '',
        phone: extraData?.phone || '',
        cleanPhone: extraData?.cleanPhone || '',
        role,
        isBlocked: false,
        forgotPasswordRequested: false,
        ...extraData,
      };

      await setDoc(userDocRef, {
        ...newDoc,
        createdAt: serverTimestamp(),
      });

      return newDoc as UserProfile;
    }
  } catch (err) {
    console.error("Error syncing user document on auth:", err);
    return {
      uid: user.uid,
      email,
      firstName: user.displayName || 'Foydalanuvchi',
      lastName: '',
      phone: '',
      cleanPhone: '',
      role,
    } as UserProfile;
  }
};

// ============ USER PROFILES ============
export const saveUserProfile = async (profile: UserProfile) => {
  try {
    const isAdmin = isInitialAdmin(profile.email) || profile.role === 'admin';
    const std12 = normalizeUzPhone12(profile.cleanPhone || profile.phone || '');
    const rawEmail = (profile.email || '').trim().toLowerCase();
    const uniformEmail = isAdmin
      ? (rawEmail || 'osonuzun@gmail.com')
      : (rawEmail.endsWith(`@${OU_EMAIL_DOMAIN}`)
        ? rawEmail
        : (std12 ? buildCustomerEmail(std12) : `${sanitizeEmailLocalPart(profile.uid)}@${OU_EMAIL_DOMAIN}`));

    const fullProfile: UserProfile = {
      isBlocked: false,
      forgotPasswordRequested: false,
      role: isAdmin ? 'admin' : (profile.role || 'user'),
      ...profile,
      cleanPhone: std12 || profile.cleanPhone,
      email: uniformEmail,
      createdAt: new Date().toISOString()
    };

    // Save to Firestore
    await setDoc(doc(db, 'users', profile.uid), {
      ...fullProfile,
      createdAt: serverTimestamp()
    });

    // Save to local storage
    const current = getLocalCustomerProfiles();
    const existingIdx = current.findIndex(p => p.uid === profile.uid || p.cleanPhone === profile.cleanPhone);
    if (existingIdx >= 0) {
      current[existingIdx] = fullProfile;
    } else {
      current.push(fullProfile);
    }
    setLocalCustomerProfiles(current);
  } catch (err) {
    console.error("Error saving user profile:", err);
    // fallback to local storage
    const current = getLocalCustomerProfiles();
    const existingIdx = current.findIndex(p => p.uid === profile.uid || p.cleanPhone === profile.cleanPhone);
    if (existingIdx >= 0) {
      current[existingIdx] = { ...profile, isBlocked: false, forgotPasswordRequested: false };
    } else {
      current.push({ ...profile, isBlocked: false, forgotPasswordRequested: false });
    }
    setLocalCustomerProfiles(current);
  }
};

export const isPhoneRegistered = async (phone: string, excludeUid?: string): Promise<boolean> => {
  const cleanPhone = phone.replace(/\D/g, '');
  if (!cleanPhone || cleanPhone.length < 9) return false;

  const standard9 = cleanPhone.length >= 9 ? cleanPhone.slice(-9) : cleanPhone;
  const standard12 = cleanPhone.length === 9 ? `998${cleanPhone}` : cleanPhone;

  // 1. Check in all user profiles from DB & localStorage
  try {
    const allUsers = await getUserProfiles();
    const isTaken = allUsers.some(u => {
      if (excludeUid && u.uid === excludeUid) return false;
      const uClean = (u.cleanPhone || u.phone || '').replace(/\D/g, '');
      if (!uClean) return false;
      return (
        uClean === cleanPhone ||
        uClean === standard12 ||
        (uClean.length >= 9 && uClean.slice(-9) === standard9)
      );
    });
    if (isTaken) return true;
  } catch (err) {
    console.error("Error checking phone in user profiles:", err);
  }

  // 2. Direct Firestore query fallback (strictly customers only — ignores admin, sub-admin, courier, and store records)
  try {
    const isMatchingCustomerDoc = (d: QueryDocumentSnapshot<DocumentData>) => {
      if (excludeUid && d.id === excludeUid) return false;
      return isCustomerUserDoc(d.data());
    };

    const q1 = query(collection(db, 'users'), where('cleanPhone', '==', cleanPhone));
    const snap1 = await getDocs(q1);
    if (snap1.docs.some(isMatchingCustomerDoc)) return true;

    if (standard12 !== cleanPhone) {
      const q2 = query(collection(db, 'users'), where('cleanPhone', '==', standard12));
      const snap2 = await getDocs(q2);
      if (snap2.docs.some(isMatchingCustomerDoc)) return true;
    }
  } catch (err) {
    console.error("Error direct querying phone registration:", err);
  }

  return false;
};

export interface UserSyncReport {
  totalUsers: number;
  fixedCount: number;
  deletedGhostsCount: number;
  syncedToFirestoreCount: number;
  details: string[];
}

export const syncAndCleanupUserProfiles = async (): Promise<UserSyncReport> => {
  const report: UserSyncReport = {
    totalUsers: 0,
    fixedCount: 0,
    deletedGhostsCount: 0,
    syncedToFirestoreCount: 0,
    details: []
  };

  try {
    const q = query(collection(db, 'users'));
    const snapshot = await getDocs(q);
    const validFirestoreUsers: UserProfile[] = [];

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const docId = docSnap.id;

      // 1. Detect orphaned / ghost record with no real identifying data
      const hasName = !!(data.firstName || data.lastName);
      const hasPhone = !!(data.phone || data.cleanPhone);
      const hasEmail = !!(data.email);

      if (!hasName && !hasPhone && !hasEmail) {
        report.deletedGhostsCount++;
        report.details.push(`O'chirilgan bo'sh/arvoh hujjat: ${docId}`);
        await deleteDoc(doc(db, 'users', docId)).catch(e => console.warn("Ghost delete error:", e));
        continue;
      }

      // Check if admin
      const email = (data.email || '').trim().toLowerCase();
      const userRole = data.role || (isInitialAdmin(email) ? 'admin' : 'user');
      if (userRole === 'admin' || isInitialAdmin(email) || email === 'admin@admin.com') {
        continue;
      }

      const normalizedProfile = normalizeUserProfileDoc(docId, data);
      if (!normalizedProfile) continue;

      // Check if doc was out of sync
      const needsUpdate = (
        data.cleanPhone !== normalizedProfile.cleanPhone ||
        data.email !== normalizedProfile.email ||
        data.phone !== normalizedProfile.phone ||
        !data.password
      );

      if (needsUpdate) {
        report.fixedCount++;
        report.details.push(`To'g'rilangan mijoz: ${normalizedProfile.firstName} (${normalizedProfile.phone})`);
        await setDoc(doc(db, 'users', docId), cleanForInsert(normalizedProfile), { merge: true }).catch(e => console.warn("Doc update err:", e));
      }

      validFirestoreUsers.push(normalizedProfile);
    }

    // 3. Check localStorage for any valid local user not in Firestore
    const localUsers = getLocalCustomerProfiles();
    for (const localU of localUsers) {
      const localClean = (localU.cleanPhone || localU.phone || '').replace(/\D/g, '');
      if (localClean && localU.firstName) {
        const existsInFirestore = validFirestoreUsers.some(
          fu => fu.uid === localU.uid || fu.cleanPhone === localClean || (fu.cleanPhone.length >= 9 && localClean.length >= 9 && fu.cleanPhone.slice(-9) === localClean.slice(-9))
        );

        if (!existsInFirestore) {
          const newUid = localU.uid || `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const standard12 = localClean.length === 9 ? '998' + localClean : localClean;
          const formatted = formatUzPhone(localU.phone || standard12);
          const localEmail = (localU.email || '').trim().toLowerCase();
          const email = localEmail.endsWith(`@${OU_EMAIL_DOMAIN}`)
            ? localEmail
            : buildCustomerEmail(standard12);
          
          const newProfile: UserProfile = {
            uid: newUid,
            firstName: localU.firstName,
            lastName: localU.lastName || '',
            phone: formatted,
            cleanPhone: standard12,
            email: email,
            password: localU.password || '112233',
            isBlocked: !!localU.isBlocked,
            forgotPasswordRequested: !!localU.forgotPasswordRequested,
            role: localU.role || 'user',
            createdAt: new Date().toISOString(),
          };

          await setDoc(doc(db, 'users', newUid), cleanForInsert(newProfile), { merge: true }).catch(e => console.warn("Local sync err:", e));
          validFirestoreUsers.push(newProfile);
          report.syncedToFirestoreCount++;
          report.details.push(`Tizimga yangi kiritilgan mijoz: ${newProfile.firstName} (${newProfile.phone})`);
        }
      }
    }

    // 4. Overwrite localStorage with clean consolidated list
    setLocalCustomerProfiles(validFirestoreUsers);
    const validPhones = validFirestoreUsers.map(u => u.cleanPhone).filter(Boolean);
    localStorage.setItem('registeredPhones', JSON.stringify(validPhones));

    report.totalUsers = validFirestoreUsers.length;
    return report;
  } catch (err) {
    console.error("Error during syncAndCleanupUserProfiles:", err);
    return report;
  }
};

export const normalizeUserProfileDoc = (docId: string, data: any): UserProfile | null => {
  if (!isCustomerUserDoc(data)) return null;
  const rawClean = (data.cleanPhone || data.phone || '').replace(/\D/g, '');
  const standard12 = rawClean.length === 9 ? '998' + rawClean : rawClean;
  const formatted = formatUzPhone(data.phone || standard12);
  let email = (data.email || '').trim().toLowerCase();
  const isCustomOuEmail = email.endsWith(`@${OU_EMAIL_DOMAIN}`);
  if (!isCustomOuEmail && !email.includes('@admin.com') && !email.includes('@gmail.com') && standard12.length === 12) {
    email = buildCustomerEmail(standard12);
  }

  return {
    uid: docId,
    firstName: data.firstName || 'Mijoz',
    lastName: data.lastName || '',
    phone: formatted,
    cleanPhone: standard12 || rawClean,
    email: email,
    password: data.password || '',
    isBlocked: !!data.isBlocked,
    forgotPasswordRequested: !!data.forgotPasswordRequested,
    forgotPasswordDate: toSafeDate(data.forgotPasswordDate) || data.forgotPasswordDate || null,
    oldFirstName: data.oldFirstName || '',
    oldLastName: data.oldLastName || '',
    oldPhone: data.oldPhone || '',
    oldPassword: data.oldPassword || '',
    hasPendingEdits: !!data.hasPendingEdits,
    updatedAt: toSafeDate(data.updatedAt) || data.updatedAt || null,
    createdAt: toSafeDate(data.createdAt) || data.createdAt || null,
    role: 'user',
  };
};

export const subscribeUserProfiles = (callback: (users: UserProfile[]) => void) => {
  const q = query(collection(db, 'users'));
  return onSnapshot(q, (snapshot) => {
    const firestoreUsers: UserProfile[] = [];
    snapshot.forEach(docSnap => {
      const parsed = normalizeUserProfileDoc(docSnap.id, docSnap.data());
      if (parsed) {
        firestoreUsers.push(parsed);
      }
    });
    setLocalCustomerProfiles(firestoreUsers);
    callback(firestoreUsers);
  }, (err) => {
    console.error("Error subscribing to user profiles:", err);
    callback(getLocalCustomerProfiles());
  });
};

export const getUserProfiles = async (): Promise<UserProfile[]> => {
  const firestoreUsers: UserProfile[] = [];
  try {
    const q = query(collection(db, 'users'));
    const snapshot = await getDocs(q);
    snapshot.forEach(docSnap => {
      const parsed = normalizeUserProfileDoc(docSnap.id, docSnap.data());
      if (parsed) {
        firestoreUsers.push(parsed);
      }
    });
    setLocalCustomerProfiles(firestoreUsers);
    return firestoreUsers;
  } catch (err) {
    console.error("Error fetching user profiles from Firestore:", err);
    return getLocalCustomerProfiles();
  }
};

export const deleteUserProfile = async (
  uid: string,
  cleanPhone: string,
  email?: string,
  password?: string
): Promise<void> => {
  const std12 = normalizeUzPhone12(cleanPhone || '');
  const last9 = std12.length >= 9 ? std12.slice(-9) : '';
  const candidateEmails = new Set<string>(buildCustomerAuthCandidateEmails(std12, email));
  const candidatePasswords = new Set<string>();
  if (password && password.trim().length >= 6) {
    candidatePasswords.add(password.trim());
  }

  const docIdsToDelete = new Set<string>();
  if (uid) docIdsToDelete.add(uid);

  // 1. Read primary profile doc & any duplicate non-admin docs sharing this phone before deleting
  try {
    if (uid) {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        const d = snap.data();
        for (const em of buildCustomerAuthCandidateEmails(d.cleanPhone || d.phone || std12, d.email)) {
          candidateEmails.add(em);
        }
        if (typeof d.password === 'string' && d.password.trim().length >= 6) {
          candidatePasswords.add(d.password.trim());
        }
        if (typeof d.oldPassword === 'string' && d.oldPassword.trim().length >= 6) {
          candidatePasswords.add(d.oldPassword.trim());
        }
      }
    }

    if (std12) {
      const allUsersSnap = await getDocs(collection(db, 'users'));
      allUsersSnap.forEach((docSnap) => {
        const d = docSnap.data();
        const docEmail = String(d?.email || '').trim().toLowerCase();
        if (d?.role === 'admin' || isInitialAdmin(docEmail) || docEmail === 'admin@admin.com') {
          return;
        }
        const docClean = normalizeUzPhone12(d?.cleanPhone || d?.phone || '');
        const isPhoneMatch =
          docClean === std12 ||
          (last9.length === 9 && docClean.length >= 9 && docClean.slice(-9) === last9);
        if (isPhoneMatch) {
          docIdsToDelete.add(docSnap.id);
          for (const em of buildCustomerAuthCandidateEmails(docClean, d?.email)) {
            candidateEmails.add(em);
          }
          if (typeof d?.password === 'string' && d.password.trim().length >= 6) {
            candidatePasswords.add(d.password.trim());
          }
          if (typeof d?.oldPassword === 'string' && d.oldPassword.trim().length >= 6) {
            candidatePasswords.add(d.oldPassword.trim());
          }
        }
      });
    }
  } catch (err) {
    console.warn("Pre-delete customer lookup warning:", err);
  }

  // 2. Permanently delete Firebase Auth account(s) via authenticated server endpoint
  await deleteAccountFromAuthServer({
    uid,
    emails: Array.from(candidateEmails),
    passwords: Array.from(candidatePasswords),
  });

  // 3. Delete Firestore user profile doc(s) — propagate permission errors rather than silently hiding them
  for (const targetUid of docIdsToDelete) {
    await deleteDoc(doc(db, 'users', targetUid));
  }

  // 4. Delete customer support chats, messages, and saved cart docs so no orphan traces remain
  try {
    const chatIds = new Set<string>(Array.from(docIdsToDelete));
    for (const targetUid of docIdsToDelete) {
      const userChatsSnap = await getDocs(query(collection(db, 'chats'), where('userId', '==', targetUid)));
      userChatsSnap.forEach((c) => chatIds.add(c.id));
    }
    for (const chatId of chatIds) {
      const msgsSnap = await getDocs(collection(db, `chats/${chatId}/messages`));
      await Promise.all(msgsSnap.docs.map((m) => deleteDoc(m.ref).catch(() => {})));
      await deleteDoc(doc(db, 'chats', chatId)).catch(() => {});
    }
    for (const targetUid of docIdsToDelete) {
      await deleteDoc(doc(db, 'carts', targetUid)).catch(() => {});
    }
  } catch (cleanupErr) {
    console.warn("Related customer data cleanup warning:", cleanupErr);
  }

  // 5. Delete from local storage & release phone number
  const localUsers = getLocalCustomerProfiles().filter((u) => {
    if (docIdsToDelete.has(u.uid)) return false;
    const uClean = normalizeUzPhone12(u.cleanPhone || u.phone || '');
    if (std12 && uClean === std12) return false;
    if (last9.length === 9 && uClean.length >= 9 && uClean.slice(-9) === last9) return false;
    return true;
  });
  setLocalCustomerProfiles(localUsers);

  // Clear registered phones
  const storedPhones: string[] = JSON.parse(localStorage.getItem('registeredPhones') || '[]');
  const updatedPhones = storedPhones.filter((p) => {
    const pClean = normalizeUzPhone12(p);
    return p !== cleanPhone && pClean !== std12 && (!last9 || pClean.slice(-9) !== last9);
  });
  localStorage.setItem('registeredPhones', JSON.stringify(updatedPhones));

  // Clean stale keys
  localStorage.removeItem('deletedUserUids');
  localStorage.removeItem('deletedUserPhones');
};

export const updateUserProfile = async (uid: string, updatedData: Partial<UserProfile>): Promise<void> => {
  try {
    if (uid) {
      await updateDoc(doc(db, 'users', uid), cleanForUpdate(updatedData));
    }
  } catch (err) {
    console.error("Error updating user profile in Firestore:", err);
  }

  // Update local storage
  const localUsers = getLocalCustomerProfiles().map(u => {
    if (u.uid === uid || (updatedData.cleanPhone && u.cleanPhone === updatedData.cleanPhone)) {
      return { ...u, ...updatedData };
    }
    return u;
  });
  setLocalCustomerProfiles(localUsers);
};

export const toggleBlockUserProfile = async (uid: string, currentBlocked: boolean): Promise<boolean> => {
  const nextBlockedState = !currentBlocked;
  await updateUserProfile(uid, { isBlocked: nextBlockedState });
  return nextBlockedState;
};

export const requestPasswordResetByPhone = async (phoneInput: string): Promise<{ success: boolean; message: string }> => {
  const cleanPhone = phoneInput.replace(/\D/g, '');
  if (!cleanPhone) {
    return { success: false, message: "Telefon raqamini to'g'ri kiriting!" };
  }

  const allUsers = await getUserProfiles();
  const foundUser = allUsers.find(u => u.cleanPhone === cleanPhone || (u.phone && u.phone.replace(/\D/g, '') === cleanPhone));

  if (!foundUser) {
    return { success: false, message: "Ushbu telefon raqam bo'yicha mijoz topilmadi!" };
  }

  await updateUserProfile(foundUser.uid, {
    forgotPasswordRequested: true,
    forgotPasswordDate: new Date().toISOString()
  });

  return { success: true, message: "Parol unutilgani haqida so'rov yuborildi. Tezada siz bilan bog'lanishadi!" };
};

export const resolvePasswordReset = async (uid: string): Promise<void> => {
  await updateUserProfile(uid, { forgotPasswordRequested: false });
};

// ============ PRODUCTS ============
export const defaultProductsList: Product[] = [];

export const addProduct = async (product: Omit<Product, 'id' | 'createdAt'>) => {
  const cleanData = cleanForInsert(product as Record<string, any>);
  const docRef = await addDoc(collection(db, 'products'), {
    ...cleanData,
    createdAt: serverTimestamp()
  });
  return docRef.id;
};

// Optimized Store-Scoped Query: Fetches all products belonging to a specific store (matching either store doc ID or store kodi)
export const getProductsByStore = async (storeId: string, limitCount?: number, storeKodi?: string | number): Promise<Product[]> => {
  if (!storeId) return [];
  try {
    const storeIds: (string | number)[] = [storeId];
    if (storeKodi !== undefined && storeKodi !== null && String(storeKodi).trim() !== '') {
      const strKodi = String(storeKodi).trim();
      if (!storeIds.includes(strKodi)) storeIds.push(strKodi);
      const numKodi = Number(storeKodi);
      if (!isNaN(numKodi) && !storeIds.includes(numKodi)) storeIds.push(numKodi);
    }

    const constraints: any[] = [];
    if (storeIds.length === 1) {
      constraints.push(where('storeId', '==', storeIds[0]));
    } else {
      constraints.push(where('storeId', 'in', storeIds));
    }
    if (limitCount && limitCount > 0) {
      constraints.push(limit(limitCount));
    }
    const q = query(collection(db, 'products'), ...constraints);
    const snapshot = await getDocs(q);
    const dbProducts = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: toSafeDate(data.createdAt)
      };
    }) as Product[];

    dbProducts.sort((a, b) => {
      const tA = toSafeDate(a.createdAt)?.getTime() || 0;
      const tB = toSafeDate(b.createdAt)?.getTime() || 0;
      return tB - tA;
    });

    return dbProducts;
  } catch (err) {
    console.error("Error fetching products by store:", err);
    return [];
  }
};

// Optimized Real-time Store Products Subscription
export const subscribeProductsStore = (storeId: string, callback: (products: Product[]) => void) => {
  if (!storeId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'products'), where('storeId', '==', storeId));
  return onSnapshot(q, (snapshot) => {
    const dbProducts = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: toSafeDate(data.createdAt)
      };
    }) as Product[];

    dbProducts.sort((a, b) => {
      const tA = toSafeDate(a.createdAt)?.getTime() || 0;
      const tB = toSafeDate(b.createdAt)?.getTime() || 0;
      return tB - tA;
    });

    callback(dbProducts);
  }, (err) => {
    console.error("Error subscribing to store products:", err);
    callback([]);
  });
};

// Paginated Products Query for Admin & Large Stores
export interface PaginatedProductsResult {
  products: Product[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export const getProductsPaginated = async (params: {
  storeId?: string;
  categoryId?: string;
  pageSize?: number;
  lastDocSnapshot?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<PaginatedProductsResult> => {
  const { storeId, categoryId, pageSize = 50, lastDocSnapshot } = params;
  try {
    const constraints: any[] = [];
    if (storeId) {
      constraints.push(where('storeId', '==', storeId));
    }
    if (categoryId && categoryId !== 'all' && categoryId !== 'hammasi') {
      constraints.push(where('categoryId', '==', categoryId));
    }
    
    constraints.push(limit(pageSize + 1)); // Fetch 1 extra to check hasMore

    if (lastDocSnapshot) {
      constraints.push(startAfter(lastDocSnapshot));
    }

    const q = query(collection(db, 'products'), ...constraints);
    const snapshot = await getDocs(q);
    
    const docs = snapshot.docs;
    const hasMore = docs.length > pageSize;
    const resultDocs = hasMore ? docs.slice(0, pageSize) : docs;
    const lastDoc = resultDocs.length > 0 ? resultDocs[resultDocs.length - 1] : null;

    const products = resultDocs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      createdAt: toSafeDate(doc.data().createdAt)
    })) as Product[];

    return {
      products,
      lastDoc,
      hasMore
    };
  } catch (err) {
    console.error("Error fetching paginated products:", err);
    return {
      products: [],
      lastDoc: null,
      hasMore: false
    };
  }
};

// Batch Import Products using Firestore writeBatch (chunked in 450 items to stay safely below 500 limit)
export const batchImportProducts = async (
  storeId: string,
  items: Array<Omit<Product, 'id' | 'createdAt'> & { id?: string }>,
  onProgress?: (progress: number, total: number) => void
): Promise<{ added: number; updated: number }> => {
  if (!storeId || items.length === 0) return { added: 0, updated: 0 };

  const CHUNK_SIZE = 400;
  let addedCount = 0;
  let updatedCount = 0;

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of chunk) {
      const { id, ...dataToSave } = item;
      // Sanitize fields: strip out any undefined values so Firestore WriteBatch.set never throws!
      const cleanData = cleanForInsert(dataToSave as Record<string, any>);

      if (item.id) {
        // Update existing document
        const ref = doc(db, 'products', item.id);
        batch.set(ref, {
          ...cleanData,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
        updatedCount++;
      } else {
        // Create new document reference
        const ref = doc(collection(db, 'products'));
        batch.set(ref, {
          ...cleanData,
          storeId,
          createdAt: serverTimestamp()
        });
        addedCount++;
      }
    }

    await batch.commit();
    if (onProgress) {
      onProgress(Math.min(i + chunk.length, items.length), items.length);
    }
  }

  return { added: addedCount, updated: updatedCount };
};

export const getProducts = async (limitCount?: number): Promise<Product[]> => {
  try {
    const constraints: any[] = [];
    if (limitCount && limitCount > 0) {
      constraints.push(limit(limitCount));
    }
    const q = constraints.length > 0 ? query(collection(db, 'products'), ...constraints) : collection(db, 'products');
    const snapshot = await getDocs(q);
    const dbProducts = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: toSafeDate(data.createdAt)
      };
    }) as Product[];

    // Sort in memory by createdAt desc
    dbProducts.sort((a, b) => {
      const tA = toSafeDate(a.createdAt)?.getTime() || 0;
      const tB = toSafeDate(b.createdAt)?.getTime() || 0;
      return tB - tA;
    });

    const combined = [...dbProducts];
    defaultProductsList.forEach(dp => {
      if (!combined.some(p => p.id === dp.id || p.name.toLowerCase() === dp.name.toLowerCase())) {
        combined.push(dp);
      }
    });

    let deletedStores: string[] = [];
    try {
      deletedStores = JSON.parse(localStorage.getItem('deletedStoreIds') || '[]');
    } catch {
      deletedStores = [];
    }

    return combined.filter(p => !p.storeId || !deletedStores.includes(p.storeId));
  } catch (err) {
    console.error("Error fetching products:", err);
    return defaultProductsList;
  }
};

export const deleteProduct = async (productId: string) => {
  await deleteDoc(doc(db, 'products', productId));
};

export const deleteAllProductsByStore = async (storeId: string, storeKodi?: string): Promise<number> => {
  await ensureAuth();
  if (!storeId) return 0;

  try {
    const snap = await getDocs(collection(db, 'products'));
    const docsToDelete: string[] = [];

    snap.forEach(docSnap => {
      const data = docSnap.data();
      const pStoreId = data.storeId;
      if (
        pStoreId === storeId ||
        (storeKodi && String(pStoreId) === String(storeKodi))
      ) {
        docsToDelete.push(docSnap.id);
      }
    });

    if (docsToDelete.length === 0) return 0;

    const CHUNK_SIZE = 400;
    for (let i = 0; i < docsToDelete.length; i += CHUNK_SIZE) {
      const chunk = docsToDelete.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const docId of chunk) {
        batch.delete(doc(db, 'products', docId));
      }
      await batch.commit();
    }

    return docsToDelete.length;
  } catch (err) {
    console.error("Error deleting all products by store:", err);
    throw err;
  }
};

export const updateProduct = async (productId: string, data: Partial<Product>) => {
  try {
    await ensureAuth();
    const docRef = doc(db, 'products', productId);
    const cleanData: Record<string, any> = {};
    Object.entries(data).forEach(([key, val]) => {
      if (val !== undefined) {
        cleanData[key] = val;
      }
    });
    await setDoc(docRef, cleanData, { merge: true });
  } catch (err) {
    console.error("Error updating product in Firestore:", err);
    throw err;
  }
};

export const subscribePendingPriceProducts = (callback: (products: Product[]) => void) => {
  try {
    const q = query(collection(db, 'products'), where('pendingEdit', '!=', null));
    return onSnapshot(q, (snapshot) => {
      const prods: Product[] = [];
      snapshot.forEach(docSnap => {
        const d = docSnap.data() as Product;
        if (d.pendingEdit && d.pendingEdit.price !== undefined) {
          prods.push({ id: docSnap.id, ...d });
        }
      });
      callback(prods);
    }, (err) => {
      console.warn("subscribePendingPriceProducts error:", err);
    });
  } catch (err) {
    console.warn("Could not start subscribePendingPriceProducts:", err);
    return () => {};
  }
};

// ============ COURIER USERS ============
export const addCourierUser = async (user: Omit<CourierUser, 'id' | 'createdAt'>) => {
  const email = user.email && user.email.endsWith(`@${OU_EMAIL_DOMAIN}`)
    ? user.email.trim().toLowerCase()
    : buildRoleAccountEmail('courier', user.username || user.phone || 'courier');
  const cleanData = cleanForInsert({
    ...user,
    email,
  } as Record<string, any>);
  const docRef = await addDoc(collection(db, 'courierUsers'), {
    ...cleanData,
    createdAt: serverTimestamp()
  });
  return docRef.id;
};

export const getCourierUsers = async (): Promise<CourierUser[]> => {
  const q = query(collection(db, 'courierUsers'), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
    createdAt: toSafeDate(doc.data().createdAt)
  })) as CourierUser[];
};

export const deleteCourierUser = async (userId: string) => {
  let courierData: Record<string, any> | null = null;
  try {
    const snap = await getDoc(doc(db, 'courierUsers', userId));
    if (snap.exists()) {
      courierData = snap.data();
    }
  } catch {
    // ignore read fallback
  }

  if (courierData) {
    const uname = sanitizeEmailLocalPart(courierData.username || '');
    const candidateEmails = Array.from(
      new Set(
        [
          courierData.email,
          uname ? buildRoleAccountEmail('courier', uname) : null,
          uname ? `${uname}@${OU_EMAIL_DOMAIN}` : null,
          uname ? `${uname}@${LEGACY_EMAIL_DOMAIN}` : null,
        ].filter((v): v is string => Boolean(v && v.includes('@')))
      )
    );
    const candidatePasswords = [courierData.password].filter(
      (p): p is string => typeof p === 'string' && p.trim().length >= 6
    );
    await deleteAccountFromAuthServer({
      emails: candidateEmails,
      passwords: candidatePasswords,
    });
  }

  await deleteDoc(doc(db, 'courierUsers', userId));

  try {
    const rawSession = localStorage.getItem('courierSession');
    if (rawSession) {
      const parsed = JSON.parse(rawSession);
      if (parsed?.id === userId) {
        localStorage.removeItem('courierSession');
      }
    }
  } catch {
    // ignore
  }
};

export const updateCourierUser = async (userId: string, data: Partial<CourierUser>) => {
  const payload: Partial<CourierUser> = { ...data };
  if (payload.username && (!payload.email || !payload.email.endsWith(`@${OU_EMAIL_DOMAIN}`))) {
    payload.email = buildRoleAccountEmail('courier', payload.username);
  }
  const cleanData = cleanForUpdate(payload as Record<string, any>);
  await updateDoc(doc(db, 'courierUsers', userId), cleanData);
};

export const subscribeCourierUser = (courierId: string, callback: (courier: CourierUser | null) => void) => {
  return onSnapshot(doc(db, 'courierUsers', courierId), (snapshot) => {
    if (snapshot.exists()) {
      callback({ id: snapshot.id, ...snapshot.data() } as CourierUser);
    } else {
      callback(null);
    }
  }, (err) => {
    console.error("Error subscribing to courier user:", err);
  });
};

export const checkCourierUsernameExists = async (username: string, excludeUserId?: string): Promise<boolean> => {
  const q = query(
    collection(db, 'courierUsers'),
    where('username', '==', username.trim().toLowerCase())
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return false;
  if (excludeUserId) {
    return snapshot.docs.some(doc => doc.id !== excludeUserId);
  }
  return true;
};

export const authenticateCourier = async (username: string, password: string): Promise<CourierUser | null> => {
  try {
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    const q = query(
      collection(db, 'courierUsers'),
      where('username', '==', cleanUser),
      where('password', '==', cleanPass)
    );
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const data = snapshot.docs[0].data();
      return { id: snapshot.docs[0].id, ...data } as CourierUser;
    }

    const allSnapshot = await getDocs(collection(db, 'courierUsers'));
    const match = allSnapshot.docs.find(d => {
      const data = d.data();
      return (
        data.username &&
        data.username.trim().toLowerCase() === cleanUser.toLowerCase() &&
        data.password &&
        data.password.trim() === cleanPass
      );
    });

    if (match) {
      return { id: match.id, ...match.data() } as CourierUser;
    }

    return null;
  } catch (err) {
    console.error("Error authenticating courier:", err);
    return null;
  }
};

export const loginCourier = async (username: string, password: string): Promise<CourierUser | null> => {
  const q = query(
    collection(db, 'courierUsers'),
    where('username', '==', username),
    where('password', '==', password)
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const docData = snapshot.docs[0];
  return { id: docData.id, ...docData.data() } as CourierUser;
};

// ============ CART ============
export const saveCart = async (userId: string, items: CartItem[]) => {
  await setDoc(doc(db, 'carts', userId), {
    items,
    updatedAt: serverTimestamp()
  });
};

export const getCart = async (userId: string): Promise<CartItem[]> => {
  const docRef = await getDoc(doc(db, 'carts', userId));
  if (!docRef.exists()) return [];
  return docRef.data().items || [];
};

// ============ ORDERS ============
export const validateAndRecalculateOrder = async (
  items: CartItem[]
): Promise<{ valid: boolean; validatedItems: CartItem[]; calculatedTotal: number; errorMsg?: string }> => {
  if (!items || items.length === 0) {
    return { valid: false, validatedItems: [], calculatedTotal: 0, errorMsg: "Savatingiz bo'sh!" };
  }

  try {
    const validatedItems: CartItem[] = [];
    let calculatedTotal = 0;

    for (const item of items) {
      const prodId = item.productId || item.id;
      if (!prodId) {
        validatedItems.push(item);
        calculatedTotal += (item.price || 0) * (item.quantity || 1);
        continue;
      }

      // Check real price from Firestore
      const prodDoc = await getDoc(doc(db, 'products', prodId));
      if (prodDoc.exists()) {
        const prodData = prodDoc.data();
        if (prodData.isAvailable === false) {
          return {
            valid: false,
            validatedItems: [],
            calculatedTotal: 0,
            errorMsg: `"${prodData.name || item.name}" mahsuloti hozirda sotuvda mavjud emas!`
          };
        }
        const realPrice = typeof prodData.price === 'number' ? prodData.price : Number(prodData.price) || item.price;
        const validItem: CartItem = {
          ...item,
          price: realPrice,
          name: prodData.name || item.name,
          categoryName: prodData.categoryName || item.categoryName,
          storeId: prodData.storeId || item.storeId
        };
        validatedItems.push(validItem);
        calculatedTotal += realPrice * (item.quantity || 1);
      } else {
        // Fallback to item price if custom / legacy
        validatedItems.push(item);
        calculatedTotal += (item.price || 0) * (item.quantity || 1);
      }
    }

    return { valid: true, validatedItems, calculatedTotal };
  } catch (err) {
    console.error("Order validation error:", err);
    // If network check fails, fallback gracefully to current items
    const fallbackTotal = items.reduce((sum, i) => sum + (i.price || 0) * (i.quantity || 1), 0);
    return { valid: true, validatedItems: items, calculatedTotal: fallbackTotal };
  }
};

export const createOrder = async (order: Omit<Order, 'createdAt'> & { id?: string }): Promise<string> => {
  const customId = order.id || generateCustomOrderId(order.accountPhone || order.userPhone || '');

  let resolvedStoreName = order.storeName;
  if (!resolvedStoreName || resolvedStoreName === "Do'kon" || resolvedStoreName === "Noma'lum do'kon") {
    const storeIdToLookup = order.storeId || (order.items && order.items[0]?.storeId);
    if (storeIdToLookup) {
      try {
        const storeDoc = await getDoc(doc(db, 'stores', storeIdToLookup));
        if (storeDoc.exists()) {
          const sData = storeDoc.data();
          if (sData?.name) {
            resolvedStoreName = sData.name;
          }
        }
      } catch (e) {
        console.warn('Store name lookup fallback warning:', e);
      }
    }
  }

  const finalStoreName = resolvedStoreName || order.storeName || (order.items && order.items[0]?.storeName) || "Do'kon";

  const cleanOrderPayload = cleanDeep({
    ...order,
    id: customId,
    storeName: finalStoreName,
    totalPrice: Number(order.totalPrice) || 0,
    totalAmount: Number(order.totalPrice) || Number((order as any).totalAmount) || 0,
    deliveryFee: Number(order.deliveryFee) || 0,
    items: Array.isArray(order.items) ? order.items : [],
    status: order.status || 'pending',
    paymentMethod: order.paymentMethod || 'cash',
  });

  const docRef = doc(db, 'orders', customId);
  await setDoc(docRef, {
    ...cleanOrderPayload,
    createdAt: serverTimestamp(),
  });

  // Automatically trigger privacy-safe Telegram group notification and await completion (timeout-guarded)
  try {
    const tgRes = await sendTelegramNewOrderAlert({
      orderId: customId,
      storeName: finalStoreName,
      totalAmount: order.totalPrice || 0,
      paymentMethod: order.paymentMethod || 'cash',
    });
    if (tgRes && tgRes.success && tgRes.messageId) {
      try {
        await updateDoc(docRef, {
          telegramMessageId: tgRes.messageId,
          ...(tgRes.chatId ? { telegramChatId: String(tgRes.chatId) } : {}),
          telegramDeleted: false,
        });
        // Re-check immediately in case the order was already accepted or cancelled while sending
        await checkAndDeleteTelegramOrderPost(customId);
      } catch (e) {
        console.warn('Failed to save telegramMessageId to order:', e);
      }
    } else if (tgRes && tgRes.error) {
      try {
        await updateDoc(docRef, {
          telegramError: String(tgRes.error).slice(0, 300),
        });
      } catch {
        // ignore diagnostic write failure
      }
    }
  } catch (tgErr) {
    console.warn('Telegram notification error:', tgErr);
  }

  return customId;
};

/**
 * Checks if an order is accepted by BOTH the Courier and the Store,
 * or if the order has been cancelled, purged, or delivered.
 * If so, deletes the new order post from the Telegram group.
 */
export const checkAndDeleteTelegramOrderPost = async (
  orderId: string,
  updatedFields?: Partial<Order>
): Promise<boolean> => {
  try {
    if (!orderId) return false;
    const docRef = doc(db, 'orders', orderId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return false;
    const data = snap.data() as Order;
    const merged: Order = { ...data, ...updatedFields };

    if (merged.telegramDeleted || !merged.telegramMessageId) {
      return false;
    }

    // Condition 1: Courier has accepted AND Store has accepted
    const isCourierAccepted = Boolean(merged.courierId) && (merged.status === 'accepted' || merged.status === 'picked_up' || merged.status === 'delivered');
    const isStoreAccepted = merged.preparationStatus === 'preparing' || merged.preparationStatus === 'ready';

    // Condition 2: Order is closed (cancelled, purged, or delivered)
    const isOrderClosed = merged.status === 'cancelled' || merged.status === 'purged' || merged.status === 'delivered';

    if ((isCourierAccepted && isStoreAccepted) || isOrderClosed) {
      const deleted = await deleteTelegramOrderAlert(merged.telegramChatId, merged.telegramMessageId);
      if (deleted) {
        await updateDoc(docRef, {
          telegramDeleted: true,
          telegramDeletedAt: serverTimestamp(),
        });
      }
      return deleted;
    }
    return false;
  } catch (err) {
    console.warn('checkAndDeleteTelegramOrderPost error:', err);
    return false;
  }
};

export const getOrders = async (): Promise<Order[]> => {
  const q = query(collection(db, 'orders'));
  const snapshot = await getDocs(q);
  const orders = snapshot.docs.map(d => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      createdAt: resolveOrderCreatedAt(data, d.id),
      acceptedAt: toSafeDate(data.acceptedAt),
      deliveredAt: toSafeDate(data.deliveredAt),
    };
  }) as Order[];
  orders.sort((a, b) => ((toSafeDate(b.createdAt)?.getTime()) ?? 0) - ((toSafeDate(a.createdAt)?.getTime()) ?? 0));
  return orders;
};

export const getOrderById = async (orderId: string): Promise<Order | null> => {
  if (!orderId) return null;
  const snap = await getDoc(doc(db, 'orders', orderId));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id: snap.id,
    ...data,
    createdAt: resolveOrderCreatedAt(data, snap.id),
    acceptedAt: toSafeDate(data.acceptedAt),
    deliveredAt: toSafeDate(data.deliveredAt),
  } as Order;
};

// Helper function to get exact calendar window start date:
// days = 1 -> bugungi kun 00:00:00.000 (tungi 00:00 dan boshlab)
// days = 7 -> bugun + oldingi 6 kun (jami 7 kalendar kuni) boshlanishi 00:00:00.000
// days = 30 -> bugun + oldingi 29 kun (jami 30 kalendar kuni) boshlanishi 00:00:00.000
export const getCalendarWindowStartDate = (days: number): Date => {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (days > 1) {
    d.setDate(d.getDate() - (days - 1));
  }
  return d;
};

export const getRecentOrders = async (days: number): Promise<Order[]> => {
  const cutoffDate = getCalendarWindowStartDate(days);
  const cutoffTime = cutoffDate.getTime();
  try {
    const all = await getOrders();
    return all.filter(o => {
      const time = resolveOrderCreatedAt(o, o.id)?.getTime() ?? 0;
      const isActive = o.status !== 'delivered' && o.status !== 'cancelled' && o.status !== 'purged';
      return isActive || time >= cutoffTime;
    });
  } catch (err) {
    console.warn(`getRecentOrders (${days} days) warning:`, err);
    return [];
  }
};

export const subscribeAllOrders = (callback: (orders: Order[]) => void) => {
  const q = query(collection(db, 'orders'));
  return onSnapshot(q, (snapshot) => {
    const orders = snapshot.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAt: resolveOrderCreatedAt(data, d.id),
        acceptedAt: toSafeDate(data.acceptedAt),
        deliveredAt: toSafeDate(data.deliveredAt),
      };
    }) as Order[];
    orders.sort((a, b) => ((toSafeDate(b.createdAt)?.getTime()) ?? 0) - ((toSafeDate(a.createdAt)?.getTime()) ?? 0));
    callback(orders);
  }, (err) => {
    console.warn("Orders subscription warning:", err);
  });
};

// Optimized recent orders subscription with configurable calendar day window (e.g. 1 day = bugun 00:00 dan boshlab)
export const subscribeRecentOrders = (days: number, callback: (orders: Order[]) => void) => {
  const cutoffDate = getCalendarWindowStartDate(days);
  const cutoffTime = cutoffDate.getTime();
  
  const q = query(collection(db, 'orders'));

  return onSnapshot(q, (snapshot) => {
    const orders = snapshot.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAt: resolveOrderCreatedAt(data, d.id),
        acceptedAt: toSafeDate(data.acceptedAt),
        deliveredAt: toSafeDate(data.deliveredAt),
      };
    }) as Order[];

    orders.sort((a, b) => ((toSafeDate(b.createdAt)?.getTime()) ?? 0) - ((toSafeDate(a.createdAt)?.getTime()) ?? 0));
    
    const filtered = orders.filter(o => {
      const time = resolveOrderCreatedAt(o, o.id)?.getTime() ?? 0;
      const isActive = o.status !== 'delivered' && o.status !== 'cancelled' && o.status !== 'purged';
      return isActive || time >= cutoffTime;
    });

    callback(filtered);
  }, (err) => {
    console.warn(`Recent ${days}-day orders subscription warning:`, err);
  });
};

// Courier-specific subscription: 1 day window + all active orders
export const subscribeCourierDailyOrders = (callback: (orders: Order[]) => void) => {
  return subscribeRecentOrders(1, callback);
};

// Admin-specific subscription: 7 days window
export const subscribeAdminWeeklyOrders = (callback: (orders: Order[]) => void) => {
  return subscribeRecentOrders(7, callback);
};

export const getPendingOrders = (callback: (orders: Order[]) => void) => {
  const q = query(
    collection(db, 'orders'),
    where('status', '==', 'pending')
  );
  return onSnapshot(q, (snapshot) => {
    const orders = snapshot.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAt: resolveOrderCreatedAt(data, d.id)
      };
    }) as Order[];
    orders.sort((a, b) => ((toSafeDate(b.createdAt)?.getTime()) ?? 0) - ((toSafeDate(a.createdAt)?.getTime()) ?? 0));
    callback(orders);
  }, (err) => {
    console.warn("Pending orders subscription warning:", err);
  });
};

export const getCourierOrders = (courierId: string, callback: (orders: Order[]) => void) => {
  const q = query(
    collection(db, 'orders'),
    where('courierId', '==', courierId)
  );
  return onSnapshot(q, (snapshot) => {
    const orders = snapshot.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAt: resolveOrderCreatedAt(data, d.id)
      };
    }) as Order[];
    // Only show active orders, sorted by date
    const active = orders
      .filter(o => o.status === 'accepted' || o.status === 'picked_up')
      .sort((a, b) => ((toSafeDate(b.createdAt)?.getTime()) ?? 0) - ((toSafeDate(a.createdAt)?.getTime()) ?? 0));
    callback(active);
  }, (err) => {
    console.warn("Courier orders subscription warning:", err);
  });
};

export const getUserOrders = (userId: string, callback: (orders: Order[]) => void) => {
  const q = query(
    collection(db, 'orders'),
    where('userId', '==', userId)
  );
  return onSnapshot(q, (snapshot) => {
    const orders = snapshot.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAt: resolveOrderCreatedAt(data, d.id)
      };
    }) as Order[];
    // Sort client-side to avoid composite index
    orders.sort((a, b) => ((toSafeDate(b.createdAt)?.getTime()) ?? 0) - ((toSafeDate(a.createdAt)?.getTime()) ?? 0));
    callback(orders);
  }, (err) => {
    console.warn("User orders subscription warning:", err);
  });
};

export const updateOrderStatus = async (
  orderId: string,
  status: Order['status'],
  extra?: Partial<Order>
) => {
  const cleanExtra = extra ? cleanForInsert(extra as Record<string, any>) : {};
  await updateDoc(doc(db, 'orders', orderId), {
    status,
    ...cleanExtra
  });

  // Check if both courier and store have accepted (or order closed), and delete telegram alert post
  try {
    await checkAndDeleteTelegramOrderPost(orderId, { status, ...extra });
  } catch (e) {
    console.warn('Telegram post delete trigger warning:', e);
  }
};

export const updateOrderReceipt = async (orderId: string, status: 'read') => {
  const docRef = doc(db, 'orders', orderId);
  await updateDoc(docRef, { receiptStatus: status });
};

export const updateOrderRating = async (orderId: string, rating: number, comment: string) => {
  const docRef = doc(db, 'orders', orderId);
  await updateDoc(docRef, { rating, ratingComment: comment, isRated: true, ratedAt: serverTimestamp() });
};

// ============ STORES ============
export const defaultStoresList: Store[] = [];

/**
 * Re-orders stores when a new store is added or an existing store's sortOrder is modified.
 * If targetOrder is specified (e.g. 1), existing stores with sortOrder >= targetOrder are shifted up (+1).
 */
export const reorderStoresOnInsertOrUpdate = async (targetOrder: number, excludeStoreId?: string): Promise<void> => {
  if (!targetOrder || targetOrder < 1) return;
  try {
    const snapshot = await getDocs(collection(db, 'stores'));
    const batch = writeBatch(db);
    let count = 0;

    snapshot.docs.forEach(docSnap => {
      if (excludeStoreId && docSnap.id === excludeStoreId) return;
      const data = docSnap.data();
      const currentOrder = typeof data.sortOrder === 'number' ? data.sortOrder : 999;
      if (currentOrder >= targetOrder) {
        batch.update(docSnap.ref, {
          sortOrder: currentOrder + 1,
          updatedAt: serverTimestamp()
        });
        count++;
      }
    });

    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    console.error("Error shifting store sortOrders:", err);
  }
};

export const addStore = async (store: Omit<Store, 'id' | 'createdAt'>): Promise<string> => {
  const targetOrder = typeof store.sortOrder === 'number' ? store.sortOrder : 1;
  // Shift any existing stores with sortOrder >= targetOrder
  await reorderStoresOnInsertOrUpdate(targetOrder);

  const storeEmail = store.email && store.email.endsWith(`@${OU_EMAIL_DOMAIN}`)
    ? store.email.trim().toLowerCase()
    : (store.login ? buildRoleAccountEmail('store', store.login) : buildRoleAccountEmail('store', store.name));

  const cleanData = cleanForInsert({
    ...store,
    email: storeEmail,
    ...(store.hours !== undefined ? { hours: formatHoursString(store.hours) } : {}),
    sortOrder: targetOrder,
    createdAt: serverTimestamp()
  });
  const docRef = await addDoc(collection(db, 'stores'), cleanData);
  return docRef.id;
};

export const getStores = async (): Promise<Store[]> => {
  try {
    const snapshot = await getDocs(collection(db, 'stores'));
    const dbStores = snapshot.docs.map(d => {
      const data = d.data();
      const rawHours = typeof data.hours === 'string' ? data.hours.trim() : undefined;
      const normalizedHours = rawHours && is24HoursValue(rawHours) ? '24/7' : data.hours;
      if (rawHours && normalizedHours === '24/7' && rawHours !== '24/7') {
        scheduleNormalizeStore247Hours(d.id, rawHours);
      }
      return {
        id: d.id,
        ...data,
        hours: normalizedHours,
        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 999,
        allowCash: data.allowCash !== undefined ? Boolean(data.allowCash) : true,
        allowCard: data.allowCard !== undefined ? Boolean(data.allowCard) : true,
        createdAt: toSafeDate(data.createdAt)
      };
    }) as Store[];

    dbStores.sort((a, b) => {
      const orderA = a.sortOrder !== undefined ? a.sortOrder : 999;
      const orderB = b.sortOrder !== undefined ? b.sortOrder : 999;
      if (orderA !== orderB) return orderA - orderB;
      const tA = toSafeDate(a.createdAt)?.getTime() || 0;
      const tB = toSafeDate(b.createdAt)?.getTime() || 0;
      return tB - tA;
    });

    let deletedStores: string[] = [];
    try {
      deletedStores = JSON.parse(localStorage.getItem('deletedStoreIds') || '[]');
    } catch {
      deletedStores = [];
    }

    const combined = [...dbStores];
    defaultStoresList.forEach(ds => {
      if (
        ds.id &&
        !combined.some(s => s.id === ds.id || (s.name && ds.name && s.name.toLowerCase().trim() === ds.name.toLowerCase().trim())) &&
        !deletedStores.includes(ds.id)
      ) {
        combined.push(ds);
      }
    });

    return combined;
  } catch (err) {
    console.error("Error fetching stores:", err);
    return defaultStoresList;
  }
};

export const subscribeStores = (callback: (stores: Store[]) => void) => {
  const q = collection(db, 'stores');
  return onSnapshot(q, (snapshot) => {
    const dbStores = snapshot.docs.map(d => {
      const data = d.data();
      const rawHours = typeof data.hours === 'string' ? data.hours.trim() : undefined;
      const normalizedHours = rawHours && is24HoursValue(rawHours) ? '24/7' : data.hours;
      if (rawHours && normalizedHours === '24/7' && rawHours !== '24/7') {
        scheduleNormalizeStore247Hours(d.id, rawHours);
      }
      return {
        id: d.id,
        ...data,
        hours: normalizedHours,
        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 999,
        allowCash: data.allowCash !== undefined ? Boolean(data.allowCash) : true,
        allowCard: data.allowCard !== undefined ? Boolean(data.allowCard) : true,
        createdAt: toSafeDate(data.createdAt)
      };
    }) as Store[];

    dbStores.sort((a, b) => {
      const orderA = a.sortOrder !== undefined ? a.sortOrder : 999;
      const orderB = b.sortOrder !== undefined ? b.sortOrder : 999;
      if (orderA !== orderB) return orderA - orderB;
      const tA = toSafeDate(a.createdAt)?.getTime() || 0;
      const tB = toSafeDate(b.createdAt)?.getTime() || 0;
      return tB - tA;
    });

    let deletedStores: string[] = [];
    try {
      deletedStores = JSON.parse(localStorage.getItem('deletedStoreIds') || '[]');
    } catch {
      deletedStores = [];
    }

    const combined = [...dbStores];
    defaultStoresList.forEach(ds => {
      if (
        ds.id &&
        !combined.some(s => s.id === ds.id || (s.name && ds.name && s.name.toLowerCase().trim() === ds.name.toLowerCase().trim())) &&
        !deletedStores.includes(ds.id)
      ) {
        combined.push(ds);
      }
    });

    callback(combined);
  }, (err) => {
    console.error("subscribeStores error:", err);
  });
};

export const deleteStore = async (storeId: string) => {
  let storeData: Record<string, any> | null = null;
  try {
    const snap = await getDoc(doc(db, 'stores', storeId));
    if (snap.exists()) {
      storeData = snap.data();
    }
  } catch {
    // ignore
  }

  // 1. Clean up any associated Firebase Auth account for this store
  if (storeData) {
    const cleanLogin = sanitizeEmailLocalPart(storeData.login || '');
    const candidateEmails = Array.from(
      new Set(
        [
          storeData.email,
          cleanLogin ? buildRoleAccountEmail('store', cleanLogin) : null,
          cleanLogin ? `${cleanLogin}@${OU_EMAIL_DOMAIN}` : null,
          cleanLogin ? `${cleanLogin}@${LEGACY_EMAIL_DOMAIN}` : null,
        ].filter((v): v is string => Boolean(v && v.includes('@')))
      )
    );
    const candidatePasswords = [storeData.password].filter(
      (p): p is string => typeof p === 'string' && p.trim().length >= 6
    );
    await deleteAccountFromAuthServer({
      emails: candidateEmails,
      passwords: candidatePasswords,
    });
  }

  // 2. Delete store document
  await deleteDoc(doc(db, 'stores', storeId));

  // 3. Delete all products associated with this store in Firestore (matching both storeId and store kodi)
  try {
    const storeIdKeys: (string | number)[] = [storeId];
    if (storeData?.kodi !== undefined && storeData?.kodi !== null && String(storeData.kodi).trim() !== '') {
      const strKodi = String(storeData.kodi).trim();
      if (!storeIdKeys.includes(strKodi)) storeIdKeys.push(strKodi);
      const numKodi = Number(storeData.kodi);
      if (!isNaN(numKodi) && !storeIdKeys.includes(numKodi)) storeIdKeys.push(numKodi);
    }
    const productsQuery = storeIdKeys.length === 1
      ? query(collection(db, 'products'), where('storeId', '==', storeIdKeys[0]))
      : query(collection(db, 'products'), where('storeId', 'in', storeIdKeys));
    const productsSnap = await getDocs(productsQuery);
    const productDeletes = productsSnap.docs.map(d => deleteDoc(doc(db, 'products', d.id)));
    await Promise.all(productDeletes);
  } catch (err) {
    console.error("Error deleting store products:", err);
  }

  // 4. Delete all categories associated with this store in Firestore
  try {
    const categoriesQuery = query(collection(db, 'categories'), where('storeId', '==', storeId));
    const categoriesSnap = await getDocs(categoriesQuery);
    const categoryDeletes = categoriesSnap.docs.map(d => deleteDoc(doc(db, 'categories', d.id)));
    await Promise.all(categoryDeletes);
  } catch (err) {
    console.error("Error deleting store categories:", err);
  }

  // 5. Save storeId to deletedStores array & clear active storeSession if matching
  try {
    const deletedStores: string[] = JSON.parse(localStorage.getItem('deletedStoreIds') || '[]');
    if (!deletedStores.includes(storeId)) {
      deletedStores.push(storeId);
      localStorage.setItem('deletedStoreIds', JSON.stringify(deletedStores));
    }
    const rawSession = localStorage.getItem('storeSession');
    if (rawSession) {
      const parsed = JSON.parse(rawSession);
      if (parsed?.id === storeId) {
        localStorage.removeItem('storeSession');
      }
    }
  } catch (err) {
    console.error("Error updating deletedStoreIds:", err);
  }
};

export const updateStore = async (storeId: string, store: Partial<Store>) => {
  try {
    const docRef = doc(db, 'stores', storeId);
    
    // If sortOrder is explicitly updated, shift other stores if needed
    if (typeof store.sortOrder === 'number' && store.sortOrder >= 1) {
      // Check current store's existing sortOrder
      const currentDoc = await getDoc(docRef);
      const existingOrder = currentDoc.exists() ? currentDoc.data()?.sortOrder : null;
      if (existingOrder !== store.sortOrder) {
        await reorderStoresOnInsertOrUpdate(store.sortOrder, storeId);
      }
    }

    const { createdAt, id, ...rest } = store;
    const computedEmail =
      rest.email && rest.email.endsWith(`@${OU_EMAIL_DOMAIN}`)
        ? rest.email.trim().toLowerCase()
        : (rest.login ? buildRoleAccountEmail('store', rest.login) : undefined);

    const storeToUpdate: Record<string, any> = {
      ...rest,
      ...(computedEmail ? { email: computedEmail } : {}),
      ...(rest.hours !== undefined ? { hours: formatHoursString(rest.hours) } : {}),
      updatedAt: serverTimestamp()
    };
    if (createdAt) {
      storeToUpdate.createdAt = createdAt;
    }
    const cleanData = cleanForUpdate(storeToUpdate);
    await setDoc(docRef, cleanData, { merge: true });
  } catch (err) {
    console.error("Error updating store:", err);
    throw err;
  }
};

export const checkStoreLoginExists = async (login: string, excludeStoreId?: string): Promise<boolean> => {
  try {
    const stores = await getStores();
    const cleanLogin = login.trim().toLowerCase();
    return stores.some(s => {
      if (excludeStoreId && s.id === excludeStoreId) return false;
      return s.login && s.login.trim().toLowerCase() === cleanLogin;
    });
  } catch (err) {
    console.error("Error checking store login exists:", err);
    return false;
  }
};

export const authenticateStore = async (login: string, password: string): Promise<Store | null> => {
  try {
    const stores = await getStores();
    const cleanLogin = login.trim().toLowerCase();
    const cleanPass = password.trim();
    const match = stores.find(s => {
      const sLogin = (s.login || s.id || s.name).trim().toLowerCase();
      const sPass = s.password ? s.password.trim() : '';
      if (s.login && s.login.trim().toLowerCase() === cleanLogin) {
        return s.password ? s.password.trim() === cleanPass : true;
      }
      if (sLogin === cleanLogin) {
        return sPass ? sPass === cleanPass : true;
      }
      return false;
    });
    return match || null;
  } catch (err) {
    console.error("Error authenticating store:", err);
    return null;
  }
};

export const updateOrderPreparationStatus = async (
  orderId: string,
  preparationStatus: 'pending' | 'preparing' | 'ready',
  preparationNote?: string
) => {
  const docRef = doc(db, 'orders', orderId);
  const updateData: Partial<Order> = { preparationStatus };
  if (preparationNote !== undefined) {
    updateData.preparationNote = preparationNote;
  }
  await updateDoc(docRef, updateData);

  // Check if both courier and store have accepted (or order closed), and delete telegram alert post
  try {
    await checkAndDeleteTelegramOrderPost(orderId, updateData);
  } catch (e) {
    console.warn('Telegram post delete trigger warning:', e);
  }
};

// ============ CATEGORIES ============
export const addCategory = async (category: Omit<Category, 'id' | 'createdAt'>): Promise<string> => {
  const cleanData = cleanForInsert(category as Record<string, any>);
  const docRef = await addDoc(collection(db, 'categories'), {
    ...cleanData,
    createdAt: serverTimestamp()
  });
  return docRef.id;
};

export const getCategories = async (): Promise<Category[]> => {
  try {
    const q = query(collection(db, 'categories'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data(),
      createdAt: toSafeDate(d.data().createdAt)
    })) as Category[];

    let deletedStores: string[] = [];
    try {
      deletedStores = JSON.parse(localStorage.getItem('deletedStoreIds') || '[]');
    } catch {
      deletedStores = [];
    }

    return list.filter(c => !c.storeId || !deletedStores.includes(c.storeId));
  } catch (err) {
    console.error("Error fetching categories:", err);
    return [];
  }
};

export const deleteCategory = async (categoryId: string) => {
  await deleteDoc(doc(db, 'categories', categoryId));
};

// ============ CHATS ============
export const sendMessage = async (
  chatId: string,
  userId: string,
  userName: string,
  text: string,
  sender: 'user' | 'admin',
  imageUrl?: string
) => {
  const chatRef = doc(db, 'chats', chatId);
  const chatSnap = await getDoc(chatRef);
  
  const lastMsgText = imageUrl ? (text ? `📷 ${text}` : '📷 Rasm ulashildi') : text;

  if (!chatSnap.exists()) {
    await setDoc(chatRef, {
      userId,
      userName,
      lastMessage: lastMsgText,
      unreadCountAdmin: sender === 'user' ? 1 : 0,
      unreadCountUser: sender === 'admin' ? 1 : 0,
      updatedAt: serverTimestamp()
    });
  } else {
    const data = chatSnap.data();
    await updateDoc(chatRef, {
      lastMessage: lastMsgText,
      unreadCountAdmin: sender === 'user' ? (data.unreadCountAdmin || 0) + 1 : data.unreadCountAdmin || 0,
      unreadCountUser: sender === 'admin' ? (data.unreadCountUser || 0) + 1 : data.unreadCountUser || 0,
      updatedAt: serverTimestamp()
    });
  }

  const messagePayload: any = {
    chatId,
    sender,
    text: text || '',
    createdAt: serverTimestamp()
  };
  if (imageUrl) {
    messagePayload.imageUrl = imageUrl;
  }

  await addDoc(collection(db, `chats/${chatId}/messages`), messagePayload);
};

export const subscribeToMessages = (chatId: string, callback: (msgs: Message[]) => void, limitCount: number = 50) => {
  const q = query(
    collection(db, `chats/${chatId}/messages`),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );
  return onSnapshot(q, (snapshot) => {
    const msgs = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data(),
      createdAt: toSafeDate(d.data().createdAt)
    })) as Message[];
    
    // Sort in ascending order for chat window rendering
    msgs.sort((a, b) => {
      const tA = toSafeDate(a.createdAt)?.getTime() || 0;
      const tB = toSafeDate(b.createdAt)?.getTime() || 0;
      return tA - tB;
    });

    callback(msgs);
  }, (err) => {
    console.warn("Messages subscription warning:", err);
  });
};

export const subscribeToChats = (callback: (chats: Chat[]) => void) => {
  const q = query(collection(db, 'chats'));
  return onSnapshot(q, (snapshot) => {
    const chats = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data(),
      updatedAt: toSafeDate(d.data().updatedAt)
    })) as Chat[];
    
    // Sort in memory by updatedAt descending so newest messages are always at the top
    chats.sort((a, b) => {
      const tA = toSafeDate(a.updatedAt)?.getTime() || 0;
      const tB = toSafeDate(b.updatedAt)?.getTime() || 0;
      return tB - tA;
    });

    callback(chats);
  }, (err) => {
    console.warn("Chats subscription warning:", err);
  });
};

export const markChatRead = async (chatId: string, by: 'admin' | 'user') => {
  const updateData = by === 'admin' ? { unreadCountAdmin: 0 } : { unreadCountUser: 0 };
  await updateDoc(doc(db, 'chats', chatId), updateData);
};

export const clearChatMessages = async (chatId: string) => {
  try {
    const messagesRef = collection(db, `chats/${chatId}/messages`);
    const snapshot = await getDocs(messagesRef);
    const deletePromises = snapshot.docs.map(docSnap => deleteDoc(doc(db, `chats/${chatId}/messages`, docSnap.id)));
    await Promise.all(deletePromises);

    const chatRef = doc(db, 'chats', chatId);
    await updateDoc(chatRef, {
      lastMessage: 'Chat tarixi tozalandi',
      unreadCountAdmin: 0,
      unreadCountUser: 0,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    console.error("Chat tarixini tozalashda xatolik:", err);
    throw err;
  }
};

// ============ ADMIN SETTINGS ============
export const getAdminSettings = async (): Promise<AdminSettings> => {
  try {
    const docRef = doc(db, 'settings', 'admin_credentials');
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        username: data.username || 'min1',
        password: data.password || 'min1',
        phone: data.phone || '+998 90 108 35 50',
        name: data.name || 'Bosh Administrator',
        email: data.email || 'osonuzun@gmail.com',
        deletePin: data.deletePin || 'min1',
        deliveryFee: data.deliveryFee !== undefined ? Number(data.deliveryFee) : 6900,
        defaultStoreCommission: data.defaultStoreCommission !== undefined ? Number(data.defaultStoreCommission) : 10,
        defaultCourierCommission: data.defaultCourierCommission !== undefined ? Number(data.defaultCourierCommission) : 0,
        allowCash: data.allowCash !== undefined ? Boolean(data.allowCash) : true,
        allowCard: data.allowCard !== undefined ? Boolean(data.allowCard) : true,
        cashOrderLimit: data.cashOrderLimit !== undefined ? data.cashOrderLimit : '-',
        standardMinOrderAmount: data.standardMinOrderAmount !== undefined && data.standardMinOrderAmount !== null && Number(data.standardMinOrderAmount) > 0
          ? Number(data.standardMinOrderAmount)
          : null,
        standardMaxOrderAmount: data.standardMaxOrderAmount !== undefined && data.standardMaxOrderAmount !== null && Number(data.standardMaxOrderAmount) > 0
          ? Number(data.standardMaxOrderAmount)
          : null,
        serviceFee: data.serviceFee !== undefined && data.serviceFee !== null && Number(data.serviceFee) > 0
          ? Number(data.serviceFee)
          : null,
        updatedAt: toSafeDate(data.updatedAt)
      } as AdminSettings;
    }
  } catch (err) {
    console.warn("Could not fetch admin settings from Firestore, using default min1 credentials:", err);
  }
  return {
    username: 'min1',
    password: 'min1',
    phone: '+998 90 108 35 50',
    name: 'Bosh Administrator',
    email: 'osonuzun@gmail.com',
    deletePin: 'min1',
    deliveryFee: 6900,
    defaultStoreCommission: 10,
    defaultCourierCommission: 0,
    allowCash: true,
    allowCard: true,
    cashOrderLimit: '-',
    standardMinOrderAmount: null,
    standardMaxOrderAmount: null,
    serviceFee: null
  };
};

export const subscribeAdminSettings = (callback: (settings: AdminSettings) => void): (() => void) => {
  const docRef = doc(db, 'settings', 'admin_credentials');
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      const data = docSnap.data();
      callback({
        id: docSnap.id,
        username: data.username || 'min1',
        password: data.password || 'min1',
        phone: data.phone || '+998 90 108 35 50',
        name: data.name || 'Bosh Administrator',
        email: data.email || 'osonuzun@gmail.com',
        deletePin: data.deletePin || 'min1',
        deliveryFee: data.deliveryFee !== undefined ? Number(data.deliveryFee) : 6900,
        defaultStoreCommission: data.defaultStoreCommission !== undefined ? Number(data.defaultStoreCommission) : 10,
        defaultCourierCommission: data.defaultCourierCommission !== undefined ? Number(data.defaultCourierCommission) : 0,
        allowCash: data.allowCash !== undefined ? Boolean(data.allowCash) : true,
        allowCard: data.allowCard !== undefined ? Boolean(data.allowCard) : true,
        cashOrderLimit: data.cashOrderLimit !== undefined ? data.cashOrderLimit : '-',
        standardMinOrderAmount: data.standardMinOrderAmount !== undefined && data.standardMinOrderAmount !== null && Number(data.standardMinOrderAmount) > 0
          ? Number(data.standardMinOrderAmount)
          : null,
        standardMaxOrderAmount: data.standardMaxOrderAmount !== undefined && data.standardMaxOrderAmount !== null && Number(data.standardMaxOrderAmount) > 0
          ? Number(data.standardMaxOrderAmount)
          : null,
        serviceFee: data.serviceFee !== undefined && data.serviceFee !== null && Number(data.serviceFee) > 0
          ? Number(data.serviceFee)
          : null,
        updatedAt: toSafeDate(data.updatedAt)
      } as AdminSettings);
    } else {
      callback({
        username: 'min1',
        password: 'min1',
        phone: '+998 90 108 35 50',
        name: 'Bosh Administrator',
        email: 'osonuzun@gmail.com',
        deletePin: 'min1',
        deliveryFee: 6900,
        defaultStoreCommission: 10,
        defaultCourierCommission: 0,
        allowCash: true,
        allowCard: true,
        cashOrderLimit: '-',
        standardMinOrderAmount: null,
        standardMaxOrderAmount: null,
        serviceFee: null
      });
    }
  }, (err) => {
    console.warn("Real-time admin settings subscription error:", err);
  });
};

export const updateAdminSettings = async (settings: Partial<AdminSettings>): Promise<void> => {
  const docRef = doc(db, 'settings', 'admin_credentials');
  const cleanData = cleanForUpdate({
    ...settings,
    updatedAt: serverTimestamp()
  });
  await setDoc(docRef, cleanData, { merge: true });
};

// ============ SERVICE SYSTEM & MAP BOUNDARY (SERVIS TIZIMI VA XARITASI) ============
export const DEFAULT_SERVICE_BOUNDARY: ServiceBoundaryConfig = {
  name: 'Xizmat ko\'rsatish hududi',
  city: 'Uzun tumani',
  enabled: false,
  center: { lat: 38.3075, lng: 67.9250 },
  zoom: 13,
  polygon: [
    { lat: 38.3500, lng: 67.8700 },
    { lat: 38.3550, lng: 67.9800 },
    { lat: 38.2600, lng: 67.9850 },
    { lat: 38.2550, lng: 67.8750 }
  ],
  notes: 'Do\'konlar va kuryerlar xizmat ko\'rsatadigan chegara maydoni'
};

export interface ServiceBoundaryLoadResult {
  config: ServiceBoundaryConfig;
  exists: boolean;
  fromServer: boolean;
  error?: string;
}

const parseServiceBoundaryDoc = (id: string, data: Record<string, any>): ServiceBoundaryConfig => {
  const rawPolygon = Array.isArray(data.polygon) ? data.polygon : [];
  const cleanPolygon: LatLngPoint[] = rawPolygon
    .filter((p: any) => p && typeof p.lat === 'number' && typeof p.lng === 'number')
    .map((p: any) => ({ lat: Number(p.lat), lng: Number(p.lng) }));

  return {
    id,
    name: data.name || DEFAULT_SERVICE_BOUNDARY.name,
    city: data.city || DEFAULT_SERVICE_BOUNDARY.city,
    enabled: data.enabled !== undefined ? Boolean(data.enabled) : true,
    polygon: cleanPolygon.length >= 3 ? cleanPolygon : DEFAULT_SERVICE_BOUNDARY.polygon,
    center: data.center && typeof data.center.lat === 'number'
      ? { lat: Number(data.center.lat), lng: Number(data.center.lng) }
      : DEFAULT_SERVICE_BOUNDARY.center,
    zoom: data.zoom ? Number(data.zoom) : DEFAULT_SERVICE_BOUNDARY.zoom,
    updatedAt: toSafeDate(data.updatedAt),
    updatedBy: data.updatedBy || 'Admin',
    notes: data.notes || ''
  };
};

export const getServiceBoundaryDetailed = async (): Promise<ServiceBoundaryLoadResult> => {
  const docRef = doc(db, 'settings', 'service_boundary');
  try {
    let docSnap;
    let fromServer = true;
    try {
      docSnap = await getDocFromServer(docRef);
    } catch {
      fromServer = false;
      docSnap = await getDoc(docRef);
    }

    if (docSnap.exists()) {
      return {
        config: parseServiceBoundaryDoc(docSnap.id, docSnap.data()),
        exists: true,
        fromServer
      };
    }

    return {
      config: DEFAULT_SERVICE_BOUNDARY,
      exists: false,
      fromServer
    };
  } catch (err: any) {
    console.warn("Could not fetch service boundary from Firestore, using default preset:", err);
    return {
      config: DEFAULT_SERVICE_BOUNDARY,
      exists: false,
      fromServer: false,
      error: err?.message || 'Firestore read error'
    };
  }
};

export const getServiceBoundary = async (): Promise<ServiceBoundaryConfig> => {
  const res = await getServiceBoundaryDetailed();
  return res.config;
};

export const updateServiceBoundary = async (boundary: Partial<ServiceBoundaryConfig>): Promise<void> => {
  await ensureAuth();
  if (!auth.currentUser) {
    throw new Error("Saqlash uchun Firebase tizimiga avtorizatsiya talab qilinadi");
  }
  const docRef = doc(db, 'settings', 'service_boundary');
  const cleanData = cleanForUpdate({
    ...boundary,
    updatedAt: serverTimestamp()
  });
  await setDoc(docRef, cleanData, { merge: true });
};

export const subscribeServiceBoundary = (callback: (config: ServiceBoundaryConfig) => void): (() => void) => {
  const docRef = doc(db, 'settings', 'service_boundary');
  let hasReceivedValidSnapshot = false;
  let lastValidConfig: ServiceBoundaryConfig | null = null;

  return onSnapshot(docRef, (docSnap) => {
    const fromCache = docSnap.metadata?.fromCache;
    if (docSnap.exists()) {
      const parsed = parseServiceBoundaryDoc(docSnap.id, docSnap.data());
      hasReceivedValidSnapshot = true;
      lastValidConfig = parsed;
      callback(parsed);
    } else if (!fromCache || !hasReceivedValidSnapshot) {
      if (!fromCache) {
        hasReceivedValidSnapshot = false;
        lastValidConfig = null;
      }
      callback(DEFAULT_SERVICE_BOUNDARY);
    }
  }, (err) => {
    console.warn("Service boundary snapshot warning:", err);
    if (hasReceivedValidSnapshot && lastValidConfig) {
      callback(lastValidConfig);
    } else {
      callback(DEFAULT_SERVICE_BOUNDARY);
    }
  });
};

// ============ SUB-ADMINS (YORDAMCHI ADMINLAR) ============
export const getSubAdmins = async (): Promise<SubAdmin[]> => {
  try {
    const q = query(collection(db, 'sub_admins'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      createdAt: toSafeDate(doc.data().createdAt)
    })) as SubAdmin[];
  } catch (err: any) {
    if (err?.code === 'permission-denied' || String(err?.message || '').includes('permissions')) {
      console.warn("Sub-admins read permission notice:", err?.message || err);
    } else {
      console.error("Error fetching sub-admins:", err);
    }
    return [];
  }
};

export const addSubAdmin = async (subAdminData: Omit<SubAdmin, 'id' | 'createdAt'>): Promise<string> => {
  const email = subAdminData.email && subAdminData.email.endsWith(`@${OU_EMAIL_DOMAIN}`)
    ? subAdminData.email.trim().toLowerCase()
    : buildRoleAccountEmail('subadmin', subAdminData.username || subAdminData.name || 'subadmin');
  const cleanData = cleanForInsert({
    ...subAdminData,
    email,
  } as Record<string, any>);
  const docRef = await addDoc(collection(db, 'sub_admins'), {
    ...cleanData,
    createdAt: serverTimestamp()
  });
  return docRef.id;
};

export const updateSubAdmin = async (id: string, updateData: Partial<SubAdmin>): Promise<void> => {
  const payload: Partial<SubAdmin> = { ...updateData };
  if (payload.username && (!payload.email || !payload.email.endsWith(`@${OU_EMAIL_DOMAIN}`))) {
    payload.email = buildRoleAccountEmail('subadmin', payload.username);
  }
  const docRef = doc(db, 'sub_admins', id);
  await updateDoc(docRef, cleanForUpdate(payload as Record<string, any>));
};

export const deleteSubAdmin = async (id: string): Promise<void> => {
  let subData: Record<string, any> | null = null;
  try {
    const snap = await getDoc(doc(db, 'sub_admins', id));
    if (snap.exists()) {
      subData = snap.data();
    }
  } catch {
    // ignore
  }

  if (subData) {
    const uname = sanitizeEmailLocalPart(subData.username || '');
    const candidateEmails = Array.from(
      new Set(
        [
          subData.email,
          uname ? buildRoleAccountEmail('subadmin', uname) : null,
          uname ? `subadmin_${uname}@${LEGACY_EMAIL_DOMAIN}` : null,
          uname ? `${uname}@${OU_EMAIL_DOMAIN}` : null,
        ].filter((v): v is string => Boolean(v && v.includes('@')))
      )
    );
    const candidatePasswords = Array.from(
      new Set(
        [subData.password, 'subadmin123'].filter(
          (p): p is string => typeof p === 'string' && p.trim().length >= 6
        )
      )
    );
    await deleteAccountFromAuthServer({
      emails: candidateEmails,
      passwords: candidatePasswords,
    });
  }

  await deleteDoc(doc(db, 'sub_admins', id));
  await deleteDoc(doc(db, 'subAdmins', id)).catch(() => {});

  try {
    const rawSession = localStorage.getItem('subAdminSession');
    if (rawSession) {
      const parsed = JSON.parse(rawSession);
      if (parsed?.id === id) {
        localStorage.removeItem('subAdminSession');
      }
    }
  } catch {
    // ignore
  }
};

export const authenticateSubAdmin = async (username: string, password: string): Promise<SubAdmin | null> => {
  try {
    const subAdmins = await getSubAdmins();
    const match = subAdmins.find(
      sa => sa.username.toLowerCase().trim() === username.toLowerCase().trim() && sa.password.trim() === password.trim()
    );
    return match || null;
  } catch (err) {
    console.warn("Could not authenticate sub-admin:", err);
    return null;
  }
};

// ============ BANNERS (REKLAMA VA AKSIYALAR) ============
export const defaultBannersData: Omit<BannerItem, 'id'>[] = [
  {
    type: 'reklama',
    tag: 'Reklama 1',
    title: 'OsonUzun bilan tezkor yetkazib berish',
    caption: 'Shaharning istalgan nuqtasiga 30 daqiqada sifatli yetkazamiz',
    image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    sortOrder: 1,
  },
  {
    type: 'reklama',
    tag: 'Reklama 2',
    title: 'Eng yangi va sarxil mahsulotlar',
    caption: 'Dehqon bozoridan directly uyingizga eng sara taom va sabzavotlar',
    image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&auto=format&fit=crop&q=80',
    sortOrder: 2,
  },
  {
    type: 'reklama',
    tag: 'Reklama 3',
    title: 'Bizning sevimli hamkor restoranlar',
    caption: '500+ premium restoranlar va kafedan taomlar zakaz qiling',
    image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80',
    sortOrder: 3,
  },
  {
    type: 'reklama',
    tag: 'Reklama 4',
    title: 'Har kuni kafolatlangan keshbek',
    caption: 'Har bir xaridingizdan 10% gacha bonus hisobingizga qaytadi',
    image: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=1200&auto=format&fit=crop&q=80',
    sortOrder: 4,
  },
  {
    type: 'reklama',
    tag: 'Reklama 5',
    title: 'Mobil ilova orqali qulay to\'lov',
    caption: 'Uzcard, Humo, Visa va Naqd pul orqali tezkor to\'lov imkoniyati',
    image: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1200&auto=format&fit=crop&q=80',
    sortOrder: 5,
  },
  {
    type: 'reklama',
    tag: 'Reklama 6',
    title: '24/7 Qo\'llab-quvvatlash xizmati',
    caption: 'Mijozlarimiz uchun tunu kun faol chat va aloqa markazi',
    image: 'https://images.unsplash.com/photo-1511690656952-34342bb7c2f2?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1511690656952-34342bb7c2f2?w=1200&auto=format&fit=crop&q=80',
    sortOrder: 6,
  },
  {
    type: 'aksiya',
    tag: 'Aksiya 1',
    title: 'Katta bayramona 50% Chegirma',
    caption: 'Barcha pitsa va sets mahsulotlariga 50% chegirma aksiyasi',
    image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1200&auto=format&fit=crop&q=80',
    discount: '-50%',
    sortOrder: 7,
  },
  {
    type: 'aksiya',
    tag: 'Aksiya 2',
    title: '1 + 1 Bepul Aksiya taklifi',
    caption: 'Ikkita burger buyurtma qiling va ikkinchisini bepul oling',
    image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=1200&auto=format&fit=crop&q=80',
    discount: '1+1',
    sortOrder: 8,
  },
  {
    type: 'aksiya',
    tag: 'Aksiya 3',
    title: 'Birinchi buyurtmaga bonus',
    caption: 'Dastlabki xaridingiz uchun 25 000 so\'m sovg\'a vaucheri',
    image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=1200&auto=format&fit=crop&q=80',
    discount: 'GIFT',
    sortOrder: 9,
  },
  {
    type: 'aksiya',
    tag: 'Aksiya 4',
    title: 'Tungi xaridlar uchun -30% Aksiya',
    caption: 'Soat 22:00 dan keyingi barcha buyurtmalar maxsus arzon narxda',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=1200&auto=format&fit=crop&q=80',
    discount: '-30%',
    sortOrder: 10,
  },
  {
    type: 'aksiya',
    tag: 'Aksiya 5',
    title: 'Oila uchun combo to\'plam',
    caption: 'Oila a\'zolaringiz uchun to\'liq tushlik to\'plami unumli narxda',
    image: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=1200&auto=format&fit=crop&q=80',
    discount: 'COMBO',
    sortOrder: 11,
  },
  {
    type: 'aksiya',
    tag: 'Aksiya 6',
    title: 'Super Juma - Bepul yetkazish',
    caption: 'Haftaning har jumasi barcha buyurtmalarni bepul yetkazamiz',
    image: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=800&auto=format&fit=crop&q=80',
    detailImage: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=1200&auto=format&fit=crop&q=80',
    discount: 'FREE',
    sortOrder: 12,
  },
];

let isSeedingBanners = false;

export const seedDefaultBannersIfEmpty = async (force: boolean = false): Promise<void> => {
  if (isSeedingBanners) return;
  if (!auth.currentUser) return;
  const isChecked = localStorage.getItem('banners_init_checked');
  if (isChecked && !force) return;

  isSeedingBanners = true;
  try {
    const snap = await getDocs(collection(db, 'banners'));
    if (snap.empty) {
      for (const b of defaultBannersData) {
        await addDoc(collection(db, 'banners'), {
          ...b,
          viewsCount: 0,
          showViewsCounter: true,
          createdAt: serverTimestamp()
        });
      }
    }
    localStorage.setItem('banners_init_checked', 'true');
  } catch (err) {
    console.error("Error seeding default banners:", err);
  } finally {
    isSeedingBanners = false;
  }
};

export const getBanners = async (): Promise<BannerItem[]> => {
  try {
    const q = query(collection(db, 'banners'), orderBy('sortOrder', 'asc'));
    let snapshot = await getDocs(q);
    if (snapshot.empty && !localStorage.getItem('banners_init_checked')) {
      await seedDefaultBannersIfEmpty();
      snapshot = await getDocs(q);
    }
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as BannerItem[];
  } catch (err) {
    console.error("Error fetching banners:", err);
    return [];
  }
};

export const subscribeToBanners = (callback: (banners: BannerItem[]) => void) => {
  try {
    const q = query(collection(db, 'banners'), orderBy('sortOrder', 'asc'));
    return onSnapshot(q, async (snapshot) => {
      if (snapshot.empty) {
        if (!localStorage.getItem('banners_init_checked')) {
          await seedDefaultBannersIfEmpty();
          return;
        }
        callback([]);
        return;
      }
      const banners = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as BannerItem[];
      callback(banners);
    }, (err) => {
      console.error("Error subscribing to banners:", err);
      callback([]);
    });
  } catch (err) {
    console.error("Error setting up banners listener:", err);
    callback([]);
    return () => {};
  }
};

export const addBanner = async (bannerData: Omit<BannerItem, 'id' | 'createdAt'>): Promise<string> => {
  const cleanData: Record<string, any> = {};
  Object.entries(bannerData).forEach(([key, val]) => {
    if (val !== undefined) cleanData[key] = val;
  });
  const docRef = await addDoc(collection(db, 'banners'), {
    ...cleanData,
    createdAt: serverTimestamp()
  });
  return docRef.id;
};

export const updateBanner = async (id: string, updateData: Partial<BannerItem>): Promise<void> => {
  const cleanData: Record<string, any> = {};
  Object.entries(updateData).forEach(([key, val]) => {
    if (val !== undefined) cleanData[key] = val;
  });
  const docRef = doc(db, 'banners', id);
  await updateDoc(docRef, cleanData);
};

export const deleteBanner = async (id: string): Promise<void> => {
  await deleteDoc(doc(db, 'banners', id));
};

export const saveBannerWithReorder = async (
  bannerData: Omit<BannerItem, 'id' | 'createdAt'>,
  bannerIdToEdit?: string
): Promise<string> => {
  const allBanners = await getBanners();
  const targetType = bannerData.type;
  const targetOrder = Math.max(1, bannerData.sortOrder || 1);

  // Filter banners of same type excluding current banner if editing
  const existingSameType = allBanners
    .filter(b => b.type === targetType && b.id !== bannerIdToEdit)
    .sort((a, b) => (a.sortOrder || 1) - (b.sortOrder || 1));

  // Determine insert position (0-indexed)
  const insertIndex = Math.min(targetOrder - 1, existingSameType.length);

  let docId = bannerIdToEdit;
  if (!docId) {
    // Add document to get new ID
    docId = await addBanner(bannerData);
  }

  const currentBannerObj: BannerItem = {
    id: docId,
    ...bannerData,
    sortOrder: targetOrder
  };

  // Re-build array with newly inserted banner
  const newList = [...existingSameType];
  newList.splice(insertIndex, 0, currentBannerObj);

  // Update sortOrders for all items in newList
  for (let i = 0; i < newList.length; i++) {
    const item = newList[i];
    const newSortOrder = i + 1;
    if (item.id === docId) {
      await updateBanner(docId, { ...bannerData, sortOrder: newSortOrder });
    } else if (item.id && item.sortOrder !== newSortOrder) {
      await updateBanner(item.id, { sortOrder: newSortOrder });
    }
  }

  // If we edited a banner and changed its type, clean up the old type list as well
  if (bannerIdToEdit) {
    const oldBanner = allBanners.find(b => b.id === bannerIdToEdit);
    if (oldBanner && oldBanner.type !== targetType) {
      const oldTypeRemaining = allBanners
        .filter(b => b.type === oldBanner.type && b.id !== bannerIdToEdit)
        .sort((a, b) => (a.sortOrder || 1) - (b.sortOrder || 1));
      for (let i = 0; i < oldTypeRemaining.length; i++) {
        const item = oldTypeRemaining[i];
        const newSortOrder = i + 1;
        if (item.id && item.sortOrder !== newSortOrder) {
          await updateBanner(item.id, { sortOrder: newSortOrder });
        }
      }
    }
  }

  return docId;
};

export const deleteBannerWithReorder = async (id: string): Promise<void> => {
  const allBanners = await getBanners();
  const bannerToDelete = allBanners.find(b => b.id === id);
  await deleteBanner(id);

  if (bannerToDelete) {
    const remaining = allBanners
      .filter(b => b.type === bannerToDelete.type && b.id !== id)
      .sort((a, b) => (a.sortOrder || 1) - (b.sortOrder || 1));

    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      const newSortOrder = i + 1;
      if (item.id && item.sortOrder !== newSortOrder) {
        await updateBanner(item.id, { sortOrder: newSortOrder });
      }
    }
  }
};

export const subscribeProducts = (callback: (products: Product[]) => void) => {
  return onSnapshot(collection(db, 'products'), (snapshot) => {
    const dbProducts = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        createdAt: toSafeDate(data.createdAt)
      };
    }) as Product[];

    dbProducts.sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });

    const combined = [...dbProducts];
    defaultProductsList.forEach(dp => {
      if (!combined.some(p => p.id === dp.id || p.name.toLowerCase() === dp.name.toLowerCase())) {
        combined.push(dp);
      }
    });

    callback(combined);
  }, (err) => {
    console.error("Error subscribing to products:", err);
  });
};

export const incrementBannerViews = async (id: string): Promise<void> => {
  if (!id || !auth.currentUser) return;
  try {
    const docRef = doc(db, 'banners', id);
    await updateDoc(docRef, {
      viewsCount: increment(1)
    });
  } catch (err: any) {
    if (err?.code !== 'permission-denied') {
      console.error("Error incrementing banner views:", err);
    }
  }
};

// ============ KIRIM / CHIQIM (STORE DAILY SETTLEMENTS) ============
const buildSettlementDocId = (storeId: string, dateKey: string): string => {
  const safeStore = String(storeId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeDate = String(dateKey || '').replace(/[^0-9-]/g, '');
  return `kirim_chiqim_${safeStore}_${safeDate}`;
};

export const subscribeStoreSettlements = (
  callback: (settlements: StoreSettlement[]) => void
): (() => void) => {
  const q = query(collection(db, 'settings'), where('recordType', '==', 'kirim_chiqim'));
  return onSnapshot(q, (snapshot) => {
    const list = snapshot.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        settledAt: toSafeDate(data.settledAt),
        updatedAt: toSafeDate(data.updatedAt),
      } as StoreSettlement;
    });
    callback(list);
  }, (err) => {
    console.warn("Store settlements subscription warning:", err);
    callback([]);
  });
};

export const confirmStoreSettlement = async (
  settlement: Omit<StoreSettlement, 'id' | 'recordType' | 'updatedAt' | 'settledAt'>
): Promise<string> => {
  await ensureAuth();
  if (!auth.currentUser) {
    throw new Error("Tasdiqlash uchun tizimga kirish talab qilinadi");
  }
  const docId = buildSettlementDocId(settlement.storeId, settlement.dateKey);
  const docRef = doc(db, 'settings', docId);
  const payload = cleanForInsert({
    ...settlement,
    recordType: 'kirim_chiqim',
    status: 'settled',
  });
  await setDoc(docRef, {
    ...payload,
    settledAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return docId;
};

export const reopenStoreSettlement = async (
  storeId: string,
  dateKey: string
): Promise<void> => {
  await ensureAuth();
  if (!auth.currentUser) {
    throw new Error("Qayta ochish uchun tizimga kirish talab qilinadi");
  }
  const docId = buildSettlementDocId(storeId, dateKey);
  const docRef = doc(db, 'settings', docId);
  await setDoc(docRef, {
    recordType: 'kirim_chiqim',
    storeId,
    dateKey,
    status: 'unsettled',
    receivedAmount: 0,
    updatedAt: serverTimestamp(),
  }, { merge: true });
};

// ============ KIRIM / CHIQIM (COURIER DAILY SETTLEMENTS) ============
const buildCourierSettlementDocId = (courierId: string, dateKey: string): string => {
  const safeCourier = String(courierId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeDate = String(dateKey || '').replace(/[^0-9-]/g, '');
  return `kirim_chiqim_courier_${safeCourier}_${safeDate}`;
};

export const subscribeCourierSettlements = (
  callback: (settlements: CourierSettlement[]) => void
): (() => void) => {
  const q = query(collection(db, 'settings'), where('recordType', '==', 'kirim_chiqim_courier'));
  return onSnapshot(q, (snapshot) => {
    const list = snapshot.docs.map(d => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        settledAt: toSafeDate(data.settledAt),
        updatedAt: toSafeDate(data.updatedAt),
      } as CourierSettlement;
    });
    callback(list);
  }, (err) => {
    console.warn("Courier settlements subscription warning:", err);
    callback([]);
  });
};

export const confirmCourierSettlement = async (
  settlement: Omit<CourierSettlement, 'id' | 'recordType' | 'updatedAt' | 'settledAt'>
): Promise<string> => {
  await ensureAuth();
  if (!auth.currentUser) {
    throw new Error("Tasdiqlash uchun tizimga kirish talab qilinadi");
  }
  const docId = buildCourierSettlementDocId(settlement.courierId, settlement.dateKey);
  const docRef = doc(db, 'settings', docId);
  const payload = cleanForInsert({
    ...settlement,
    recordType: 'kirim_chiqim_courier',
    status: 'settled',
  });
  await setDoc(docRef, {
    ...payload,
    settledAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return docId;
};

export const reopenCourierSettlement = async (
  courierId: string,
  dateKey: string
): Promise<void> => {
  await ensureAuth();
  if (!auth.currentUser) {
    throw new Error("Qayta ochish uchun tizimga kirish talab qilinadi");
  }
  const docId = buildCourierSettlementDocId(courierId, dateKey);
  const docRef = doc(db, 'settings', docId);
  await setDoc(docRef, {
    recordType: 'kirim_chiqim_courier',
    courierId,
    dateKey,
    status: 'unsettled',
    paidAmount: 0,
    updatedAt: serverTimestamp(),
  }, { merge: true });
};






