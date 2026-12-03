export type UnoColor = 'red' | 'blue' | 'green' | 'yellow';
export type UnoCardColor = UnoColor | 'wild';
export type UnoValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoValue;
}

export interface UnoPendingGift {
  id: string;
  toUid: string;
  cards: UnoCard[];
  isRematchReset?: boolean;
}

export interface UnoPublicState extends Record<string, unknown> {
  discardTop: UnoCard;
  activeColor: UnoColor;
  drawPile: UnoCard[];
  discardHistory: UnoCard[];
  handCounts: Record<string, number>;
  unoCalled: Record<string, boolean>;
  unoVulnerableUid: string | null;
  pendingGifts?: UnoPendingGift[];
  lastAction: string;
  roundNumber: number;
}

export const UNO_COLORS: UnoColor[] = ['red', 'blue', 'green', 'yellow'];

export const UNO_COLOR_META: Record<
  UnoColor,
  { label: string; bg: string; border: string; text: string }
> = {
  red: { label: 'Merah', bg: '#E5534B', border: '#B8362F', text: '#FFFFFF' },
  blue: { label: 'Biru', bg: '#3B82C4', border: '#275E94', text: '#FFFFFF' },
  green: { label: 'Hijau', bg: '#389E6B', border: '#25704A', text: '#FFFFFF' },
  yellow: { label: 'Kuning', bg: '#EAB308', border: '#B58405', text: '#2B2130' },
};

export function canPlayUnoCard(
  card: UnoCard,
  topCard: UnoCard,
  activeColor: UnoColor
): boolean {
  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (card.value === topCard.value) return true;
  return false;
}

export function formatUnoValue(value: UnoValue): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
    default:
      return value;
  }
}

export function describeUnoCard(card: UnoCard): string {
  const colorName = card.color === 'wild' ? 'Wild' : UNO_COLOR_META[card.color].label;
  const valMap: Record<string, string> = {
    skip: 'Skip',
    reverse: 'Reverse',
    draw2: 'Draw +2',
    wild: 'Ganti Warna',
    wild4: 'Wild +4',
  };
  return `${colorName} ${valMap[card.value] || card.value}`;
}
