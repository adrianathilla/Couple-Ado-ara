import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RefreshCw } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface Point {
  x: number;
  y: number;
}

interface SnakeRoomState extends Record<string, unknown> {
  scores: Record<string, number>;
  finishedBy: Record<string, boolean>;
}

const GRID = 14;

interface Props {
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}

export const SnakeRaceGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const { room, state, status, p1Uid, p2Uid, p1Name, p2Name, pushState, rematch } =
    useMultiplayerGameRoom<SnakeRoomState>({
      mode,
      roomId,
      gameId: 'snake-race',
      gameName: 'Snake Race',
      initialLocalState: { scores: { [user.uid]: 0, partner_local: 0 }, finishedBy: {} },
      user,
      partner,
      couple,
      onLocalMatchEnd,
    });

  const [snakeA, setSnakeA] = useState<Point[]>([
    { x: 3, y: 7 },
    { x: 2, y: 7 },
  ]);
  const [snakeB, setSnakeB] = useState<Point[]>([
    { x: 10, y: 7 },
    { x: 11, y: 7 },
  ]);
  const [food, setFood] = useState<Point>({ x: 7, y: 4 });
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);
  const [timeLeft, setTimeLeft] = useState(40);
  const [running, setRunning] = useState(true);

  const dirARef = useRef<Point>({ x: 1, y: 0 });
  const dirBRef = useRef<Point>({ x: -1, y: 0 });
  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;

  const resetArena = () => {
    setSnakeA([
      { x: 3, y: 7 },
      { x: 2, y: 7 },
    ]);
    setSnakeB([
      { x: 10, y: 7 },
      { x: 11, y: 7 },
    ]);
    dirARef.current = { x: 1, y: 0 };
    dirBRef.current = { x: -1, y: 0 };
    setFood({ x: 7, y: 4 });
    setScoreA(0);
    setScoreB(0);
    setTimeLeft(40);
    setRunning(true);
    rematch({ scores: { [pA]: 0, [pB]: 0 }, finishedBy: {} });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') dirARef.current = { x: 0, y: -1 };
      if (e.key === 'ArrowDown' || e.key === 's') dirARef.current = { x: 0, y: 1 };
      if (e.key === 'ArrowLeft' || e.key === 'a') dirARef.current = { x: -1, y: 0 };
      if (e.key === 'ArrowRight' || e.key === 'd') dirARef.current = { x: 1, y: 0 };
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!running || status === 'finished') return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running, status]);

  useEffect(() => {
    if (!running || status === 'finished') return;
    const tick = window.setInterval(() => {
      setSnakeA((prevA) => {
        const head = {
          x: (prevA[0].x + dirARef.current.x + GRID) % GRID,
          y: (prevA[0].y + dirARef.current.y + GRID) % GRID,
        };
        const hitSelf = prevA.some((p) => p.x === head.x && p.y === head.y);
        if (hitSelf) {
          setRunning(false);
          return prevA;
        }
        const ate = head.x === food.x && head.y === food.y;
        const next = [head, ...prevA];
        if (!ate) next.pop();
        else {
          audioEngine.playReward();
          setScoreA((s) => s + 10);
          setFood({
            x: Math.floor(Math.random() * GRID),
            y: Math.floor(Math.random() * GRID),
          });
        }
        return next;
      });

      // Partner / AI rival snake movement towards food
      setSnakeB((prevB) => {
        const head = prevB[0];
        let nextDir = dirBRef.current;
        if (head.x < food.x) nextDir = { x: 1, y: 0 };
        else if (head.x > food.x) nextDir = { x: -1, y: 0 };
        else if (head.y < food.y) nextDir = { x: 0, y: 1 };
        else if (head.y > food.y) nextDir = { x: 0, y: -1 };
        dirBRef.current = nextDir;

        const nextHead = {
          x: (head.x + nextDir.x + GRID) % GRID,
          y: (head.y + nextDir.y + GRID) % GRID,
        };
        const ate = nextHead.x === food.x && nextHead.y === food.y;
        const next = [nextHead, ...prevB];
        if (!ate) next.pop();
        else {
          setScoreB((s) => s + 10);
          setFood({
            x: Math.floor(Math.random() * GRID),
            y: Math.floor(Math.random() * GRID),
          });
        }
        return next;
      });
    }, 240);

    return () => window.clearInterval(tick);
  }, [running, status, food]);

  // Sync final score when race stops
  useEffect(() => {
    if (running || !state) return;
    if (status === 'finished') return;

    if (mode === 'online' && room) {
      const nextScores = { ...state.scores, [user.uid]: scoreA };
      const nextDone = { ...state.finishedBy, [user.uid]: true };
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
        gameState: { scores: nextScores, finishedBy: nextDone },
      });
    } else {
      const winner = scoreA === scoreB ? 'tie' : scoreA > scoreB ? pA : pB;
      pushState({
        status: 'finished',
        winnerUid: winner,
        gameState: { scores: { [pA]: scoreA, [pB]: scoreB }, finishedBy: { [pA]: true, [pB]: true } },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Snake Race</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            {p1Name}: {scoreA} · {p2Name}: {mode === 'online' ? state?.scores[pB] ?? scoreB : scoreB}
          </p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#E4F3EA] text-[#2A6E49] tabular-nums">
          {timeLeft}d
        </div>
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-[#2B2130]/10">
        <div
          className="grid gap-0.5 bg-[#FFF9F2] p-2 rounded-2xl border border-[#2B2130]/10 aspect-square max-w-[360px] mx-auto"
          style={{ gridTemplateColumns: `repeat(${GRID}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: GRID * GRID }).map((_, idx) => {
            const x = idx % GRID;
            const y = Math.floor(idx / GRID);
            const isA = snakeA.some((p) => p.x === x && p.y === y);
            const isB = snakeB.some((p) => p.x === x && p.y === y);
            const isFood = food.x === x && food.y === y;
            return (
              <div
                key={idx}
                className={`rounded-sm ${
                  isA
                    ? 'bg-[#FF7F6B]'
                    : isB
                      ? 'bg-[#6C4D8B]'
                      : isFood
                        ? 'bg-[#EAB308] rounded-full'
                        : 'bg-white/60'
                }`}
              />
            );
          })}
        </div>

        {/* Mobile Touch D-Pad */}
        {running ? (
          <div className="mt-4 grid grid-cols-3 gap-2 max-w-[200px] mx-auto">
            <div />
            <button
              type="button"
              onClick={() => (dirARef.current = { x: 0, y: -1 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Atas"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => (dirARef.current = { x: -1, y: 0 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Kiri"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => (dirARef.current = { x: 0, y: 1 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Bawah"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => (dirARef.current = { x: 1, y: 0 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Kanan"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="mt-4 text-center">
            <p className="font-display font-bold text-base text-[#2B2130]">
              {scoreA === scoreB ? 'Seri!' : scoreA > scoreB ? `${p1Name} Lebih Cepat!` : `${p2Name} Menang!`}
            </p>
            <button
              type="button"
              onClick={resetArena}
              className="mt-3 min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Balapan Lagi</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
