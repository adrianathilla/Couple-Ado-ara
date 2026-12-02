import { CalendarHeart, Gamepad2, Home, Palmtree, User } from 'lucide-react';
import React from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { NavTab } from '../../types/duo';

interface BottomNavigationProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

const ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'island', label: 'Island', icon: Palmtree },
  { id: 'activity', label: 'Activity', icon: CalendarHeart },
  { id: 'profile', label: 'Profile', icon: User },
];

export const BottomNavigation: React.FC<BottomNavigationProps> = ({ activeTab, onSelect }) => {
  return (
    <nav
      aria-label="Navigasi Utama"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#2B2130]/10 pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                audioEngine.playTap();
                onSelect(item.id);
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#E8624D]' : 'text-[#6E5F74] hover:text-[#2B2130]'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.9]'}`} />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
