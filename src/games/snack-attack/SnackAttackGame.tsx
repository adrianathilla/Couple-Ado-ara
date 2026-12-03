import { ArrowLeft, RefreshCw } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface SnackTile {
  id: string;
  symbol: string;
  name: string;
}

const SNACKS: SnackTile[] = [
  { id: 'donut', symbol: '🍩', name: 'Donat' },
  { id: 'boba', symbol: '🧋', name: 'Boba' },
  { id: 'strawberry', symbol: '🍓', name: 'Stroberi' },
  { id: 'croissant', symbol: '🥐', name: 'Croissant' },
];
const BONUS_CAKE: SnackTile = { id: 'cake', symbol: '🍰', name: 'Kue Bonus' };
const BAD_CHILI: SnackTile = { id: 'chili', symbol: '🌶️', name: 'Cabai Pedas' };

interface SnackRoomState extends Record<string, unknown> {
  scores: Record<string, number>;
  target: SnackTile;
  board: SnackTile[];
  waveId: number;
  endsAt: number;
  lastNote: string;
}

const DURATION_MS = 30_000;

function rollSharedBoard(nextTarget: SnackTile): SnackTile[] {
  const pool = [...SNACKS, BONUS_CAKE, BAD_CHILI];
  const next: SnackTile[] = Array.from({ length: 9 }, () => pool[Math.floor(Math.random() * pool.length)]);
  next[Math.floor(Math.random() * 9)] = nextTarget;
  return next;
}

export function createInitialSnackAttackState(p1: string, p2: string): SnackRoomState {
  const target = SNACKS[0];
  return {
    scores: { [p1]: 0, [p2]: 0 },
    target,
    board: rollSharedBoard(target),
    waveId: 1,
    endsAt: 0,
    lastNote: 'Siapa tercepat tap camilan target yang muncul!',
  };
}

interface Props {
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}

