import { ArrowLeft, RefreshCw, Star } from 'lucide-react';
import React, { useEffect } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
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
  } = useMultiplayerGameRoom<DontFinishState>({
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
  const nameA = pA === user.uid ? p1Name : p2Name;
  const nameB = pB === user.uid ? p1Name : p2Name;

  // Gentle local bot move in same_device mode
  useEffect(() => {
    if (mode !== 'same_device' || status !== 'playing' || currentTurnUid !== pB || !state) return;
    const t = window.setTimeout(() => {
      const mod = (state.starsLeft - 1) % 4;
      const take = mod >= 1 && mod <= 3 ? mod : Math.min(state.starsLeft, 1);
      handleTake(take, pB, pA, nameB);
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, currentTurnUid, state]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Don't Finish First"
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

  const handleTake = async (count: number, actorUid: string, oppUid: string, actorName: string) => {
    if (status !== 'playing' || count < 1 || count > 3 || count > state.starsLeft) return;
    audioEngine.playTap();

    await transactState((latest, latestRoom) => {
      if (latestRoom && (latestRoom.status !== 'playing' || latestRoom.currentTurnUid !== actorUid)) return null;
      if (count < 1 || count > 3 || count > latest.starsLeft) return null;

      const a = latestRoom?.playerIds[0] || pA;
      const b = latestRoom?.playerIds[1] || pB;
      const actualOpp = actorUid === a ? b : a;
      const oppName = actualOpp === a ? nameA : nameB;
      const nextStars = latest.starsLeft - count;

      if (nextStars === 0) {
        const nextWins = {
          ...latest.roundWins,
          [actualOpp]: (latest.roundWins[actualOpp] || 0) + 1,
        };
        const matchOver = latest.round >= 3 || (nextWins[actualOpp] || 0) >= 2;
        const matchWinner = matchOver
          ? (nextWins[a] || 0) > (nextWins[b] || 0)
            ? a
            : b
          : '';

        return {
          status: matchOver ? 'finished' : 'playing',
          currentTurnUid: matchOver ? '' : actualOpp,
          winnerUid: matchWinner,
          gameState: {
            round: matchOver ? latest.round : latest.round + 1,
            starsLeft: matchOver ? 0 : 15,
            roundWins: nextWins,
            lastAction: `${actorName} mengambil bintang terakhir! Poin ronde untuk ${oppName}.`,
          },
        };
      }

      return {
        currentTurnUid: actualOpp,
        gameState: {
          ...latest,
          starsLeft: nextStars,
          lastAction: `${actorName} mengambil ${count} bintang (tersisa ${nextStars}).`,
        },
      };
    });
  };

  const canPlay = status === 'playing' && (mode === 'online' ? isMyTurn : currentTurnUid === pA);
  const waitingName = currentTurnUid === pA ? nameA : nameB;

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
            Ronde {state.round}/3 · {nameA} {state.roundWins[pA] || 0} - {state.roundWins[pB] || 0} {nameB}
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
              {winnerUid === pA ? `${nameA} Menang Strategi!` : `${nameB} Menang Strategi!`}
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
              {canPlay ? `Giliranmu · Tersisa ${state.starsLeft} bintang` : `Menunggu langkah ${waitingName}...`}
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
                      mode === 'online' ? user.nickname : nameA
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
