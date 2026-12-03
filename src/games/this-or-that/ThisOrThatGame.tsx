import { ArrowLeft, Heart, RefreshCw } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { THIS_OR_THAT_PROMPTS, ThisOrThatPrompt } from '../../data/questionsAndChallenges';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface ThisOrThatState extends Record<string, unknown> {
  category: string;
  roundIndex: number;
  promptIds: string[];
  answers: Record<string, Record<string, 'A' | 'B'>>;
  matchCount: number;
}

const CATEGORIES = ['Semua', 'Romantic', 'Funny', 'Daily Life', 'Food', 'Travel', 'Random'] as const;

export function createInitialThisOrThatState(category = 'Semua'): ThisOrThatState {
  const pool =
    category === 'Semua'
      ? THIS_OR_THAT_PROMPTS
      : THIS_OR_THAT_PROMPTS.filter((p) => p.category === category);
  const selected = (pool.length ? pool : THIS_OR_THAT_PROMPTS).slice(0, 6);
  return {
    category,
    roundIndex: 0,
    promptIds: selected.map((p) => p.id),
    answers: {},
    matchCount: 0,
  };
}

interface ThisOrThatProps {
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}

export const ThisOrThatGame: React.FC<ThisOrThatProps> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const [localPhaseTurn, setLocalPhaseTurn] = useState<'p1' | 'p2'>('p1');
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
  } = useMultiplayerGameRoom<ThisOrThatState>({
    mode,
    roomId,
    gameId: 'this-or-that',
    gameName: 'This or That',
    initialLocalState: createInitialThisOrThatState('Semua'),
    user,
    partner,
    couple,
    onLocalMatchEnd,
  });

  const prompts: ThisOrThatPrompt[] = useMemo(() => {
    if (!state) return [];
    return state.promptIds
      .map((id) => THIS_OR_THAT_PROMPTS.find((p) => p.id === id))
      .filter((x): x is ThisOrThatPrompt => Boolean(x));
  }, [state]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="This or That"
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

  if (!state || prompts.length === 0) return null;

  const playerA = room?.playerIds[0] || p1Uid;
  const playerB = room?.playerIds[1] || p2Uid;
  const nameA = playerA === user.uid ? p1Name : p2Name;
  const nameB = playerB === user.uid ? p1Name : p2Name;

  const currentPrompt = prompts[Math.min(state.roundIndex, prompts.length - 1)];
  const roundAnswers = state.answers[currentPrompt.id] || {};
  const myUidForTurn = mode === 'online' ? user.uid : localPhaseTurn === 'p1' ? playerA : playerB;

  const ansA = roundAnswers[playerA];
  const ansB = roundAnswers[playerB];
  const bothAnswered = Boolean(ansA && ansB);

  const handleChoose = async (choice: 'A' | 'B') => {
    if (status === 'finished' || bothAnswered) return;
    if (roundAnswers[myUidForTurn]) return;
    audioEngine.playTap();

    let switchedLocal = false;
    await transactState((latest, latestRoom) => {
      if (latestRoom && latestRoom.status !== 'playing') return null;
      const a = latestRoom?.playerIds[0] || playerA;
      const b = latestRoom?.playerIds[1] || playerB;
      const promptId = latest.promptIds[Math.min(latest.roundIndex, latest.promptIds.length - 1)];
      const curRound = latest.answers[promptId] || {};
      if (curRound[myUidForTurn] || (curRound[a] && curRound[b])) return null;

      const nextRoundAnswers = { ...curRound, [myUidForTurn]: choice };
      const updatedAnswers = { ...latest.answers, [promptId]: nextRoundAnswers };
      const nextBoth = Boolean(nextRoundAnswers[a] && nextRoundAnswers[b]);
      const matched = nextBoth && nextRoundAnswers[a] === nextRoundAnswers[b];

      if (mode === 'same_device' && !nextBoth) {
        switchedLocal = true;
      }

      return {
        gameState: {
          ...latest,
          answers: updatedAnswers,
          matchCount: latest.matchCount + (matched ? 1 : 0),
        },
      };
    });

    if (switchedLocal) {
      setLocalPhaseTurn((t) => (t === 'p1' ? 'p2' : 'p1'));
    }
  };

  const handleNextRound = async () => {
    audioEngine.playTap();
    setLocalPhaseTurn('p1');
    await transactState((latest) => {
      const nextIndex = latest.roundIndex + 1;
      if (nextIndex <= state.roundIndex) return null;
      if (nextIndex >= latest.promptIds.length) {
        return {
          status: 'finished',
          winnerUid: 'tie',
          gameState: latest,
        };
      }
      return {
        gameState: { ...latest, roundIndex: nextIndex },
      };
    });
  };

  const handleCategoryChange = async (cat: string) => {
    setLocalPhaseTurn('p1');
    await rematch(createInitialThisOrThatState(cat));
  };

  const compatibilityPct = Math.round((state.matchCount / prompts.length) * 100);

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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">This or That</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            Ronde {Math.min(state.roundIndex + 1, prompts.length)} dari {prompts.length} · Cocok: {state.matchCount}
          </p>
        </div>
        <div className="w-16" />
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => handleCategoryChange(cat)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              state.category === cat
                ? 'bg-[#6C4D8B] text-white'
                : 'bg-white text-[#6E5F74] border border-[#2B2130]/10'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {status === 'finished' ? (
        <div className="bg-white rounded-3xl p-6 text-center shadow-sm border border-[#2B2130]/10">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FADCE4] text-[#9D3B56] flex items-center justify-center mb-3">
            <Heart className="w-7 h-7 fill-current" />
          </div>
          <h3 className="font-display font-extrabold text-2xl text-[#2B2130]">
            Kecocokan Kalian: {compatibilityPct}%
          </h3>
          <p className="text-sm text-[#6E5F74] mt-1">
            {state.matchCount} dari {prompts.length} pilihan kalian kompak sama!
          </p>
          <button
            type="button"
            onClick={() => {
              setLocalPhaseTurn('p1');
              rematch(createInitialThisOrThatState(state.category));
            }}
            className="mt-5 min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Main Kategori Ini Lagi</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#2B2130]/10">
          <p className="text-xs font-semibold text-[#6C4D8B] mb-2">
            Kategori: {currentPrompt.category}
            {mode === 'same_device' && !bothAnswered && (
              <span className="text-[#E8624D]"> · Giliran memilih: {localPhaseTurn === 'p1' ? nameA : nameB}</span>
            )}
          </p>
          <h3 className="font-display font-bold text-xl text-[#2B2130] mb-5">Mana yang lebih kamu pilih?</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {(['A', 'B'] as const).map((opt) => {
              const text = opt === 'A' ? currentPrompt.optionA : currentPrompt.optionB;
              const pickedByMe = roundAnswers[myUidForTurn] === opt;
              const pickedA = bothAnswered && ansA === opt;
              const pickedB = bothAnswered && ansB === opt;

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={bothAnswered || Boolean(roundAnswers[myUidForTurn])}
                  onClick={() => handleChoose(opt)}
                  className={`min-h-[110px] p-5 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                    pickedByMe && !bothAnswered
                      ? 'bg-[#FFE2CE] border-[#FF7F6B] ring-2 ring-[#FF7F6B]/40'
                      : bothAnswered && pickedA && pickedB
                        ? 'bg-[#E4F3EA] border-[#389E6B]'
                        : 'bg-[#FFF9F2] border-[#2B2130]/10 hover:border-[#FF7F6B]'
                  }`}
                >
                  <span className="font-display font-bold text-base text-[#2B2130]">{text}</span>
                  {bothAnswered && (
                    <span className="text-xs font-semibold text-[#6E5F74] mt-3">
                      {[pickedA ? nameA : null, pickedB ? nameB : null].filter(Boolean).join(' & ') || 'Tidak dipilih'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {!bothAnswered && roundAnswers[myUidForTurn] && (
            <p className="mt-4 text-center text-sm text-[#6E5F74]">
              Jawabanmu terkunci rahasia! Menunggu pasangan memilih...
            </p>
          )}

          {bothAnswered && (
            <div className="mt-5 pt-4 border-t border-[#2B2130]/10 flex items-center justify-between gap-3">
              <p className="font-display font-bold text-sm text-[#2B2130]">
                {ansA === ansB ? 'Kompak! Pilihan kalian sama!' : 'Pilihan berbeda, tetap seru dibahas!'}
              </p>
              <button
                type="button"
                onClick={handleNextRound}
                className="min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm whitespace-nowrap"
              >
                {state.roundIndex + 1 >= prompts.length ? 'Lihat Hasil' : 'Lanjut'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
