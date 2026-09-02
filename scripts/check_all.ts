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

async function checkAll() {
  const collections = ['users', 'orders', 'stores', 'couriers', 'categories', 'products'];
  for (const c of collections) {
    const snap = await getDocs(collection(db, c));
    console.log(`\n=== COLLECTION: ${c} (${snap.size} docs) ===`);
    snap.forEach(d => {
      console.log(`Doc ID: ${d.id} =>`, JSON.stringify(d.data()));
    });
  }
  process.exit(0);
}

checkAll().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
