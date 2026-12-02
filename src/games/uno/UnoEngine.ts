import { canPlayUnoCard, describeUnoCard, UNO_COLORS, UnoCard, UnoColor, UnoPublicState, UnoValue } from './UnoRules';

function secureRandomInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

export function shuffleCards(cards: UnoCard[]): UnoCard[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function createOfficialUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let idx = 0;

  for (const color of UNO_COLORS) {
    deck.push({ id: `c_${idx++}`, color, value: '0' });
    const doubledValues: UnoValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
    for (const val of doubledValues) {
      deck.push({ id: `c_${idx++}`, color, value: val });
      deck.push({ id: `c_${idx++}`, color, value: val });
    }
  }

  for (let i = 0; i < 4; i++) {
    deck.push({ id: `c_${idx++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `c_${idx++}`, color: 'wild', value: 'wild4' });
  }

  return shuffleCards(deck);
}

export function dealUnoMatch(player1Id: string, player2Id: string, roundNumber = 1): {
  publicState: UnoPublicState;
  hands: Record<string, UnoCard[]>;
} {
  const deck = createOfficialUnoDeck();
  const hand1 = deck.splice(0, 7);
  const hand2 = deck.splice(0, 7);

  let firstIdx = deck.findIndex((c) => c.color !== 'wild' && c.value !== 'draw2' && c.value !== 'skip' && c.value !== 'reverse');
  if (firstIdx === -1) firstIdx = 0;
  const [discardTop] = deck.splice(firstIdx, 1);

  const activeColor: UnoColor = discardTop.color === 'wild' ? 'red' : discardTop.color;

  return {
    hands: {
      [player1Id]: hand1,
      [player2Id]: hand2,
    },
    publicState: {
      discardTop,
      activeColor,
      drawPile: deck,
      discardHistory: [discardTop],
      handCounts: {
        [player1Id]: hand1.length,
        [player2Id]: hand2.length,
      },
      unoCalled: {
        [player1Id]: false,
        [player2Id]: false,
      },
      unoVulnerableUid: null,
      lastAction: 'Kartu dibagikan! Pertandingan dimulai.',
      roundNumber,
    },
  };
}

export function drawNFromDeck(
  drawPile: UnoCard[],
  discardHistory: UnoCard[],
  discardTop: UnoCard,
  count: number
): { drawn: UnoCard[]; nextDrawPile: UnoCard[]; nextDiscardHistory: UnoCard[] } {
  let pile = [...drawPile];
  let history = [...discardHistory];
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i++) {
    if (pile.length === 0 && history.length > 1) {
      const recyclable = history.filter((c) => c.id !== discardTop.id);
      pile = shuffleCards(recyclable);
      history = [discardTop];
    }
    const card = pile.shift();
    if (card) drawn.push(card);
  }

  return { drawn, nextDrawPile: pile, nextDiscardHistory: history };
}

export function applyPlayCardMove(params: {
  publicState: UnoPublicState;
  myHand: UnoCard[];
  opponentHand: UnoCard[];
  myUid: string;
  opponentUid: string;
  cardId: string;
  chosenWildColor?: UnoColor;
  playerName: string;
}): {
  nextPublic: UnoPublicState;
  nextMyHand: UnoCard[];
  nextOpponentHand: UnoCard[];
  nextTurnUid: string;
  winnerUid: string | null;
} {
  const { publicState, myHand, opponentHand, myUid, opponentUid, cardId, chosenWildColor, playerName } = params;
  const cardIndex = myHand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) throw new Error('Kartu tidak ditemukan di tanganmu.');

  const card = myHand[cardIndex];
  if (!canPlayUnoCard(card, publicState.discardTop, publicState.activeColor)) {
    throw new Error('Kartu tidak cocok dengan warna atau simbol saat ini.');
  }

  const nextMyHand = myHand.filter((c) => c.id !== cardId);
  let nextOpponentHand = [...opponentHand];
  let nextDrawPile = [...publicState.drawPile];
  let nextDiscardHistory = [...publicState.discardHistory, card];

  const nextColor: UnoColor = card.color === 'wild' ? (chosenWildColor || 'red') : card.color;

  let nextTurnUid = opponentUid;
  let actionSuffix = '';

  if (card.value === 'skip' || card.value === 'reverse') {
    nextTurnUid = myUid;
    actionSuffix = ' (Lawan dilewati!)';
  } else if (card.value === 'draw2') {
    const res = drawNFromDeck(nextDrawPile, nextDiscardHistory, card, 2);
    nextOpponentHand = [...nextOpponentHand, ...res.drawn];
    nextDrawPile = res.nextDrawPile;
    nextDiscardHistory = res.nextDiscardHistory;
    nextTurnUid = myUid;
    actionSuffix = ' (Lawan ambil +2 & lewati giliran!)';
  } else if (card.value === 'wild4') {
    const res = drawNFromDeck(nextDrawPile, nextDiscardHistory, card, 4);
    nextOpponentHand = [...nextOpponentHand, ...res.drawn];
    nextDrawPile = res.nextDrawPile;
    nextDiscardHistory = res.nextDiscardHistory;
    nextTurnUid = myUid;
    actionSuffix = ` (Warna → ${nextColor.toUpperCase()}, Lawan +4!)`;
  } else if (card.value === 'wild') {
    actionSuffix = ` (Warna → ${nextColor.toUpperCase()})`;
  }

  const winnerUid = nextMyHand.length === 0 ? myUid : null;
  const isNowOneCard = nextMyHand.length === 1;
  const unoAlreadyCalled = Boolean(publicState.unoCalled[myUid]);

  const nextPublic: UnoPublicState = {
    ...publicState,
    discardTop: card,
    activeColor: nextColor,
    drawPile: nextDrawPile,
    discardHistory: nextDiscardHistory.slice(-24),
    handCounts: {
      ...publicState.handCounts,
      [myUid]: nextMyHand.length,
      [opponentUid]: nextOpponentHand.length,
    },
    unoCalled: {
      ...publicState.unoCalled,
      [myUid]: isNowOneCard ? unoAlreadyCalled : false,
      [opponentUid]: nextOpponentHand.length === 1 ? Boolean(publicState.unoCalled[opponentUid]) : false,
    },
    unoVulnerableUid: isNowOneCard && !unoAlreadyCalled ? myUid : null,
    lastAction: `${playerName} memainkan ${describeUnoCard(card)}${actionSuffix}`,
  };

  return { nextPublic, nextMyHand, nextOpponentHand, nextTurnUid, winnerUid };
}
