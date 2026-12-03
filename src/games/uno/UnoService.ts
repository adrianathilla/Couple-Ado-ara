import { doc, onSnapshot, runTransaction, serverTimestamp, Unsubscribe, writeBatch } from 'firebase/firestore';
import { CoupleRoom, GameRoom } from '../../types/duo';
import { db, handleFirestoreError, OperationType } from '../../services/firebase/config';
import { dealUnoMatch, drawNFromDeck } from './UnoEngine';
import { canPlayUnoCard, describeUnoCard, UnoCard, UnoColor, UnoPendingGift, UnoPublicState } from './UnoRules';

function makeRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) code += chars[bytes[i] % chars.length];
  return `UNO-${code}`;
}

function makeGiftId(): string {
  return `g_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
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
    gameState: {
      ...dealt.publicState,
      pendingGifts: [],
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Host stores only their own private hand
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
  const roomRef = doc(db, 'rooms', room.roomId);
  const myHandRef = doc(db, 'rooms', room.roomId, 'hands', myUid);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) throw new Error('Room UNO tidak ditemukan.');
      const latest = snap.data() as GameRoom<UnoPublicState>;
      if (latest.playerIds.includes(myUid)) return;
      if (latest.status !== 'waiting' || latest.playerIds.length >= 2) {
        throw new Error('Room UNO sudah penuh atau selesai.');
      }

      const hostUid = latest.hostUid;
      const existingHostCount = latest.gameState.handCounts?.[hostUid] ?? 7;
      const drawRes = drawNFromDeck(
        latest.gameState.drawPile,
        latest.gameState.discardHistory,
        latest.gameState.discardTop,
        7
      );

      const nextPublic: UnoPublicState = {
        ...latest.gameState,
        drawPile: drawRes.nextDrawPile,
        discardHistory: drawRes.nextDiscardHistory,
        handCounts: {
          [hostUid]: existingHostCount,
          [myUid]: drawRes.drawn.length,
        },
        unoCalled: {
          [hostUid]: false,
          [myUid]: false,
        },
        pendingGifts: [],
        lastAction: 'Pasangan bergabung! Giliran Host memulai.',
      };

      tx.update(roomRef, {
        playerIds: [hostUid, myUid],
        status: 'playing',
        currentTurnUid: hostUid,
        gameState: nextPublic,
        updatedAt: serverTimestamp(),
      });
      tx.set(myHandRef, {
        uid: myUid,
        cards: drawRes.drawn,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Room')) throw error;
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
  const { room, myUid, opponentUid, cardId, chosenWildColor, playerName } = params;
  const roomRef = doc(db, 'rooms', room.roomId);
  const myHandRef = doc(db, 'rooms', room.roomId, 'hands', myUid);
  let resultWinner: string | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const [roomSnap, handSnap] = await Promise.all([tx.get(roomRef), tx.get(myHandRef)]);
      if (!roomSnap.exists() || !handSnap.exists()) {
        throw new Error('Data permainan tidak ditemukan.');
      }

      const latest = roomSnap.data() as GameRoom<UnoPublicState>;
      if (latest.status !== 'playing' || latest.currentTurnUid !== myUid) {
        throw new Error('Bukan giliranmu saat ini.');
      }

      const latestHand = (handSnap.data().cards as UnoCard[]) || [];
      const card = latestHand.find((c) => c.id === cardId);
      if (!card) throw new Error('Kartu tidak ditemukan.');
      if (!canPlayUnoCard(card, latest.gameState.discardTop, latest.gameState.activeColor)) {
        throw new Error('Kartu tidak valid untuk giliran ini.');
      }

      const actualOppUid = latest.playerIds.find((id) => id !== myUid) || opponentUid;
      const nextMyHand = latestHand.filter((c) => c.id !== cardId);
      let nextDrawPile = [...latest.gameState.drawPile];
      let nextDiscardHistory = [...latest.gameState.discardHistory, card];
      const nextColor: UnoColor = card.color === 'wild' ? chosenWildColor || 'red' : card.color;

      let nextTurnUid = actualOppUid;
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

      const currentOppCount = latest.gameState.handCounts[actualOppUid] ?? 0;
      let drawnForOpp: UnoCard[] = [];
      if (penaltyCount > 0) {
        const res = drawNFromDeck(nextDrawPile, nextDiscardHistory, card, penaltyCount);
        drawnForOpp = res.drawn;
        nextDrawPile = res.nextDrawPile;
        nextDiscardHistory = res.nextDiscardHistory;
      }

      const existingGifts: UnoPendingGift[] = Array.isArray(latest.gameState.pendingGifts)
        ? [...latest.gameState.pendingGifts]
        : [];
      if (drawnForOpp.length > 0) {
        existingGifts.push({
          id: makeGiftId(),
          toUid: actualOppUid,
          cards: drawnForOpp,
        });
      }

      const winnerUid = nextMyHand.length === 0 ? myUid : null;
      resultWinner = winnerUid;
      const isOneLeft = nextMyHand.length === 1;
      const unoCalled = Boolean(latest.gameState.unoCalled[myUid]);

      const nextPublic: UnoPublicState = {
        ...latest.gameState,
        discardTop: card,
        activeColor: nextColor,
        drawPile: nextDrawPile,
        discardHistory: nextDiscardHistory.slice(-24),
        handCounts: {
          ...latest.gameState.handCounts,
          [myUid]: nextMyHand.length,
          [actualOppUid]: currentOppCount + drawnForOpp.length,
        },
        unoCalled: {
          ...latest.gameState.unoCalled,
          [myUid]: isOneLeft ? unoCalled : false,
        },
        unoVulnerableUid: isOneLeft && !unoCalled ? myUid : null,
        pendingGifts: existingGifts,
        lastAction: `${playerName} memainkan ${describeUnoCard(card)}${
          penaltyCount > 0
            ? ` (+${penaltyCount} untuk lawan!)`
            : card.value === 'skip' || card.value === 'reverse'
              ? ' (Lawan dilewati!)'
              : ''
        }`,
      };

      tx.update(myHandRef, {
        cards: nextMyHand,
        updatedAt: serverTimestamp(),
      });
      tx.update(roomRef, {
        status: winnerUid ? 'finished' : 'playing',
        currentTurnUid: winnerUid ? '' : nextTurnUid,
        winnerUid: winnerUid || '',
        gameState: nextPublic,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('giliran') || error.message.includes('Kartu'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.roomId}`);
  }

  return { winnerUid: resultWinner };
}

