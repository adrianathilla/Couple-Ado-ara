import confetti from 'canvas-confetti';
import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import {
  closeWaitingRoom,
  incrementMyUserStats,
  mutateRoomTransaction,
  recordCompletedMatch,
  requestRoomRematch,
  subscribeRoom,
  updateGameRoomState,
} from '../../services/multiplayer/multiplayerService';
import { CoupleRoom, GameId, GameRoom, PlayMode, UserProfile } from '../../types/duo';

export function useMultiplayerGameRoom<TState extends Record<string, unknown>>(params: {
  mode: PlayMode;
  roomId?: string;
  gameId: GameId;
  gameName: string;
  initialLocalState: TState;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}) {
  const { mode, roomId, gameId, gameName, initialLocalState, user, partner, couple, onLocalMatchEnd } = params;
  const [room, setRoom] = useState<GameRoom<TState> | null>(null);
  const [localState, setLocalState] = useState<TState>(initialLocalState);
  const [localTurnUid, setLocalTurnUid] = useState<string>(user.uid);
  const [localWinnerUid, setLocalWinnerUid] = useState<string>('');
  const [localStatus, setLocalStatus] = useState<'playing' | 'finished'>('playing');
  const [roundCounter, setRoundCounter] = useState(1);
  const recordedRef = useRef('');

  const p1Uid = user.uid;
  const p2Uid = mode === 'online' ? room?.playerIds.find((id) => id !== user.uid) || 'waiting' : 'partner_local';

  useEffect(() => {
    if (mode !== 'online' || !roomId) return;
    return subscribeRoom<TState>(roomId, (next) => setRoom(next));
  }, [mode, roomId]);

  const activeState = mode === 'online' ? room?.gameState : localState;
  const status = mode === 'online' ? room?.status || 'waiting' : localStatus;
  const currentTurnUid = mode === 'online' ? room?.currentTurnUid || '' : localTurnUid;
  const winnerUid = mode === 'online' ? room?.winnerUid || '' : localWinnerUid;

  const p1Name = user.nickname;
  const p2Name = partner?.nickname || user.partnerName || (mode === 'online' ? 'Pasangan' : 'Pasangan (Lokal)');

  const isCancelled = mode === 'online' && room?.status === 'finished' && room?.winnerUid === 'cancelled';
  const isWaitingLobby = mode === 'online' && (!room || room.status === 'waiting');

  // Trigger win FX and Firestore recording once per match
  useEffect(() => {
    if (status !== 'finished' || !winnerUid || winnerUid === 'cancelled') return;
    const key = mode === 'online' ? `${room?.roomId}_${roundCounter}_${String(room?.updatedAt)}` : `local_${roundCounter}`;
    if (recordedRef.current === key) return;
    recordedRef.current = key;

    if (winnerUid === user.uid || winnerUid === 'tie') {
      audioEngine.playWin();
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.68 } });
    } else {
      audioEngine.playLose();
    }

    const winnerName = winnerUid === 'tie' ? 'Seri' : winnerUid === user.uid ? p1Name : p2Name;

    if (mode === 'online' && room && couple) {
      incrementMyUserStats(user.uid, gameId, winnerUid === user.uid).catch(() => {});
      if (room.hostUid === user.uid) {
        recordCompletedMatch({
          couple,
          matchId: `${gameId}_${room.roomId}_${Date.now()}`,
          gameId,
          gameName,
          winnerUid,
          winnerName,
          rewardCoins: 30,
          rewardXp: 25,
        }).catch(() => {});
      }
    } else if (mode === 'same_device') {
      onLocalMatchEnd?.(winnerName, {});
    }
  }, [status, winnerUid, mode, room, couple, user.uid, gameId, gameName, p1Name, p2Name, roundCounter, onLocalMatchEnd]);

  const pushState = async (patch: {
    gameState: TState;
    currentTurnUid?: string;
    status?: 'waiting' | 'playing' | 'finished';
    winnerUid?: string;
  }) => {
    if (mode === 'online' && room) {
      await updateGameRoomState(room.roomId, patch);
    } else {
      setLocalState(patch.gameState);
      if (patch.currentTurnUid !== undefined) setLocalTurnUid(patch.currentTurnUid);
      if (patch.status === 'finished') setLocalStatus('finished');
      if (patch.winnerUid !== undefined) setLocalWinnerUid(patch.winnerUid);
    }
  };

  const transactState = async (
    mutator: (latestState: TState, latestRoom?: GameRoom<TState>) => {
      status?: 'waiting' | 'playing' | 'finished';
      currentTurnUid?: string;
      winnerUid?: string;
      gameState: TState;
    } | null
  ) => {
    if (mode === 'online' && room) {
      await mutateRoomTransaction<TState>(room.roomId, (latest) => mutator(latest.gameState, latest));
    } else {
      setLocalState((prev) => {
        const res = mutator(prev);
        if (!res) return prev;
        if (res.currentTurnUid !== undefined) setLocalTurnUid(res.currentTurnUid);
        if (res.status === 'finished') setLocalStatus('finished');
        if (res.winnerUid !== undefined) setLocalWinnerUid(res.winnerUid);
        return res.gameState;
      });
    }
  };

  const rematch = async (freshState: TState) => {
    setRoundCounter((c) => c + 1);
    if (mode === 'online' && room) {
      await requestRoomRematch(room.roomId, freshState, room.hostUid);
    } else {
      setLocalState(freshState);
      setLocalTurnUid(p1Uid);
      setLocalWinnerUid('');
      setLocalStatus('playing');
    }
  };

  const cancelRoom = async () => {
    if (mode === 'online' && room) {
      await closeWaitingRoom(room.roomId);
    }
  };

  return {
    room,
    state: activeState,
    status,
    currentTurnUid,
    winnerUid,
    p1Uid,
    p2Uid,
    p1Name,
    p2Name,
    isWaitingLobby,
    isCancelled,
    isMyTurn: mode === 'online' ? status === 'playing' && currentTurnUid === user.uid : status === 'playing',
    pushState,
    transactState,
    rematch,
    cancelRoom,
  };
}
