import { Award, Copy, LogOut, RefreshCw, ShieldOff, Volume2, VolumeX } from 'lucide-react';
import React, { useState } from 'react';
import { PlayerAvatar } from '../../components/PlayerAvatar/PlayerAvatar';
import { AVATAR_OPTIONS, CHARACTER_COLORS } from '../../data/gamesCatalog';
import { ACHIEVEMENTS } from '../../data/islandCatalog';
import { CoupleRoom, LocalPreferences, MatchRecord, UserProfile } from '../../types/duo';

interface ProfilePageProps {
  user: UserProfile;
  partner: UserProfile | null;
  couple: CoupleRoom | null;
  isGuestMode: boolean;
  matches: MatchRecord[];
  prefs: LocalPreferences;
  onUpdatePrefs: (next: Partial<LocalPreferences>) => void;
  onUpdateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onRegenerateInvite: () => Promise<void>;
  onRevokeInvite: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  partner,
  couple,
  isGuestMode,
  matches,
  prefs,
  onUpdatePrefs,
  onUpdateProfile,
  onRegenerateInvite,
  onRevokeInvite,
  onLogout,
}) => {
  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(user.nickname);
  const [avatarId, setAvatarId] = useState(user.avatarId);
  const [color, setColor] = useState(user.color);
  const [partnerName, setPartnerName] = useState(user.partnerName || '');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const statsSummary = {
    totalGames: couple?.totalGames ?? user.totalGames,
    totalWins: user.totalWins,
    unoWins: user.unoWins || 0,
    streak: couple?.streakCount || 1,
    islandLevel: couple?.islandLevel || 1,
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile({ nickname, avatarId, color, partnerName });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Profile Card */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <PlayerAvatar avatarId={user.avatarId} nickname={user.nickname} color={user.color} size="xl" />
            <div>
              <h1 className="font-display font-extrabold text-2xl text-[#2B2130]">{user.nickname}</h1>
              <p className="text-sm text-[#6E5F74]">
                {partner
                  ? `Pasangan: ${partner.nickname}`
                  : user.partnerName
                    ? `Pasangan: ${user.partnerName}`
                    : isGuestMode
                      ? 'Mode Lokal (Same Device)'
                      : 'Belum terhubung ke pasangan'}
              </p>
              {couple && (
                <p className="text-xs font-mono text-[#6C4D8B] mt-1">
                  Couple ID: {couple.coupleId}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#FDF1E8] hover:bg-[#FFE2CE] text-[#2B2130] font-semibold text-xs whitespace-nowrap"
            >
              {editing ? 'Tutup Edit' : 'Edit Profil'}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#2B2130] text-white font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>{isGuestMode ? 'Login Akun' : 'Logout'}</span>
            </button>
          </div>
        </div>

        {editing && (
          <form onSubmit={handleSave} className="mt-5 pt-5 border-t border-[#2B2130]/10 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#2B2130] mb-1">Nama Panggilan</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#2B2130] mb-1">Nama Pasangan</label>
                <input
                  type="text"
                  maxLength={40}
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {AVATAR_OPTIONS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setAvatarId(av.id)}
                  className={`p-1.5 rounded-2xl border ${
                    avatarId === av.id ? 'border-[#FF7F6B] bg-[#FFE2CE]' : 'border-[#2B2130]/10'
                  }`}
                >
                  <PlayerAvatar avatarId={av.id} nickname={av.label} size="sm" />
                </button>
              ))}
              {CHARACTER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  className={`w-9 h-9 rounded-full border-2 self-center ${
                    color === c.hex ? 'border-[#2B2130] scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  aria-label={c.name}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </form>
        )}
      </section>

      {/* Couple Invite Management */}
      {couple && couple.ownerId === user.uid && couple.memberIds.length === 1 && (
        <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Kode Undangan Pasangan</h2>
          <p className="text-xs text-[#6E5F74] mt-0.5">
            Hanya berlaku untuk 1 pasangan agar room tetap privat.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="px-4 py-2.5 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/10 font-mono font-bold text-lg text-[#2B2130]">
              {couple.inviteActive ? couple.inviteCode : 'Nonaktif'}
            </div>
            {couple.inviteActive && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(couple.inviteCode).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="min-h-[44px] px-4 rounded-2xl bg-[#E5D9F8] text-[#4C3268] font-bold text-xs flex items-center gap-1.5"
              >
                <Copy className="w-4 h-4" />
                <span>{copied ? 'Disalin' : 'Salin'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRegenerateInvite}
              className="min-h-[44px] px-4 rounded-2xl bg-[#FDF1E8] text-[#2B2130] font-semibold text-xs flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Buat Kode Baru</span>
            </button>
            {couple.inviteActive && (
              <button
                type="button"
                onClick={onRevokeInvite}
                className="min-h-[44px] px-4 rounded-2xl bg-red-50 text-red-700 font-semibold text-xs flex items-center gap-1.5"
              >
                <ShieldOff className="w-4 h-4" />
                <span>Batalkan Undangan</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Statistics */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          { label: 'Total Game', val: statsSummary.totalGames },
          { label: 'Kemenangan Saya', val: statsSummary.totalWins },
          { label: 'Menang UNO', val: statsSummary.unoWins },
          { label: 'Streak Terbaik', val: `${couple?.bestStreak || statsSummary.streak} Hari` },
        ].map((st) => (
          <div key={st.label} className="bg-white rounded-3xl p-4 shadow-sm border border-[#2B2130]/10">
            <div className="text-xs text-[#6E5F74]">{st.label}</div>
            <div className="font-display font-extrabold text-2xl text-[#2B2130] mt-1 tabular-nums">{st.val}</div>
          </div>
        ))}
      </section>

      {/* Achievements */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <div className="flex items-center gap-2 mb-4">
          <Award className="w-5 h-5 text-[#E8624D]" />
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Achievements</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ACHIEVEMENTS.map((ach) => {
            const done = ach.check(statsSummary);
            return (
              <div
                key={ach.id}
                className={`p-4 rounded-2xl border ${
                  done ? 'bg-[#FFE2CE]/55 border-[#FF7F6B]/30' : 'bg-[#FFF9F2] border-[#2B2130]/10 opacity-70'
                }`}
              >
                <div className="font-display font-bold text-sm text-[#2B2130]">{ach.title}</div>
                <p className="text-xs text-[#6E5F74] mt-1">{ach.description}</p>
                <p className="text-[11px] font-bold text-[#6C4D8B] mt-2">
                  {done ? 'Tercapai' : `Target: ${ach.requirementText}`}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Audio & Preferences */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Audio &amp; Efek Suara</h2>
          <p className="text-xs text-[#6E5F74]">Musik santai original dan efek suara kartu/dadu.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
            className={`min-h-[44px] px-4 rounded-2xl text-xs font-bold flex items-center gap-2 ${
              prefs.soundEnabled ? 'bg-[#FF7F6B] text-white' : 'bg-[#FDF1E8] text-[#6E5F74]'
            }`}
          >
            {prefs.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>Efek Suara: {prefs.soundEnabled ? 'Nyala' : 'Mati'}</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdatePrefs({ musicEnabled: !prefs.musicEnabled })}
            className={`min-h-[44px] px-4 rounded-2xl text-xs font-bold flex items-center gap-2 ${
              prefs.musicEnabled ? 'bg-[#6C4D8B] text-white' : 'bg-[#FDF1E8] text-[#6E5F74]'
            }`}
          >
            <span>Musik: {prefs.musicEnabled ? 'Nyala' : 'Mati'}</span>
          </button>
        </div>
      </section>

      {/* Full Match History */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <h2 className="font-display font-bold text-lg text-[#2B2130] mb-3">Riwayat Pertandingan</h2>
        {matches.length === 0 ? (
          <p className="text-sm text-[#6E5F74]">Belum ada riwayat pertandingan tercatat.</p>
        ) : (
          <div className="divide-y divide-[#2B2130]/10">
            {matches.map((m) => (
              <div key={m.matchId} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-display font-bold text-[#2B2130]">{m.gameName}</span>
                  <span className="text-xs text-[#6E5F74] block">Pemenang: {m.winnerName}</span>
                </div>
                <span className="text-xs font-mono text-[#6E5F74]">Selesai</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
