import { doc, getDoc, onSnapshot, serverTimestamp, Unsubscribe, writeBatch } from 'firebase/firestore';
import { CoupleRoom, GameRoom } from '../../types/duo';
import { db, handleFirestoreError, OperationType } from '../../services/firebase/config';
import { dealUnoMatch, drawNFromDeck } from './UnoEngine';
import { canPlayUnoCard, UnoCard, UnoColor, UnoPublicState } from './UnoRules';

function makeRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) code += chars[bytes[i] % chars.length];
  return `UNO-${code}`;
}

export async function createOnlineUnoRoom(couple: CoupleRoom, hostUid: string): Promise<string> {
  const roomId = makeRoomId();
  const partnerUid = couple.memberIds.find((id) => id !== hostUid) || 'pending_partner';
  const dealt = dealUnoMatch(hostUid, partnerUid, 1);

  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', roomId), {
    roomId,
    coupleId: couple.coupleId,
    gameId: 'uno',
    hostUid,
    allowedUids: couple.memberIds,
    playerIds: [hostUid],
    status: 'waiting',
    currentTurnUid: hostUid,
    gameState: dealt.publicState,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Host stores only their own private hand initially
  batch.set(doc(db, 'rooms', roomId, 'hands', hostUid), {
    uid: hostUid,
    cards: dealt.hands[hostUid],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
  }
  return roomId;
}

export async function joinOnlineUnoRoom(room: GameRoom<UnoPublicState>, myUid: string): Promise<void> {
  if (room.playerIds.includes(myUid)) return;
  const hostUid = room.hostUid;
  const hostHandSnap = await getDoc(doc(db, 'rooms', room.roomId, 'hands', hostUid)).catch(() => null);
  const existingHostCount = room.gameState.handCounts[hostUid] || 7;

  // Draw 7 fresh cards for the joining partner from the room's deck
  const drawRes = drawNFromDeck(
    room.gameState.drawPile,
    room.gameState.discardHistory,
    room.gameState.discardTop,
    7
  );

  const nextPublic: UnoPublicState = {
    ...room.gameState,
    drawPile: drawRes.nextDrawPile,
    discardHistory: drawRes.nextDiscardHistory,
    handCounts: {
      [hostUid]: hostHandSnap?.exists() ? (hostHandSnap.data().cards as UnoCard[]).length : existingHostCount,
      [myUid]: drawRes.drawn.length,
    },
    unoCalled: {
      [hostUid]: false,
      [myUid]: false,
    },
    lastAction: 'Pasangan bergabung! Giliran Host memulai.',
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId), {
    playerIds: [hostUid, myUid],
    status: 'playing',
    currentTurnUid: hostUid,
    gameState: nextPublic,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'rooms', room.roomId, 'hands', myUid), {
    uid: myUid,
    cards: drawRes.drawn,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.roomId}`);
  }
}

export function subscribeMyUnoHand(
  roomId: string,
  myUid: string,
  onHand: (cards: UnoCard[]) => void
): Unsubscribe {
  const path = `rooms/${roomId}/hands/${myUid}`;
  return onSnapshot(
    doc(db, 'rooms', roomId, 'hands', myUid),
    (snap) => {
      if (snap.exists()) {
        onHand((snap.data().cards as UnoCard[]) || []);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function commitOnlineUnoPlay(params: {
  room: GameRoom<UnoPublicState>;
  myUid: string;
  opponentUid: string;
  myHand: UnoCard[];
  cardId: string;
  chosenWildColor?: UnoColor;
  playerName: string;
}): Promise<{ winnerUid: string | null }> {
  const { room, myUid, opponentUid, myHand, cardId, chosenWildColor, playerName } = params;
  const card = myHand.find((c) => c.id === cardId);
  if (!card) throw new Error('Kartu tidak ditemukan.');
  if (!canPlayUnoCard(card, room.gameState.discardTop, room.gameState.activeColor)) {
    throw new Error('Kartu tidak valid untuk giliran ini.');
  }

  const nextMyHand = myHand.filter((c) => c.id !== cardId);
  let nextDrawPile = [...room.gameState.drawPile];
  let nextDiscardHistory = [...room.gameState.discardHistory, card];
  const nextColor: UnoColor = card.color === 'wild' ? (chosenWildColor || 'red') : card.color;

  let nextTurnUid = opponentUid;
  let penaltyCount = 0;

  if (card.value === 'skip' || card.value === 'reverse') {
    nextTurnUid = myUid;
  } else if (card.value === 'draw2') {
    penaltyCount = 2;
    nextTurnUid = myUid;
  } else if (card.value === 'wild4') {
    penaltyCount = 4;
    nextTurnUid = myUid;
  }

  // Note: To keep opponent's private hand unreadable to this client,
  // we push pending draw cards into opponent's hand via a clean server-checked batch?
  // Wait: in firestore.rules, rooms/{roomId}/hands/{opponentUid} IS writable by room participants,
  // OR even better: store `pendingPenaltyFor: { uid, cards }`?
  // Wait: if we store pendingDrawCards in publicState or update opponent's hand doc directly without reading it:
  // Actually, if we put `pendingDraw: { uid: opponentUid, count: penaltyCount }` in gameState,
  // Opponent's client auto-draws `count` cards into their own private hand doc when they see `pendingDraw`!
  // Let's do that! That way neither player EVER touches or reads the opponent's private hand doc!
  const currentOppCount = room.gameState.handCounts[opponentUid] || 0;
  let drawnForOpp: UnoCard[] = [];
  if (penaltyCount > 0) {
    const res = drawNFromDeck(nextDrawPile, nextDiscardHistory, card, penaltyCount);
    drawnForOpp = res.drawn;
    nextDrawPile = res.nextDrawPile;
    nextDiscardHistory = res.nextDiscardHistory;
  }

  const winnerUid = nextMyHand.length === 0 ? myUid : null;
  const isOneLeft = nextMyHand.length === 1;
  const unoCalled = Boolean(room.gameState.unoCalled[myUid]);

  const nextPublic: UnoPublicState = {
    ...room.gameState,
    discardTop: card,
    activeColor: nextColor,
    drawPile: nextDrawPile,
    discardHistory: nextDiscardHistory.slice(-24),
    handCounts: {
      ...room.gameState.handCounts,
      [myUid]: nextMyHand.length,
      [opponentUid]: currentOppCount + drawnForOpp.length,
    },
    unoCalled: {
      ...room.gameState.unoCalled,
      [myUid]: isOneLeft ? unoCalled : false,
    },
    unoVulnerableUid: isOneLeft && !unoCalled ? myUid : null,
    pendingGiftCards: drawnForOpp.length > 0 ? { toUid: opponentUid, cards: drawnForOpp } : null,
    lastAction: `${playerName} memainkan ${card.color === 'wild' ? card.value.toUpperCase() : `${card.color} ${card.value}`}${
      penaltyCount > 0 ? ` (+${penaltyCount} untuk lawan!)` : card.value === 'skip' || card.value === 'reverse' ? ' (Lawan dilewati!)' : ''
    }`,
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId, 'hands', myUid), {
    cards: nextMyHand,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'rooms', room.roomId), {
    status: winnerUid ? 'finished' : 'playing',
    currentTurnUid: winnerUid ? '' : nextTurnUid,
    winnerUid: winnerUid || '',
    gameState: nextPublic,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.roomId}`);
  }

  return { winnerUid };
}

