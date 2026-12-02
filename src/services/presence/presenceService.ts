import { collection, doc, onSnapshot, serverTimestamp, setDoc, Timestamp, Unsubscribe } from 'firebase/firestore';
import { PresenceState, PresenceStatus } from '../../types/duo';
import { db, handleFirestoreError, OperationType } from '../firebase/config';

export async function updateMyPresence(
  coupleId: string,
  uid: string,
  payload: {
    status: PresenceStatus;
    currentPage: string;
    activeGame?: string;
    activeRoomId?: string;
  }
): Promise<void> {
  const path = `couples/${coupleId}/presence/${uid}`;
  const clean: Record<string, unknown> = {
    uid,
    status: payload.status,
    currentPage: payload.currentPage.slice(0, 40),
    updatedAt: serverTimestamp(),
  };
  if (payload.activeGame) clean.activeGame = payload.activeGame.slice(0, 40);
  if (payload.activeRoomId) clean.activeRoomId = payload.activeRoomId.slice(0, 128);

  try {
    await setDoc(doc(db, 'couples', coupleId, 'presence', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCouplePresence(
  coupleId: string,
  onPresenceMap: (map: Record<string, PresenceState>) => void
): Unsubscribe {
  const path = `couples/${coupleId}/presence`;
  return onSnapshot(
    collection(db, 'couples', coupleId, 'presence'),
    (snap) => {
      const next: Record<string, PresenceState> = {};
      snap.docs.forEach((d) => {
        next[d.id] = d.data() as PresenceState;
      });
      onPresenceMap(next);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function resolveEffectivePresenceStatus(presence?: PresenceState): {
  status: PresenceStatus;
  label: string;
} {
  if (!presence) return { status: 'offline', label: 'Offline' };
  const ts = presence.updatedAt as Timestamp | undefined;
  const updatedMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
  const ageMs = Date.now() - updatedMs;

  if (presence.status === 'offline' || ageMs > 95_000) {
    return { status: 'offline', label: 'Offline' };
  }
  if (presence.status === 'playing' && presence.activeGame) {
    return { status: 'playing', label: `Sedang bermain ${presence.activeGame}` };
  }
  if (presence.status === 'away') {
    return { status: 'away', label: 'Sedang di halaman lain' };
  }
  return { status: 'online', label: 'Online' };
}
