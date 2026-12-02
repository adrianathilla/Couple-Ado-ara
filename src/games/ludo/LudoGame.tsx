import { ArrowLeft, Dices, RefreshCw, Star } from 'lucide-react';
import React, { useState } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface LudoState extends Record<string, unknown> {
  // Position: -1 = base, 0..27 = main shared loop, 28..31 = home stretch, 32 = finished
  tokens: Record<string, number[]>;
  lastDice: number | null;
  hasRolled: boolean;
  message: string;
}

const TRACK_LEN = 28;
const SAFE_CELLS = [0, 7, 14, 21];

function toGlobalCell(playerIndex: number, relPos: number): number {
  if (relPos < 0 || relPos >= TRACK_LEN) return -1;
  const offset = playerIndex === 0 ? 0 : 14;
  return (relPos + offset) % TRACK_LEN;
}

export function createInitialLudoState(p1: string, p2: string): LudoState {
  return {
    tokens: {
      [p1]: [-1, -1, -1, -1],
      [p2]: [-1, -1, -1, -1],
    },
    lastDice: null,
    hasRolled: false,
    message: 'Lempar dadu untuk mengeluarkan bidak (angka 6)!',
  };
}

interface LudoGameProps {
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}

export const LudoGame: React.FC<LudoGameProps> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const [rolling, setRolling] = useState(false);

  const initial = createInitialLudoState(user.uid, 'partner_local');
  const {
    room,
    state,
    status,
    currentTurnUid,
    winnerUid,
    p1Uid,
    p2Uid,
    p1Name,
    p2Name,
    isMyTurn,
    pushState,
    rematch,
  } = useMultiplayerGameRoom<LudoState>({
    mode,
    roomId,
    gameId: 'ludo',
    gameName: 'Duo Ludo',
    initialLocalState: initial,
    user,
    partner,
    couple,
    onLocalMatchEnd,
  });

  if (!state) {
    return <div className="p-8 text-center text-sm text-[#6E5F74]">Memuat papan Ludo...</div>;
  }

  const activePlayerUid = mode === 'online' ? user.uid : currentTurnUid;
  const playerOrder = [room?.playerIds[0] || p1Uid, room?.playerIds[1] || p2Uid];
  const tokensP1 = state.tokens[playerOrder[0]] || [-1, -1, -1, -1];
  const tokensP2 = state.tokens[playerOrder[1]] || state.tokens['pending'] || [-1, -1, -1, -1];

  const getPlayerTokens = (uid: string) => state.tokens[uid] || [-1, -1, -1, -1];

  const canMoveToken = (pos: number, dice: number) => {
    if (pos === -1) return dice === 6;
    if (pos >= 32) return false;
    return pos + dice <= 32;
  };

  const handleRollDice = async () => {
    if (!isMyTurn || state.hasRolled || rolling || status !== 'playing') return;
    setRolling(true);
    audioEngine.playDice();

    window.setTimeout(async () => {
      const dice = Math.floor(Math.random() * 6) + 1;
      setRolling(false);
      const myTokens = getPlayerTokens(currentTurnUid);
      const hasAnyMove = myTokens.some((pos) => canMoveToken(pos, dice));
      const actorName = currentTurnUid === playerOrder[0] ? p1Name : p2Name;

      if (!hasAnyMove) {
        const nextUid = currentTurnUid === playerOrder[0] ? playerOrder[1] : playerOrder[0];
        await pushState({
          currentTurnUid: nextUid,
          gameState: {
            ...state,
            tokens: { [playerOrder[0]]: tokensP1, [playerOrder[1]]: tokensP2 },
            lastDice: dice,
            hasRolled: false,
            message: `${actorName} melempar ${dice}, belum ada langkah sah. Giliran berganti.`,
          },
        });
      } else {
        await pushState({
          currentTurnUid,
          gameState: {
            ...state,
            tokens: { [playerOrder[0]]: tokensP1, [playerOrder[1]]: tokensP2 },
            lastDice: dice,
            hasRolled: true,
            message: `${actorName} mendapat dadu ${dice}! Pilih bidak untuk melangkah.`,
          },
        });
      }
    }, 320);
  };

  const handleMoveToken = async (tokenIdx: number) => {
    if (!state.hasRolled || !state.lastDice || status !== 'playing') return;
    if (mode === 'online' && currentTurnUid !== user.uid) return;

    const dice = state.lastDice;
    const actorIdx = currentTurnUid === playerOrder[0] ? 0 : 1;
    const oppUid = actorIdx === 0 ? playerOrder[1] : playerOrder[0];
    const myTokens = [...(actorIdx === 0 ? tokensP1 : tokensP2)];
    const oppTokens = [...(actorIdx === 0 ? tokensP2 : tokensP1)];
    const pos = myTokens[tokenIdx];

    if (!canMoveToken(pos, dice)) return;
    audioEngine.playTap();

    const nextPos = pos === -1 ? 0 : pos + dice;
    myTokens[tokenIdx] = nextPos;

    // Check capture on main loop outside safe star cells
    let captureMsg = '';
    if (nextPos >= 0 && nextPos < TRACK_LEN) {
      const globalCell = toGlobalCell(actorIdx, nextPos);
      if (!SAFE_CELLS.includes(globalCell)) {
        for (let i = 0; i < oppTokens.length; i++) {
          if (oppTokens[i] >= 0 && oppTokens[i] < TRACK_LEN) {
            const oppGlobal = toGlobalCell(actorIdx === 0 ? 1 : 0, oppTokens[i]);
            if (oppGlobal === globalCell) {
              oppTokens[i] = -1;
              captureMsg = ' · Bidak lawan pulang ke markas!';
            }
          }
        }
      }
    }

    const finishedAll = myTokens.every((t) => t === 32);
    const bonusTurn = dice === 6 || nextPos === 32 || Boolean(captureMsg);
    const nextTurn = finishedAll ? '' : bonusTurn ? currentTurnUid : oppUid;
    const actorName = actorIdx === 0 ? p1Name : p2Name;

    const nextTokens =
      actorIdx === 0
        ? { [playerOrder[0]]: myTokens, [playerOrder[1]]: oppTokens }
        : { [playerOrder[0]]: oppTokens, [playerOrder[1]]: myTokens };

    await pushState({
      status: finishedAll ? 'finished' : 'playing',
      currentTurnUid: nextTurn,
      winnerUid: finishedAll ? currentTurnUid : '',
      gameState: {
        tokens: nextTokens,
        lastDice: dice,
        hasRolled: false,
        message: finishedAll
          ? `${actorName} memasukkan seluruh 4 bidak ke finish!`
          : `${actorName} melangkah${captureMsg}${bonusTurn ? ' · Dapat giliran lagi!' : ''}`,
      },
    });
  };

  // Visual 28-cell ring coordinates in 7x7 grid
  const ringCells = Array.from({ length: TRACK_LEN }, (_, cellIdx) => {
    const p1Here = tokensP1.map((p, i) => (toGlobalCell(0, p) === cellIdx ? i + 1 : null)).filter(Boolean);
    const p2Here = tokensP2.map((p, i) => (toGlobalCell(1, p) === cellIdx ? i + 1 : null)).filter(Boolean);
    const isSafe = SAFE_CELLS.includes(cellIdx);
    return { cellIdx, p1Here, p2Here, isSafe };
  });

  const currentTokens = getPlayerTokens(currentTurnUid);

  return (
    <div className="max-w-3xl mx-auto pb-8">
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Duo Ludo</h2>
          <p className="text-xs text-[#6E5F74]">{mode === 'online' ? `Room ${room?.roomId}` : 'Same Device'}</p>
        </div>
        <div className="text-xs font-semibold px-3 py-2 rounded-xl bg-[#E5D9F8] text-[#4C3268]">
          {status === 'waiting' ? 'Menunggu' : status === 'finished' ? 'Selesai' : 'Aktif'}
        </div>
      </div>

      {/* Turn & Dice Card */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-[#2B2130]/10 mb-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <p className="font-display font-bold text-base text-[#2B2130]">
            {winnerUid
              ? `Pemenang: ${winnerUid === playerOrder[0] ? p1Name : p2Name}`
              : `Giliran: ${currentTurnUid === playerOrder[0] ? p1Name : p2Name}`}
          </p>
          <p className="text-sm text-[#6E5F74] mt-0.5">{state.message}</p>
        </div>

        <button
          type="button"
          disabled={!isMyTurn || state.hasRolled || rolling || status !== 'playing'}
          onClick={handleRollDice}
          className={`min-h-[48px] px-5 py-2.5 rounded-2xl font-display font-bold text-sm flex items-center gap-2 transition-transform whitespace-nowrap shrink-0 ${
            isMyTurn && !state.hasRolled && status === 'playing'
              ? 'bg-[#FF7F6B] text-white shadow-md active:scale-95 hover:bg-[#E8624D]'
              : 'bg-[#FDF1E8] text-[#6E5F74] cursor-not-allowed'
          }`}
        >
          <Dices className={`w-5 h-5 ${rolling ? 'animate-spin' : ''}`} />
          <span>{state.lastDice ? `Dadu: ${state.lastDice}` : 'Lempar Dadu'}</span>
        </button>
      </div>

      {/* Ludo Track Grid */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-[#2B2130]/10 mb-4">
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {ringCells.map((cell) => (
            <div
              key={cell.cellIdx}
              className={`aspect-square rounded-xl border flex flex-col items-center justify-center relative text-[10px] font-mono ${
                cell.isSafe
                  ? 'bg-[#FFF3DA] border-[#EAB308]/40 text-[#9A6B00]'
                  : 'bg-[#FFF9F2] border-[#2B2130]/10 text-[#6E5F74]'
              }`}
            >
              {cell.isSafe && <Star className="w-3 h-3 opacity-60" />}
              {!cell.isSafe && <span>{cell.cellIdx + 1}</span>}
              <div className="flex items-center gap-0.5 mt-0.5 flex-wrap justify-center">
                {cell.p1Here.map((num) => (
                  <span
                    key={`1-${num}`}
                    className="w-4 h-4 rounded-full bg-[#FF7F6B] text-white text-[9px] font-bold flex items-center justify-center shadow-sm"
                  >
                    {num}
                  </span>
                ))}
                {cell.p2Here.map((num) => (
                  <span
                    key={`2-${num}`}
                    className="w-4 h-4 rounded-full bg-[#6C4D8B] text-white text-[9px] font-bold flex items-center justify-center shadow-sm"
                  >
                    {num}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Home Stretch + Token Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 pt-4 border-t border-[#2B2130]/10">
          {[
            { uid: playerOrder[0], name: p1Name, tokens: tokensP1, color: '#FF7F6B', bg: '#FFE2CE' },
            { uid: playerOrder[1], name: p2Name, tokens: tokensP2, color: '#6C4D8B', bg: '#E5D9F8' },
          ].map((pl) => {
            const isActiveTurn = currentTurnUid === pl.uid && (mode === 'same_device' || pl.uid === activePlayerUid);
            return (
              <div key={pl.uid} className="rounded-2xl p-3.5" style={{ backgroundColor: pl.bg }}>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="font-display font-bold text-sm text-[#2B2130]">{pl.name}</span>
                  <span className="text-xs font-mono text-[#6E5F74] tabular-nums">
                    Finish: {pl.tokens.filter((t) => t === 32).length}/4
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {pl.tokens.map((pos, idx) => {
                    const movable = isActiveTurn && state.hasRolled && state.lastDice !== null && canMoveToken(pos, state.lastDice);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!movable}
                        onClick={() => handleMoveToken(idx)}
                        className={`min-h-[48px] rounded-xl border text-xs font-bold flex flex-col items-center justify-center transition-transform ${
                          movable
                            ? 'bg-white border-[#2B2130] shadow-md scale-105 cursor-pointer'
                            : 'bg-white/65 border-transparent opacity-80 cursor-default'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full text-white text-[10px] flex items-center justify-center mb-0.5"
                          style={{ backgroundColor: pl.color }}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-[10px] text-[#2B2130] tabular-nums">
                          {pos === -1 ? 'Markas' : pos === 32 ? 'Finish' : pos >= TRACK_LEN ? `Jalur ${pos - 27}` : `#${pos + 1}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {status === 'finished' && (
          <div className="mt-4 pt-4 border-t border-[#2B2130]/10 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => rematch(createInitialLudoState(playerOrder[0], playerOrder[1]))}
              className="min-h-[44px] px-5 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          </div>
        )}
      </div>

      {/* Unused currentTokens guard */}
      {currentTokens.length === 0 && null}
    </div>
  );
};
