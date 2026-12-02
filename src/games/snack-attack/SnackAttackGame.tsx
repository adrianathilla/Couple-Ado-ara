import { ArrowLeft, RefreshCw } from 'lucide-react';
import React, { useEffect, useState } from 'react';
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
const BONUS_CAKE = { id: 'cake', symbol: '🍰', name: 'Kue Bonus' };
const BAD_CHILI = { id: 'chili', symbol: '🌶️', name: 'Cabai Pedas' };

interface SnackRoomState extends Record<string, unknown> {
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

export const SnackAttackGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const { room, state, status, p1Uid, p2Uid, p1Name, p2Name, pushState, rematch } =
    useMultiplayerGameRoom<SnackRoomState>({
      mode,
      roomId,
      gameId: 'snack-attack',
      gameName: 'Snack Attack',
      initialLocalState: { scores: { [user.uid]: 0, partner_local: 0 }, done: {} },
      user,
      partner,
      couple,
      onLocalMatchEnd,
    });

  const [target, setTarget] = useState<SnackTile>(SNACKS[0]);
  const [board, setBoard] = useState<SnackTile[]>([]);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(25);
  const [playing, setPlaying] = useState(true);

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;

  const rollBoard = (nextTarget: SnackTile) => {
    const pool = [...SNACKS, BONUS_CAKE, BAD_CHILI];
    const next: SnackTile[] = Array.from({ length: 9 }, () => pool[Math.floor(Math.random() * pool.length)]);
    next[Math.floor(Math.random() * 9)] = nextTarget;
    setBoard(next);
  };

  useEffect(() => {
    rollBoard(SNACKS[0]);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setTimeLeft((s) => {
        if (s <= 1) {
          setPlaying(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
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
      const oppScore = 80;
      pushState({
        status: 'finished',
        winnerUid: score >= oppScore ? pA : pB,
        gameState: { scores: { [pA]: score, [pB]: oppScore }, done: { [pA]: true, [pB]: true } },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const handlePick = (tile: SnackTile) => {
    if (!playing) return;
    if (tile.id === target.id) {
      audioEngine.playReward();
      setScore((s) => s + 15);
      const nextTarget = SNACKS[Math.floor(Math.random() * SNACKS.length)];
      setTarget(nextTarget);
      rollBoard(nextTarget);
    } else if (tile.id === BONUS_CAKE.id) {
      audioEngine.playReward();
      setScore((s) => s + 25);
      rollBoard(target);
    } else if (tile.id === BAD_CHILI.id) {
      audioEngine.playLose();
      setScore((s) => Math.max(0, s - 10));
      rollBoard(target);
    } else {
      audioEngine.playTap();
      setScore((s) => Math.max(0, s - 3));
    }
  };

  const handleRestart = () => {
    setScore(0);
    setTimeLeft(25);
    setPlaying(true);
    const t = SNACKS[0];
    setTarget(t);
    rollBoard(t);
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Snack Attack</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">Skor: {score}</p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#FFEAD9] text-[#A84E24] tabular-nums">
          {timeLeft}d
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 shadow-sm border border-[#2B2130]/10">
        <div className="p-3.5 rounded-2xl bg-[#FFF9F2] flex items-center justify-between mb-4">
          <span className="text-sm font-semibold text-[#2B2130]">Target Menu:</span>
          <span className="font-display font-bold text-lg text-[#B9422E]">
            {target.symbol} {target.name} (+15)
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 max-w-xs mx-auto">
          {board.map((tile, idx) => (
            <button
              key={idx}
              type="button"
              disabled={!playing}
              onClick={() => handlePick(tile)}
              className="aspect-square rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/10 flex flex-col items-center justify-center hover:bg-[#FFEAD9] active:scale-90 transition-transform"
            >
              <span className="text-3xl">{tile.symbol}</span>
              <span className="text-[10px] font-medium text-[#6E5F74] mt-1">{tile.name}</span>
            </button>
          ))}
        </div>

        {!playing && (
          <div className="mt-5 text-center">
            <p className="font-display font-bold text-base text-[#2B2130]">
              {p1Name}: {score} poin · {p2Name}: {state?.scores[pB] ?? 80} poin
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
