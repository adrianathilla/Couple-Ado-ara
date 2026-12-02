import { ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface SizeItem {
  id: string;
  label: string;
  sizeRank: number;
  symbol: string;
}

const LEVELS: SizeItem[][] = [
  [
    { id: 'ant', label: 'Semut', sizeRank: 1, symbol: '🐜' },
    { id: 'cat', label: 'Kucing', sizeRank: 2, symbol: '🐱' },
    { id: 'deer', label: 'Rusa', sizeRank: 3, symbol: '🦌' },
    { id: 'whale', label: 'Paus', sizeRank: 4, symbol: '🐳' },
  ],
  [
    { id: 'grape', label: 'Anggur', sizeRank: 1, symbol: '🍇' },
    { id: 'apple', label: 'Apel', sizeRank: 2, symbol: '🍎' },
    { id: 'melon', label: 'Melon', sizeRank: 3, symbol: '🍈' },
    { id: 'watermelon', label: 'Semangka', sizeRank: 4, symbol: '🍉' },
    { id: 'tree', label: 'Pohon', sizeRank: 5, symbol: '🌳' },
  ],
  [
    { id: 'seed', label: 'Biji', sizeRank: 1, symbol: '🌱' },
    { id: 'tea', label: 'Cangkir', sizeRank: 2, symbol: '☕' },
    { id: 'bag', label: 'Tas', sizeRank: 3, symbol: '🎒' },
    { id: 'bike', label: 'Sepeda', sizeRank: 4, symbol: '🚲' },
    { id: 'car', label: 'Mobil', sizeRank: 5, symbol: '🚗' },
    { id: 'bus', label: 'Bus', sizeRank: 6, symbol: '🚌' },
  ],
];

interface SizeRoomState extends Record<string, unknown> {
  scores: Record<string, number>;
  done: Record<string, boolean>;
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

export const SizeMattersGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const { room, state, status, p1Uid, p2Uid, p1Name, p2Name, pushState, rematch } =
    useMultiplayerGameRoom<SizeRoomState>({
      mode,
      roomId,
      gameId: 'size-matters',
      gameName: 'Size Matters',
      initialLocalState: { scores: { [user.uid]: 0, partner_local: 0 }, done: {} },
      user,
      partner,
      couple,
      onLocalMatchEnd,
    });

  const [levelIdx, setLevelIdx] = useState(0);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [score, setScore] = useState(0);
  const [finishedLocal, setFinishedLocal] = useState(false);

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;

  const shuffled = useMemo(() => {
    const base = [...LEVELS[levelIdx]];
    return base.sort((a, b) => a.label.localeCompare(b.label));
  }, [levelIdx]);

  const expectedNextRank = pickedIds.length + 1;

  const handlePick = async (item: SizeItem) => {
    if (finishedLocal) return;
    if (pickedIds.includes(item.id)) return;

    if (item.sizeRank === expectedNextRank) {
      audioEngine.playCard();
      const nextPicked = [...pickedIds, item.id];
      setPickedIds(nextPicked);
      const nextScore = score + 15;
      setScore(nextScore);

      if (nextPicked.length === LEVELS[levelIdx].length) {
        if (levelIdx + 1 < LEVELS.length) {
          window.setTimeout(() => {
            setLevelIdx((l) => l + 1);
            setPickedIds([]);
          }, 350);
        } else {
          const finalScore = Math.max(20, nextScore - mistakes * 5);
          setScore(finalScore);
          setFinishedLocal(true);
          if (mode === 'online' && room && state) {
            const nextScores = { ...state.scores, [user.uid]: finalScore };
            const nextDone = { ...state.done, [user.uid]: true };
            const allDone = room.playerIds.every((id) => nextDone[id]);
            const winner = allDone
              ? (nextScores[pA] || 0) >= (nextScores[pB] || 0)
                ? pA
                : pB
              : '';
            await pushState({
              status: allDone ? 'finished' : 'playing',
              winnerUid: winner,
              gameState: { scores: nextScores, done: nextDone },
            });
          } else {
            await pushState({
              status: 'finished',
              winnerUid: finalScore >= 180 ? pA : pB,
              gameState: { scores: { [pA]: finalScore, [pB]: 180 }, done: { [pA]: true, [pB]: true } },
            });
          }
        }
      }
    } else {
      audioEngine.playLose();
      setMistakes((m) => m + 1);
    }
  };

  const handleRestart = () => {
    setLevelIdx(0);
    setPickedIds([]);
    setMistakes(0);
    setScore(0);
    setFinishedLocal(false);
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Size Matters</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            Level {levelIdx + 1}/{LEVELS.length} · Salah: {mistakes}
          </p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#EDE4FA] text-[#583A7A] tabular-nums">
          {score} pts
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#2B2130]/10">
        {finishedLocal || status === 'finished' ? (
          <div className="text-center">
            <CheckCircle2 className="w-12 h-12 text-[#389E6B] mx-auto mb-3" />
            <h3 className="font-display font-extrabold text-xl text-[#2B2130]">
              Tantangan Selesai! Skor: {score}
            </h3>
            <p className="text-sm text-[#6E5F74] mt-1">
              {p1Name}: {score} · {p2Name}: {state?.scores[pB] ?? 180}
            </p>
            <button
              type="button"
              onClick={handleRestart}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold text-center text-[#2B2130] mb-5">
              Tap objek secara berurutan dari ukuran <span className="text-[#6C4D8B]">TERKECIL</span> ke <span className="text-[#E8624D]">TERBESAR</span>!
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {shuffled.map((item) => {
                const picked = pickedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={picked}
                    onClick={() => handlePick(item)}
                    className={`min-h-[84px] p-4 rounded-2xl border flex flex-col items-center justify-center transition-all ${
                      picked
                        ? 'bg-[#E4F3EA] border-[#389E6B] opacity-65'
                        : 'bg-[#FFF9F2] border-[#2B2130]/10 hover:border-[#6C4D8B] active:scale-95'
                    }`}
                  >
                    <span className="text-3xl mb-1">{item.symbol}</span>
                    <span className="font-display font-bold text-xs text-[#2B2130]">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
