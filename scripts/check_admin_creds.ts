import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, collection, getDocs } from 'firebase/firestore';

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
  const docSnap = await getDoc(doc(db, 'settings', 'admin_credentials'));
  console.log("settings/admin_credentials:", docSnap.exists() ? docSnap.data() : 'NOT FOUND');

  const subSnap = await getDocs(collection(db, 'sub_admins'));
  console.log(`sub_admins count: ${subSnap.size}`);
  subSnap.forEach(d => {
    console.log(`sub_admin ${d.id}:`, d.data());
  });

  process.exit(0);
}

check().catch(console.error);
