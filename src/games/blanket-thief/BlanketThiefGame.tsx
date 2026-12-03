import { ArrowLeft, RefreshCw } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface BlanketItem {
  id: string;
  kind: 'blanket' | 'pillow' | 'alarm' | 'cactus';
  label: string;
  symbol: string;
  points: number;
  slot: number;
}

interface BlanketRoomState extends Record<string, unknown> {
  scores: Record<string, number>;
  items: BlanketItem[];
  endsAt: number;
  lastClaim: string;
}

const ITEM_TYPES: Omit<BlanketItem, 'id' | 'slot'>[] = [
  { kind: 'blanket', label: 'Selimut Hangat', symbol: '🛏️', points: 10 },
  { kind: 'pillow', label: 'Bantal Hati', symbol: '🩷', points: 20 },
  { kind: 'alarm', label: 'Jam Weker', symbol: '⏰', points: -15 },
  { kind: 'cactus', label: 'Kaktus', symbol: '🌵', points: -15 },
];

const DURATION_MS = 30_000;

function generateWaveItems(): BlanketItem[] {
  const next: BlanketItem[] = [];
  const usedSlots = new Set<number>();
  for (let i = 0; i < 4; i++) {
    const slot = Math.floor(Math.random() * 9);
    if (usedSlots.has(slot)) continue;
    usedSlots.add(slot);
    const template = ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
    next.push({ ...template, id: `${Date.now()}_${i}_${slot}`, slot });
  }
  return next;
}

export function createInitialBlanketThiefState(p1: string, p2: string): BlanketRoomState {
  return {
    scores: { [p1]: 0, [p2]: 0 },
    items: generateWaveItems(),
    endsAt: 0,
    lastClaim: 'Rebut selimut & bantal tercepat dari kasur yang sama!',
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

export const BlanketThiefGame: React.FC<Props> = ({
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
  } = useMultiplayerGameRoom<BlanketRoomState>({
    mode,
    roomId,
    gameId: 'blanket-thief',
    gameName: 'Blanket Thief',
    initialLocalState: createInitialBlanketThiefState(user.uid, 'partner_local'),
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

  // Initialize endsAt once game enters playing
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

  // Host spawns shared item waves & checks timer expiry
  useEffect(() => {
    if (status !== 'playing' || !state || !state.endsAt) return;
    if (mode === 'online' && room && room.hostUid !== user.uid) return;

    const spawner = window.setInterval(() => {
      transactState((latest, latestRoom) => {
        if (latestRoom && latestRoom.status !== 'playing') return null;
        if (!latest.endsAt) return null;
        const a = latestRoom?.playerIds[0] || pA;
        const b = latestRoom?.playerIds[1] || pB;

        if (Date.now() >= latest.endsAt) {
          const sA = latest.scores[a] || 0;
          const sB = latest.scores[b] || 0;
          const winner = sA === sB ? 'tie' : sA > sB ? a : b;
          return {
            status: 'finished',
            winnerUid: winner,
            gameState: { ...latest, items: [] },
          };
        }

        // In same_device mode, rival steals a good item periodically for challenge
        let nextScores = { ...latest.scores };
        let nextClaim = latest.lastClaim;
        if (mode === 'same_device') {
          const good = latest.items.find((it) => it.points > 0);
          if (good && Math.random() < 0.55) {
            nextScores = { ...nextScores, [b]: (nextScores[b] || 0) + good.points };
            nextClaim = `${nameB} menarik ${good.symbol} (+${good.points})!`;
          }
        }

        return {
          gameState: {
            ...latest,
            scores: nextScores,
            items: generateWaveItems(),
            lastClaim: nextClaim,
          },
        };
      });
    }, 1050);

    return () => window.clearInterval(spawner);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state?.endsAt, mode, room?.hostUid, user.uid]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Blanket Thief"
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

  const handleTapItem = async (item: BlanketItem) => {
    if (status !== 'playing' || timeLeft === 0) return;
    if (item.points > 0) audioEngine.playReward();
    else audioEngine.playLose();

    await transactState((latest, latestRoom) => {
      if (latestRoom && latestRoom.status !== 'playing') return null;
      const found = latest.items.find((x) => x.id === item.id);
      if (!found) return null;
      const nextScore = Math.max(0, (latest.scores[myUid] || 0) + found.points);
      return {
        gameState: {
          ...latest,
          items: latest.items.filter((x) => x.id !== found.id),
          scores: { ...latest.scores, [myUid]: nextScore },
          lastClaim: `${myName} merebut ${found.symbol} (${found.points > 0 ? `+${found.points}` : found.points})`,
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Blanket Thief</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            <span className="font-bold text-[#E8624D]">{nameA}</span>: {scoreA} ·{' '}
            <span className="font-bold text-[#6C4D8B]">{nameB}</span>: {scoreB}
          </p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#FADCE4] text-[#9D3B56] tabular-nums">
          {timeLeft}d
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 shadow-sm border border-[#2B2130]/10">
        <p className="text-xs text-center text-[#6E5F74] mb-1">
          Rebut 🛏️ (+10) & 🩷 (+20), hindari ⏰ & 🌵 (-15)!
        </p>
        <p className="text-xs text-center font-semibold text-[#2B2130] mb-4 min-h-[18px]">
          {state.lastClaim}
        </p>

        <div className="grid grid-cols-3 gap-3 max-w-xs mx-auto">
          {Array.from({ length: 9 }).map((_, slot) => {
            const item = state.items.find((x) => x.slot === slot);
            return (
              <button
                key={slot}
                type="button"
                disabled={!item || status !== 'playing' || timeLeft === 0}
                onClick={() => item && handleTapItem(item)}
                className={`aspect-square rounded-2xl border flex flex-col items-center justify-center transition-transform ${
                  item
                    ? 'bg-[#FFE2CE] border-[#FF7F6B]/40 shadow-sm active:scale-90 cursor-pointer'
                    : 'bg-[#FFF9F2] border-[#2B2130]/10 cursor-default'
                }`}
              >
                {item && (
                  <>
                    <span className="text-3xl">{item.symbol}</span>
                    <span className="text-[10px] font-bold text-[#2B2130] mt-1">
                      {item.points > 0 ? `+${item.points}` : item.points}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {status === 'finished' && (
          <div className="mt-5 text-center">
            <p className="font-display font-bold text-base text-[#2B2130]">
              {winnerUid === 'tie'
                ? 'Seri! Kalian sama cepat!'
                : winnerUid === pA
                  ? `${nameA} Raja Selimut!`
                  : `${nameB} Raja Selimut!`}
            </p>
            <p className="text-xs text-[#6E5F74] mt-1 tabular-nums">
              {nameA}: {scoreA} poin · {nameB}: {scoreB} poin
            </p>
            <button
              type="button"
              onClick={() => rematch(createInitialBlanketThiefState(pA, pB))}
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
