import { ArrowLeft, RefreshCw } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface BlanketItem {
  id: number;
  kind: 'blanket' | 'pillow' | 'alarm' | 'cactus';
  label: string;
  symbol: string;
  points: number;
  slot: number;
}

interface BlanketRoomState extends Record<string, unknown> {
  scores: Record<string, number>;
  done: Record<string, boolean>;
}

const ITEM_TYPES: Omit<BlanketItem, 'id' | 'slot'>[] = [
  { kind: 'blanket', label: 'Selimut Hangat', symbol: '🛏️', points: 10 },
  { kind: 'pillow', label: 'Bantal Hati', symbol: '🩷', points: 20 },
  { kind: 'alarm', label: 'Jam Weker', symbol: '⏰', points: -15 },
  { kind: 'cactus', label: 'Kaktus', symbol: '🌵', points: -15 },
];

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
  const { room, state, status, p1Uid, p2Uid, p1Name, p2Name, pushState, rematch } =
    useMultiplayerGameRoom<BlanketRoomState>({
      mode,
      roomId,
      gameId: 'blanket-thief',
      gameName: 'Blanket Thief',
      initialLocalState: { scores: { [user.uid]: 0, partner_local: 0 }, done: {} },
      user,
      partner,
      couple,
      onLocalMatchEnd,
    });

  const [items, setItems] = useState<BlanketItem[]>([]);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(25);
  const [playing, setPlaying] = useState(true);

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setTimeLeft((s) => {
        if (s <= 1) {
          setPlaying(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (!playing) return;
    const spawner = window.setInterval(() => {
      const next: BlanketItem[] = [];
      const usedSlots = new Set<number>();
      for (let i = 0; i < 3; i++) {
        const slot = Math.floor(Math.random() * 9);
        if (usedSlots.has(slot)) continue;
        usedSlots.add(slot);
        const template = ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
        next.push({ ...template, id: Date.now() + i, slot });
      }
      setItems(next);
    }, 850);
    return () => window.clearInterval(spawner);
  }, [playing]);

  useEffect(() => {
    if (playing || status === 'finished' || !state) return;
    if (mode === 'online' && room) {
      const nextScores = { ...state.scores, [user.uid]: score };
      const nextDone = { ...state.done, [user.uid]: true };
      const allDone = room.playerIds.every((id) => nextDone[id]);
      const winner = allDone
        ? (nextScores[pA] || 0) === (nextScores[pB] || 0)
          ? 'tie'
          : (nextScores[pA] || 0) > (nextScores[pB] || 0)
            ? pA
            : pB
        : '';
      pushState({
        status: allDone ? 'finished' : 'playing',
        winnerUid: winner,
        gameState: { scores: nextScores, done: nextDone },
      });
    } else {
      const partnerTarget = 75;
      const winner = score === partnerTarget ? 'tie' : score > partnerTarget ? pA : pB;
      pushState({
        status: 'finished',
        winnerUid: winner,
        gameState: { scores: { [pA]: score, [pB]: partnerTarget }, done: { [pA]: true, [pB]: true } },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const handleTapItem = (item: BlanketItem) => {
    if (!playing) return;
    if (item.points > 0) audioEngine.playReward();
    else audioEngine.playLose();
    setScore((s) => Math.max(0, s + item.points));
    setItems((prev) => prev.filter((x) => x.id !== item.id));
  };

  const handleRestart = () => {
    setScore(0);
    setTimeLeft(25);
    setPlaying(true);
    setItems([]);
    rematch({ scores: { [pA]: 0, [pB]: 0 }, done: {} });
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
          <p className="text-xs text-[#6E5F74] tabular-nums">Skor Kamu: {score}</p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#FADCE4] text-[#9D3B56] tabular-nums">
          {timeLeft}d
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 shadow-sm border border-[#2B2130]/10">
        <p className="text-xs text-center text-[#6E5F74] mb-4">
          Ambil 🛏️ (+10) & 🩷 (+20), hindari ⏰ & 🌵 (-15)!
        </p>

        <div className="grid grid-cols-3 gap-3 max-w-xs mx-auto">
          {Array.from({ length: 9 }).map((_, slot) => {
            const item = items.find((x) => x.slot === slot);
            return (
              <button
                key={slot}
                type="button"
                disabled={!item || !playing}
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

        {!playing && (
          <div className="mt-5 text-center">
            <p className="font-display font-bold text-base text-[#2B2130]">
              Waktu Habis! Skor Akhir: {score}
              {mode === 'online' && state?.done[pB] ? ` · ${p2Name}: ${state.scores[pB] ?? 0}` : ''}
              {mode === 'same_device' ? ` (Target ${p2Name}: 75)` : ''}
            </p>
            <button
              type="button"
              onClick={handleRestart}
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