export async function claimPendingGiftCards(roomId: string, myUid: string): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  const myHandRef = doc(db, 'rooms', roomId, 'hands', myUid);

  try {
    await runTransaction(db, async (tx) => {
      const [roomSnap, handSnap] = await Promise.all([tx.get(roomRef), tx.get(myHandRef)]);
      if (!roomSnap.exists() || !handSnap.exists()) return;
      const latest = roomSnap.data() as GameRoom<UnoPublicState>;
      const gifts = Array.isArray(latest.gameState.pendingGifts) ? latest.gameState.pendingGifts : [];
      const myGifts = gifts.filter((g) => g.toUid === myUid && g.cards?.length);
      if (myGifts.length === 0) return;

      const latestHand = (handSnap.data().cards as UnoCard[]) || [];
      let mergedHand = [...latestHand];
      for (const gift of myGifts) {
        if (gift.isRematchReset) {
          mergedHand = [...gift.cards];
        } else {
          const existingIds = new Set(mergedHand.map((c) => c.id));
          for (const c of gift.cards) {
            if (!existingIds.has(c.id)) {
              mergedHand.push(c);
              existingIds.add(c.id);
            }
          }
        }
      }

      const remainingGifts = gifts.filter((g) => g.toUid !== myUid);
      const nextPublic: UnoPublicState = {
        ...latest.gameState,
        handCounts: {
          ...latest.gameState.handCounts,
          [myUid]: mergedHand.length,
        },
        pendingGifts: remainingGifts,
      };

      tx.update(myHandRef, {
        cards: mergedHand,
        updatedAt: serverTimestamp(),
      });
      tx.update(roomRef, {
        gameState: nextPublic,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Will cleanly retry on next snapshot if concurrent write occurred
  }
}

export async function drawOneOnlineUnoCard(
  roomId: string,
  myUid: string,
  playerName: string
): Promise<{ drawnCard: UnoCard | null; isPlayable: boolean }> {
  const roomRef = doc(db, 'rooms', roomId);
  const myHandRef = doc(db, 'rooms', roomId, 'hands', myUid);
  let drawnCard: UnoCard | null = null;
  let isPlayable = false;

  try {
    await runTransaction(db, async (tx) => {
      const [roomSnap, handSnap] = await Promise.all([tx.get(roomRef), tx.get(myHandRef)]);
      if (!roomSnap.exists() || !handSnap.exists()) return;
      const latest = roomSnap.data() as GameRoom<UnoPublicState>;
      if (latest.status !== 'playing' || latest.currentTurnUid !== myUid) {
        throw new Error('Bukan giliranmu untuk mengambil kartu.');
      }

      const res = drawNFromDeck(
        latest.gameState.drawPile,
        latest.gameState.discardHistory,
        latest.gameState.discardTop,
        1
      );
      drawnCard = res.drawn[0] || null;
      if (!drawnCard) return;

      isPlayable = canPlayUnoCard(drawnCard, latest.gameState.discardTop, latest.gameState.activeColor);
      const latestHand = (handSnap.data().cards as UnoCard[]) || [];
      const nextMyHand = [...latestHand, drawnCard];
      const actualOppUid = latest.playerIds.find((id) => id !== myUid) || myUid;

      const nextPublic: UnoPublicState = {
        ...latest.gameState,
        drawPile: res.nextDrawPile,
        discardHistory: res.nextDiscardHistory,
        handCounts: {
          ...latest.gameState.handCounts,
          [myUid]: nextMyHand.length,
        },
        unoCalled: {
          ...latest.gameState.unoCalled,
          [myUid]: false,
        },
        unoVulnerableUid: null,
        lastAction: isPlayable
          ? `${playerName} mengambil 1 kartu dari deck.`
          : `${playerName} mengambil 1 kartu lalu giliran berganti.`,
      };

      tx.update(myHandRef, {
        cards: nextMyHand,
        updatedAt: serverTimestamp(),
      });
      tx.update(roomRef, {
        currentTurnUid: isPlayable ? myUid : actualOppUid,
        gameState: nextPublic,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('giliran')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
  }

  return { drawnCard, isPlayable };
}

export async function passOnlineUnoTurn(
  roomId: string,
  myUid: string,
  playerName: string
): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const latest = snap.data() as GameRoom<UnoPublicState>;
      if (latest.status !== 'playing' || latest.currentTurnUid !== myUid) return;
      const actualOppUid = latest.playerIds.find((id) => id !== myUid) || myUid;
      tx.update(roomRef, {
        currentTurnUid: actualOppUid,
        gameState: {
          ...latest.gameState,
          lastAction: `${playerName} menyimpan kartu dan melewati giliran.`,
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function shoutOnlineUno(roomId: string, myUid: string, playerName: string): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const latest = snap.data() as GameRoom<UnoPublicState>;
      if (latest.status !== 'playing') return;
      tx.update(roomRef, {
        gameState: {
          ...latest.gameState,
          unoCalled: { ...latest.gameState.unoCalled, [myUid]: true },
          unoVulnerableUid: latest.gameState.unoVulnerableUid === myUid ? null : latest.gameState.unoVulnerableUid,
          lastAction: `${playerName} berteriak UNO!`,
        },
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function challengeOnlineUnoPenalty(
  roomId: string,
  targetUid: string,
  challengerName: string
): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const latest = snap.data() as GameRoom<UnoPublicState>;
      if (latest.status !== 'playing' || latest.gameState.unoVulnerableUid !== targetUid) return;

      const res = drawNFromDeck(
        latest.gameState.drawPile,
        latest.gameState.discardHistory,
        latest.gameState.discardTop,
        2
      );
      const existingGifts: UnoPendingGift[] = Array.isArray(latest.gameState.pendingGifts)
        ? [...latest.gameState.pendingGifts]
        : [];
      existingGifts.push({
        id: makeGiftId(),
        toUid: targetUid,
        cards: res.drawn,
      });

      const nextPublic: UnoPublicState = {
        ...latest.gameState,
        drawPile: res.nextDrawPile,
        discardHistory: res.nextDiscardHistory,
        handCounts: {
          ...latest.gameState.handCounts,
          [targetUid]: (latest.gameState.handCounts[targetUid] || 1) + res.drawn.length,
        },
        unoVulnerableUid: null,
        pendingGifts: existingGifts,
        lastAction: `${challengerName} menantang lupa UNO! Penalti +2 kartu!`,
      };
      tx.update(roomRef, {
        gameState: nextPublic,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function rematchOnlineUnoRoom(
  room: GameRoom<UnoPublicState>,
  requesterUid: string
): Promise<void> {
  const roomRef = doc(db, 'rooms', room.roomId);
  const myHandRef = doc(db, 'rooms', room.roomId, 'hands', requesterUid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const latest = snap.data() as GameRoom<UnoPublicState>;
      if (latest.status !== 'finished') return;

      const otherUid = latest.playerIds.find((id) => id !== requesterUid) || requesterUid;
      const dealt = dealUnoMatch(requesterUid, otherUid, (latest.gameState.roundNumber || 1) + 1);

      tx.update(roomRef, {
        status: 'playing',
        currentTurnUid: requesterUid,
        winnerUid: '',
        gameState: {
          ...dealt.publicState,
          handCounts: { [requesterUid]: 7, [otherUid]: 7 },
          pendingGifts:
            otherUid !== requesterUid
              ? [{ id: makeGiftId(), toUid: otherUid, cards: dealt.hands[otherUid], isRematchReset: true }]
              : [],
        },
        updatedAt: serverTimestamp(),
      });
      tx.set(myHandRef, {
        uid: requesterUid,
        cards: dealt.hands[requesterUid],
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.roomId}`);
  }
}
