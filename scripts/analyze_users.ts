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

async function analyze() {
  const snap = await getDocs(collection(db, 'users'));
  console.log(`Total user docs: ${snap.size}`);
  
  const users: any[] = [];
  snap.forEach(d => {
    users.push({ id: d.id, ...d.data() });
  });

  users.forEach((u, i) => {
    console.log(`\n--- User ${i + 1} (Doc ID: ${u.id}) ---`);
    console.log(`Name: "${u.firstName}" "${u.lastName}"`);
    console.log(`Phone: "${u.phone}" | CleanPhone: "${u.cleanPhone}"`);
    console.log(`Email: "${u.email}"`);
    console.log(`Role: "${u.role}"`);
    console.log(`Password: "${u.password}"`);
    console.log(`IsBlocked: ${u.isBlocked}`);
    console.log(`CreatedAt:`, u.createdAt);
  });

  process.exit(0);
}

analyze().catch(console.error);