export async function claimPendingGiftCards(
  room: GameRoom<UnoPublicState>,
  myUid: string,
  myHand: UnoCard[]
): Promise<void> {
  const gift = room.gameState.pendingGiftCards as
    | { toUid: string; cards: UnoCard[]; isRematchReset?: boolean }
    | null
    | undefined;
  if (!gift || gift.toUid !== myUid || !gift.cards?.length) return;

  const mergedHand = gift.isRematchReset ? [...gift.cards] : [...myHand, ...gift.cards];
  const nextPublic: UnoPublicState = {
    ...room.gameState,
    handCounts: {
      ...room.gameState.handCounts,
      [myUid]: mergedHand.length,
    },
    pendingGiftCards: null,
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId, 'hands', myUid), {
    cards: mergedHand,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'rooms', room.roomId), {
    gameState: nextPublic,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch {
    // will retry on next snapshot if conflict
  }
}

export async function drawOneOnlineUnoCard(
  room: GameRoom<UnoPublicState>,
  myUid: string,
  myHand: UnoCard[],
  playerName: string
): Promise<UnoCard | null> {
  const res = drawNFromDeck(
    room.gameState.drawPile,
    room.gameState.discardHistory,
    room.gameState.discardTop,
    1
  );
  const drawnCard = res.drawn[0];
  if (!drawnCard) return null;

  const nextMyHand = [...myHand, drawnCard];
  const nextPublic: UnoPublicState = {
    ...room.gameState,
    drawPile: res.nextDrawPile,
    discardHistory: res.nextDiscardHistory,
    handCounts: {
      ...room.gameState.handCounts,
      [myUid]: nextMyHand.length,
    },
    unoCalled: {
      ...room.gameState.unoCalled,
      [myUid]: false,
    },
    unoVulnerableUid: null,
    lastAction: `${playerName} mengambil 1 kartu dari deck.`,
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId, 'hands', myUid), {
    cards: nextMyHand,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'rooms', room.roomId), {
    gameState: nextPublic,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.roomId}`);
  }
  return drawnCard;
}

export async function passOnlineUnoTurn(
  room: GameRoom<UnoPublicState>,
  opponentUid: string,
  playerName: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId), {
    currentTurnUid: opponentUid,
    gameState: {
      ...room.gameState,
      lastAction: `${playerName} menyimpan kartu dan melewati giliran.`,
    },
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.roomId}`);
  }
}

