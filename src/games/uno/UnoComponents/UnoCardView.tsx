import React from 'react';
import { formatUnoValue, UNO_COLOR_META, UnoCard } from '../UnoRules';

interface UnoCardViewProps {
  card?: UnoCard;
  faceDown?: boolean;
  playable?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

export const UnoCardView: React.FC<UnoCardViewProps> = ({
  card,
  faceDown = false,
  playable = false,
  disabled = false,
  size = 'md',
  onClick,
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-11 h-16 rounded-xl text-sm'
      : size === 'lg'
        ? 'w-24 h-36 rounded-2xl text-3xl'
        : 'w-16 h-24 sm:w-20 sm:h-28 rounded-2xl text-xl';

  if (faceDown || !card) {
    return (
      <div
        className={`${sizeClass} relative select-none bg-[#2B2130] border-2 border-[#FFF9F2] shadow-md flex items-center justify-center overflow-hidden shrink-0`}
      >
        <div className="w-[80%] h-[78%] rounded-xl bg-gradient-to-br from-[#6C4D8B] to-[#FF7F6B] flex items-center justify-center border border-white/25">
          <span className="font-display font-bold tracking-tight text-white text-xs sm:text-sm -rotate-12">
            DUO
          </span>
        </div>
      </div>
    );
  }

  const isWild = card.color === 'wild';
  const meta = card.color !== 'wild' ? UNO_COLOR_META[card.color] : null;
  const valLabel = formatUnoValue(card.value);

  return (
    <button
      type="button"
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`${sizeClass} relative select-none border-2 shadow-md flex flex-col justify-between p-1.5 sm:p-2 transition-transform duration-150 shrink-0 ${
        playable
          ? 'ring-2 ring-[#FFF9F2] ring-offset-2 ring-offset-[#6C4D8B] hover:-translate-y-2 active:scale-95 cursor-pointer'
          : onClick
            ? 'opacity-55 cursor-not-allowed'
            : ''
      }`}
      style={{
        background: isWild
          ? 'linear-gradient(135deg, #E5534B 0%, #EAB308 35%, #389E6B 70%, #3B82C4 100%)'
          : meta?.bg,
        borderColor: '#FFF9F2',
        color: isWild ? '#FFFFFF' : meta?.text,
      }}
      aria-label={`Kartu ${card.color} ${card.value}`}
    >
      <span className="text-[11px] sm:text-xs font-bold leading-none self-start drop-shadow-sm">
        {valLabel}
      </span>

      <div className="w-9 h-12 sm:w-11 sm:h-14 mx-auto rounded-full bg-white/92 text-[#2B2130] flex items-center justify-center shadow-inner font-display font-extrabold">
        <span>{valLabel}</span>
      </div>

      <span className="text-[11px] sm:text-xs font-bold leading-none self-end rotate-180 drop-shadow-sm">
        {valLabel}
      </span>
    </button>
  );
};
