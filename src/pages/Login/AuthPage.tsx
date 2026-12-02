import { Check, KeyRound, Mail, Smartphone, UserPlus } from 'lucide-react';
import React, { useState } from 'react';
import { DuoLogo } from '../../components/DuoLogo';
import { PlayerAvatar } from '../../components/PlayerAvatar/PlayerAvatar';
import { AVATAR_OPTIONS, CHARACTER_COLORS } from '../../data/gamesCatalog';
import {
  createInitialUserProfile,
  registerWithEmail,
  resendVerificationEmail,
  sendResetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../../services/authentication/authService';
import { UserProfile } from '../../types/duo';
import { User } from 'firebase/auth';

interface AuthPageProps {
  pendingFirebaseUser: User | null;
  needsVerification: boolean;
  onProfileReady: (profile: UserProfile) => void;
  onEnterLocalGuest: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  pendingFirebaseUser,
  needsVerification,
  onProfileReady,
  onEnterLocalGuest,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Onboarding profile form (shown once Firebase Auth succeeds but Firestore profile doesn't exist yet)
  const [nickname, setNickname] = useState(pendingFirebaseUser?.displayName?.split(' ')[0] || '');
  const [avatarId, setAvatarId] = useState(AVATAR_OPTIONS[0].id);
  const [color, setColor] = useState(CHARACTER_COLORS[0].hex);
  const [birthday, setBirthday] = useState('');
  const [partnerName, setPartnerName] = useState('');

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithGoogle(remember);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (authTab === 'login') {
        await signInWithEmail(email, password, remember);
      } else if (authTab === 'register') {
        await registerWithEmail(email, password, remember);
        setInfo('Akun dibuat! Cek kotak masuk emailmu untuk klik tautan verifikasi sebelum bermain online.');
      } else {
        await sendResetPassword(email);
        setInfo('Tautan reset kata sandi telah dikirim ke emailmu.');
        setAuthTab('login');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/operation-not-allowed')) {
        setError(
          'Provider Email/Password belum diaktifkan di Firebase Console proyek ini. Kamu bisa langsung klik "Masuk dengan Google" di atas, atau aktifkan Email/Password di Firebase Console > Authentication > Sign-in method.'
        );
      } else if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
        setError('Email atau kata sandi salah.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFirebaseUser) return;
    if (!nickname.trim()) {
      setError('Masukkan nama panggilanmu dulu ya.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const profile = await createInitialUserProfile(pendingFirebaseUser, {
        nickname,
        avatarId,
        color,
        birthday,
        partnerName,
      });
      onProfileReady(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setLoading(false);
    }
  };

  // Step B: Email verification waiting gate
  if (pendingFirebaseUser && needsVerification) {
    return (
      <div className="min-h-screen bg-[#FFF9F2] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#2B2130]/10 text-center">
          <DuoLogo size={42} />
          <h1 className="font-display font-extrabold text-2xl text-[#2B2130] mt-5">
            Verifikasi Email Kamu
          </h1>
          <p className="text-sm text-[#6E5F74] mt-2">
            Kami mengirim tautan verifikasi ke <span className="font-semibold text-[#2B2130]">{pendingFirebaseUser.email}</span>. Klik tautan tersebut lalu segarkan halaman ini.
          </p>
          {info && <p className="mt-3 text-xs font-semibold text-[#389E6B]">{info}</p>}
          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm"
            >
              Sudah Verifikasi, Lanjutkan
            </button>
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail(pendingFirebaseUser);
                setInfo('Email verifikasi baru dikirim!');
              }}
              className="w-full min-h-[44px] rounded-2xl bg-[#FDF1E8] text-[#2B2130] font-semibold text-sm"
            >
              Kirim Ulang Email Verifikasi
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step C: First-time Profile Setup
  if (pendingFirebaseUser && !needsVerification) {
    return (
      <div className="min-h-screen bg-[#FFF9F2] flex items-center justify-center p-4 py-10">
        <form
          onSubmit={handleSaveOnboarding}
          className="max-w-lg w-full bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#2B2130]/10"
        >
          <DuoLogo size={38} />
          <h1 className="font-display font-extrabold text-2xl text-[#2B2130] mt-4">
            Kenalan Dulu Yuk!
          </h1>
          <p className="text-sm text-[#6E5F74] mt-1">
            Atur karakter dan nama panggilanmu di dunia kecil DUO.
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#2B2130] mb-1.5">
                Nama Panggilan *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Contoh: Adrian"
                className="w-full min-h-[46px] px-4 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm focus:outline-none focus:border-[#FF7F6B]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2130] mb-2">
                Pilih Avatar Karakter
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    className={`p-2 rounded-2xl border flex flex-col items-center gap-1 transition-all ${
                      avatarId === av.id
                        ? 'border-[#FF7F6B] bg-[#FFE2CE]/50 ring-2 ring-[#FF7F6B]/30'
                        : 'border-[#2B2130]/10 bg-[#FFF9F2]'
                    }`}
                  >
                    <PlayerAvatar avatarId={av.id} nickname={av.label} size="sm" />
                    <span className="text-[10px] font-semibold text-[#2B2130] truncate w-full text-center">
                      {av.label.split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2130] mb-2">
                Warna Karakter
              </label>
              <div className="flex items-center gap-2.5">
                {CHARACTER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.hex)}
                    className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-transform ${
                      color === c.hex ? 'border-[#2B2130] scale-110' : 'border-white shadow-sm'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    aria-label={c.name}
                  >
                    {color === c.hex && <Check className="w-4 h-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#2B2130] mb-1.5">
                  Nama Pasangan (opsional)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  placeholder="Nama panggilan si dia"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#2B2130] mb-1.5">
                  Tanggal Ulang Tahun (opsional)
                </label>
                <input
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full min-h-[48px] rounded-2xl bg-[#FF7F6B] hover:bg-[#E8624D] text-white font-display font-bold text-base shadow-sm transition-colors"
          >
            {loading ? 'Menyimpan...' : 'Masuk ke Dunia DUO'}
          </button>
        </form>
      </div>
    );
  }

  // Step A: Login / Register Screen
  return (
    <div className="min-h-screen bg-[#FFF9F2] flex items-center justify-center p-4 py-8">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left Brand & Mascot Showcase */}
        <div className="bg-[#FFE2CE] rounded-3xl p-6 sm:p-8 flex flex-col justify-between border border-[#2B2130]/10">
          <div>
            <DuoLogo size={40} />
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#2B2130] mt-5 leading-tight">
              Our Little World, Selalu Dekat Meski Jauh.
            </h1>
            <p className="text-sm sm:text-base text-[#5C495E] mt-3 leading-relaxed">
              Main UNO Online, Duo Ludo, kuis pasangan, dan rawat pulau berdua secara gratis tanpa iklan atau paywall.
            </p>
          </div>

          <div className="mt-6 rounded-3xl overflow-hidden bg-[#FFF9F2] border border-[#2B2130]/10 aspect-square max-w-[260px] mx-auto shadow-sm">
            <img
              src="/src/assets/images/duo_mascot_pair_1796213283945.jpg"
              alt="Maskot Pasangan DUO"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#2B2130]/10 flex flex-col justify-center">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[50px] px-4 rounded-2xl bg-[#2B2130] hover:bg-[#3F3146] text-white font-display font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors"
          >
            <span>Masuk Cepat dengan Google</span>
          </button>

          <div className="flex items-center gap-3 my-5">
            <div className="h-px flex-1 bg-[#2B2130]/10" />
            <span className="text-xs font-medium text-[#6E5F74]">atau akun email</span>
            <div className="h-px flex-1 bg-[#2B2130]/10" />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#FDF1E8] mb-4">
            {[
              { id: 'login', label: 'Masuk' },
              { id: 'register', label: 'Daftar' },
              { id: 'reset', label: 'Reset Sandi' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAuthTab(t.id as 'login' | 'register' | 'reset');
                  setError(null);
                  setInfo(null);
                }}
                className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                  authTab === t.id ? 'bg-white text-[#2B2130] shadow-xs' : 'text-[#6E5F74]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-3 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs leading-relaxed">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-3 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs leading-relaxed">
              {info}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <div className="relative">
              <Mail className="w-4 h-4 text-[#6E5F74] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email kamu"
                className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm focus:outline-none focus:border-[#FF7F6B]"
              />
            </div>

            {authTab !== 'reset' && (
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#6E5F74] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kata sandi (minimal 6 karakter)"
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/15 text-sm focus:outline-none focus:border-[#FF7F6B]"
                />
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-[#6E5F74] cursor-pointer select-none py-1">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="rounded border-[#2B2130]/30 accent-[#FF7F6B]"
              />
              <span>Ingat sesi login di perangkat ini</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-2xl bg-[#FF7F6B] hover:bg-[#E8624D] text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              {authTab === 'register' && <UserPlus className="w-4 h-4" />}
              <span>
                {loading
                  ? 'Memproses...'
                  : authTab === 'login'
                    ? 'Masuk ke Akun'
                    : authTab === 'register'
                      ? 'Buat Akun Baru'
                      : 'Kirim Link Reset Sandi'}
              </span>
            </button>
          </form>

          <button
            type="button"
            onClick={onEnterLocalGuest}
            className="mt-4 w-full min-h-[44px] rounded-2xl bg-[#FDF1E8] hover:bg-[#FFE2CE] text-[#2B2130] font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Smartphone className="w-4 h-4 text-[#6C4D8B]" />
            <span>Coba Mode Same Device Tanpa Login</span>
          </button>
        </div>
      </div>
    </div>
  );
};
