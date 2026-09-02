import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';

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

async function checkOrders() {
  const snap = await getDocs(collection(db, 'orders'));
  console.log(`Total orders: ${snap.size}`);
  snap.forEach(d => {
    const data = d.data();
    console.log(`Order ${d.id}: Customer: "${data.customerName}", Phone: "${data.customerPhone}", Email: "${data.customerEmail}", UserId: "${data.userId}"`);
  });
  process.exit(0);
}

checkOrders().catch(console.error);
