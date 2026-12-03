import { ArrowLeft, Crown, RefreshCw, Shield, Star } from 'lucide-react';
import React, { useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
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

function getRingCoord(cellIdx: number): { row: number; col: number } {
  if (cellIdx <= 7) return { row: 0, col: cellIdx };
  if (cellIdx <= 13) return { row: cellIdx - 7, col: 7 };
  if (cellIdx <= 21) return { row: 7, col: 21 - cellIdx };
  return { row: 28 - cellIdx, col: 0 };
}

const P1_HOME_COORDS = [
  { row: 1, col: 1 },
  { row: 1, col: 2 },
  { row: 1, col: 3 },
  { row: 1, col: 4 },
];

const P2_HOME_COORDS = [
  { row: 6, col: 6 },
  { row: 6, col: 5 },
  { row: 6, col: 4 },
  { row: 6, col: 3 },
];

export function createInitialLudoState(p1: string, p2: string): LudoState {
  return {
    tokens: {
      [p1]: [-1, -1, -1, -1],
      [p2]: [-1, -1, -1, -1],
    },
    lastDice: null,
    hasRolled: false,
    message: 'Lempar dadu untuk mengeluarkan bidak (butuh angka 6)!',
  };
}

const DiceFace: React.FC<{ value: number | null; rolling: boolean }> = ({ value, rolling }) => {
  const pipsMap: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const activePips = value && pipsMap[value] ? pipsMap[value] : [4];

  return (
    <div
      className={`w-12 h-12 rounded-2xl bg-white border-2 border-[#2B2130]/15 shadow-inner grid grid-cols-3 grid-rows-3 p-2 gap-1 transition-transform ${
        rolling ? 'animate-spin' : ''
      }`}
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`w-2 h-2 rounded-full m-auto transition-opacity ${
            activePips.includes(idx) ? 'bg-[#2B2130] opacity-100' : 'opacity-0'
          }`}
        />
      ))}
    </div>
  );
};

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
    isWaitingLobby,
    isCancelled,
    isMyTurn,
    transactState,
    rematch,
    cancelRoom,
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

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Duo Ludo"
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

  if (!state) {
    return <div className="p-8 text-center text-sm text-[#6E5F74]">Memuat papan Ludo...</div>;
  }

  const playerOrder = [room?.playerIds[0] || p1Uid, room?.playerIds[1] || p2Uid];
  const hostName = playerOrder[0] === user.uid ? p1Name : p2Name;
  const guestName = playerOrder[1] === user.uid ? p1Name : p2Name;
  const activePlayerUid = mode === 'online' ? user.uid : currentTurnUid;

  const resolveTokens = (source: Record<string, number[]>, uid: string) =>
    source[uid] || [-1, -1, -1, -1];

  const tokensP1 = resolveTokens(state.tokens, playerOrder[0]);
  const tokensP2 = resolveTokens(state.tokens, playerOrder[1]);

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

      await transactState((latest, latestRoom) => {
        if (latestRoom && (latestRoom.status !== 'playing' || latestRoom.currentTurnUid !== user.uid)) return null;
        if (latest.hasRolled) return null;

        const order = [latestRoom?.playerIds[0] || playerOrder[0], latestRoom?.playerIds[1] || playerOrder[1]];
        const t1 = resolveTokens(latest.tokens, order[0]);
        const t2 = resolveTokens(latest.tokens, order[1]);
        const actorUid = latestRoom ? latestRoom.currentTurnUid || order[0] : currentTurnUid;
        const myTokens = actorUid === order[0] ? t1 : t2;
        const hasAnyMove = myTokens.some((pos) => canMoveToken(pos, dice));
        const actorName = actorUid === order[0] ? hostName : guestName;

        if (!hasAnyMove) {
          const nextUid = actorUid === order[0] ? order[1] : order[0];
          return {
            currentTurnUid: nextUid,
            gameState: {
              tokens: { [order[0]]: t1, [order[1]]: t2 },
              lastDice: dice,
              hasRolled: false,
              message: `${actorName} melempar ${dice}, belum ada bidak yang bisa jalan. Giliran berganti.`,
            },
          };
        }

        return {
          currentTurnUid: actorUid,
          gameState: {
            tokens: { [order[0]]: t1, [order[1]]: t2 },
            lastDice: dice,
            hasRolled: true,
            message: `${actorName} mendapat dadu ${dice}! Ketuk bidak yang menyala untuk melangkah.`,
          },
        };
      });
    }, 340);
  };

  const handleMoveToken = async (tokenIdx: number) => {
    if (!state.hasRolled || !state.lastDice || status !== 'playing') return;
    if (mode === 'online' && currentTurnUid !== user.uid) return;

    audioEngine.playTap();
    await transactState((latest, latestRoom) => {
      if (latestRoom && (latestRoom.status !== 'playing' || latestRoom.currentTurnUid !== user.uid)) return null;
      if (!latest.hasRolled || !latest.lastDice) return null;

      const order = [latestRoom?.playerIds[0] || playerOrder[0], latestRoom?.playerIds[1] || playerOrder[1]];
      const actorUid = latestRoom ? latestRoom.currentTurnUid || order[0] : currentTurnUid;
      const actorIdx = actorUid === order[0] ? 0 : 1;
      const oppUid = actorIdx === 0 ? order[1] : order[0];

      const t1 = [...resolveTokens(latest.tokens, order[0])];
      const t2 = [...resolveTokens(latest.tokens, order[1])];
      const myTokens = actorIdx === 0 ? t1 : t2;
      const oppTokens = actorIdx === 0 ? t2 : t1;
      const pos = myTokens[tokenIdx];
      const dice = latest.lastDice;

      if (!canMoveToken(pos, dice)) return null;

      const nextPos = pos === -1 ? 0 : pos + dice;
      myTokens[tokenIdx] = nextPos;

      let captureMsg = '';
      if (nextPos >= 0 && nextPos < TRACK_LEN) {
        const globalCell = toGlobalCell(actorIdx, nextPos);
        if (!SAFE_CELLS.includes(globalCell)) {
          for (let i = 0; i < oppTokens.length; i++) {
            if (oppTokens[i] >= 0 && oppTokens[i] < TRACK_LEN) {
              const oppGlobal = toGlobalCell(actorIdx === 0 ? 1 : 0, oppTokens[i]);
              if (oppGlobal === globalCell) {
                oppTokens[i] = -1;
                captureMsg = ' · Bidak lawan tertangkap pulang ke markas!';
              }
            }
          }
        }
      }

      const finishedAll = myTokens.every((t) => t === 32);
      const bonusTurn = dice === 6 || nextPos === 32 || Boolean(captureMsg);
      const nextTurn = finishedAll ? '' : bonusTurn ? actorUid : oppUid;
      const actorName = actorIdx === 0 ? hostName : guestName;

      const nextTokens =
        actorIdx === 0 ? { [order[0]]: myTokens, [order[1]]: oppTokens } : { [order[0]]: oppTokens, [order[1]]: myTokens };

      return {
        status: finishedAll ? 'finished' : 'playing',
        currentTurnUid: nextTurn,
        winnerUid: finishedAll ? actorUid : '',
        gameState: {
          tokens: nextTokens,
          lastDice: dice,
          hasRolled: false,
          message: finishedAll
            ? `${actorName} memasukkan seluruh 4 bidak ke finish!`
            : `${actorName} melangkah${captureMsg}${bonusTurn ? ' · Bonus giliran lagi!' : ''}`,
        },
      };
    });
  };

  const canCurrentViewerMoveIdx = (playerIdx: number, tokenIdx: number): boolean => {
    const uid = playerOrder[playerIdx];
    const isActorsTurn = currentTurnUid === uid && (mode === 'same_device' || uid === activePlayerUid);
    if (!isActorsTurn || !state.hasRolled || !state.lastDice || status !== 'playing') return false;
    const pos = (playerIdx === 0 ? tokensP1 : tokensP2)[tokenIdx];
    return canMoveToken(pos, state.lastDice);
  };

  // Build lookup of ring cells and home stretch cells
  const ringCells = Array.from({ length: TRACK_LEN }, (_, cellIdx) => {
    const coord = getRingCoord(cellIdx);
    const p1Here = tokensP1
      .map((p, idx) => (toGlobalCell(0, p) === cellIdx ? idx : -1))
      .filter((idx) => idx !== -1);
    const p2Here = tokensP2
      .map((p, idx) => (toGlobalCell(1, p) === cellIdx ? idx : -1))
      .filter((idx) => idx !== -1);
    return { cellIdx, ...coord, p1Here, p2Here, isSafe: SAFE_CELLS.includes(cellIdx) };
  });

  const p1FinishedCount = tokensP1.filter((t) => t === 32).length;
  const p2FinishedCount = tokensP2.filter((t) => t === 32).length;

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
        <div className="text-xs font-semibold px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700">
          {status === 'finished' ? 'Selesai' : mode === 'online' ? 'Live Tersinkron' : 'Aktif'}
        </div>
      </div>

      {/* Turn & Dice Card */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-[#2B2130]/10 mb-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-center sm:text-left">
          <p className="font-display font-bold text-base text-[#2B2130] flex items-center justify-center sm:justify-start gap-2">
            <span
              className="w-3 h-3 rounded-full inline-block"
              style={{
                backgroundColor:
                  (winnerUid || currentTurnUid) === playerOrder[0] ? '#FF7F6B' : '#6C4D8B',
              }}
            />
            <span>
              {winnerUid
                ? `Pemenang: ${winnerUid === playerOrder[0] ? hostName : guestName}`
                : isMyTurn
                  ? `Giliranmu (${currentTurnUid === playerOrder[0] ? hostName : guestName})`
                  : `Giliran ${currentTurnUid === playerOrder[0] ? hostName : guestName}`}
            </span>
          </p>
          <p className="text-sm text-[#6E5F74] mt-0.5">{state.message}</p>
        </div>

        <button
          type="button"
          disabled={!isMyTurn || state.hasRolled || rolling || status !== 'playing'}
          onClick={handleRollDice}
          className={`min-h-[56px] px-4 py-2 rounded-2xl font-display font-bold text-sm flex items-center gap-3 transition-transform whitespace-nowrap shrink-0 ${
            isMyTurn && !state.hasRolled && status === 'playing'
              ? 'bg-[#FF7F6B] text-white shadow-md active:scale-95 hover:bg-[#E8624D]'
              : 'bg-[#FDF1E8] text-[#6E5F74] cursor-not-allowed'
          }`}
        >
          <DiceFace value={state.lastDice} rolling={rolling} />
          <span>{state.hasRolled ? 'Pilih Bidak' : isMyTurn ? 'Lempar Dadu' : 'Menunggu'}</span>
        </button>
      </div>

      {/* True 2D Ludo Board (8x8 Grid) */}
      <div className="bg-white rounded-3xl p-3 sm:p-5 shadow-sm border border-[#2B2130]/10 mb-4">
        <div className="relative aspect-square max-w-[460px] mx-auto grid grid-cols-8 grid-rows-8 gap-1 sm:gap-1.5 bg-[#FDF1E8] p-2 rounded-2xl border border-[#2B2130]/10">
          {/* Outer 28-cell Shared Loop */}
          {ringCells.map((cell) => {
            const isP1Start = cell.cellIdx === 0;
            const isP2Start = cell.cellIdx === 14;
            return (
              <div
                key={`ring-${cell.cellIdx}`}
                style={{ gridRow: cell.row + 1, gridColumn: cell.col + 1 }}
                className={`rounded-lg border flex flex-col items-center justify-center relative select-none ${
                  isP1Start
                    ? 'bg-[#FFE2CE] border-[#FF7F6B]'
                    : isP2Start
                      ? 'bg-[#E5D9F8] border-[#6C4D8B]'
                      : cell.isSafe
                        ? 'bg-[#FFF3DA] border-[#EAB308]/60'
                        : 'bg-white border-[#2B2130]/10'
                }`}
              >
                {cell.isSafe && cell.p1Here.length === 0 && cell.p2Here.length === 0 && (
                  <Star className="w-3 h-3 text-[#C58A00] opacity-70" />
                )}
                <div className="flex flex-wrap items-center justify-center gap-0.5">
                  {cell.p1Here.map((tokenIdx) => {
                    const movable = canCurrentViewerMoveIdx(0, tokenIdx);
                    return (
                      <button
                        key={`p1-${tokenIdx}`}
                        type="button"
                        disabled={!movable}
                        onClick={() => handleMoveToken(tokenIdx)}
                        className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#FF7F6B] text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center shadow ${
                          movable ? 'ring-2 ring-[#2B2130] animate-bounce cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {tokenIdx + 1}
                      </button>
                    );
                  })}
                  {cell.p2Here.map((tokenIdx) => {
                    const movable = canCurrentViewerMoveIdx(1, tokenIdx);
                    return (
                      <button
                        key={`p2-${tokenIdx}`}
                        type="button"
                        disabled={!movable}
                        onClick={() => handleMoveToken(tokenIdx)}
                        className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#6C4D8B] text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center shadow ${
                          movable ? 'ring-2 ring-[#2B2130] animate-bounce cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {tokenIdx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* P1 Home Stretch (pos 28..31) */}
          {P1_HOME_COORDS.map((coord, stepIdx) => {
            const targetPos = 28 + stepIdx;
            const here = tokensP1.map((p, idx) => (p === targetPos ? idx : -1)).filter((i) => i !== -1);
            return (
              <div
                key={`p1h-${stepIdx}`}
                style={{ gridRow: coord.row + 1, gridColumn: coord.col + 1 }}
                className="rounded-lg bg-[#FFE2CE]/80 border border-[#FF7F6B]/40 flex items-center justify-center"
              >
                {here.map((tokenIdx) => {
                  const movable = canCurrentViewerMoveIdx(0, tokenIdx);
                  return (
                    <button
                      key={`p1ht-${tokenIdx}`}
                      type="button"
                      disabled={!movable}
                      onClick={() => handleMoveToken(tokenIdx)}
                      className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#FF7F6B] text-white text-[9px] font-bold flex items-center justify-center shadow ${
                        movable ? 'ring-2 ring-[#2B2130] animate-bounce cursor-pointer' : ''
                      }`}
                    >
                      {tokenIdx + 1}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* P2 Home Stretch (pos 28..31) */}
          {P2_HOME_COORDS.map((coord, stepIdx) => {
            const targetPos = 28 + stepIdx;
            const here = tokensP2.map((p, idx) => (p === targetPos ? idx : -1)).filter((i) => i !== -1);
            return (
              <div
                key={`p2h-${stepIdx}`}
                style={{ gridRow: coord.row + 1, gridColumn: coord.col + 1 }}
                className="rounded-lg bg-[#E5D9F8]/80 border border-[#6C4D8B]/40 flex items-center justify-center"
              >
                {here.map((tokenIdx) => {
                  const movable = canCurrentViewerMoveIdx(1, tokenIdx);
                  return (
                    <button
                      key={`p2ht-${tokenIdx}`}
                      type="button"
                      disabled={!movable}
                      onClick={() => handleMoveToken(tokenIdx)}
                      className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#6C4D8B] text-white text-[9px] font-bold flex items-center justify-center shadow ${
                        movable ? 'ring-2 ring-[#2B2130] animate-bounce cursor-pointer' : ''
                      }`}
                    >
                      {tokenIdx + 1}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* P1 Base Yard (rows 3..4, cols 2..3) */}
          <div
            style={{ gridRow: '3 / span 2', gridColumn: '2 / span 2' }}
            className="rounded-xl bg-[#FFE2CE] border-2 border-[#FF7F6B]/50 p-1.5 flex flex-col items-center justify-between"
          >
            <span className="text-[9px] font-display font-bold text-[#B9422E] truncate max-w-full">
              {hostName}
            </span>
            <div className="grid grid-cols-2 gap-1">
              {tokensP1.map((pos, idx) =>
                pos === -1 ? (
                  <button
                    key={`p1b-${idx}`}
                    type="button"
                    disabled={!canCurrentViewerMoveIdx(0, idx)}
                    onClick={() => handleMoveToken(idx)}
                    className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#FF7F6B] text-white text-[9px] font-bold flex items-center justify-center shadow ${
                      canCurrentViewerMoveIdx(0, idx) ? 'ring-2 ring-[#2B2130] animate-bounce cursor-pointer' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                ) : (
                  <span key={`p1b-${idx}`} className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white/50" />
                )
              )}
            </div>
          </div>

          {/* P2 Base Yard (rows 5..6, cols 6..7) */}
          <div
            style={{ gridRow: '5 / span 2', gridColumn: '6 / span 2' }}
            className="rounded-xl bg-[#E5D9F8] border-2 border-[#6C4D8B]/50 p-1.5 flex flex-col items-center justify-between"
          >
            <span className="text-[9px] font-display font-bold text-[#4C3268] truncate max-w-full">
              {guestName}
            </span>
            <div className="grid grid-cols-2 gap-1">
              {tokensP2.map((pos, idx) =>
                pos === -1 ? (
                  <button
                    key={`p2b-${idx}`}
                    type="button"
                    disabled={!canCurrentViewerMoveIdx(1, idx)}
                    onClick={() => handleMoveToken(idx)}
                    className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#6C4D8B] text-white text-[9px] font-bold flex items-center justify-center shadow ${
                      canCurrentViewerMoveIdx(1, idx) ? 'ring-2 ring-[#2B2130] animate-bounce cursor-pointer' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                ) : (
                  <span key={`p2b-${idx}`} className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white/50" />
                )
              )}
            </div>
          </div>

          {/* Center Finish Hub (rows 4..5, cols 4..5) */}
          <div
            style={{ gridRow: '4 / span 2', gridColumn: '4 / span 2' }}
            className="rounded-xl bg-gradient-to-br from-[#FFF3DA] to-[#FADCE4] border-2 border-[#EAB308]/60 flex flex-col items-center justify-center p-1 text-center shadow-inner"
          >
            <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-[#C58A00]" />
            <div className="text-[9px] font-display font-extrabold text-[#2B2130] mt-0.5">FINISH</div>
            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-mono font-bold tabular-nums">
              <span className="text-[#B9422E]">{p1FinishedCount}</span>
              <span className="text-[#6E5F74]">:</span>
              <span className="text-[#4C3268]">{p2FinishedCount}</span>
            </div>
          </div>
        </div>

        {/* Large Touch-Friendly Token Action Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-[#2B2130]/10">
          {[
            { idx: 0, uid: playerOrder[0], name: hostName, tokens: tokensP1, color: '#FF7F6B', bg: '#FFE2CE' },
            { idx: 1, uid: playerOrder[1], name: guestName, tokens: tokensP2, color: '#6C4D8B', bg: '#E5D9F8' },
          ].map((pl) => (
            <div key={pl.uid} className="rounded-2xl p-3.5" style={{ backgroundColor: pl.bg }}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-display font-bold text-sm text-[#2B2130] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" style={{ color: pl.color }} />
                  {pl.name}
                </span>
                <span className="text-xs font-mono text-[#6E5F74] tabular-nums">
                  Finish: {pl.tokens.filter((t) => t === 32).length}/4
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {pl.tokens.map((pos, tIdx) => {
                  const movable = canCurrentViewerMoveIdx(pl.idx, tIdx);
                  return (
                    <button
                      key={tIdx}
                      type="button"
                      disabled={!movable}
                      onClick={() => handleMoveToken(tIdx)}
                      className={`min-h-[48px] rounded-xl border text-xs font-bold flex flex-col items-center justify-center transition-transform ${
                        movable
                          ? 'bg-white border-[#2B2130] shadow-md scale-105 cursor-pointer'
                          : 'bg-white/70 border-transparent opacity-80 cursor-default'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full text-white text-[10px] flex items-center justify-center mb-0.5"
                        style={{ backgroundColor: pl.color }}
                      >
                        {tIdx + 1}
                      </span>
                      <span className="text-[10px] text-[#2B2130] tabular-nums">
                        {pos === -1 ? 'Markas' : pos === 32 ? 'Finish' : pos >= TRACK_LEN ? `Jalur ${pos - 27}` : `#${pos + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {status === 'finished' && (
          <div className="mt-4 pt-4 border-t border-[#2B2130]/10 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => rematch(createInitialLudoState(playerOrder[0], playerOrder[1]))}
              className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
