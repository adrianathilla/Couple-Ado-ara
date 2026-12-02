import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { computeIslandLevelFromXp } from '../../data/islandCatalog';
import { CoupleRoom, GameId, GameRoom, MatchRecord } from '../../types/duo';
import { db, handleFirestoreError, OperationType } from '../firebase/config';

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `RM-${code}`;
}

export async function createGameRoom<TState extends Record<string, unknown>>(
  couple: CoupleRoom,
  hostUid: string,
  gameId: GameId,
  initialState: TState
): Promise<GameRoom<TState>> {
  const roomId = randomRoomCode();
  const path = `rooms/${roomId}`;
  const roomDoc = {
    roomId,
    coupleId: couple.coupleId,
    gameId,
    hostUid,
    allowedUids: couple.memberIds,
    playerIds: [hostUid],
    status: 'waiting' as const,
    currentTurnUid: hostUid,
    gameState: initialState,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rooms', roomId), roomDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...roomDoc,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function joinGameRoom<TState extends Record<string, unknown>>(
  room: GameRoom<TState>,
  myUid: string,
  updatedGameState?: TState
): Promise<void> {
  if (room.playerIds.includes(myUid)) return;
  const path = `rooms/${room.roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', room.roomId), {
      playerIds: [room.hostUid, myUid],
      status: 'playing',
      currentTurnUid: room.currentTurnUid || room.hostUid,
      gameState: updatedGameState ?? room.gameState,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeRoom<TState = Record<string, unknown>>(
  roomId: string,
  onRoom: (room: GameRoom<TState> | null) => void
): Unsubscribe {
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      onRoom(snap.exists() ? (snap.data() as GameRoom<TState>) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeCoupleRooms(
  myUid: string,
  onRooms: (rooms: GameRoom[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms'),
    where('allowedUids', 'array-contains', myUid),
    limit(12)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as GameRoom)
        .filter((r) => r.status === 'waiting' || r.status === 'playing');
      onRooms(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'rooms');
    }
  );
}

export async function updateGameRoomState<TState extends Record<string, unknown>>(
  roomId: string,
  patch: {
    status?: 'waiting' | 'playing' | 'finished';
    currentTurnUid?: string;
    winnerUid?: string;
    gameState: TState;
  }
): Promise<void> {
  const path = `rooms/${roomId}`;
  const payload: Record<string, unknown> = {
    gameState: patch.gameState,
    updatedAt: serverTimestamp(),
  };
  if (patch.status) payload.status = patch.status;
  if (patch.currentTurnUid !== undefined) payload.currentTurnUid = patch.currentTurnUid;
  if (patch.winnerUid !== undefined) payload.winnerUid = patch.winnerUid;

  try {
    await updateDoc(doc(db, 'rooms', roomId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestRoomRematch<TState extends Record<string, unknown>>(
  roomId: string,
  freshState: TState,
  firstTurnUid: string
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'playing',
      currentTurnUid: firstTurnUid,
      winnerUid: '',
      gameState: freshState,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordCompletedMatch(params: {
  couple: CoupleRoom;
  matchId: string;
  gameId: GameId;
  gameName: string;
  winnerUid: string;
  winnerName: string;
  scores?: Record<string, number>;
  rewardCoins?: number;
  rewardXp?: number;
}): Promise<void> {
  const { couple, matchId, gameId, gameName, winnerUid, winnerName, scores } = params;
  const rewardCoins = params.rewardCoins ?? 30;
  const rewardXp = params.rewardXp ?? 25;

  const matchPath = `couples/${couple.coupleId}/matches/${matchId}`;
  try {
    await setDoc(doc(db, 'couples', couple.coupleId, 'matches', matchId), {
      matchId,
      gameId,
      gameName: gameName.slice(0, 60),
      winnerUid,
      winnerName: winnerName.slice(0, 40),
      ...(scores ? { scores } : {}),
      playedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, matchPath);
  }

  const nextXp = (couple.islandXp || 0) + rewardXp;
  const nextLevel = computeIslandLevelFromXp(nextXp);
  const couplePath = `couples/${couple.coupleId}`;
  try {
    await updateDoc(doc(db, 'couples', couple.coupleId), {
      coins: (couple.coins || 0) + rewardCoins,
      islandXp: nextXp,
      islandLevel: Math.min(8, nextLevel),
      totalGames: (couple.totalGames || 0) + 1,
      totalWins: (couple.totalWins || 0) + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, couplePath);
  }
}

export function subscribeMatchHistory(
  coupleId: string,
  onMatches: (matches: MatchRecord[]) => void
): Unsubscribe {
  const path = `couples/${coupleId}/matches`;
  const q = query(
    collection(db, 'couples', coupleId, 'matches'),
    orderBy('playedAt', 'desc'),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      onMatches(snap.docs.map((d) => d.data() as MatchRecord));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