export const SnackAttackGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const {
    room,
    state,
    status,
    winnerUid,
    p1Uid,
    p2Uid,
    p1Name,
    p2Name,
    isWaitingLobby,
    isCancelled,
    transactState,
    rematch,
    cancelRoom,
  } = useMultiplayerGameRoom<SnackRoomState>({
    mode,
    roomId,
    gameId: 'snack-attack',
    gameName: 'Snack Attack',
    initialLocalState: createInitialSnackAttackState(user.uid, 'partner_local'),
    user,
    partner,
    couple,
    onLocalMatchEnd,
  });

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;
  const nameA = pA === user.uid ? p1Name : p2Name;
  const nameB = pB === user.uid ? p1Name : p2Name;

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [status]);

  // Host sets shared endsAt on game start
  useEffect(() => {
    if (status !== 'playing' || !state) return;
    if (state.endsAt && state.endsAt > 0) return;
    if (mode === 'online' && room && room.hostUid !== user.uid) return;

    transactState((latest, latestRoom) => {
      if (latest.endsAt && latest.endsAt > 0) return null;
      const a = latestRoom?.playerIds[0] || pA;
      const b = latestRoom?.playerIds[1] || pB;
      return {
        gameState: {
          ...latest,
          scores: { [a]: latest.scores[a] || 0, [b]: latest.scores[b] || 0 },
          endsAt: Date.now() + DURATION_MS,
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state?.endsAt, mode, room?.hostUid, user.uid]);

  // Host checks timer end & same_device gentle bot rival
  useEffect(() => {
    if (status !== 'playing' || !state || !state.endsAt) return;
    if (mode === 'online' && room && room.hostUid !== user.uid) return;

    const id = window.setInterval(() => {
      transactState((latest, latestRoom) => {
        if (latestRoom && latestRoom.status !== 'playing') return null;
        if (!latest.endsAt) return null;
        const a = latestRoom?.playerIds[0] || pA;
        const b = latestRoom?.playerIds[1] || pB;

        if (Date.now() >= latest.endsAt) {
          const sA = latest.scores[a] || 0;
          const sB = latest.scores[b] || 0;
          const winner = sA === sB ? 'tie' : sA > sB ? a : b;
          return { status: 'finished', winnerUid: winner, gameState: latest };
        }

        if (mode === 'same_device' && Math.random() < 0.45) {
          const nextTarget = SNACKS[Math.floor(Math.random() * SNACKS.length)];
          return {
            gameState: {
              ...latest,
              scores: { ...latest.scores, [b]: (latest.scores[b] || 0) + 15 },
              target: nextTarget,
              board: rollSharedBoard(nextTarget),
              waveId: latest.waveId + 1,
              lastNote: `${nameB} menyambar ${latest.target.symbol} (+15)!`,
            },
          };
        }
        return null;
      });
    }, 900);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state?.endsAt, mode, room?.hostUid, user.uid]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Snack Attack"
        roomId={room?.roomId || roomId}
        hostUid={room?.hostUid}
        user={user}
        partner={partner}
        isCancelled={isCancelled}
        onCancelRoom={cancelRoom}
        onExit={onExit}
      />
    );
  }

  if (!state) return null;

  const myUid = mode === 'online' ? user.uid : pA;
  const myName = myUid === pA ? nameA : nameB;
  const timeLeft = state.endsAt ? Math.max(0, Math.ceil((state.endsAt - nowMs) / 1000)) : 30;
  const scoreA = state.scores[pA] || 0;
  const scoreB = state.scores[pB] || 0;

  const handlePick = async (tile: SnackTile, waveAtTap: number) => {
    if (status !== 'playing' || timeLeft === 0) return;

    await transactState((latest, latestRoom) => {
      if (latestRoom && latestRoom.status !== 'playing') return null;
      if (latest.waveId !== waveAtTap) return null;

      let delta = -3;
      let nextTarget = latest.target;
      let nextBoard = latest.board;
      let nextWave = latest.waveId;
      let note = `${myName} salah pilih (${tile.symbol} -3)`;

      if (tile.id === latest.target.id) {
        audioEngine.playReward();
        delta = 15;
        nextTarget = SNACKS[Math.floor(Math.random() * SNACKS.length)];
        nextBoard = rollSharedBoard(nextTarget);
        nextWave += 1;
        note = `${myName} tercepat menyambar ${tile.symbol} (+15)!`;
      } else if (tile.id === BONUS_CAKE.id) {
        audioEngine.playReward();
        delta = 25;
        nextBoard = rollSharedBoard(latest.target);
        nextWave += 1;
        note = `${myName} dapat Kue Bonus ${tile.symbol} (+25)!`;
      } else if (tile.id === BAD_CHILI.id) {
        audioEngine.playLose();
        delta = -10;
        nextBoard = rollSharedBoard(latest.target);
        nextWave += 1;
        note = `${myName} kepedasan ${tile.symbol} (-10)!`;
      } else {
        audioEngine.playTap();
      }

      return {
        gameState: {
          ...latest,
          scores: {
            ...latest.scores,
            [myUid]: Math.max(0, (latest.scores[myUid] || 0) + delta),
          },
          target: nextTarget,
          board: nextBoard,
          waveId: nextWave,
          lastNote: note,
        },
      };
    });
  };

  return (
    <div className="max-w-xl mx-auto pb-8">
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#2B2130]/10 text-sm font-medium flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Keluar</span>
        </button>
        <div className="text-center">
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Snack Attack</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            <span className="font-bold text-[#E8624D]">{nameA}</span>: {scoreA} ·{' '}
            <span className="font-bold text-[#6C4D8B]">{nameB}</span>: {scoreB}
          </p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#FFEAD9] text-[#A84E24] tabular-nums">
          {timeLeft}d
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 shadow-sm border border-[#2B2130]/10">
        <div className="p-3.5 rounded-2xl bg-[#FFF9F2] flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-[#2B2130]">Target Rebutan:</span>
          <span className="font-display font-bold text-lg text-[#B9422E]">
            {state.target.symbol} {state.target.name} (+15)
          </span>
        </div>
        <p className="text-xs text-center font-medium text-[#6E5F74] mb-4">{state.lastNote}</p>

        <div className="grid grid-cols-3 gap-3 max-w-xs mx-auto">
          {state.board.map((tile, idx) => (
            <button
              key={`${state.waveId}-${idx}`}
              type="button"
              disabled={status !== 'playing' || timeLeft === 0}
              onClick={() => handlePick(tile, state.waveId)}
              className="aspect-square rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/10 flex flex-col items-center justify-center hover:bg-[#FFEAD9] active:scale-90 transition-transform"
            >
              <span className="text-3xl">{tile.symbol}</span>
              <span className="text-[10px] font-medium text-[#6E5F74] mt-1">{tile.name}</span>
            </button>
          ))}
        </div>

        {status === 'finished' && (
          <div className="mt-5 text-center">
            <p className="font-display font-bold text-base text-[#2B2130]">
              {winnerUid === 'tie'
                ? 'Seri! Sama-sama jago berburu camilan!'
                : winnerUid === pA
                  ? `${nameA} Menang Berburu Camilan!`
                  : `${nameB} Menang Berburu Camilan!`}
            </p>
            <p className="text-xs text-[#6E5F74] mt-1 tabular-nums">
              {nameA}: {scoreA} poin · {nameB}: {scoreB} poin
            </p>
            <button
              type="button"
              onClick={() => rematch(createInitialSnackAttackState(pA, pB))}
              className="mt-3 min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
