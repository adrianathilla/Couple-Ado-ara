import confetti from 'canvas-confetti';
import { AlertCircle, ArrowLeft, Check, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { audioEngine } from '../../services/audio/audioEngine';
import {
  closeWaitingRoom,
  incrementMyUserStats,
  recordCompletedMatch,
  subscribeRoom,
} from '../../services/multiplayer/multiplayerService';
import { CoupleRoom, GameRoom, PlayMode, UserProfile } from '../../types/duo';
import { UnoCardView } from './UnoComponents/UnoCardView';
import { applyPlayCardMove, dealUnoMatch, drawNFromDeck } from './UnoEngine';
import { canPlayUnoCard, UNO_COLOR_META, UNO_COLORS, UnoCard, UnoColor, UnoPublicState } from './UnoRules';
import {
  challengeOnlineUnoPenalty,
  claimPendingGiftCards,
  commitOnlineUnoPlay,
  drawOneOnlineUnoCard,
  passOnlineUnoTurn,
  rematchOnlineUnoRoom,
  shoutOnlineUno,
  subscribeMyUnoHand,
} from './UnoService';

interface UnoGameProps {
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}

export const UnoGame: React.FC<UnoGameProps> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const [room, setRoom] = useState<GameRoom<UnoPublicState> | null>(null);
  const [myHand, setMyHand] = useState<UnoCard[]>([]);
  const [drawnPlayableId, setDrawnPlayableId] = useState<string | null>(null);
  const [pendingWildCardId, setPendingWildCardId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);

  // Local same-device / vs companion mode state
  const localP1 = user.uid;
  const localP2 = 'partner_local';
  const [localPublic, setLocalPublic] = useState<UnoPublicState | null>(null);
  const [localHands, setLocalHands] = useState<Record<string, UnoCard[]>>({});
  const [localTurn, setLocalTurn] = useState<string>(localP1);
  const [localWinner, setLocalWinner] = useState<string | null>(null);
  const [localSameDeviceCurtain, setLocalSameDeviceCurtain] = useState(false);
  const [localVsBot, setLocalVsBot] = useState(true);

  const recordedRoundRef = useRef<string>('');
  const claimingGiftRef = useRef<boolean>(false);

  // Initialize local game
  const startLocalMatch = () => {
    const dealt = dealUnoMatch(localP1, localP2, (localPublic?.roundNumber || 0) + 1);
    setLocalPublic(dealt.publicState);
    setLocalHands(dealt.hands);
    setLocalTurn(localP1);
    setLocalWinner(null);
    setDrawnPlayableId(null);
    setPendingWildCardId(null);
    setLocalSameDeviceCurtain(false);
    audioEngine.playCard();
  };

  useEffect(() => {
    if (mode === 'same_device' && !localPublic) {
      startLocalMatch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Online Firestore subscriptions
  useEffect(() => {
    if (mode !== 'online' || !roomId) return;
    const unsubRoom = subscribeRoom<UnoPublicState>(roomId, (nextRoom) => {
      setRoom(nextRoom);
    });
    const unsubHand = subscribeMyUnoHand(roomId, user.uid, (cards) => {
      setMyHand(cards);
    });
    return () => {
      unsubRoom();
      unsubHand();
    };
  }, [mode, roomId, user.uid]);

  // Clear local UI prompts if turn changes or round changes
  useEffect(() => {
    if (mode === 'online' && room && room.currentTurnUid !== user.uid) {
      setDrawnPlayableId(null);
      setPendingWildCardId(null);
    }
  }, [mode, room, user.uid]);

  // Claim pending gift cards (Draw 2 / Draw 4 / Penalty / Rematch reset)
  useEffect(() => {
    if (mode !== 'online' || !room || claimingGiftRef.current) return;
    const gifts = Array.isArray(room.gameState.pendingGifts) ? room.gameState.pendingGifts : [];
    const hasMyGift = gifts.some((g) => g.toUid === user.uid && g.cards?.length);
    if (!hasMyGift) return;

    claimingGiftRef.current = true;
    claimPendingGiftCards(room.roomId, user.uid).finally(() => {
      claimingGiftRef.current = false;
    });
  }, [mode, room, user.uid]);

  // Record online match finish once
  useEffect(() => {
    if (
      mode !== 'online' ||
      !room ||
      room.status !== 'finished' ||
      !room.winnerUid ||
      room.winnerUid === 'cancelled' ||
      !couple
    ) {
      return;
    }
    const key = `${room.roomId}_${room.gameState.roundNumber}`;
    if (recordedRoundRef.current === key) return;
    recordedRoundRef.current = key;

    if (room.winnerUid === user.uid) {
      audioEngine.playWin();
      confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
    } else {
      audioEngine.playLose();
    }

    incrementMyUserStats(user.uid, 'uno', room.winnerUid === user.uid).catch(() => {});

    if (room.hostUid === user.uid) {
      const winnerName =
        room.winnerUid === user.uid ? user.nickname : partner?.nickname || user.partnerName || 'Pasangan';
      recordCompletedMatch({
        couple,
        matchId: `uno_${room.roomId}_r${room.gameState.roundNumber}`,
        gameId: 'uno',
        gameName: 'UNO Online',
        winnerUid: room.winnerUid,
        winnerName,
        rewardCoins: 40,
        rewardXp: 35,
      }).catch(() => {});
    }
  }, [mode, room, couple, user, partner]);

  // Companion bot auto-move in local practice mode
  useEffect(() => {
    if (mode !== 'same_device' || !localVsBot || !localPublic || localWinner) return;
    if (localTurn !== localP2) return;

    const timer = window.setTimeout(() => {
      const botHand = localHands[localP2] || [];
      const playable = botHand.find((c) => canPlayUnoCard(c, localPublic.discardTop, localPublic.activeColor));
      if (playable) {
        const chosenColor: UnoColor =
          playable.color === 'wild'
            ? (UNO_COLORS.find((col) => botHand.some((h) => h.color === col)) || 'red')
            : playable.color;
        const res = applyPlayCardMove({
          publicState: localPublic,
          myHand: botHand,
          opponentHand: localHands[localP1] || [],
          myUid: localP2,
          opponentUid: localP1,
          cardId: playable.id,
          chosenWildColor: chosenColor,
          playerName: partner?.nickname || user.partnerName || 'Pasangan (Bot)',
        });
        audioEngine.playCard();
        setLocalPublic(res.nextPublic);
        setLocalHands({ [localP1]: res.nextOpponentHand, [localP2]: res.nextMyHand });
        if (res.winnerUid) {
          setLocalWinner(res.winnerUid);
          audioEngine.playLose();
          onLocalMatchEnd?.(partner?.nickname || 'Pasangan (Bot)', {
            [user.nickname]: res.nextOpponentHand.length,
            Bot: 0,
          });
        } else {
          setLocalTurn(res.nextTurnUid);
        }
      } else {
        const drawRes = drawNFromDeck(localPublic.drawPile, localPublic.discardHistory, localPublic.discardTop, 1);
        const drawn = drawRes.drawn[0];
        const nextBotHand = drawn ? [...botHand, drawn] : botHand;
        setLocalHands({ ...localHands, [localP2]: nextBotHand });
        setLocalPublic({
          ...localPublic,
          drawPile: drawRes.nextDrawPile,
          discardHistory: drawRes.nextDiscardHistory,
          handCounts: { ...localPublic.handCounts, [localP2]: nextBotHand.length },
          lastAction: `${partner?.nickname || 'Pasangan (Bot)'} mengambil 1 kartu.`,
        });
        setLocalTurn(localP1);
      }
    }, 850);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, localVsBot, localTurn, localPublic, localWinner]);

  const activePublic = mode === 'online' ? room?.gameState : localPublic;
  const activeTurnUid =
    mode === 'online' ? room?.currentTurnUid : localTurn;
  const activeViewerUid = mode === 'online' ? user.uid : localVsBot ? localP1 : localTurn;
  const activeHand = useMemo(
    () => (mode === 'online' ? myHand : localHands[activeViewerUid] || []),
    [mode, myHand, localHands, activeViewerUid]
  );

  const opponentUid =
    mode === 'online'
      ? room?.playerIds.find((id) => id !== user.uid) || 'waiting'
      : activeViewerUid === localP1
        ? localP2
        : localP1;

  const opponentName =
    mode === 'online'
      ? partner?.nickname || user.partnerName || 'Pasangan'
      : localVsBot
        ? partner?.nickname || `${user.partnerName || 'Pasangan'} (Latihan)`
        : activeViewerUid === localP1
          ? partner?.nickname || 'Pemain 2'
          : user.nickname;

  const isMyTurn =
    mode === 'online'
      ? room?.status === 'playing' && room.currentTurnUid === user.uid
      : !localWinner && localTurn === activeViewerUid;

  const winnerUid = mode === 'online' ? (room?.status === 'finished' ? room.winnerUid : null) : localWinner;

  const handlePlayCard = async (card: UnoCard, wildColor?: UnoColor) => {
    if (!activePublic || !isMyTurn || busy) return;
    if (!canPlayUnoCard(card, activePublic.discardTop, activePublic.activeColor)) return;

    if (card.color === 'wild' && !wildColor) {
      setPendingWildCardId(card.id);
      return;
    }

    setPendingWildCardId(null);
    setDrawnPlayableId(null);
    setErrorMsg(null);

    if (mode === 'online' && room) {
      setBusy(true);
      try {
        audioEngine.playCard();
        await commitOnlineUnoPlay({
          room,
          myUid: user.uid,
          opponentUid,
          myHand,
          cardId: card.id,
          chosenWildColor: wildColor,
          playerName: user.nickname,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memainkan kartu.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Local mode
    const res = applyPlayCardMove({
      publicState: activePublic,
      myHand: activeHand,
      opponentHand: localHands[opponentUid] || [],
      myUid: activeViewerUid,
      opponentUid,
      cardId: card.id,
      chosenWildColor: wildColor,
      playerName: activeViewerUid === localP1 ? user.nickname : opponentName,
    });
    audioEngine.playCard();
    setLocalPublic(res.nextPublic);
    setLocalHands({
      [activeViewerUid]: res.nextMyHand,
      [opponentUid]: res.nextOpponentHand,
    });
    if (res.winnerUid) {
      setLocalWinner(res.winnerUid);
      audioEngine.playWin();
      confetti({ particleCount: 70, spread: 65, origin: { y: 0.65 } });
      const wName = res.winnerUid === localP1 ? user.nickname : opponentName;
      onLocalMatchEnd?.(wName, { [user.nickname]: res.nextMyHand.length });
    } else {
      setLocalTurn(res.nextTurnUid);
      if (!localVsBot && res.nextTurnUid !== activeViewerUid) {
        setLocalSameDeviceCurtain(true);
      }
    }
  };

  const handleDrawCard = async () => {
    if (!activePublic || !isMyTurn || busy || drawnPlayableId) return;
    setErrorMsg(null);

    if (mode === 'online' && room) {
      setBusy(true);
      try {
        audioEngine.playCard();
        const { drawnCard, isPlayable } = await drawOneOnlineUnoCard(room.roomId, user.uid, user.nickname);
        if (drawnCard && isPlayable) {
          setDrawnPlayableId(drawnCard.id);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal mengambil kartu.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const drawRes = drawNFromDeck(activePublic.drawPile, activePublic.discardHistory, activePublic.discardTop, 1);
    const drawn = drawRes.drawn[0];
    if (!drawn) return;
    audioEngine.playCard();
    const nextHand = [...activeHand, drawn];
    setLocalHands({ ...localHands, [activeViewerUid]: nextHand });
    setLocalPublic({
      ...activePublic,
      drawPile: drawRes.nextDrawPile,
      discardHistory: drawRes.nextDiscardHistory,
      handCounts: { ...activePublic.handCounts, [activeViewerUid]: nextHand.length },
      unoCalled: { ...activePublic.unoCalled, [activeViewerUid]: false },
      unoVulnerableUid: null,
      lastAction: `${activeViewerUid === localP1 ? user.nickname : opponentName} mengambil 1 kartu.`,
    });

    if (canPlayUnoCard(drawn, activePublic.discardTop, activePublic.activeColor)) {
      setDrawnPlayableId(drawn.id);
    } else {
      setLocalTurn(opponentUid);
      if (!localVsBot) setLocalSameDeviceCurtain(true);
    }
  };

  const handlePassAfterDraw = async () => {
    if (!activePublic) return;
    setDrawnPlayableId(null);
    if (mode === 'online' && room) {
      setBusy(true);
      try {
        await passOnlineUnoTurn(room.roomId, user.uid, user.nickname);
      } finally {
        setBusy(false);
      }
      return;
    }
    setLocalTurn(opponentUid);
    if (!localVsBot) setLocalSameDeviceCurtain(true);
  };

  const handleShoutUno = async () => {
    if (!activePublic) return;
    audioEngine.playUnoShout();
    if (mode === 'online' && room) {
      await shoutOnlineUno(room.roomId, user.uid, user.nickname);
      return;
    }
    setLocalPublic({
      ...activePublic,
      unoCalled: { ...activePublic.unoCalled, [activeViewerUid]: true },
      unoVulnerableUid: activePublic.unoVulnerableUid === activeViewerUid ? null : activePublic.unoVulnerableUid,
      lastAction: `${activeViewerUid === localP1 ? user.nickname : opponentName} berteriak UNO!`,
    });
  };

  const handleChallengeUno = async () => {
    if (!activePublic || activePublic.unoVulnerableUid !== opponentUid) return;
    audioEngine.playUnoShout();
    if (mode === 'online' && room) {
      await challengeOnlineUnoPenalty(room.roomId, opponentUid, user.nickname);
      return;
    }
    const drawRes = drawNFromDeck(activePublic.drawPile, activePublic.discardHistory, activePublic.discardTop, 2);
    const nextOpp = [...(localHands[opponentUid] || []), ...drawRes.drawn];
    setLocalHands({ ...localHands, [opponentUid]: nextOpp });
    setLocalPublic({
      ...activePublic,
      drawPile: drawRes.nextDrawPile,
      discardHistory: drawRes.nextDiscardHistory,
      handCounts: { ...activePublic.handCounts, [opponentUid]: nextOpp.length },
      unoVulnerableUid: null,
      lastAction: `${user.nickname} menantang lupa UNO! Penalti +2 kartu!`,
    });
  };

  const handleRematch = async () => {
    setDrawnPlayableId(null);
    setPendingWildCardId(null);
    if (mode === 'online' && room) {
      setBusy(true);
      try {
        await rematchOnlineUnoRoom(room, user.uid);
      } finally {
        setBusy(false);
      }
      return;
    }
    startLocalMatch();
  };

  if (mode === 'online' && !room) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#FFE2CE] flex items-center justify-center mb-3 animate-pulse">
          <Sparkles className="w-6 h-6 text-[#E8624D]" />
        </div>
        <p className="font-display font-bold text-lg text-[#2B2130]">Menghubungkan meja UNO...</p>
        <p className="text-sm text-[#6E5F74] mt-1">Menyinkronkan kartu aman dari server.</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 min-h-[44px] px-4 py-2 rounded-2xl bg-white border border-[#2B2130]/10 text-sm font-semibold"
        >
          Kembali
        </button>
      </div>
    );
  }

  if (mode === 'online' && room && (room.status === 'waiting' || (room.status === 'finished' && room.winnerUid === 'cancelled'))) {
    return (
      <OnlineRoomLobby
        gameName="UNO Online"
        roomId={room.roomId}
        hostUid={room.hostUid}
        user={user}
        partner={partner}
        isCancelled={room.status === 'finished' && room.winnerUid === 'cancelled'}
        onCancelRoom={() => closeWaitingRoom(room.roomId)}
        onExit={onExit}
      />
    );
  }

  if (!activePublic) return null;

  const oppCardCount = activePublic.handCounts[opponentUid] ?? 7;
  const activeColorMeta = UNO_COLOR_META[activePublic.activeColor];

  return (
    <div className="max-w-4xl mx-auto pb-8">
      {/* Top Game Bar */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={() => setConfirmExit(true)}
          className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#2B2130]/10 text-[#2B2130] font-medium text-sm flex items-center gap-2 hover:bg-[#FDF1E8] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Keluar</span>
        </button>

        <div className="text-center min-w-0">
          <div className="font-display font-bold text-base sm:text-lg text-[#2B2130] truncate">
            UNO {mode === 'online' ? `· ${room?.roomId}` : '· Same Device'}
          </div>
          <div className="text-xs text-[#6E5F74] tabular-nums">
            Ronde {activePublic.roundNumber} · Deck {activePublic.drawPile.length} kartu
          </div>
        </div>

        {mode === 'same_device' ? (
          <button
            type="button"
            onClick={() => {
              setLocalVsBot((v) => !v);
              startLocalMatch();
            }}
            className="min-h-[44px] px-3 py-2 rounded-2xl bg-[#E5D9F8] text-[#4C3268] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {localVsBot ? 'Mode: Vs Bot' : 'Mode: 2 Orang'}
          </button>
        ) : (
          <div className="text-xs font-mono font-bold text-emerald-700 bg-emerald-100 px-3 py-2 rounded-xl whitespace-nowrap shrink-0">
            Live Tersinkron
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="mb-3 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Felt Table */}
      <div
        className="relative rounded-3xl overflow-hidden shadow-lg border-4 border-[#FFF9F2] p-4 sm:p-6"
        style={{
          backgroundImage: `linear-gradient(rgba(43, 33, 48, 0.42), rgba(43, 33, 48, 0.56)), url('/src/assets/images/duo_uno_table_1796213282882.jpg')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Opponent Zone */}
        <div className="flex flex-col items-center gap-2 mb-6">
          <div className="flex items-center gap-3 text-white text-sm">
            <span className="font-display font-bold">{opponentName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-white/85">{oppCardCount} kartu</span>
            {activePublic.unoCalled[opponentUid] && oppCardCount === 1 && (
              <span className="font-display font-extrabold text-[#FFE2CE]">UNO!</span>
            )}
          </div>

          <div className="flex items-center justify-center -space-x-4 sm:-space-x-3 py-1">
            {Array.from({ length: Math.min(oppCardCount, 10) }).map((_, i) => (
              <UnoCardView key={i} faceDown size="sm" />
            ))}
            {oppCardCount > 10 && (
              <span className="ml-5 text-xs font-bold text-white tabular-nums">+{oppCardCount - 10}</span>
            )}
          </div>

          {activePublic.unoVulnerableUid === opponentUid && (
            <button
              type="button"
              onClick={handleChallengeUno}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-xs shadow-md hover:bg-[#E8624D] transition-colors flex items-center gap-1.5"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Tantang Lupa UNO (+2)!</span>
            </button>
          )}
        </div>

        {/* Center Deck + Discard Pile */}
        <div className="flex flex-col items-center justify-center gap-4 my-4">
          <div className="flex items-center justify-center gap-6 sm:gap-10">
            {/* Draw Deck */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                disabled={!isMyTurn || busy || Boolean(drawnPlayableId)}
                onClick={handleDrawCard}
                className={`group relative focus:outline-none transition-transform ${
                  isMyTurn && !drawnPlayableId ? 'hover:scale-105 active:scale-95 cursor-pointer' : 'opacity-70 cursor-not-allowed'
                }`}
              >
                <UnoCardView faceDown size="lg" />
                {isMyTurn && !drawnPlayableId && (
                  <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-[#FFF9F2] text-[#2B2130] text-[11px] font-bold px-2.5 py-0.5 rounded-lg shadow whitespace-nowrap">
                    Ambil Kartu
                  </span>
                )}
              </button>
            </div>

            {/* Active Discard */}
            <div className="flex flex-col items-center gap-2">
              <UnoCardView card={activePublic.discardTop} size="lg" />
              <div className="flex items-center gap-2 text-xs font-semibold text-white bg-black/35 px-3 py-1 rounded-xl">
                <span
                  className="w-3 h-3 rounded-full border border-white"
                  style={{ backgroundColor: activeColorMeta.bg }}
                />
                <span>Warna: {activeColorMeta.label}</span>
              </div>
            </div>
          </div>

          {/* Turn & Last Action Banner */}
          <div className="text-center max-w-md bg-black/35 backdrop-blur-sm text-white rounded-2xl px-4 py-2.5">
            <p className="font-display font-bold text-sm sm:text-base">
              {winnerUid
                ? winnerUid === activeViewerUid
                  ? 'Kamu Menang!'
                  : `${opponentName} Menang!`
                : isMyTurn
                  ? 'Giliranmu Bermain'
                  : `Menunggu giliran ${opponentName}...`}
            </p>
            <p className="text-xs text-white/80 mt-0.5">{activePublic.lastAction}</p>
          </div>
        </div>

        {/* Drawn Playable Prompt */}
        {drawnPlayableId && isMyTurn && (
          <div className="my-3 p-3 rounded-2xl bg-[#FFF9F2] text-[#2B2130] flex flex-wrap items-center justify-between gap-3 max-w-lg mx-auto shadow-lg">
            <span className="text-sm font-semibold">Kartu yang baru diambil cocok dimainkan!</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const card = activeHand.find((c) => c.id === drawnPlayableId);
                  if (card) handlePlayCard(card);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF7F6B] text-white text-xs font-bold whitespace-nowrap"
              >
                Mainkan Kartu Ini
              </button>
              <button
                type="button"
                onClick={handlePassAfterDraw}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FDF1E8] text-[#2B2130] text-xs font-semibold whitespace-nowrap"
              >
                Simpan & Lewati
              </button>
            </div>
          </div>
        )}

        {/* My Hand Controls & Cards */}
        <div className="mt-5 pt-4 border-t border-white/15">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="text-white text-sm">
              <span className="font-display font-bold">
                {activeViewerUid === localP1 ? user.nickname : opponentName}
              </span>
              <span className="text-white/75 ml-2 tabular-nums">({activeHand.length} kartu)</span>
            </div>

            <div className="flex items-center gap-2">
              {activeHand.length <= 2 && !activePublic.unoCalled[activeViewerUid] && !winnerUid && (
                <button
                  type="button"
                  onClick={handleShoutUno}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#EAB308] text-[#2B2130] font-display font-extrabold text-sm shadow-md hover:brightness-105 active:scale-95 transition-transform whitespace-nowrap"
                >
                  TERIAK UNO!
                </button>
              )}
              {activePublic.unoCalled[activeViewerUid] && (
                <span className="text-xs font-bold text-[#FFE2CE] flex items-center gap-1">
                  <Check className="w-4 h-4" /> UNO Aktif
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-3 px-1">
            {activeHand.map((card) => {
              const legal =
                isMyTurn &&
                !winnerUid &&
                canPlayUnoCard(card, activePublic.discardTop, activePublic.activeColor) &&
                (!drawnPlayableId || drawnPlayableId === card.id);
              return (
                <UnoCardView
                  key={card.id}
                  card={card}
                  playable={legal}
                  disabled={!legal || busy}
                  onClick={() => handlePlayCard(card)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Wild Color Picker Modal */}
      {pendingWildCardId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#FFF9F2] rounded-3xl p-6 max-w-xs w-full shadow-2xl border border-[#2B2130]/10">
            <h3 className="font-display font-bold text-lg text-[#2B2130] text-center mb-4">
              Pilih Warna Berikutnya
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {UNO_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    const card = activeHand.find((c) => c.id === pendingWildCardId);
                    if (card) handlePlayCard(card, col);
                  }}
                  className="min-h-[52px] rounded-2xl font-display font-bold text-sm shadow-sm active:scale-95 transition-transform"
                  style={{
                    backgroundColor: UNO_COLOR_META[col].bg,
                    color: UNO_COLOR_META[col].text,
                  }}
                >
                  {UNO_COLOR_META[col].label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingWildCardId(null)}
              className="mt-4 w-full min-h-[44px] rounded-xl text-sm font-semibold text-[#6E5F74] hover:bg-[#FDF1E8]"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Same Device Privacy Curtain */}
      {localSameDeviceCurtain && !localWinner && (
        <div className="fixed inset-0 z-50 bg-[#2B2130]/95 backdrop-blur-md flex items-center justify-center p-6 text-center">
          <div className="max-w-sm w-full bg-[#FFF9F2] rounded-3xl p-6 shadow-2xl">
            <h3 className="font-display font-bold text-xl text-[#2B2130]">Oper Perangkat!</h3>
            <p className="text-sm text-[#6E5F74] mt-2">
              Sekarang giliran <span className="font-bold text-[#2B2130]">{activeViewerUid === localP1 ? user.nickname : opponentName}</span>. Pastikan layar tidak terlihat lawan.
            </p>
            <button
              type="button"
              onClick={() => setLocalSameDeviceCurtain(false)}
              className="mt-5 w-full min-h-[48px] rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm shadow-md"
            >
              Siap, Buka Kartu Saya
            </button>
          </div>
        </div>
      )}

      {/* Winner Banner + Rematch */}
      {winnerUid && (
        <div className="mt-5 p-6 rounded-3xl bg-white border border-[#2B2130]/10 shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="font-display font-extrabold text-xl text-[#2B2130]">
              {winnerUid === activeViewerUid ? 'Selamat! Kamu memenangkan UNO!' : `${opponentName} memenangkan ronde ini!`}
            </h3>
            <p className="text-sm text-[#6E5F74] mt-1">
              {mode === 'online'
                ? 'Skor tersimpan · +40 koin & +35 XP untuk Our Little Island.'
                : 'Bermain bersama menambah keseruan harian kalian.'}
            </p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              disabled={busy}
              onClick={handleRematch}
              className="flex-1 sm:flex-initial min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#E8624D] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#FDF1E8] text-[#2B2130] font-semibold text-sm whitespace-nowrap"
            >
              Selesai
            </button>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#FFF9F2] rounded-3xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="font-display font-bold text-lg text-[#2B2130]">Keluar dari UNO?</h3>
            <p className="text-sm text-[#6E5F74] mt-1.5">
              {mode === 'online'
                ? 'Kamu bisa masuk lagi ke room yang sama selama pertandingan masih aktif.'
                : 'Progres ronde lokal saat ini akan direset.'}
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#FDF1E8] text-[#2B2130] font-semibold text-sm"
              >
                Lanjut Main
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex-1 min-h-[44px] rounded-xl bg-[#FF7F6B] text-white font-bold text-sm"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
