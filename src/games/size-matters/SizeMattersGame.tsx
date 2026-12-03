import { ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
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

const DURATION_MS = 45_000;

interface SizeRoomState extends Record<string, unknown> {
  scores: Record<string, number>;
  levels: Record<string, number>;
  done: Record<string, boolean>;
  endsAt: number;
}

export function createInitialSizeMattersState(p1: string, p2: string): SizeRoomState {
  return {
    scores: { [p1]: 0, [p2]: 0 },
    levels: { [p1]: 1, [p2]: 1 },
    done: {},
    endsAt: 0,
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

export const SizeMattersGame: React.FC<Props> = ({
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
  } = useMultiplayerGameRoom<SizeRoomState>({
    mode,
    roomId,
    gameId: 'size-matters',
    gameName: 'Size Matters',
    initialLocalState: createInitialSizeMattersState(user.uid, 'partner_local'),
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;
  const nameA = pA === user.uid ? p1Name : p2Name;
  const nameB = pB === user.uid ? p1Name : p2Name;
  const myUid = mode === 'online' ? user.uid : pA;
  const oppUid = myUid === pA ? pB : pA;

  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => setNowMs(Date.now()), 300);
    return () => window.clearInterval(t);
  }, [status]);

  // Reset local client progress when a rematch starts
  useEffect(() => {
    if (state && !state.done[myUid] && (state.scores[myUid] || 0) === 0 && finishedLocal) {
      setLevelIdx(0);
      setPickedIds([]);
      setMistakes(0);
      setScore(0);
      setFinishedLocal(false);
    }
  }, [state, myUid, finishedLocal]);

  // Host sets shared endsAt on play start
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
          levels: { [a]: latest.levels?.[a] || 1, [b]: latest.levels?.[b] || 1 },
          endsAt: Date.now() + DURATION_MS,
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state?.endsAt, mode, room?.hostUid, user.uid]);

  // Host checks synced timer expiration
  useEffect(() => {
    if (status !== 'playing' || !state || !state.endsAt) return;
    if (mode === 'online' && room && room.hostUid !== user.uid) return;

    const id = window.setInterval(() => {
      if (Date.now() < state.endsAt) return;
      transactState((latest, latestRoom) => {
        if (latestRoom && latestRoom.status !== 'playing') return null;
        if (!latest.endsAt || Date.now() < latest.endsAt) return null;
        const a = latestRoom?.playerIds[0] || pA;
        const b = latestRoom?.playerIds[1] || pB;
        const sA = latest.scores[a] || 0;
        const sB = latest.scores[b] || 0;
        const winner = sA === sB ? 'tie' : sA > sB ? a : b;
        return {
          status: 'finished',
          winnerUid: winner,
          gameState: { ...latest, done: { ...latest.done, [a]: true, [b]: true } },
        };
      });
    }, 700);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, state?.endsAt, mode, room?.hostUid, user.uid]);

  const shuffled = useMemo(() => {
    const base = [...LEVELS[levelIdx]];
    return base.sort((a, b) => a.label.localeCompare(b.label));
  }, [levelIdx]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Size Matters"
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

  const expectedNextRank = pickedIds.length + 1;
  const timeLeft = state.endsAt ? Math.max(0, Math.ceil((state.endsAt - nowMs) / 1000)) : 45;

  const handlePick = async (item: SizeItem) => {
    if (finishedLocal || status !== 'playing' || timeLeft === 0) return;
    if (pickedIds.includes(item.id)) return;

    if (item.sizeRank === expectedNextRank) {
      audioEngine.playCard();
      const nextPicked = [...pickedIds, item.id];
      setPickedIds(nextPicked);
      const nextScore = score + 15;
      setScore(nextScore);

      const completedLevel = nextPicked.length === LEVELS[levelIdx].length;
      const completedAll = completedLevel && levelIdx + 1 >= LEVELS.length;

      if (completedAll) {
        const finalScore = Math.max(20, nextScore - mistakes * 5);
        setScore(finalScore);
        setFinishedLocal(true);

        if (mode === 'online' && room) {
          await transactState((latest, latestRoom) => {
            const a = latestRoom?.playerIds[0] || pA;
            const b = latestRoom?.playerIds[1] || pB;
            const nextScores = { ...latest.scores, [myUid]: finalScore };
            const nextDone = { ...latest.done, [myUid]: true };
            const nextLevels = { ...(latest.levels || {}), [myUid]: LEVELS.length };
            const allDone = (latestRoom?.playerIds || [a, b]).every((id) => nextDone[id]);
            const winner = allDone
              ? (nextScores[a] || 0) === (nextScores[b] || 0)
                ? 'tie'
                : (nextScores[a] || 0) > (nextScores[b] || 0)
                  ? a
                  : b
              : '';
            return {
              status: allDone ? 'finished' : 'playing',
              winnerUid: winner,
              gameState: { ...latest, scores: nextScores, levels: nextLevels, done: nextDone },
            };
          });
        } else {
          await transactState((latest) => ({
            status: 'finished',
            winnerUid: finalScore >= 180 ? pA : pB,
            gameState: {
              ...latest,
              scores: { [pA]: finalScore, [pB]: 180 },
              levels: { [pA]: 3, [pB]: 3 },
              done: { [pA]: true, [pB]: true },
            },
          }));
        }
      } else if (completedLevel) {
        const nextLvl = levelIdx + 1;
        window.setTimeout(() => {
          setLevelIdx(nextLvl);
          setPickedIds([]);
        }, 300);

        if (mode === 'online') {
          transactState((latest) => ({
            gameState: {
              ...latest,
              scores: { ...latest.scores, [myUid]: nextScore },
              levels: { ...(latest.levels || {}), [myUid]: nextLvl + 1 },
            },
          }));
        }
      } else if (mode === 'online' && nextPicked.length % 2 === 0) {
        transactState((latest) => ({
          gameState: {
            ...latest,
            scores: { ...latest.scores, [myUid]: nextScore },
          },
        }));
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
    rematch(createInitialSizeMattersState(pA, pB));
  };

  const oppName = oppUid === pA ? nameA : nameB;
  const oppScore = state.scores[oppUid] || 0;
  const oppLevel = state.levels?.[oppUid] || 1;
  const mySyncedScore = mode === 'online' ? Math.max(score, state.scores[myUid] || 0) : score;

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
          {timeLeft}d
        </div>
      </div>

      {/* Live Couple Race Progress */}
      <div className="bg-white rounded-2xl p-3.5 border border-[#2B2130]/10 mb-4 grid grid-cols-2 gap-3 text-xs">
        <div className="p-2.5 rounded-xl bg-[#FFE2CE]">
          <div className="font-display font-bold text-[#2B2130] truncate">{myUid === pA ? nameA : nameB}</div>
          <div className="text-[#6E5F74] tabular-nums mt-0.5">
            Level {levelIdx + 1}/3 · {mySyncedScore} pts
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-[#E5D9F8]">
          <div className="font-display font-bold text-[#2B2130] truncate">{oppName}</div>
          <div className="text-[#6E5F74] tabular-nums mt-0.5">
            {mode === 'online'
              ? state.done[oppUid]
                ? `Selesai · ${oppScore} pts`
                : `Level ${oppLevel}/3 · ${oppScore} pts`
              : 'Target · 180 pts'}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#2B2130]/10">
        {finishedLocal || status === 'finished' ? (
          <div className="text-center">
            <CheckCircle2 className="w-12 h-12 text-[#389E6B] mx-auto mb-3" />
            <h3 className="font-display font-extrabold text-xl text-[#2B2130]">
              {status === 'finished'
                ? winnerUid === 'tie'
                  ? 'Skor Seri!'
                  : winnerUid === pA
                    ? `${nameA} Menang Balapan!`
                    : `${nameB} Menang Balapan!`
                : `Kamu Selesai! (${score} pts)`}
            </h3>
            <p className="text-sm text-[#6E5F74] mt-1 tabular-nums">
              {status === 'finished'
                ? `${nameA}: ${state.scores[pA] || 0} pts · ${nameB}: ${state.scores[pB] || 0} pts`
                : `Menunggu ${oppName} menyelesaikan level terakhir...`}
            </p>
            {status === 'finished' && (
              <button
                type="button"
                onClick={handleRestart}
                className="mt-4 min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Main Lagi</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold text-center text-[#2B2130] mb-5">
              Tap objek secara berurutan dari ukuran <span className="text-[#6C4D8B]">TERKECIL</span> ke{' '}
              <span className="text-[#E8624D]">TERBESAR</span>!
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
