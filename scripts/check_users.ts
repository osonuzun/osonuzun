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

async function check() {
  console.log("Fetching users from Firestore...");
  const snap = await getDocs(collection(db, 'users'));
  console.log(`Total user docs in Firestore: ${snap.size}`);
  snap.forEach(d => {
    console.log(`ID: ${d.id} =>`, JSON.stringify(d.data()));
  });
  process.exit(0);
}

check().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
