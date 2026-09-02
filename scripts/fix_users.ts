import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, setDoc, deleteDoc, terminate } from 'firebase/firestore';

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

function formatUzPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const base = digits.startsWith('998') ? digits.slice(3) : digits;
  const d = base.slice(0, 9);
  
  let formatted = '+998';
  if (d.length > 0) formatted += ' (' + d.slice(0, 2);
  if (d.length >= 2) formatted += ') ' + d.slice(2, 5);
  if (d.length >= 5) formatted += '-' + d.slice(5, 7);
  if (d.length >= 7) formatted += '-' + d.slice(7, 9);
  return formatted;
}

async function fixUsers() {
  console.log("Reading users from Firestore...");
  const snap = await getDocs(collection(db, 'users'));
  console.log(`Found ${snap.size} user docs.`);
  
  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    const docId = docSnap.id;
    
    if (!data.firstName && !data.phone && !data.email && !data.cleanPhone) {
      console.log(`Deleting ghost doc: ${docId}`);
      await deleteDoc(doc(db, 'users', docId));
      continue;
    }

    const clean = (data.cleanPhone || data.phone || '').replace(/\D/g, '');
    let standard12 = clean;
    if (clean.length === 9) {
      standard12 = '998' + clean;
    }

    const formattedPhone = formatUzPhone(data.phone || standard12);
    let correctEmail = data.email;
    
    if (data.email && !data.email.includes('@admin.com') && !data.email.includes('@gmail.com')) {
      if (standard12.length === 12) {
        correctEmail = `${standard12}@online-market.uz`;
      }
    } else if (!data.email && standard12.length === 12) {
      correctEmail = `${standard12}@online-market.uz`;
    }

    const updatedData = {
      firstName: data.firstName || 'Mijoz',
      lastName: data.lastName || '',
      phone: formattedPhone,
      cleanPhone: standard12,
      email: correctEmail,
      password: data.password || '112233',
      role: data.role || (correctEmail?.includes('admin') ? 'admin' : 'user'),
      isBlocked: !!data.isBlocked,
      forgotPasswordRequested: !!data.forgotPasswordRequested,
    };

    console.log(`Fixed user [${docId}] => Phone: ${formattedPhone} (${standard12}) | Email: ${correctEmail} | Pass: ${updatedData.password}`);
    await setDoc(doc(db, 'users', docId), updatedData, { merge: true });
  }

  console.log("ALL USERS NORMALIZED SUCCESSFULLY!");
  await terminate(db);
  process.exit(0);
}

fixUsers().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
