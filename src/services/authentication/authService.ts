import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { UserProfile } from '../../types/duo';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/config';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function applyAuthPersistence(remember: boolean) {
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
}

export async function signInWithGoogle(remember = true): Promise<User> {
  await applyAuthPersistence(remember);
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signInWithEmail(email: string, password: string, remember = true): Promise<User> {
  await applyAuthPersistence(remember);
  const res = await signInWithEmailAndPassword(auth, email.trim(), password);
  return res.user;
}

export async function registerWithEmail(email: string, password: string, remember = true): Promise<User> {
  await applyAuthPersistence(remember);
  const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (!res.user.emailVerified) {
    await sendEmailVerification(res.user);
  }
  return res.user;
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function sendResetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createInitialUserProfile(
  firebaseUser: User,
  input: {
    nickname: string;
    avatarId: string;
    color: string;
    birthday?: string;
    partnerName?: string;
  }
): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const nickname = input.nickname.trim().slice(0, 40) || 'Player';
  const avatarId = input.avatarId.slice(0, 40);
  const color = input.color.slice(0, 20);
  const birthday = input.birthday?.trim().slice(0, 20) || '';
  const partnerName = input.partnerName?.trim().slice(0, 40) || '';

  const batch = writeBatch(db);

  const profilePayload: Record<string, unknown> = {
    uid,
    nickname,
    avatarId,
    color,
    totalGames: 0,
    totalWins: 0,
    unoWins: 0,
    ludoWins: 0,
    favoriteGame: 'uno',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (birthday) profilePayload.birthday = birthday;
  if (partnerName) profilePayload.partnerName = partnerName;

  batch.set(doc(db, 'users', uid), profilePayload);
  batch.set(doc(db, 'users', uid, 'private', 'info'), {
    uid,
    email: (firebaseUser.email || 'unknown@duo.local').slice(0, 160),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  return {
    uid,
    nickname,
    avatarId,
    color,
    birthday,
    partnerName,
    totalGames: 0,
    totalWins: 0,
    unoWins: 0,
    ludoWins: 0,
    favoriteGame: 'uno',
  };
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'nickname' | 'avatarId' | 'color' | 'birthday' | 'partnerName' | 'favoriteGame'>>
): Promise<void> {
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.nickname !== undefined) clean.nickname = updates.nickname.trim().slice(0, 40);
  if (updates.avatarId !== undefined) clean.avatarId = updates.avatarId.slice(0, 40);
  if (updates.color !== undefined) clean.color = updates.color.slice(0, 20);
  if (updates.birthday !== undefined) clean.birthday = updates.birthday.trim().slice(0, 20);
  if (updates.partnerName !== undefined) clean.partnerName = updates.partnerName.trim().slice(0, 40);
  if (updates.favoriteGame !== undefined) clean.favoriteGame = updates.favoriteGame.slice(0, 40);

  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensurePrivateEmailDoc(firebaseUser: User): Promise<void> {
  const uid = firebaseUser.uid;
  const ref = doc(db, 'users', uid, 'private', 'info');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: (firebaseUser.email || 'unknown@duo.local').slice(0, 160),
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // non-fatal helper
  }
}
