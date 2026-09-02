import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, updateDoc, getDocs, collection, deleteDoc } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, updatePassword } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyCV0uxMUvUMfGOvUILjQYHSOR8O-mcF1zc",
  authDomain: "uzun-shop.firebaseapp.com",
  projectId: "uzun-shop",
  storageBucket: "uzun-shop.firebasestorage.app",
  messagingSenderId: "896257237023",
  appId: "1:896257237023:web:8f4f485a7c01f42d46f52a"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

async function syncAuthUser(email: string, pass: string) {
  try {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    console.log(`Auth user ${email} logged in OK.`);
  } catch (err: any) {
    if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
      try {
        await createUserWithEmailAndPassword(auth, email, pass);
        console.log(`Auth user ${email} CREATED with password ${pass}.`);
      } catch (cErr: any) {
        console.log(`Could not create auth user ${email}:`, cErr.message);
      }
    } else {
      console.log(`Auth signIn err for ${email}:`, err.message);
    }
  }
}

async function fix() {
  console.log("1. Setting admin_credentials in Firestore...");
  await setDoc(doc(db, 'settings', 'admin_credentials'), {
    username: 'min1',
    password: 'min1',
    name: 'Bosh Administrator',
    email: 'azizbekf19@gmail.com',
    phone: '+998 90 108 35 50',
    deletePin: 'min1',
    deliveryFee: 6900,
    allowCash: true,
    allowCard: true,
  }, { merge: true });

  console.log("2. Ensuring sub_admin min2 exists...");
  const subSnap = await getDocs(collection(db, 'sub_admins'));
  let min2Found = false;
  for (const d of subSnap.docs) {
    if (d.data().username === 'min2') {
      min2Found = true;
      await updateDoc(doc(db, 'sub_admins', d.id), {
        username: 'min2',
        password: 'min2',
        name: 'Yordamchi Admin (min2)',
        permissions: {
          addStore: true,
          addProduct: true,
          manageOrders: true,
          manageUsers: true,
          manageReceipts: true,
          manageChats: true,
          viewRatings: true,
          manageSettings: false,
        }
      });
      console.log(`Updated sub_admin min2 doc ${d.id}`);
    }
  }
  if (!min2Found) {
    await setDoc(doc(db, 'sub_admins', 'min2_subadmin'), {
      username: 'min2',
      password: 'min2',
      name: 'Yordamchi Admin (min2)',
      phone: '+998 90 000 00 02',
      createdAt: new Date().toISOString(),
      permissions: {
        addStore: true,
        addProduct: true,
        manageOrders: true,
        manageUsers: true,
        manageReceipts: true,
        manageChats: true,
        viewRatings: true,
        manageSettings: false,
      }
    });
    console.log("Created sub_admin min2");
  }

  console.log("3. Updating User 4 and User 5 to normal customers...");
  // User 4 (phone 998222222222)
  const snap = await getDocs(collection(db, 'users'));
  for (const d of snap.docs) {
    const data = d.data();
    const clean = (data.cleanPhone || data.phone || '').replace(/\D/g, '');
    
    // User 4: phone ends with 22222222
    if (clean.includes('22222222') || data.email === 'admin@admin.com') {
      const u4Data = {
        firstName: 'Mijoz',
        lastName: 'To\'rtinchi',
        phone: '+998 (22) 222-22-22',
        cleanPhone: '998222222222',
        email: '998222222222@online-market.uz',
        password: 'botbot1',
        role: 'user',
        isBlocked: false,
        forgotPasswordRequested: false,
      };
      console.log(`Updating User 4 [${d.id}] to:`, u4Data);
      await setDoc(doc(db, 'users', d.id), u4Data, { merge: true });
      await syncAuthUser('998222222222@online-market.uz', 'botbot1');
    }

    // User 5: phone ends with 11111111
    if (clean.includes('11111111')) {
      const u5Data = {
        firstName: 'Mijoz',
        lastName: 'Beshinchi',
        phone: '+998 (11) 111-11-11',
        cleanPhone: '998111111111',
        email: '998111111111@online-market.uz',
        password: '112233',
        role: 'user',
        isBlocked: false,
        forgotPasswordRequested: false,
      };
      console.log(`Updating User 5 [${d.id}] to:`, u5Data);
      await setDoc(doc(db, 'users', d.id), u5Data, { merge: true });
      await syncAuthUser('998111111111@online-market.uz', '112233');
    }

    // User 1: 998901083551
    if (clean.includes('901083551')) {
      await syncAuthUser('998901083551@online-market.uz', '112233');
    }
    // User 2: 998222222221
    if (clean.includes('22222221')) {
      await syncAuthUser('998222222221@online-market.uz', 'Azizbek');
    }
    // User 3: 998111111122
    if (clean.includes('11111122')) {
      await syncAuthUser('998111111122@online-market.uz', '112233');
    }
  }

  console.log("Database update completed!");
  process.exit(0);
}

fix().catch(console.error);
