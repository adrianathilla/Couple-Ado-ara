import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RefreshCw } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface Point {
  x: number;
  y: number;
}

interface SnakeRoomState extends Record<string, unknown> {
  snakes: Record<string, Point[]>;
  dirs: Record<string, Point>;
  food: Point;
  scores: Record<string, number>;
  alive: Record<string, boolean>;
  endsAt: number;
  roundNum: number;
}

const GRID = 14;
const MATCH_DURATION_MS = 45_000;

export function createInitialSnakeRaceState(p1: string, p2: string, roundNum = 1): SnakeRoomState {
  return {
    snakes: {
      [p1]: [
        { x: 3, y: 7 },
        { x: 2, y: 7 },
      ],
      [p2]: [
        { x: 10, y: 7 },
        { x: 11, y: 7 },
      ],
    },
    dirs: {
      [p1]: { x: 1, y: 0 },
      [p2]: { x: -1, y: 0 },
    },
    food: { x: 7, y: 4 },
    scores: { [p1]: 0, [p2]: 0 },
    alive: { [p1]: true, [p2]: true },
    endsAt: 0,
    roundNum,
  };
}

function spawnFoodAvoiding(snakesList: Point[][]): Point {
  for (let attempt = 0; attempt < 40; attempt++) {
    const pt = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    const occupied = snakesList.some((s) => s.some((p) => p.x === pt.x && p.y === pt.y));
    if (!occupied) return pt;
  }
  return { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
}

function isOpposite(a: Point, b: Point): boolean {
  return a.x === -b.x && a.y === -b.y;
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

export const SnakeRaceGame: React.FC<Props> = ({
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
  } = useMultiplayerGameRoom<SnakeRoomState>({
    mode,
    roomId,
    gameId: 'snake-race',
    gameName: 'Snake Race',
    initialLocalState: createInitialSnakeRaceState(user.uid, 'partner_local'),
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
  const localDirARef = useRef<Point>({ x: 1, y: 0 });
  const lastEatCountRef = useRef(0);

  // Synced countdown ticker
  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [status]);

  // Host / Local initializes endsAt as soon as match enters 'playing'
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
          snakes: {
            [a]: latest.snakes[a] || [
              { x: 3, y: 7 },
              { x: 2, y: 7 },
            ],
            [b]: latest.snakes[b] || [
              { x: 10, y: 7 },
              { x: 11, y: 7 },
            ],
          },
          dirs: {
            [a]: latest.dirs[a] || { x: 1, y: 0 },
            [b]: latest.dirs[b] || { x: -1, y: 0 },
          },
          scores: { [a]: latest.scores[a] || 0, [b]: latest.scores[b] || 0 },
          alive: { [a]: latest.alive[a] ?? true, [b]: latest.alive[b] ?? true },
          endsAt: Date.now() + MATCH_DURATION_MS,
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state?.endsAt, mode, room?.hostUid, user.uid]);

  // Sound feedback when total score increases
  useEffect(() => {
    if (!state) return;
    const total = (state.scores[pA] || 0) + (state.scores[pB] || 0);
    if (total > lastEatCountRef.current) {
      audioEngine.playReward();
    }
    lastEatCountRef.current = total;
  }, [state, pA, pB]);

  const changeDirection = (nextDir: Point) => {
    if (status !== 'playing' || !state) return;
    const myKey = mode === 'online' ? user.uid : pA;
    const currentDir = state.dirs[myKey] || { x: 1, y: 0 };
    if (isOpposite(nextDir, currentDir)) return;
    if (nextDir.x === currentDir.x && nextDir.y === currentDir.y) return;

    if (mode === 'same_device') {
      localDirARef.current = nextDir;
      return;
    }

    transactState((latest) => {
      const cur = latest.dirs[myKey] || { x: 1, y: 0 };
      if (isOpposite(nextDir, cur)) return null;
      return {
        gameState: {
          ...latest,
          dirs: { ...latest.dirs, [myKey]: nextDir },
        },
      };
    });
  };

  // Keyboard controls
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') changeDirection({ x: 0, y: -1 });
      if (e.key === 'ArrowDown' || e.key === 's') changeDirection({ x: 0, y: 1 });
      if (e.key === 'ArrowLeft' || e.key === 'a') changeDirection({ x: -1, y: 0 });
      if (e.key === 'ArrowRight' || e.key === 'd') changeDirection({ x: 1, y: 0 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state, mode]);

  // Authoritative simulation tick (Host in online mode, or Local in same_device)
  useEffect(() => {
    if (status !== 'playing' || !state || !state.endsAt) return;
    if (mode === 'online' && room && room.hostUid !== user.uid) return;

    const tickMs = mode === 'online' ? 300 : 230;
    const interval = window.setInterval(() => {
      transactState((latest, latestRoom) => {
        if (latestRoom && latestRoom.status !== 'playing') return null;
        if (!latest.endsAt) return null;

        const a = latestRoom?.playerIds[0] || pA;
        const b = latestRoom?.playerIds[1] || pB;
        const snakeA = [
          ...(latest.snakes[a] || [
            { x: 3, y: 7 },
            { x: 2, y: 7 },
          ]),
        ];
        const snakeB = [
          ...(latest.snakes[b] || [
            { x: 10, y: 7 },
            { x: 11, y: 7 },
          ]),
        ];

        const dirA = mode === 'same_device' ? localDirARef.current : latest.dirs[a] || { x: 1, y: 0 };
        let dirB = latest.dirs[b] || { x: -1, y: 0 };

        // Gentle AI only in same_device mode
        if (mode === 'same_device') {
          const hB = snakeB[0];
          if (hB.x < latest.food.x && !isOpposite({ x: 1, y: 0 }, dirB)) dirB = { x: 1, y: 0 };
          else if (hB.x > latest.food.x && !isOpposite({ x: -1, y: 0 }, dirB)) dirB = { x: -1, y: 0 };
          else if (hB.y < latest.food.y && !isOpposite({ x: 0, y: 1 }, dirB)) dirB = { x: 0, y: 1 };
          else if (hB.y > latest.food.y && !isOpposite({ x: 0, y: -1 }, dirB)) dirB = { x: 0, y: -1 };
        }

        let aliveA = latest.alive[a] ?? true;
        let aliveB = latest.alive[b] ?? true;
        let scoreA = latest.scores[a] || 0;
        let scoreB = latest.scores[b] || 0;
        let nextFood = latest.food;

        let nextSnakeA = snakeA;
        let nextSnakeB = snakeB;

        if (aliveA) {
          const headA = {
            x: (snakeA[0].x + dirA.x + GRID) % GRID,
            y: (snakeA[0].y + dirA.y + GRID) % GRID,
          };
          const hitSelfA = snakeA.slice(0, -1).some((p) => p.x === headA.x && p.y === headA.y);
          if (hitSelfA) {
            aliveA = false;
          } else {
            const ateA = headA.x === nextFood.x && headA.y === nextFood.y;
            nextSnakeA = [headA, ...snakeA];
            if (!ateA) nextSnakeA.pop();
            else {
              scoreA += 10;
              nextFood = spawnFoodAvoiding([nextSnakeA, snakeB]);
            }
          }
        }

        if (aliveB) {
          const headB = {
            x: (snakeB[0].x + dirB.x + GRID) % GRID,
            y: (snakeB[0].y + dirB.y + GRID) % GRID,
          };
          const hitSelfB = snakeB.slice(0, -1).some((p) => p.x === headB.x && p.y === headB.y);
          if (hitSelfB) {
            aliveB = false;
          } else {
            const ateB = headB.x === nextFood.x && headB.y === nextFood.y;
            nextSnakeB = [headB, ...snakeB];
            if (!ateB) nextSnakeB.pop();
            else {
              scoreB += 10;
              nextFood = spawnFoodAvoiding([nextSnakeA, nextSnakeB]);
            }
          }
        }

        const timeUp = Date.now() >= latest.endsAt;
        const bothDead = !aliveA && !aliveB;
        const finished = timeUp || bothDead || (mode === 'online' && (!aliveA || !aliveB));

        let winner = '';
        if (finished) {
          if (aliveA && !aliveB) winner = a;
          else if (aliveB && !aliveA) winner = b;
          else if (scoreA === scoreB) winner = 'tie';
          else winner = scoreA > scoreB ? a : b;
        }

        return {
          status: finished ? 'finished' : 'playing',
          winnerUid: winner,
          gameState: {
            snakes: { [a]: nextSnakeA, [b]: nextSnakeB },
            dirs: { [a]: dirA, [b]: dirB },
            food: nextFood,
            scores: { [a]: scoreA, [b]: scoreB },
            alive: { [a]: aliveA, [b]: aliveB },
            endsAt: latest.endsAt,
            roundNum: latest.roundNum,
          },
        };
      });
    }, tickMs);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state?.endsAt, mode, room?.hostUid, user.uid]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Snake Race"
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

  const snakeA = state.snakes[pA] || [];
  const snakeB = state.snakes[pB] || [];
  const scoreA = state.scores[pA] || 0;
  const scoreB = state.scores[pB] || 0;
  const timeLeft = state.endsAt ? Math.max(0, Math.ceil((state.endsAt - nowMs) / 1000)) : 45;

  const handleRestart = () => {
    localDirARef.current = { x: 1, y: 0 };
    rematch(createInitialSnakeRaceState(pA, pB, (state.roundNum || 1) + 1));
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Snake Race</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            <span className="font-bold text-[#E8624D]">{nameA}</span>: {scoreA} ·{' '}
            <span className="font-bold text-[#6C4D8B]">{nameB}</span>: {scoreB}
          </p>
        </div>
        <div className="text-xs font-mono font-bold px-3 py-2 rounded-xl bg-[#E4F3EA] text-[#2A6E49] tabular-nums">
          {timeLeft}d
        </div>
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-[#2B2130]/10">
        <div className="flex items-center justify-center gap-4 text-xs text-[#6E5F74] mb-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#FF7F6B]" />
            <span>{nameA}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#6C4D8B]" />
            <span>{nameB}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#EAB308]" />
            <span>Bintang (+10)</span>
          </span>
        </div>

        <div
          className="grid gap-0.5 bg-[#FFF9F2] p-2 rounded-2xl border border-[#2B2130]/10 aspect-square max-w-[360px] mx-auto"
          style={{ gridTemplateColumns: `repeat(${GRID}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: GRID * GRID }).map((_, idx) => {
            const x = idx % GRID;
            const y = Math.floor(idx / GRID);
            const isHeadA = snakeA[0]?.x === x && snakeA[0]?.y === y;
            const isHeadB = snakeB[0]?.x === x && snakeB[0]?.y === y;
            const isA = snakeA.some((p) => p.x === x && p.y === y);
            const isB = snakeB.some((p) => p.x === x && p.y === y);
            const isFood = state.food.x === x && state.food.y === y;
            return (
              <div
                key={idx}
                className={`rounded-sm transition-colors ${
                  isHeadA
                    ? 'bg-[#D94A34] ring-1 ring-white'
                    : isA
                      ? 'bg-[#FF7F6B]'
                      : isHeadB
                        ? 'bg-[#4C3268] ring-1 ring-white'
                        : isB
                          ? 'bg-[#6C4D8B]'
                          : isFood
                            ? 'bg-[#EAB308] rounded-full scale-90'
                            : 'bg-white/75'
                }`}
              />
            );
          })}
        </div>

        {status === 'playing' ? (
          <div className="mt-4 grid grid-cols-3 gap-2 max-w-[210px] mx-auto">
            <div />
            <button
              type="button"
              onClick={() => changeDirection({ x: 0, y: -1 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Atas"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => changeDirection({ x: -1, y: 0 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Kiri"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => changeDirection({ x: 0, y: 1 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Bawah"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => changeDirection({ x: 1, y: 0 })}
              className="min-h-[48px] rounded-xl bg-[#FDF1E8] flex items-center justify-center active:bg-[#FFE2CE]"
              aria-label="Kanan"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="mt-4 text-center">
            <p className="font-display font-bold text-base text-[#2B2130]">
              {winnerUid === 'tie'
                ? 'Skor Seri!'
                : winnerUid === pA
                  ? `${nameA} Menang Balapan!`
                  : `${nameB} Menang Balapan!`}
            </p>
            <button
              type="button"
              onClick={handleRestart}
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
