import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, limit, query } from 'firebase/firestore';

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

async function checkOrderDetails() {
  const q = query(collection(db, 'orders'), limit(3));
  const snap = await getDocs(q);
  snap.forEach(d => {
    console.log(`Order ${d.id} data:`, JSON.stringify(d.data(), null, 2));
  });
  process.exit(0);
}

checkOrderDetails().catch(console.error);
