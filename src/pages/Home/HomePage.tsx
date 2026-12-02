import {
  ArrowRight,
  CalendarCheck2,
  Coins,
  Copy,
  Flame,
  Gamepad2,
  Heart,
  Palmtree,
  Play,
  RefreshCw,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import React, { useState } from 'react';
import { PlayerAvatar } from '../../components/PlayerAvatar/PlayerAvatar';
import { GAMES_CATALOG } from '../../data/gamesCatalog';
import { ISLAND_LEVELS } from '../../data/islandCatalog';
import { getDailyContentForDate, getServerDateKey } from '../../services/activity/activityService';
import { resolveEffectivePresenceStatus } from '../../services/presence/presenceService';
import {
  CoupleRoom,
  DailyActivity,
  GameId,
  GameRoom,
  MatchRecord,
  NavTab,
  PlayMode,
  PresenceState,
  UserProfile,
} from '../../types/duo';

interface HomePageProps {
  user: UserProfile;
  partner: UserProfile | null;
  couple: CoupleRoom | null;
  isGuestMode: boolean;
  partnerPresence?: PresenceState;
  todayActivity: DailyActivity | null;
  activeRooms: GameRoom[];
  recentMatches: MatchRecord[];
  localCoins: number;
  localIslandLevel: number;
  localStreak: number;
  onOpenPlayTogether: () => void;
  onStartGame: (gameId: GameId, mode: PlayMode, roomId?: string) => void;
  onJoinRoom: (room: GameRoom) => void;
  onNavigate: (tab: NavTab) => void;
  onCreateCouple: () => Promise<void>;
  onJoinCouple: (code: string) => Promise<void>;
}

export const HomePage: React.FC<HomePageProps> = ({
  user,
  partner,
  couple,
  isGuestMode,
  partnerPresence,
  todayActivity,
  activeRooms,
  recentMatches,
  localCoins,
  localIslandLevel,
  localStreak,
  onOpenPlayTogether,
  onStartGame,
  onJoinRoom,
  onNavigate,
  onCreateCouple,
  onJoinCouple,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [coupleBusy, setCoupleBusy] = useState(false);
  const [coupleMsg, setCoupleMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const presenceInfo = resolveEffectivePresenceStatus(partnerPresence);
  const dateKey = getServerDateKey();
  const { question, challenge } = getDailyContentForDate(dateKey);
  const streak = couple ? couple.streakCount : localStreak;
  const coins = couple ? couple.coins : localCoins;
  const islandLvl = couple ? couple.islandLevel : localIslandLevel;
  const islandInfo = ISLAND_LEVELS.find((l) => l.level === islandLvl) || ISLAND_LEVELS[0];
  const featuredGames = GAMES_CATALOG.filter((g) => g.featured);

  const handleCopyInvite = async () => {
    if (!couple?.inviteCode) return;
    await navigator.clipboard.writeText(couple.inviteCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* 1. COUPLE SECTION + HERO PLAY TOGETHER */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Couple Sanctuary Card */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#6C4D8B]">Ruang Berdua</p>
                <h1 className="font-display font-extrabold text-2xl text-[#2B2130] mt-0.5">
                  {partner ? `${user.nickname} & ${partner.nickname}` : `Dunia Kecil ${user.nickname}`}
                </h1>
              </div>
              <div className="text-right">
                <div className="inline-flex items-center gap-1.5 text-sm font-display font-bold text-[#E8624D] tabular-nums">
                  <Flame className="w-4 h-4 fill-current" />
                  <span>{streak} Hari Streak</span>
                </div>
                <p className="text-xs text-[#6E5F74]">
                  {couple ? `${couple.totalGames} game dimainkan` : 'Mode Lokal'}
                </p>
              </div>
            </div>

            {/* Dual Avatars */}
            <div className="mt-5 p-4 rounded-2xl bg-[#FFF9F2] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar
                  avatarId={user.avatarId}
                  nickname={user.nickname}
                  color={user.color}
                  size="lg"
                  presenceStatus="online"
                />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[#2B2130] truncate">{user.nickname}</div>
                  <div className="text-xs text-emerald-700 font-medium">Online sekarang</div>
                </div>
              </div>

              <div className="w-9 h-9 rounded-full bg-[#FADCE4] text-[#C85A7C] flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4 fill-current" />
              </div>

              <div className="flex items-center gap-3 min-w-0 text-right">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[#2B2130] truncate">
                    {partner?.nickname || user.partnerName || 'Pasangan'}
                  </div>
                  <div className="text-xs text-[#6E5F74] truncate">
                    {couple && couple.memberIds.length === 2 ? presenceInfo.label : 'Belum terhubung'}
                  </div>
                </div>
                <PlayerAvatar
                  avatarId={partner?.avatarId || 'lavender-bunny'}
                  nickname={partner?.nickname || user.partnerName || 'P'}
                  color={partner?.color}
                  size="lg"
                  presenceStatus={couple && couple.memberIds.length === 2 ? presenceInfo.status : 'offline'}
                />
              </div>
            </div>
          </div>

          {/* Couple Pairing Actions if not yet paired */}
          {!isGuestMode && !couple && (
            <div className="mt-4 p-4 rounded-2xl bg-[#FFE2CE]/55 border border-[#FF7F6B]/25 space-y-3">
              <p className="text-xs font-semibold text-[#2B2130]">
                Hubungkan dua HP kalian dalam 1 Couple Room privat:
              </p>
              {coupleMsg && <p className="text-xs text-red-700 font-medium">{coupleMsg}</p>}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={coupleBusy}
                  onClick={async () => {
                    setCoupleBusy(true);
                    setCoupleMsg(null);
                    try {
                      await onCreateCouple();
                    } catch (err) {
                      setCoupleMsg(err instanceof Error ? err.message : 'Gagal membuat room.');
                    } finally {
                      setCoupleBusy(false);
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#6C4D8B] text-white font-display font-bold text-xs flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Create Couple Room</span>
                </button>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!joinCode.trim()) return;
                    setCoupleBusy(true);
                    setCoupleMsg(null);
                    try {
                      await onJoinCouple(joinCode);
                    } catch (err) {
                      setCoupleMsg(err instanceof Error ? err.message : 'Kode undangan tidak valid.');
                    } finally {
                      setCoupleBusy(false);
                    }
                  }}
                  className="flex-1 flex gap-2"
                >
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Kode undangan (DUO-...)"
                    className="flex-1 min-h-[44px] px-3 rounded-2xl bg-white border border-[#2B2130]/15 text-xs font-mono uppercase"
                  />
                  <button
                    type="submit"
                    disabled={coupleBusy}
                    className="min-h-[44px] px-4 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-xs whitespace-nowrap"
                  >
                    Join
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Waiting for partner invite banner */}
          {couple && couple.memberIds.length === 1 && (
            <div className="mt-4 p-4 rounded-2xl bg-[#E5D9F8]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#4C3268]">Kirim Kode Undangan ke Pasanganmu</p>
                <p className="font-mono font-bold text-lg text-[#2B2130] tracking-wider mt-0.5">
                  {couple.inviteCode}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-white text-[#2B2130] font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap"
              >
                <Copy className="w-4 h-4 text-[#6C4D8B]" />
                <span>{copied ? 'Tersalin!' : 'Salin Kode'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Main PLAY TOGETHER Dominant CTA Card */}
        <div className="lg:col-span-5 bg-[#FF7F6B] text-white rounded-3xl p-6 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div>
            <p className="text-xs font-semibold text-white/85">Siap Bermain Sekarang?</p>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl mt-1 leading-tight">
              Main Bareng Dari Mana Saja
            </h2>
            <p className="text-sm text-white/90 mt-2">
              UNO Online real-time, Duo Ludo, hingga 11 mini-game seru untuk dua perangkat.
            </p>
          </div>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={onOpenPlayTogether}
              className="w-full min-h-[54px] px-5 py-3 rounded-2xl bg-[#FFF9F2] text-[#2B2130] font-display font-extrabold text-base shadow-md hover:scale-[1.01] active:scale-[0.98] transition-transform flex items-center justify-center gap-2.5"
            >
              <Play className="w-5 h-5 fill-[#FF7F6B] text-[#FF7F6B]" />
              <span>PLAY TOGETHER</span>
            </button>

            {activeRooms.length > 0 && (
              <button
                type="button"
                onClick={() => onJoinRoom(activeRooms[0])}
                className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-black/20 hover:bg-black/30 text-white font-semibold text-xs flex items-center justify-between"
              >
                <span>
                  Room Aktif: {GAMES_CATALOG.find((g) => g.id === activeRooms[0].gameId)?.name} ({activeRooms[0].roomId})
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. DAILY ACTIVITY & OUR LITTLE ISLAND PREVIEW */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Daily Activity Preview */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <CalendarCheck2 className="w-5 h-5 text-[#6C4D8B]" />
                <h2 className="font-display font-bold text-lg text-[#2B2130]">Daily Together</h2>
              </div>
              <span className="text-xs font-semibold text-[#6E5F74] tabular-nums">
                {Object.keys(todayActivity?.answers || {}).length}/2 terjawab
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF9F2]">
              <p className="text-xs font-semibold text-[#6C4D8B]">Pertanyaan Hari Ini</p>
              <p className="font-display font-bold text-base text-[#2B2130] mt-1">{question.question}</p>
            </div>

            <div className="mt-3 p-3.5 rounded-2xl bg-[#FDF1E8] flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#2B2130]">{challenge.title}</p>
                <p className="text-xs text-[#6E5F74]">
                  Hadiah gratis: +{challenge.rewardCoins} koin · +{challenge.rewardXp} XP
                </p>
              </div>
              <span className="text-xs font-bold text-[#E8624D] whitespace-nowrap">
                {todayActivity?.challengeCompleted ? 'Selesai' : 'Aktif'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('activity')}
            className="mt-4 w-full min-h-[44px] rounded-2xl bg-[#E5D9F8] hover:bg-[#d8c7f5] text-[#4C3268] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>Buka Daily Activity &amp; Reward</span>
          </button>
        </div>

        {/* Our Little Island Preview */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Palmtree className="w-5 h-5 text-[#389E6B]" />
                <h2 className="font-display font-bold text-lg text-[#2B2130]">Our Little Island</h2>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                <span className="text-[#6C4D8B]">Lv. {islandLvl}</span>
                <span className="inline-flex items-center gap-1 text-[#B9422E]">
                  <Coins className="w-3.5 h-3.5" /> {coins}
                </span>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden aspect-[16/9] bg-[#E5D9F8]/40 border border-[#2B2130]/10 relative">
              <img
                src="/src/assets/images/duo_island_hero_1796213284582.jpg"
                alt="Our Little Island"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 via-black/35 to-transparent text-white">
                <p className="font-display font-bold text-sm">{islandInfo.name}</p>
                <p className="text-xs text-white/85">{islandInfo.unlockFeature}</p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('island')}
            className="mt-4 w-full min-h-[44px] rounded-2xl bg-[#FFE2CE] hover:bg-[#ffd4b7] text-[#2B2130] font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <span>Visit Island</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* 3. RECOMMENDED GAMES */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-[#FF7F6B]" />
            <h2 className="font-display font-bold text-lg text-[#2B2130]">Rekomendasi Game</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('games')}
            className="text-xs font-bold text-[#6C4D8B] hover:underline whitespace-nowrap"
          >
            Lihat Semua (13) →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {featuredGames.map((g) => (
            <div
              key={g.id}
              className="bg-white rounded-3xl p-5 shadow-sm border border-[#2B2130]/10 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs font-semibold text-[#6E5F74]">
                  {g.category} · {g.duration}
                </p>
                <h3 className="font-display font-extrabold text-lg text-[#2B2130] mt-1">{g.name}</h3>
                <p className="text-xs text-[#6E5F74] mt-1.5 leading-relaxed">{g.tagline}</p>
              </div>
              <div className="mt-4 flex items-center gap-2">
                {couple && couple.memberIds.length === 2 && (
                  <button
                    type="button"
                    onClick={() => onStartGame(g.id, 'online')}
                    className="flex-1 min-h-[44px] px-3 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-xs whitespace-nowrap"
                  >
                    Main Online
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onStartGame(g.id, 'same_device')}
                  className="flex-1 min-h-[44px] px-3 rounded-2xl bg-[#FDF1E8] text-[#2B2130] font-semibold text-xs whitespace-nowrap hover:bg-[#FFE2CE]"
                >
                  {couple && couple.memberIds.length === 2 ? '1 HP' : 'Mainkan'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. RECENT GAMES */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <h2 className="font-display font-bold text-lg text-[#2B2130] mb-3">Permainan Terakhir</h2>
        {recentMatches.length === 0 ? (
          <p className="text-sm text-[#6E5F74]">
            Belum ada riwayat pertandingan. Mulai main UNO atau mini-game untuk mencatat skor pertama kalian!
          </p>
        ) : (
          <div className="divide-y divide-[#2B2130]/10">
            {recentMatches.slice(0, 5).map((m) => (
              <div key={m.matchId} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[#2B2130] truncate">{m.gameName}</div>
                  <div className="text-xs text-[#6E5F74]">
                    Pemenang: <span className="font-semibold text-[#2B2130]">{m.winnerName}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartGame(m.gameId, couple && couple.memberIds.length === 2 ? 'online' : 'same_device')}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#FDF1E8] hover:bg-[#FFE2CE] text-[#2B2130] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Rematch</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
