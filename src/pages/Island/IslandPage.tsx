import { Check, Coins, Lock, Palmtree, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { ISLAND_DECORATIONS, ISLAND_LEVELS, IslandDecoration } from '../../data/islandCatalog';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom } from '../../types/duo';

interface IslandPageProps {
  couple: CoupleRoom | null;
  localState: {
    coins: number;
    islandXp: number;
    unlockedDecorations: string[];
    placedDecorations: string[];
  };
  onUnlockDecoration: (deco: IslandDecoration) => Promise<void>;
  onTogglePlacement: (decoId: string) => Promise<void>;
}

export const IslandPage: React.FC<IslandPageProps> = ({
  couple,
  localState,
  onUnlockDecoration,
  onTogglePlacement,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const coins = couple ? couple.coins : localState.coins;
  const xp = couple ? couple.islandXp : localState.islandXp;
  const unlocked = couple ? couple.unlockedDecorations || [] : localState.unlockedDecorations;
  const placed = couple ? couple.placedDecorations || [] : localState.placedDecorations;

  let currentLvl = ISLAND_LEVELS[0];
  let nextLvl = ISLAND_LEVELS[1];
  for (let i = 0; i < ISLAND_LEVELS.length; i++) {
    if (xp >= ISLAND_LEVELS[i].xpRequired) {
      currentLvl = ISLAND_LEVELS[i];
      nextLvl = ISLAND_LEVELS[i + 1] || ISLAND_LEVELS[i];
    }
  }

  const levelProgressPct =
    nextLvl.level === currentLvl.level
      ? 100
      : Math.min(
          100,
          Math.round(
            ((xp - currentLvl.xpRequired) / Math.max(1, nextLvl.xpRequired - currentLvl.xpRequired)) * 100
          )
        );

  const handleAction = async (deco: IslandDecoration) => {
    setError(null);
    setBusyId(deco.id);
    try {
      if (unlocked.includes(deco.id)) {
        audioEngine.playTap();
        await onTogglePlacement(deco.id);
      } else {
        await onUnlockDecoration(deco);
        audioEngine.playReward();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui dekorasi.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#2B2130]">Our Little Island</h1>
          <p className="text-sm text-[#6E5F74]">
            Bangun pulau kecil berdua dari koin &amp; XP bermain — 100% gratis.
          </p>
        </div>
        <div className="flex items-center gap-3 bg-white px-4 py-2.5 rounded-2xl border border-[#2B2130]/10 shadow-xs self-start">
          <Coins className="w-4 h-4 text-[#E8624D]" />
          <span className="font-display font-bold text-sm text-[#2B2130] tabular-nums">{coins} Koin</span>
          <span className="text-[#2B2130]/20">|</span>
          <Sparkles className="w-4 h-4 text-[#6C4D8B]" />
          <span className="font-display font-bold text-sm text-[#6C4D8B] tabular-nums">{xp} XP</span>
        </div>
      </div>

      {/* 2D Interactive Island Canvas */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-[#2B2130]/10">
        <div className="relative rounded-2xl overflow-hidden aspect-[16/9] bg-[#E5D9F8]/30 border border-[#2B2130]/10">
          <img
            src="/src/assets/images/duo_island_hero_1796213284582.jpg"
            alt="Pulau Pasangan DUO"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />

          {/* Placed Interactive Decorations */}
          {ISLAND_DECORATIONS.filter((d) => placed.includes(d.id)).map((deco) => (
            <div
              key={deco.id}
              title={deco.name}
              style={{ left: `${deco.xPercent}%`, top: `${deco.yPercent}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white/90 backdrop-blur-xs shadow-md border border-[#2B2130]/10 flex items-center justify-center text-xl sm:text-2xl animate-float-slow select-none"
            >
              {deco.emojiSymbol}
            </div>
          ))}

          <div className="absolute top-3 left-3 bg-white/92 backdrop-blur-xs rounded-2xl px-3.5 py-2 shadow-sm border border-[#2B2130]/10">
            <div className="text-xs font-bold text-[#6C4D8B]">Level {currentLvl.level}</div>
            <div className="font-display font-extrabold text-sm text-[#2B2130]">{currentLvl.name}</div>
          </div>
        </div>

        {/* XP Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6E5F74] mb-1.5">
            <span>{currentLvl.description}</span>
            <span className="tabular-nums">
              {nextLvl.level === currentLvl.level ? 'Level Maksimal!' : `${xp}/${nextLvl.xpRequired} XP ke Lv.${nextLvl.level}`}
            </span>
          </div>
          <div className="h-3 rounded-full bg-[#FDF1E8] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF7F6B] to-[#6C4D8B] transition-all duration-300"
              style={{ width: `${levelProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Decorations Catalog (All Free via Game Coins) */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Palmtree className="w-5 h-5 text-[#389E6B]" />
            <h2 className="font-display font-bold text-lg text-[#2B2130]">Dekorasi Pulau (Gratis dari Koin)</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ISLAND_DECORATIONS.map((deco) => {
            const isUnlocked = unlocked.includes(deco.id);
            const isPlaced = placed.includes(deco.id);
            const levelLocked = currentLvl.level < deco.minLevel;

            return (
              <div
                key={deco.id}
                className="p-4 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/10 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-[#2B2130]/10 flex items-center justify-center text-2xl shrink-0">
                    {deco.emojiSymbol}
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-[#2B2130] truncate">{deco.name}</div>
                    <div className="text-xs text-[#6E5F74]">
                      {deco.category} · {isUnlocked ? 'Dimiliki' : `${deco.costCoins} Koin`}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === deco.id || (!isUnlocked && levelLocked)}
                  onClick={() => handleAction(deco)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 ${
                    isPlaced
                      ? 'bg-[#E4F3EA] text-[#1D593A]'
                      : isUnlocked
                        ? 'bg-[#E5D9F8] text-[#4C3268]'
                        : levelLocked
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'bg-[#FF7F6B] text-white'
                  }`}
                >
                  {levelLocked && !isUnlocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Lv.{deco.minLevel}</span>
                    </>
                  ) : isPlaced ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Terpasang</span>
                    </>
                  ) : isUnlocked ? (
                    <span>Pasang</span>
                  ) : (
                    <span>Buka</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Level Roadmap 1-8 */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <h2 className="font-display font-bold text-lg text-[#2B2130] mb-3">Tahap Perkembangan Pulau (Level 1–8)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ISLAND_LEVELS.map((lvl) => {
            const reached = currentLvl.level >= lvl.level;
            return (
              <div
                key={lvl.level}
                className={`p-3.5 rounded-2xl border ${
                  reached ? 'bg-[#FFE2CE]/45 border-[#FF7F6B]/30' : 'bg-[#FFF9F2] border-[#2B2130]/10 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-[#6C4D8B]">
                  <span>Level {lvl.level}</span>
                  <span className="tabular-nums">{lvl.xpRequired} XP</span>
                </div>
                <div className="font-display font-bold text-sm text-[#2B2130] mt-1">{lvl.name}</div>
                <p className="text-xs text-[#6E5F74] mt-0.5">{lvl.unlockFeature}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
