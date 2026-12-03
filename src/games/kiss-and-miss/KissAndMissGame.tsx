import { ArrowLeft, RefreshCw } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface KissState extends Record<string, unknown> {
  cards: string[];
  flippedIndices: number[];
  matchedIndices: number[];
  scores: Record<string, number>;
  lastPairMsg: string;
}

const SYMBOLS = ['💌', '🌸', '🧸', '🍓', '🌙', '☕', '🎀', '🦋'];

export function createInitialKissState(p1: string, p2: string): KissState {
  const deck = [...SYMBOLS, ...SYMBOLS].sort(() => Math.random() - 0.5);
  return {
    cards: deck,
    flippedIndices: [],
    matchedIndices: [],
    scores: { [p1]: 0, [p2]: 0 },
    lastPairMsg: 'Buka 2 kartu untuk mencari pasangan simbol!',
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

export const KissAndMissGame: React.FC<Props> = ({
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
    currentTurnUid,
    winnerUid,
    p1Uid,
    p2Uid,
    p1Name,
    p2Name,
    isWaitingLobby,
    isCancelled,
    isMyTurn,
    transactState,
    rematch,
    cancelRoom,
  } = useMultiplayerGameRoom<KissState>({
    mode,
    roomId,
    gameId: 'kiss-and-miss',
    gameName: 'Kiss & Miss',
    initialLocalState: createInitialKissState(user.uid, 'partner_local'),
    user,
    partner,
    couple,
    onLocalMatchEnd,
  });

  const [resolving, setResolving] = useState(false);

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;
  const nameA = pA === user.uid ? p1Name : p2Name;
  const nameB = pB === user.uid ? p1Name : p2Name;

  // Automatically resolve when 2 flippedIndices are open by the current turn player
  useEffect(() => {
    if (!state || status !== 'playing') return;
    const flipped = state.flippedIndices || [];
    if (flipped.length !== 2) return;
    if (mode === 'online' && currentTurnUid !== user.uid) return;

    setResolving(true);
    const timer = window.setTimeout(async () => {
      await transactState((latest, latestRoom) => {
        const curFlipped = latest.flippedIndices || [];
        if (curFlipped.length !== 2) return null;
        const a = latestRoom?.playerIds[0] || pA;
        const b = latestRoom?.playerIds[1] || pB;
        const actor = latestRoom ? latestRoom.currentTurnUid || a : currentTurnUid;
        const opp = actor === a ? b : a;
        const actorName = actor === a ? nameA : nameB;
        const oppName = opp === a ? nameA : nameB;

        const [first, second] = curFlipped;
        const isMatch = latest.cards[first] === latest.cards[second];

        if (isMatch) {
          audioEngine.playReward();
          const nextMatched = Array.from(new Set([...latest.matchedIndices, first, second]));
          const nextScores = {
            ...latest.scores,
            [actor]: (latest.scores[actor] || 0) + 1,
          };
          const finished = nextMatched.length === latest.cards.length;
          const winner = finished
            ? (nextScores[a] || 0) === (nextScores[b] || 0)
              ? 'tie'
              : (nextScores[a] || 0) > (nextScores[b] || 0)
                ? a
                : b
            : '';

          return {
            status: finished ? 'finished' : 'playing',
            currentTurnUid: finished ? '' : actor,
            winnerUid: winner,
            gameState: {
              ...latest,
              flippedIndices: [],
              matchedIndices: nextMatched,
              scores: nextScores,
              lastPairMsg: `${actorName} menemukan pasangan ${latest.cards[first]}! Bonus giliran.`,
            },
          };
        }

        return {
          currentTurnUid: opp,
          gameState: {
            ...latest,
            flippedIndices: [],
            lastPairMsg: `Belum cocok. Giliran ${oppName}.`,
          },
        };
      });
      setResolving(false);
    }, 750);

    return () => {
      window.clearTimeout(timer);
      setResolving(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.flippedIndices?.join(','), status, currentTurnUid, mode, user.uid]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Kiss & Miss"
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

  const flipped = state.flippedIndices || [];

  const handleFlip = async (idx: number) => {
    if (!isMyTurn || resolving || status !== 'playing') return;
    if (flipped.length >= 2 || flipped.includes(idx) || state.matchedIndices.includes(idx)) return;
    audioEngine.playCard();

    await transactState((latest, latestRoom) => {
      if (latestRoom && (latestRoom.status !== 'playing' || latestRoom.currentTurnUid !== user.uid)) return null;
      const cur = latest.flippedIndices || [];
      if (cur.length >= 2 || cur.includes(idx) || latest.matchedIndices.includes(idx)) return null;
      return {
        gameState: {
          ...latest,
          flippedIndices: [...cur, idx],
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Kiss &amp; Miss</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            {nameA}: {state.scores[pA] || 0} · {nameB}: {state.scores[pB] || 0}
          </p>
        </div>
        <div className="text-xs font-semibold px-3 py-2 rounded-xl bg-[#E5D9F8] text-[#4C3268]">
          {status === 'finished' ? 'Selesai' : isMyTurn ? 'Giliranmu' : 'Giliran Pasangan'}
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 shadow-sm border border-[#2B2130]/10">
        <p className="text-xs text-center font-medium text-[#6E5F74] mb-4">{state.lastPairMsg}</p>

        <div className="grid grid-cols-4 gap-2.5 max-w-xs mx-auto">
          {state.cards.map((sym, idx) => {
            const isMatched = state.matchedIndices.includes(idx);
            const isOpen = isMatched || flipped.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={!isMyTurn || isOpen || resolving || flipped.length >= 2 || status !== 'playing'}
                onClick={() => handleFlip(idx)}
                className={`aspect-square rounded-2xl border text-2xl flex items-center justify-center transition-all ${
                  isMatched
                    ? 'bg-[#E4F3EA] border-[#389E6B]'
                    : isOpen
                      ? 'bg-[#FFE2CE] border-[#FF7F6B] scale-105 shadow-sm'
                      : 'bg-[#6C4D8B] text-white border-[#2B2130]/10 hover:brightness-110 active:scale-95'
                }`}
              >
                {isOpen ? sym : '?'}
              </button>
            );
          })}
        </div>

        {status === 'finished' && (
          <div className="mt-5 text-center">
            <h3 className="font-display font-extrabold text-xl text-[#2B2130]">
              {winnerUid === 'tie'
                ? 'Skor Seri!'
                : winnerUid === pA
                  ? `${nameA} Menang Memori!`
                  : `${nameB} Menang Memori!`}
            </h3>
            <button
              type="button"
              onClick={() => rematch(createInitialKissState(pA, pB))}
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
