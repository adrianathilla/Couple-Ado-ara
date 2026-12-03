import { ArrowLeft, Copy, Heart, Loader2, XCircle } from 'lucide-react';
import React, { useState } from 'react';
import { PlayerAvatar } from '../PlayerAvatar/PlayerAvatar';
import { UserProfile } from '../../types/duo';

interface OnlineRoomLobbyProps {
  gameName: string;
  roomId?: string;
  hostUid?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  isCancelled?: boolean;
  onCancelRoom?: () => Promise<void>;
  onExit: () => void;
}

export const OnlineRoomLobby: React.FC<OnlineRoomLobbyProps> = ({
  gameName,
  roomId,
  hostUid,
  user,
  partner,
  isCancelled = false,
  onCancelRoom,
  onExit,
}) => {
  const [copied, setCopied] = useState(false);
  const [closing, setClosing] = useState(false);

  const isHost = !hostUid || hostUid === user.uid;

  const handleCopy = async () => {
    if (!roomId) return;
    await navigator.clipboard.writeText(roomId).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (isCancelled) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#2B2130]/10 text-center">
          <XCircle className="w-12 h-12 text-[#E8624D] mx-auto mb-3" />
          <h2 className="font-display font-extrabold text-xl text-[#2B2130]">Room Ditutup</h2>
          <p className="text-sm text-[#6E5F74] mt-1.5">
            Room {gameName} ini telah dibatalkan oleh pembuat room.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mt-5 min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm"
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto pb-8">
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#2B2130]/10 text-sm font-medium flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali</span>
        </button>
        <div className="text-center">
          <h2 className="font-display font-bold text-lg text-[#2B2130]">{gameName}</h2>
          <p className="text-xs text-[#6E5F74]">Lobby Room Online</p>
        </div>
        <div className="w-20" />
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#2B2130]/10 text-center">
        <div className="flex items-center justify-center gap-5 mb-6">
          <div className="flex flex-col items-center gap-2">
            <PlayerAvatar
              avatarId={user.avatarId}
              nickname={user.nickname}
              color={user.color}
              size="lg"
              presenceStatus="online"
            />
            <span className="font-display font-bold text-sm text-[#2B2130]">{user.nickname}</span>
            <span className="text-xs text-emerald-700 font-semibold">Siap</span>
          </div>

          <div className="w-10 h-10 rounded-full bg-[#FADCE4] text-[#C85A7C] flex items-center justify-center">
            <Heart className="w-5 h-5 fill-current" />
          </div>

          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <PlayerAvatar
                avatarId={partner?.avatarId || 'lavender-bunny'}
                nickname={partner?.nickname || 'P'}
                color={partner?.color}
                size="lg"
                presenceStatus="away"
              />
            </div>
            <span className="font-display font-bold text-sm text-[#2B2130]">
              {partner?.nickname || user.partnerName || 'Pasangan'}
            </span>
            <span className="text-xs text-[#6E5F74] inline-flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Menunggu masuk</span>
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FFF9F2] border border-[#2B2130]/10">
          <p className="text-xs font-semibold text-[#6E5F74]">Kode Room</p>
          <p className="font-mono font-extrabold text-2xl text-[#2B2130] tracking-wider mt-1">
            {roomId || '...'}
          </p>
          <p className="text-xs text-[#6E5F74] mt-2">
            Pasanganmu dapat langsung menekan banner room yang muncul di halaman Home / Games. Permainan otomatis dimulai begitu kalian berdua berada di dalam!
          </p>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
          {roomId && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#E5D9F8] text-[#4C3268] font-display font-bold text-sm flex items-center justify-center gap-2"
            >
              <Copy className="w-4 h-4" />
              <span>{copied ? 'Kode Disalin!' : 'Salin Kode Room'}</span>
            </button>
          )}
          {isHost && onCancelRoom && (
            <button
              type="button"
              disabled={closing}
              onClick={async () => {
                setClosing(true);
                try {
                  await onCancelRoom();
                } finally {
                  setClosing(false);
                  onExit();
                }
              }}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#FDF1E8] text-[#B9422E] font-semibold text-sm"
            >
              {closing ? 'Menutup...' : 'Batalkan Room'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