export async function shoutOnlineUno(room: GameRoom<UnoPublicState>, myUid: string, playerName: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId), {
    gameState: {
      ...room.gameState,
      unoCalled: { ...room.gameState.unoCalled, [myUid]: true },
      unoVulnerableUid: room.gameState.unoVulnerableUid === myUid ? null : room.gameState.unoVulnerableUid,
      lastAction: `${playerName} berteriak UNO!`,
    },
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.roomId}`);
  }
}

export async function challengeOnlineUnoPenalty(
  room: GameRoom<UnoPublicState>,
  targetUid: string,
  challengerName: string
): Promise<void> {
  if (room.gameState.unoVulnerableUid !== targetUid) return;
  const res = drawNFromDeck(room.gameState.drawPile, room.gameState.discardHistory, room.gameState.discardTop, 2);
  const nextPublic: UnoPublicState = {
    ...room.gameState,
    drawPile: res.nextDrawPile,
    discardHistory: res.nextDiscardHistory,
    handCounts: {
      ...room.gameState.handCounts,
      [targetUid]: (room.gameState.handCounts[targetUid] || 1) + res.drawn.length,
    },
    unoVulnerableUid: null,
    pendingGiftCards: { toUid: targetUid, cards: res.drawn },
    lastAction: `${challengerName} menantang lupa UNO! Penalti +2 kartu!`,
  };
  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId), {
    gameState: nextPublic,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.roomId}`);
  }
}

export async function rematchOnlineUnoRoom(
  room: GameRoom<UnoPublicState>,
  requesterUid: string
): Promise<void> {
  const otherUid = room.playerIds.find((id) => id !== requesterUid) || requesterUid;
  const dealt = dealUnoMatch(requesterUid, otherUid, (room.gameState.roundNumber || 1) + 1);

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.roomId), {
    status: 'playing',
    currentTurnUid: requesterUid,
    winnerUid: '',
    gameState: {
      ...dealt.publicState,
      handCounts: { [requesterUid]: 7, [otherUid]: 7 },
      pendingGiftCards:
        otherUid !== requesterUid
          ? { toUid: otherUid, cards: dealt.hands[otherUid], isRematchReset: true }
          : null,
    },
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'rooms', room.roomId, 'hands', requesterUid), {
    cards: dealt.hands[requesterUid],
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.roomId}`);
  }
}
