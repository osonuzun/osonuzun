import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
  User,
  updateProfile,
  updateEmail as firebaseUpdateEmail,
  updatePassword as firebaseUpdatePassword
} from 'firebase/auth';
import { auth } from './config';

export const ensureAuth = async (): Promise<User | null> => {
  try {
    await auth.authStateReady();
    if (auth.currentUser) return auth.currentUser;
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (err) {
    console.warn("Could not sign in anonymously:", err);
    return null;
  }
};

export const registerUser = async (email: string, password: string, displayName?: string) => {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName) {
    await updateProfile(userCredential.user, { displayName });
  }
  return userCredential.user;
};

export const loginUser = async (email: string, password: string) => {
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  return userCredential.user;
};

export const logoutUser = async () => {
  await signOut(auth);
};

export const onAuthChange = (callback: (user: User | null) => void) => {
  return onAuthStateChanged(auth, callback);
};

export const updateUserEmail = async (user: User, newEmail: string) => {
  await firebaseUpdateEmail(user, newEmail);
};

export const updateUserPassword = async (user: User, newPassword: string) => {
  await firebaseUpdatePassword(user, newPassword);
};

export const updateUserDisplayName = async (user: User, displayName: string) => {
  await updateProfile(user, { displayName });
};
