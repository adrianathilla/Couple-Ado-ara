import { ArrowLeft, RefreshCw } from 'lucide-react';
import React, { useState } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface KissState extends Record<string, unknown> {
  cards: string[];
  matchedIndices: number[];
  scores: Record<string, number>;
  lastPairMsg: string;
}

const SYMBOLS = ['💌', '🌸', '🧸', '🍓', '🌙', '☕', '🎀', '🦋'];

export function createInitialKissState(p1: string, p2: string): KissState {
  const deck = [...SYMBOLS, ...SYMBOLS].sort(() => Math.random() - 0.5);
  return {
    cards: deck,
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
  const { room, state, status, currentTurnUid, winnerUid, p1Uid, p2Uid, p1Name, p2Name, isMyTurn, pushState, rematch } =
    useMultiplayerGameRoom<KissState>({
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

  const [flipped, setFlipped] = useState<number[]>([]);
  const [locked, setLocked] = useState(false);

  if (!state) return null;
  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;
  const oppUid = currentTurnUid === pA ? pB : pA;

  const handleFlip = async (idx: number) => {
    if (!isMyTurn || locked || status !== 'playing') return;
    if (flipped.includes(idx) || state.matchedIndices.includes(idx)) return;
    audioEngine.playCard();

    const nextFlipped = [...flipped, idx];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      setLocked(true);
      const [first, second] = nextFlipped;
      const isMatch = state.cards[first] === state.cards[second];

      window.setTimeout(async () => {
        setFlipped([]);
        setLocked(false);

        if (isMatch) {
          audioEngine.playReward();
          const nextMatched = [...state.matchedIndices, first, second];
          const nextScores = {
            ...state.scores,
            [currentTurnUid]: (state.scores[currentTurnUid] || 0) + 1,
          };
          const finished = nextMatched.length === state.cards.length;
          const winner = finished
            ? (nextScores[pA] || 0) === (nextScores[pB] || 0)
              ? 'tie'
              : (nextScores[pA] || 0) > (nextScores[pB] || 0)
                ? pA
                : pB
            : '';

          await pushState({
            status: finished ? 'finished' : 'playing',
            currentTurnUid: finished ? '' : currentTurnUid,
            winnerUid: winner,
            gameState: {
              ...state,
              matchedIndices: nextMatched,
              scores: nextScores,
              lastPairMsg: `${currentTurnUid === pA ? p1Name : p2Name} menemukan pasangan ${state.cards[first]}! Bonus giliran.`,
            },
          });
        } else {
          await pushState({
            currentTurnUid: oppUid,
            gameState: {
              ...state,
              lastPairMsg: `Belum cocok. Giliran ${oppUid === pA ? p1Name : p2Name}.`,
            },
          });
        }
      }, 650);
    }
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
            {p1Name}: {state.scores[pA] || 0} · {p2Name}: {state.scores[pB] || 0}
          </p>
        </div>
        <div className="w-16" />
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
                disabled={!isMyTurn || isOpen || status !== 'playing'}
                onClick={() => handleFlip(idx)}
                className={`aspect-square rounded-2xl border text-2xl flex items-center justify-center transition-all ${
                  isMatched
                    ? 'bg-[#E4F3EA] border-[#389E6B]'
                    : isOpen
                      ? 'bg-[#FFE2CE] border-[#FF7F6B]'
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
                  ? `${p1Name} Menang Memori!`
                  : `${p2Name} Menang Memori!`}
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
