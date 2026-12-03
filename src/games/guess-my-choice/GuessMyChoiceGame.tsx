import { ArrowLeft, EyeOff, RefreshCw } from 'lucide-react';
import React from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { GUESS_CHOICE_PROMPTS } from '../../data/questionsAndChallenges';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface GuessChoiceState extends Record<string, unknown> {
  roundIndex: number;
  setterIndex: 0 | 1;
  secretChoice: string | null;
  guessChoice: string | null;
  scores: Record<string, number>;
}

export function createInitialGuessState(p1: string, p2: string): GuessChoiceState {
  return {
    roundIndex: 0,
    setterIndex: 0,
    secretChoice: null,
    guessChoice: null,
    scores: { [p1]: 0, [p2]: 0 },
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

export const GuessMyChoiceGame: React.FC<Props> = ({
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
    p1Uid,
    p2Uid,
    p1Name,
    p2Name,
    isWaitingLobby,
    isCancelled,
    transactState,
    rematch,
    cancelRoom,
  } = useMultiplayerGameRoom<GuessChoiceState>({
    mode,
    roomId,
    gameId: 'guess-my-choice',
    gameName: 'Guess My Choice',
    initialLocalState: createInitialGuessState(user.uid, 'partner_local'),
    user,
    partner,
    couple,
    onLocalMatchEnd,
  });

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Guess My Choice"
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

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;
  const nameA = pA === user.uid ? p1Name : p2Name;
  const nameB = pB === user.uid ? p1Name : p2Name;

  const setterUid = state.setterIndex === 0 ? pA : pB;
  const guesserUid = state.setterIndex === 0 ? pB : pA;
  const setterName = setterUid === pA ? nameA : nameB;
  const guesserName = guesserUid === pA ? nameA : nameB;

  const prompt = GUESS_CHOICE_PROMPTS[state.roundIndex % GUESS_CHOICE_PROMPTS.length];
  const revealed = Boolean(state.secretChoice && state.guessChoice);

  const canActAsSetter = mode === 'same_device' || user.uid === setterUid;
  const canActAsGuesser = mode === 'same_device' || user.uid === guesserUid;

  const handleLockSecret = async (choice: string) => {
    if (!canActAsSetter || state.secretChoice) return;
    audioEngine.playTap();
    await transactState((latest) => {
      if (latest.secretChoice) return null;
      return { gameState: { ...latest, secretChoice: choice } };
    });
  };

  const handleLockGuess = async (choice: string) => {
    if (!canActAsGuesser || !state.secretChoice || state.guessChoice) return;
    audioEngine.playTap();
    await transactState((latest, latestRoom) => {
      if (!latest.secretChoice || latest.guessChoice) return null;
      const a = latestRoom?.playerIds[0] || pA;
      const b = latestRoom?.playerIds[1] || pB;
      const gUid = latest.setterIndex === 0 ? b : a;
      const correct = choice === latest.secretChoice;
      return {
        gameState: {
          ...latest,
          guessChoice: choice,
          scores: {
            ...latest.scores,
            [gUid]: (latest.scores[gUid] || 0) + (correct ? 10 : 0),
          },
        },
      };
    });
  };

  const handleNext = async () => {
    await transactState((latest, latestRoom) => {
      const nextRound = latest.roundIndex + 1;
      if (nextRound <= state.roundIndex) return null;
      const a = latestRoom?.playerIds[0] || pA;
      const b = latestRoom?.playerIds[1] || pB;
      if (nextRound >= GUESS_CHOICE_PROMPTS.length) {
        const sA = latest.scores[a] || 0;
        const sB = latest.scores[b] || 0;
        const winner = sA === sB ? 'tie' : sA > sB ? a : b;
        return { status: 'finished', winnerUid: winner, gameState: latest };
      }
      return {
        gameState: {
          ...latest,
          roundIndex: nextRound,
          setterIndex: latest.setterIndex === 0 ? 1 : 0,
          secretChoice: null,
          guessChoice: null,
        },
      };
    });
  };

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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Guess My Choice</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            {nameA}: {state.scores[pA] || 0} · {nameB}: {state.scores[pB] || 0}
          </p>
        </div>
        <div className="text-xs font-semibold bg-[#FFEAD9] text-[#A84E24] px-3 py-2 rounded-xl tabular-nums">
          Ronde {state.roundIndex + 1}/{GUESS_CHOICE_PROMPTS.length}
        </div>
      </div>

      {status === 'finished' ? (
        <div className="bg-white rounded-3xl p-6 text-center shadow-sm border border-[#2B2130]/10">
          <h3 className="font-display font-extrabold text-2xl text-[#2B2130]">Permainan Selesai!</h3>
          <p className="text-sm text-[#6E5F74] mt-2 tabular-nums">
            Skor akhir — {nameA}: {state.scores[pA] || 0} poin · {nameB}: {state.scores[pB] || 0} poin
          </p>
          <button
            type="button"
            onClick={() => rematch(createInitialGuessState(pA, pB))}
            className="mt-5 min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Main Lagi</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#2B2130]/10">
          <p className="text-xs font-semibold text-[#6C4D8B] mb-2">
            {!state.secretChoice
              ? `Langkah 1 · ${setterName} mengunci jawaban rahasia`
              : !state.guessChoice
                ? `Langkah 2 · ${guesserName} menebak pilihan ${setterName}`
                : 'Hasil Ronde Terbuka!'}
          </p>
          <h3 className="font-display font-bold text-xl text-[#2B2130] mb-5">{prompt.question}</h3>

          {!state.secretChoice && !canActAsSetter ? (
            <div className="p-6 rounded-2xl bg-[#FFF9F2] text-center text-sm text-[#6E5F74]">
              <EyeOff className="w-6 h-6 mx-auto mb-2 text-[#6C4D8B]" />
              Menunggu {setterName} memilih jawaban rahasianya...
            </div>
          ) : state.secretChoice && !state.guessChoice && !canActAsGuesser ? (
            <div className="p-6 rounded-2xl bg-[#FFF9F2] text-center text-sm text-[#6E5F74]">
              Jawabanmu terkunci! Menunggu {guesserName} menebak...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {prompt.choices.map((opt) => {
                const isSecret = revealed && state.secretChoice === opt;
                const isGuess = revealed && state.guessChoice === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={revealed}
                    onClick={() => (!state.secretChoice ? handleLockSecret(opt) : handleLockGuess(opt))}
                    className={`min-h-[60px] p-4 rounded-2xl border text-left font-medium text-sm transition-all ${
                      isSecret
                        ? 'bg-[#E4F3EA] border-[#389E6B] text-[#1D593A] font-bold'
                        : isGuess
                          ? 'bg-[#FADCE4] border-[#E06C88] text-[#7D243C]'
                          : 'bg-[#FFF9F2] border-[#2B2130]/10 hover:border-[#FF7F6B] text-[#2B2130]'
                    }`}
                  >
                    <div>{opt}</div>
                    {isSecret && <span className="text-xs block mt-1">Pilihan {setterName}</span>}
                    {isGuess && !isSecret && <span className="text-xs block mt-1">Tebakan {guesserName}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {revealed && (
            <div className="mt-5 pt-4 border-t border-[#2B2130]/10 flex items-center justify-between gap-3">
              <span className="font-display font-bold text-sm text-[#2B2130]">
                {state.secretChoice === state.guessChoice
                  ? `Tepat sekali! +10 poin untuk ${guesserName}`
                  : `Hampir! Ternyata ${setterName} memilih "${state.secretChoice}".`}
              </span>
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm whitespace-nowrap"
              >
                Lanjut
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
