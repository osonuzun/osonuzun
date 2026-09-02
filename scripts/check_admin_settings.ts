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

async function checkAdmin() {
  const adminDoc = await getDoc(doc(db, 'settings', 'admin'));
  console.log("settings/admin data:", adminDoc.exists() ? JSON.stringify(adminDoc.data()) : 'DOES NOT EXIST');

  const subSnap = await getDocs(collection(db, 'subadmins'));
  console.log(`subadmins collection (${subSnap.size} docs):`);
  subSnap.forEach(d => {
    console.log(`SubAdmin ${d.id}:`, JSON.stringify(d.data()));
  });

  process.exit(0);
}

checkAdmin().catch(console.error);
