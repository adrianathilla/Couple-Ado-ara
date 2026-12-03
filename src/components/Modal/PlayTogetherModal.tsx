import { DoorOpen, PlusCircle, Smartphone, Users, X, Zap } from 'lucide-react';
import React, { useState } from 'react';
import { GAMES_CATALOG } from '../../data/gamesCatalog';
import { GameId, GameRoom, PlayMode } from '../../types/duo';

interface PlayTogetherModalProps {
  open: boolean;
  hasCouple: boolean;
  activeRooms: GameRoom[];
  onClose: () => void;
  onStartGame: (gameId: GameId, mode: PlayMode, roomId?: string) => void;
  onJoinExistingRoom: (room: GameRoom) => void;
  onJoinByCode: (roomCode: string) => Promise<void>;
  onGoCoupleSetup: () => void;
}

export const PlayTogetherModal: React.FC<PlayTogetherModalProps> = ({
  open,
  hasCouple,
  activeRooms,
  onClose,
  onStartGame,
  onJoinExistingRoom,
  onJoinByCode,
  onGoCoupleSetup,
}) => {
  const [view, setView] = useState<'menu' | 'create' | 'join' | 'same'>('menu');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setView('menu');
    setJoinError(null);
    setRoomCodeInput('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FFF9F2] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl border border-[#2B2130]/10 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="font-display font-extrabold text-xl text-[#2B2130]">Play Together</h3>
            <p className="text-xs text-[#6E5F74]">Pilih cara bermain bersama pasanganmu</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-white border border-[#2B2130]/10 flex items-center justify-center"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {view === 'menu' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                if (hasCouple) onStartGame('uno', 'online');
                else onStartGame('uno', 'same_device');
                handleClose();
              }}
              className="min-h-[86px] p-4 rounded-2xl bg-[#FF7F6B] text-white text-left flex flex-col justify-between shadow-sm hover:bg-[#E8624D] transition-colors"
            >
              <Zap className="w-5 h-5" />
              <div>
                <div className="font-display font-bold text-base">Quick Play</div>
                <div className="text-xs text-white/90">Langsung buka meja UNO</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => (hasCouple ? setView('create') : onGoCoupleSetup())}
              className="min-h-[86px] p-4 rounded-2xl bg-[#6C4D8B] text-white text-left flex flex-col justify-between shadow-sm hover:opacity-95 transition-opacity"
            >
              <PlusCircle className="w-5 h-5" />
              <div>
                <div className="font-display font-bold text-base">Create Private Room</div>
                <div className="text-xs text-white/85">
                  {hasCouple ? 'Buat room online 2 perangkat' : 'Hubungkan pasangan dulu'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => (hasCouple ? setView('join') : onGoCoupleSetup())}
              className="min-h-[86px] p-4 rounded-2xl bg-white border border-[#2B2130]/10 text-[#2B2130] text-left flex flex-col justify-between hover:bg-[#FDF1E8]"
            >
              <DoorOpen className="w-5 h-5 text-[#6C4D8B]" />
              <div>
                <div className="font-display font-bold text-base">Join Room</div>
                <div className="text-xs text-[#6E5F74]">
                  {activeRooms.length > 0 ? `${activeRooms.length} room aktif tersedia` : 'Masuk ke room pasangan'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setView('same')}
              className="min-h-[86px] p-4 rounded-2xl bg-[#FFE2CE] text-[#2B2130] text-left flex flex-col justify-between hover:brightness-95"
            >
              <Smartphone className="w-5 h-5 text-[#B9422E]" />
              <div>
                <div className="font-display font-bold text-base">Same Device</div>
                <div className="text-xs text-[#6E5F74]">Main berdua di 1 HP</div>
              </div>
            </button>
          </div>
        )}

        {(view === 'create' || view === 'same') && (
          <div>
            <button
              type="button"
              onClick={() => setView('menu')}
              className="text-xs font-semibold text-[#6C4D8B] mb-3"
            >
              ← Kembali ke pilihan
            </button>
            <p className="text-sm font-semibold text-[#2B2130] mb-3">
              {view === 'create' ? 'Pilih game untuk Room Online:' : 'Pilih game untuk Same Device:'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[50vh] overflow-y-auto pr-1">
              {GAMES_CATALOG.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    onStartGame(g.id, view === 'create' ? 'online' : 'same_device');
                    handleClose();
                  }}
                  className="min-h-[56px] p-3.5 rounded-2xl bg-white border border-[#2B2130]/10 text-left hover:border-[#FF7F6B] transition-colors"
                >
                  <div className="font-display font-bold text-sm text-[#2B2130]">{g.name}</div>
                  <div className="text-xs text-[#6E5F74]">{g.category} · {g.duration}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'join' && (
          <div>
            <button
              type="button"
              onClick={() => {
                setJoinError(null);
                setView('menu');
              }}
              className="text-xs font-semibold text-[#6C4D8B] mb-3"
            >
              ← Kembali ke pilihan
            </button>

            {activeRooms.length > 0 ? (
              <div className="space-y-2.5 mb-4">
                {activeRooms.map((r) => (
                  <button
                    key={r.roomId}
                    type="button"
                    onClick={() => {
                      onJoinExistingRoom(r);
                      handleClose();
                    }}
                    className="w-full min-h-[60px] p-4 rounded-2xl bg-white border border-[#FF7F6B]/40 flex items-center justify-between text-left hover:bg-[#FFE2CE]/40"
                  >
                    <div>
                      <div className="font-display font-bold text-sm text-[#2B2130]">
                        {GAMES_CATALOG.find((g) => g.id === r.gameId)?.name || r.gameId}
                      </div>
                      <div className="text-xs text-[#6E5F74] font-mono">
                        {r.roomId} · {r.status === 'waiting' ? 'Menunggu kamu' : 'Sedang berjalan'}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#E8624D]">Masuk →</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-white border border-[#2B2130]/10 text-center text-sm text-[#6E5F74] mb-4">
                <Users className="w-6 h-6 mx-auto mb-1 text-[#6C4D8B]" />
                Belum ada room aktif dari pasangan.
              </div>
            )}

            {joinError && (
              <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3">
                {joinError}
              </p>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const code = roomCodeInput.trim().toUpperCase();
                if (!code || joiningCode) return;
                setJoiningCode(true);
                setJoinError(null);
                try {
                  await onJoinByCode(code);
                  handleClose();
                } catch (err) {
                  setJoinError(err instanceof Error ? err.message : 'Room tidak ditemukan atau sudah berakhir.');
                } finally {
                  setJoiningCode(false);
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder="Masukkan kode room (mis. UNO-AB12CD / RM-AB12CD)"
                className="flex-1 min-h-[44px] px-3.5 rounded-2xl bg-white border border-[#2B2130]/15 text-sm font-mono uppercase"
              />
              <button
                type="submit"
                disabled={joiningCode}
                className="min-h-[44px] px-4 rounded-2xl bg-[#6C4D8B] text-white font-display font-bold text-sm whitespace-nowrap disabled:opacity-60"
              >
                {joiningCode ? 'Masuk...' : 'Gabung'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
