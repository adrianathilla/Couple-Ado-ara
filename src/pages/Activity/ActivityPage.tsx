import confetti from 'canvas-confetti';
import { Calendar, CheckCircle2, Flame, Gift, MessageCircleHeart, Send } from 'lucide-react';
import React, { useState } from 'react';
import { getDailyContentForDate, getServerDateKey } from '../../services/activity/activityService';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, DailyActivity, UserProfile } from '../../types/duo';

interface ActivityPageProps {
  user: UserProfile;
  partner: UserProfile | null;
  couple: CoupleRoom | null;
  todayActivity: DailyActivity | null;
  dailyHistory: DailyActivity[];
  localStreak: number;
  localDailyAnswers: Record<string, string>;
  onSubmitAnswer: (answer: string) => Promise<void>;
  onClaimReward: () => Promise<void>;
}

export const ActivityPage: React.FC<ActivityPageProps> = ({
  user,
  partner,
  couple,
  todayActivity,
  dailyHistory,
  localStreak,
  localDailyAnswers,
  onSubmitAnswer,
  onClaimReward,
}) => {
  const [answerText, setAnswerText] = useState('');
  const [busy, setBusy] = useState(false);

  const dateKey = getServerDateKey();
  const { question, challenge } = getDailyContentForDate(dateKey);

  const answers = couple ? todayActivity?.answers || {} : localDailyAnswers;
  const myAnswer = answers[user.uid];
  const partnerUid = couple?.memberIds.find((id) => id !== user.uid);
  const partnerAnswer = partnerUid ? answers[partnerUid] : undefined;
  const rewardClaimed = Boolean(todayActivity?.rewardClaimedBy?.includes(user.uid));
  const streak = couple ? couple.streakCount : localStreak;

  const activeDates = new Set(dailyHistory.map((d) => d.dateKey));
  if (myAnswer || rewardClaimed) activeDates.add(dateKey);

  // Build last 14 days calendar strip
  const calendarDays = Array.from({ length: 14 }, (_, idx) => {
    const dt = new Date(Date.now() - (13 - idx) * 86_400_000);
    const key = dt.toISOString().slice(0, 10);
    return {
      key,
      dayNum: dt.getUTCDate(),
      weekday: dt.toLocaleDateString('id-ID', { weekday: 'short', timeZone: 'UTC' }),
      active: activeDates.has(key),
      isToday: key === dateKey,
    };
  });

  const handleAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerText.trim() || busy) return;
    setBusy(true);
    try {
      audioEngine.playTap();
      await onSubmitAnswer(answerText);
      setAnswerText('');
    } finally {
      setBusy(false);
    }
  };

  const handleClaim = async () => {
    if (rewardClaimed || busy) return;
    setBusy(true);
    try {
      await onClaimReward();
      audioEngine.playReward();
      confetti({ particleCount: 45, spread: 55, origin: { y: 0.7 } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#2B2130]">Daily Together</h1>
          <p className="text-sm text-[#6E5F74]">
            Jawab pertanyaan harian, selesaikan tantangan, dan jaga streak kalian setiap hari.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 bg-[#FFE2CE] text-[#B9422E] px-4 py-2.5 rounded-2xl font-display font-bold text-sm self-start tabular-nums">
          <Flame className="w-4 h-4 fill-current" />
          <span>{streak} Hari Berturut-turut</span>
        </div>
      </div>

      {/* Daily Question */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <div className="flex items-center gap-2 mb-3">
          <MessageCircleHeart className="w-5 h-5 text-[#FF7F6B]" />
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Daily Question · {dateKey}</h2>
        </div>

        <div className="p-4 rounded-2xl bg-[#FFF9F2]">
          <p className="font-display font-bold text-lg text-[#2B2130]">{question.question}</p>
          <p className="text-xs text-[#6E5F74] mt-1">{question.hint}</p>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="p-4 rounded-2xl bg-[#FFE2CE]/45 border border-[#FF7F6B]/20">
            <div className="text-xs font-bold text-[#B9422E] mb-1">Jawaban {user.nickname}</div>
            {myAnswer ? (
              <p className="text-sm text-[#2B2130] font-medium">{myAnswer}</p>
            ) : (
              <form onSubmit={handleAnswerSubmit} className="mt-2 flex gap-2">
                <input
                  type="text"
                  maxLength={240}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Tulis jawabanmu..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-white border border-[#2B2130]/15 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy || !answerText.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#FF7F6B] text-white font-bold text-xs flex items-center gap-1"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-[#E5D9F8]/45 border border-[#6C4D8B]/20">
            <div className="text-xs font-bold text-[#4C3268] mb-1">
              Jawaban {partner?.nickname || user.partnerName || 'Pasangan'}
            </div>
            {partnerAnswer ? (
              myAnswer ? (
                <p className="text-sm text-[#2B2130] font-medium">{partnerAnswer}</p>
              ) : (
                <p className="text-sm text-[#6E5F74] italic">
                  Pasanganmu sudah menjawab! Tulis jawabanmu untuk membukanya.
                </p>
              )
            ) : (
              <p className="text-sm text-[#6E5F74]">Menunggu pasangan menulis jawaban hari ini...</p>
            )}
          </div>
        </div>
      </section>

      {/* Daily Challenge & Daily Reward */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="font-display font-bold text-lg text-[#2B2130]">Daily Challenge</h2>
              {todayActivity?.challengeCompleted && (
                <CheckCircle2 className="w-5 h-5 text-[#389E6B]" />
              )}
            </div>
            <p className="font-display font-bold text-base text-[#6C4D8B]">{challenge.title}</p>
            <p className="text-sm text-[#6E5F74] mt-1">{challenge.description}</p>
          </div>
          <div className="mt-4 p-3 rounded-2xl bg-[#FFF9F2] text-xs font-semibold text-[#2B2130] tabular-nums">
            Progres: {todayActivity?.challengeProgress || (myAnswer ? 1 : 0)}/{challenge.target} · Hadiah: +{challenge.rewardCoins} Koin
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Gift className="w-5 h-5 text-[#FF7F6B]" />
              <h2 className="font-display font-bold text-lg text-[#2B2130]">Daily Reward</h2>
            </div>
            <p className="text-sm text-[#6E5F74]">
              Klaim hadiah harian gratis (+45 Koin &amp; +30 XP Pulau) dan perpanjang streak kalian!
            </p>
          </div>

          <button
            type="button"
            disabled={rewardClaimed || busy}
            onClick={handleClaim}
            className={`mt-4 w-full min-h-[48px] rounded-2xl font-display font-bold text-sm transition-colors ${
              rewardClaimed
                ? 'bg-[#E4F3EA] text-[#1D593A] cursor-default'
                : 'bg-[#FF7F6B] hover:bg-[#E8624D] text-white shadow-sm'
            }`}
          >
            {rewardClaimed ? 'Hadiah Hari Ini Sudah Diklaim' : 'Klaim +45 Koin & +30 XP'}
          </button>
        </div>
      </section>

      {/* Couple Calendar */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="w-5 h-5 text-[#6C4D8B]" />
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Couple Calendar (14 Hari Terakhir)</h2>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {calendarDays.map((d) => (
            <div
              key={d.key}
              className={`p-2.5 rounded-2xl text-center border ${
                d.active
                  ? 'bg-[#FFE2CE] border-[#FF7F6B]/50 text-[#2B2130]'
                  : d.isToday
                    ? 'bg-[#E5D9F8]/50 border-[#6C4D8B]/40 text-[#2B2130]'
                    : 'bg-[#FFF9F2] border-[#2B2130]/10 text-[#6E5F74]'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase">{d.weekday}</div>
              <div className="font-display font-extrabold text-base tabular-nums mt-0.5">{d.dayNum}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
