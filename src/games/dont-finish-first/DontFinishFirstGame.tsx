import { ArrowLeft, RefreshCw, Star } from 'lucide-react';
import React, { useEffect } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface DontFinishState extends Record<string, unknown> {
  round: number;
  starsLeft: number;
  roundWins: Record<string, number>;
  lastAction: string;
}

export function createInitialDontFinishState(p1: string, p2: string): DontFinishState {
  return {
    round: 1,
    starsLeft: 15,
    roundWins: { [p1]: 0, [p2]: 0 },
    lastAction: 'Ambil 1, 2, atau 3 bintang. Siapa ambil bintang terakhir kalah!',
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

export const DontFinishFirstGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const { room, state, status, currentTurnUid, winnerUid, p1Uid, p2Uid, p1Name, p2Name, isMyTurn, pushState, rematch } =
    useMultiplayerGameRoom<DontFinishState>({
      mode,
      roomId,
      gameId: 'dont-finish-first',
      gameName: "Don't Finish First",
      initialLocalState: createInitialDontFinishState(user.uid, 'partner_local'),
      user,
      partner,
      couple,
      onLocalMatchEnd,
    });

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;

  // Gentle local bot move in same_device mode
  useEffect(() => {
    if (mode !== 'same_device' || status !== 'playing' || currentTurnUid !== pB || !state) return;
    const t = window.setTimeout(() => {
      // Nim optimal leave (starsLeft - 1) % 4 === 0
      const mod = (state.starsLeft - 1) % 4;
      const take = mod >= 1 && mod <= 3 ? mod : Math.min(state.starsLeft, 1);
      handleTake(take, pB, pA, p2Name);
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, currentTurnUid, state]);

  if (!state) return null;

  const handleTake = async (count: number, actorUid: string, oppUid: string, actorName: string) => {
    if (status !== 'playing' || count < 1 || count > 3 || count > state.starsLeft) return;
    audioEngine.playTap();

    const nextStars = state.starsLeft - count;
    if (nextStars === 0) {
      // Actor took the last star -> opponent wins this round!
      const nextWins = {
        ...state.roundWins,
        [oppUid]: (state.roundWins[oppUid] || 0) + 1,
      };
      const matchOver = state.round >= 3 || (nextWins[oppUid] || 0) >= 2;
      const matchWinner = matchOver
        ? (nextWins[pA] || 0) > (nextWins[pB] || 0)
          ? pA
          : pB
        : '';

      await pushState({
        status: matchOver ? 'finished' : 'playing',
        currentTurnUid: matchOver ? '' : oppUid,
        winnerUid: matchWinner,
        gameState: {
          round: matchOver ? state.round : state.round + 1,
          starsLeft: matchOver ? 0 : 15,
          roundWins: nextWins,
          lastAction: `${actorName} mengambil bintang terakhir! Poin ronde untuk ${oppUid === pA ? p1Name : p2Name}.`,
        },
      });
    } else {
      await pushState({
        currentTurnUid: oppUid,
        gameState: {
          ...state,
          starsLeft: nextStars,
          lastAction: `${actorName} mengambil ${count} bintang (tersisa ${nextStars}).`,
        },
      });
    }
  };

  const canPlay = status === 'playing' && (mode === 'online' ? isMyTurn : currentTurnUid === pA);

  return (
    <div className="max-w-2xl mx-auto pb-8">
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Don&apos;t Finish First</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            Ronde {state.round}/3 · {p1Name} {state.roundWins[pA] || 0} - {state.roundWins[pB] || 0} {p2Name}
          </p>
        </div>
        <div className="w-16" />
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#2B2130]/10">
        <p className="text-sm text-center text-[#6E5F74] mb-4">{state.lastAction}</p>

        <div className="grid grid-cols-5 gap-2.5 max-w-xs mx-auto my-5">
          {Array.from({ length: 15 }).map((_, i) => {
            const active = i < state.starsLeft;
            return (
              <div
                key={i}
                className={`aspect-square rounded-2xl flex items-center justify-center transition-all ${
                  active ? 'bg-[#FFE2CE] text-[#E8624D] shadow-sm' : 'bg-[#FDF1E8]/50 text-[#2B2130]/15'
                }`}
              >
                <Star className={`w-6 h-6 ${active ? 'fill-current' : ''}`} />
              </div>
            );
          })}
        </div>

        {status === 'finished' ? (
          <div className="text-center mt-5">
            <h3 className="font-display font-extrabold text-xl text-[#2B2130]">
              {winnerUid === pA ? `${p1Name} Menang Strategi!` : `${p2Name} Menang Strategi!`}
            </h3>
            <button
              type="button"
              onClick={() => rematch(createInitialDontFinishState(pA, pB))}
              className="mt-4 min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          </div>
        ) : (
          <div className="mt-5">
            <p className="text-center font-display font-bold text-sm text-[#2B2130] mb-3">
              {canPlay ? `Giliranmu · Tersisa ${state.starsLeft} bintang` : `Menunggu langkah ${p2Name}...`}
            </p>
            <div className="grid grid-cols-3 gap-3 max-w-sm mx-auto">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={!canPlay || n > state.starsLeft}
                  onClick={() =>
                    handleTake(
                      n,
                      mode === 'online' ? user.uid : pA,
                      mode === 'online' ? (user.uid === pA ? pB : pA) : pB,
                      mode === 'online' ? user.nickname : p1Name
                    )
                  }
                  className="min-h-[52px] rounded-2xl bg-[#6C4D8B] text-white font-display font-bold text-sm disabled:opacity-40 active:scale-95 transition-transform"
                >
                  Ambil {n}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
