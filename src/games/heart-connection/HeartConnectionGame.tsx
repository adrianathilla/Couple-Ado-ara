import { ArrowLeft, HeartHandshake, RefreshCw } from 'lucide-react';
import React, { useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { HEART_CONNECTION_PROMPTS } from '../../data/questionsAndChallenges';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface HeartState extends Record<string, unknown> {
  roundIndex: number;
  answers: Record<string, Record<string, string>>;
}

export function createInitialHeartState(): HeartState {
  return { roundIndex: 0, answers: {} };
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

export const HeartConnectionGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const [localSubTurn, setLocalSubTurn] = useState<'p1' | 'p2'>('p1');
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
  } = useMultiplayerGameRoom<HeartState>({
    mode,
    roomId,
    gameId: 'heart-connection',
    gameName: 'Heart Connection',
    initialLocalState: createInitialHeartState(),
    user,
    partner,
    couple,
    onLocalMatchEnd,
  });

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Heart Connection"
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

  const prompt = HEART_CONNECTION_PROMPTS[Math.min(state.roundIndex, HEART_CONNECTION_PROMPTS.length - 1)];
  const roundAns = state.answers[prompt.id] || {};
  const actorUid = mode === 'online' ? user.uid : localSubTurn === 'p1' ? pA : pB;
  const bothDone = Boolean(roundAns[pA] && roundAns[pB]);

  const sameCount = HEART_CONNECTION_PROMPTS.filter((p) => {
    const a = state.answers[p.id];
    return a && a[pA] && a[pB] && a[pA] === a[pB];
  }).length;
  const diffCount = HEART_CONNECTION_PROMPTS.filter((p) => {
    const a = state.answers[p.id];
    return a && a[pA] && a[pB] && a[pA] !== a[pB];
  }).length;

  const handleSelect = async (opt: string) => {
    if (bothDone || roundAns[actorUid]) return;
    audioEngine.playTap();
    let switchLocal = false;

    await transactState((latest, latestRoom) => {
      if (latestRoom && latestRoom.status !== 'playing') return null;
      const a = latestRoom?.playerIds[0] || pA;
      const b = latestRoom?.playerIds[1] || pB;
      const curPrompt = HEART_CONNECTION_PROMPTS[Math.min(latest.roundIndex, HEART_CONNECTION_PROMPTS.length - 1)];
      const curRound = latest.answers[curPrompt.id] || {};
      if (curRound[actorUid] || (curRound[a] && curRound[b])) return null;

      const nextRound = { ...curRound, [actorUid]: opt };
      if (mode === 'same_device' && !(nextRound[a] && nextRound[b])) {
        switchLocal = true;
      }
      return {
        gameState: {
          ...latest,
          answers: { ...latest.answers, [curPrompt.id]: nextRound },
        },
      };
    });

    if (switchLocal) {
      setLocalSubTurn((t) => (t === 'p1' ? 'p2' : 'p1'));
    }
  };

  const handleNext = async () => {
    setLocalSubTurn('p1');
    await transactState((latest) => {
      const next = latest.roundIndex + 1;
      if (next <= state.roundIndex) return null;
      if (next >= HEART_CONNECTION_PROMPTS.length) {
        return { status: 'finished', winnerUid: 'tie', gameState: latest };
      }
      return { gameState: { ...latest, roundIndex: next } };
    });
  };

  const pct = Math.round((sameCount / HEART_CONNECTION_PROMPTS.length) * 100);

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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Heart Connection</h2>
          <p className="text-xs text-[#6E5F74] tabular-nums">
            Pertanyaan {Math.min(state.roundIndex + 1, HEART_CONNECTION_PROMPTS.length)}/{HEART_CONNECTION_PROMPTS.length}
          </p>
        </div>
        <div className="w-16" />
      </div>

      {status === 'finished' ? (
        <div className="bg-white rounded-3xl p-6 text-center shadow-sm border border-[#2B2130]/10">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FDE4EC] text-[#A33A5C] flex items-center justify-center mb-3">
            <HeartHandshake className="w-7 h-7" />
          </div>
          <h3 className="font-display font-extrabold text-2xl text-[#2B2130]">
            Koneksi Hati: {pct}%
          </h3>
          <p className="text-sm text-[#6E5F74] mt-2 tabular-nums">
            Jawaban sama: {sameCount} · Jawaban berbeda: {diffCount}
          </p>
          <button
            type="button"
            onClick={() => {
              setLocalSubTurn('p1');
              rematch(createInitialHeartState());
            }}
            className="mt-5 min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Ulangi Kuis</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#2B2130]/10">
          <p className="text-xs font-semibold text-[#A33A5C] mb-2">
            {prompt.category}
            {mode === 'same_device' && !bothDone && (
              <span> · Giliran {localSubTurn === 'p1' ? nameA : nameB}</span>
            )}
          </p>
          <h3 className="font-display font-bold text-xl text-[#2B2130] mb-5">{prompt.question}</h3>

          <div className="space-y-2.5">
            {prompt.options.map((opt) => {
              const myPick = roundAns[actorUid] === opt;
              const pAPick = bothDone && roundAns[pA] === opt;
              const pBPick = bothDone && roundAns[pB] === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={bothDone || Boolean(roundAns[actorUid])}
                  onClick={() => handleSelect(opt)}
                  className={`w-full min-h-[54px] p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ${
                    myPick && !bothDone
                      ? 'bg-[#FDE4EC] border-[#A33A5C]'
                      : bothDone && pAPick && pBPick
                        ? 'bg-[#E4F3EA] border-[#389E6B]'
                        : 'bg-[#FFF9F2] border-[#2B2130]/10 hover:border-[#FF7F6B]'
                  }`}
                >
                  <span className="font-medium text-sm text-[#2B2130]">{opt}</span>
                  {bothDone && (
                    <span className="text-xs font-semibold text-[#6E5F74] shrink-0">
                      {[pAPick ? nameA : null, pBPick ? nameB : null].filter(Boolean).join(' & ')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {!bothDone && roundAns[actorUid] && (
            <p className="mt-4 text-center text-sm text-[#6E5F74]">
              Jawaban disimpan! Menunggu pasangan menjawab...
            </p>
          )}

          {bothDone && (
            <div className="mt-5 pt-4 border-t border-[#2B2130]/10 flex items-center justify-between">
              <span className="font-display font-bold text-sm text-[#2B2130]">
                {roundAns[pA] === roundAns[pB] ? 'Sehati! Jawaban sama!' : 'Menarik, kalian punya sudut pandang unik.'}
              </span>
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm"
              >
                Berikutnya
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
