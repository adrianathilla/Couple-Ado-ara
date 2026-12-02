import { doc, getDoc, onSnapshot, serverTimestamp, Unsubscribe, writeBatch } from 'firebase/firestore';
import { CoupleRoom, UserProfile } from '../../types/duo';
import { db, handleFirestoreError, OperationType } from '../firebase/config';

function generateCryptoToken(length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateInviteCode(): string {
  return `DUO-${generateCryptoToken(6)}`;
}

export function generateCoupleId(): string {
  return `cpl_${generateCryptoToken(12).toLowerCase()}`;
}

export async function createCoupleRoom(user: UserProfile): Promise<CoupleRoom> {
  const coupleId = generateCoupleId();
  const inviteCode = generateInviteCode();
  const today = new Date().toISOString().slice(0, 10);

  const batch = writeBatch(db);
  const coupleRef = doc(db, 'couples', coupleId);
  const inviteRef = doc(db, 'invites', inviteCode);
  const userRef = doc(db, 'users', user.uid);

  const coupleData = {
    coupleId,
    ownerId: user.uid,
    memberIds: [user.uid],
    inviteCode,
    inviteActive: true,
    islandLevel: 1,
    islandXp: 0,
    coins: 120,
    unlockedDecorations: ['sakura-tree'],
    placedDecorations: ['sakura-tree'],
    streakCount: 1,
    bestStreak: 1,
    lastActivityDate: today,
    totalGames: 0,
    totalWins: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(coupleRef, coupleData);
  batch.set(inviteRef, {
    inviteCode,
    coupleId,
    ownerId: user.uid,
    ownerNickname: user.nickname.slice(0, 40),
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.update(userRef, {
    coupleId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `couples/${coupleId}`);
  }

  return {
    ...coupleData,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function joinCoupleByCode(
  user: UserProfile,
  rawCode: string
): Promise<{ coupleId: string; ownerNickname: string }> {
  const inviteCode = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9\-]{6,16}$/.test(inviteCode)) {
    throw new Error('Format kode undangan tidak valid.');
  }

  const inviteRef = doc(db, 'invites', inviteCode);
  let inviteSnap;
  try {
    inviteSnap = await getDoc(inviteRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `invites/${inviteCode}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Kode undangan tidak ditemukan. Periksa kembali kode dari pasanganmu.');
  }

  const invite = inviteSnap.data() as {
    inviteCode: string;
    coupleId: string;
    ownerId: string;
    ownerNickname: string;
    active: boolean;
  };

  if (!invite.active) {
    throw new Error('Kode undangan ini sudah dipakai atau dibatalkan.');
  }
  if (invite.ownerId === user.uid) {
    throw new Error('Kamu tidak bisa bergabung ke room milikmu sendiri.');
  }

  const coupleRef = doc(db, 'couples', invite.coupleId);
  const userRef = doc(db, 'users', user.uid);

  const batch = writeBatch(db);
  batch.update(coupleRef, {
    memberIds: [invite.ownerId, user.uid],
    inviteActive: false,
    updatedAt: serverTimestamp(),
  });
  batch.update(inviteRef, {
    active: false,
  });
  batch.update(userRef, {
    coupleId: invite.coupleId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `couples/${invite.coupleId}`);
  }

  return {
    coupleId: invite.coupleId,
    ownerNickname: invite.ownerNickname,
  };
}

export async function regenerateInviteCode(
  couple: CoupleRoom,
  ownerNickname: string
): Promise<string> {
  const newCode = generateInviteCode();
  const batch = writeBatch(db);

  if (couple.inviteCode) {
    batch.update(doc(db, 'invites', couple.inviteCode), { active: false });
  }
  batch.set(doc(db, 'invites', newCode), {
    inviteCode: newCode,
    coupleId: couple.coupleId,
    ownerId: couple.ownerId,
    ownerNickname: ownerNickname.slice(0, 40),
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'couples', couple.coupleId), {
    inviteCode: newCode,
    inviteActive: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `couples/${couple.coupleId}`);
  }

  return newCode;
}

export async function revokeInviteCode(couple: CoupleRoom): Promise<void> {
  const batch = writeBatch(db);
  if (couple.inviteCode) {
    batch.update(doc(db, 'invites', couple.inviteCode), { active: false });
  }
  batch.update(doc(db, 'couples', couple.coupleId), {
    inviteActive: false,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `couples/${couple.coupleId}`);
  }
}

export function subscribeCouple(
  coupleId: string,
  onData: (couple: CoupleRoom | null) => void
): Unsubscribe {
  const path = `couples/${coupleId}`;
  return onSnapshot(
    doc(db, 'couples', coupleId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as CoupleRoom) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribePartnerProfile(
  partnerUid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  const path = `users/${partnerUid}`;
  return onSnapshot(
    doc(db, 'users', partnerUid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}
