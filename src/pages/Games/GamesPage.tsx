import { BookOpen, Search, Smartphone, Wifi } from 'lucide-react';
import React, { useState } from 'react';
import { GAMES_CATALOG, GameMeta } from '../../data/gamesCatalog';
import { CoupleRoom, GameId, GameRoom, PlayMode } from '../../types/duo';

interface GamesPageProps {
  couple: CoupleRoom | null;
  activeRooms: GameRoom[];
  onStartGame: (gameId: GameId, mode: PlayMode) => void;
  onJoinRoom: (room: GameRoom) => void;
}

const CATEGORIES = ['Semua', 'Card & Board', 'Couple Quiz', 'Reflex & Arcade', 'Strategy & Puzzle'] as const;

export const GamesPage: React.FC<GamesPageProps> = ({
  couple,
  activeRooms,
  onStartGame,
  onJoinRoom,
}) => {
  const [category, setCategory] = useState<string>('Semua');
  const [query, setQuery] = useState('');
  const [rulesGame, setRulesGame] = useState<GameMeta | null>(null);

  const canPlayOnline = Boolean(couple && couple.memberIds.length >= 1);

  const filtered = GAMES_CATALOG.filter((g) => {
    const matchCat = category === 'Semua' || g.category === category;
    const matchQ =
      !query.trim() ||
      g.name.toLowerCase().includes(query.toLowerCase()) ||
      g.tagline.toLowerCase().includes(query.toLowerCase());
    return matchCat && matchQ;
  });

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#2B2130]">Perpustakaan Game</h1>
          <p className="text-sm text-[#6E5F74]">
            13 permainan gratis untuk berdua — online 2 perangkat atau same device.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#6E5F74] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari game..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl bg-white border border-[#2B2130]/10 text-sm focus:outline-none focus:border-[#FF7F6B]"
          />
        </div>
      </div>

      {/* Active Waiting Rooms */}
      {activeRooms.length > 0 && (
        <div className="p-4 rounded-3xl bg-[#FFE2CE] border border-[#FF7F6B]/30 space-y-2">
          <p className="font-display font-bold text-sm text-[#2B2130]">Room Multiplayer Aktif</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {activeRooms.map((r) => (
              <button
                key={r.roomId}
                type="button"
                onClick={() => onJoinRoom(r)}
                className="min-h-[52px] p-3.5 rounded-2xl bg-white text-left flex items-center justify-between shadow-xs"
              >
                <div>
                  <div className="font-display font-bold text-sm text-[#2B2130]">
                    {GAMES_CATALOG.find((g) => g.id === r.gameId)?.name || r.gameId}
                  </div>
                  <div className="text-xs font-mono text-[#6E5F74]">
                    {r.roomId} · {r.status === 'waiting' ? 'Menunggu lawan' : 'Sedang main'}
                  </div>
                </div>
                <span className="text-xs font-bold text-[#E8624D]">Masuk →</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Category Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`min-h-[40px] px-4 py-1.5 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              category === cat
                ? 'bg-[#2B2130] text-white'
                : 'bg-white text-[#6E5F74] border border-[#2B2130]/10 hover:text-[#2B2130]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Games Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((game) => (
          <div
            key={game.id}
            className="bg-white rounded-3xl p-5 shadow-sm border border-[#2B2130]/10 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#6E5F74]">
                  {game.category} · {game.duration}
                </span>
                <button
                  type="button"
                  onClick={() => setRulesGame(game)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[#FFF9F2] text-[#6C4D8B] flex items-center justify-center hover:bg-[#E5D9F8]"
                  aria-label={`Aturan ${game.name}`}
                >
                  <BookOpen className="w-4 h-4" />
                </button>
              </div>

              <h3 className="font-display font-extrabold text-lg text-[#2B2130] mt-1">{game.name}</h3>
              <p className="text-xs text-[#6E5F74] mt-1.5 leading-relaxed">{game.tagline}</p>
            </div>

            <div className="mt-5 flex items-center gap-2">
              {canPlayOnline && (
                <button
                  type="button"
                  onClick={() => onStartGame(game.id, 'online')}
                  className="flex-1 min-h-[44px] px-3 rounded-2xl bg-[#FF7F6B] hover:bg-[#E8624D] text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Online Room</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onStartGame(game.id, 'same_device')}
                className="flex-1 min-h-[44px] px-3 rounded-2xl bg-[#FDF1E8] hover:bg-[#FFE2CE] text-[#2B2130] font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Same Device</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Rules Modal */}
      {rulesGame && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#FFF9F2] rounded-3xl p-6 max-w-md w-full shadow-2xl border border-[#2B2130]/10">
            <h3 className="font-display font-extrabold text-xl text-[#2B2130]">{rulesGame.name}</h3>
            <p className="text-xs text-[#6C4D8B] font-semibold mt-0.5">
              {rulesGame.category} · {rulesGame.players} · {rulesGame.duration}
            </p>
            <ul className="mt-4 space-y-2 text-sm text-[#2B2130]">
              {rulesGame.rulesSummary.map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-bold text-[#FF7F6B]">{i + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setRulesGame(null)}
              className="mt-5 w-full min-h-[44px] rounded-2xl bg-[#2B2130] text-white font-display font-bold text-sm"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
