import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, deleteDoc, terminate } from 'firebase/firestore';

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

async function clean() {
  // Delete duplicate doc VeIzhtomjfSpJvVRtQLNJeh8dqO2
  await deleteDoc(doc(db, 'users', 'VeIzhtomjfSpJvVRtQLNJeh8dqO2'));

  // Fix nxu816fWaSNoLHXQdo36DU2yhHs2 back to phone 998222222221
  await setDoc(doc(db, 'users', 'nxu816fWaSNoLHXQdo36DU2yhHs2'), {
    firstName: 'Azizbek',
    lastName: 'Test',
    phone: '+998 (22) 222-22-21',
    cleanPhone: '998222222221',
    email: '998222222221@online-market.uz',
    password: 'Azizbek',
    role: 'user',
    isBlocked: false,
    forgotPasswordRequested: false,
  }, { merge: true });

  console.log("Cleanup done!");
  await terminate(db);
  process.exit(0);
}

clean().catch(console.error);
