import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, terminate } from 'firebase/firestore';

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

async function check() {
  console.log("--- ADMIN SETTINGS ---");
  const aDoc = await getDoc(doc(db, 'settings', 'admin_credentials'));
  console.log(aDoc.data());

  console.log("--- SUB ADMINS ---");
  const sSnap = await getDocs(collection(db, 'sub_admins'));
  sSnap.forEach(d => console.log(d.id, d.data()));

  console.log("--- USERS (CUSTOMERS) ---");
  const uSnap = await getDocs(collection(db, 'users'));
  uSnap.forEach(d => {
    const u = d.data();
    console.log(`[${d.id}] Name: ${u.firstName} ${u.lastName} | Phone: ${u.phone} (${u.cleanPhone}) | Email: ${u.email} | Role: ${u.role} | Pass: ${u.password}`);
  });

  await terminate(db);
  process.exit(0);
}

check().catch(console.error);
