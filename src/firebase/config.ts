import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  setLogLevel,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyDXtqQiUlfl7FO5b8OYU7YBE5J4zAEKHeo",
  authDomain: "osonuzun1.firebaseapp.com",
  projectId: "osonuzun1",
  storageBucket: "osonuzun1.firebasestorage.app",
  messagingSenderId: "48275177804",
  appId: "1:48275177804:web:7711d411086daa74844fe9"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Suppress excessive retry warnings from Firestore WebChannel offline/reconnect
setLogLevel('silent');

export const db = initializeFirestore(app, {
  experimentalForceLongPolling: true,
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});
export const storage = getStorage(app);

export default app;

