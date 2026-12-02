import React, { useState } from 'react';
import { AVATAR_OPTIONS } from '../../data/gamesCatalog';
import { PresenceStatus } from '../../types/duo';

interface PlayerAvatarProps {
  avatarId?: string;
  nickname?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  presenceStatus?: PresenceStatus;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatarId = 'peach-fox',
  nickname = 'DUO',
  color,
  size = 'md',
  presenceStatus,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const preset = AVATAR_OPTIONS.find((a) => a.id === avatarId) || AVATAR_OPTIONS[0];
  const sizeClasses =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'lg'
        ? 'w-16 h-16 text-lg'
        : size === 'xl'
          ? 'w-20 h-20 text-xl'
          : 'w-11 h-11 text-sm';

  const statusColor =
    presenceStatus === 'online'
      ? 'bg-emerald-500'
      : presenceStatus === 'playing'
        ? 'bg-[#FF7F6B]'
        : presenceStatus === 'away'
          ? 'bg-amber-400'
          : 'bg-slate-300';

  const initials = nickname.trim().slice(0, 2).toUpperCase();

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizeClasses} rounded-2xl overflow-hidden border-2 border-white shadow-sm flex items-center justify-center font-display font-bold`}
        style={{ backgroundColor: preset.bgTint, color: color || preset.accentColor }}
      >
        {preset.imageUrl && !imgFailed ? (
          <img
            src={preset.imageUrl}
            alt={nickname}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <svg viewBox="0 0 48 48" className="w-full h-full" aria-label={nickname}>
            <rect width="48" height="48" fill={preset.bgTint} />
            <circle cx="24" cy="26" r="13" fill={color || preset.accentColor} fillOpacity="0.22" />
            <circle cx="24" cy="24" r="10.5" fill="#FFF9F2" stroke="#2B2130" strokeWidth="2" />
            <circle cx="20.5" cy="23.5" r="1.4" fill="#2B2130" />
            <circle cx="27.5" cy="23.5" r="1.4" fill="#2B2130" />
            <path d="M21.5 27.5C22.8 29 25.2 29 26.5 27.5" stroke="#2B2130" strokeWidth="1.8" strokeLinecap="round" />
            <text x="24" y="42" textAnchor="middle" fontSize="8" fontWeight="700" fill="#2B2130">
              {initials}
            </text>
          </svg>
        )}
      </div>
      {presenceStatus && (
        <span
          title={presenceStatus}
          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#FFF9F2] ${statusColor}`}
        />
      )}
    </div>
  );
};
