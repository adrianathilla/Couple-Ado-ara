import { ArrowLeft, RefreshCw, Shield, Sparkles, Zap } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface PillowState extends Record<string, unknown> {
  hp: Record<string, number>;
  energy: Record<string, number>;
  defending: Record<string, boolean>;
  lastLog: string;
  hitTargetUid: string | null;
}

export function createInitialPillowState(p1: string, p2: string): PillowState {
  return {
    hp: { [p1]: 100, [p2]: 100 },
    energy: { [p1]: 60, [p2]: 60 },
    defending: { [p1]: false, [p2]: false },
    lastLog: 'Pertarungan bantal dimulai! Pilih aksi pertamamu.',
    hitTargetUid: null,
  };
}

interface Props {
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (winnerName: string, scores: Record<string, number>) => void;
}

export const PillowBattleGame: React.FC<Props> = ({
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const [cooldown, setCooldown] = useState(false);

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
  } = useMultiplayerGameRoom<PillowState>({
    mode,
    roomId,
    gameId: 'pillow-battle',
    gameName: 'Pillow Battle',
    initialLocalState: createInitialPillowState(user.uid, 'partner_local'),
    user,
    partner,
    couple,
    onLocalMatchEnd,
  });

  const pA = room?.playerIds[0] || p1Uid;
  const pB = room?.playerIds[1] || p2Uid;

  // In same_device mode, gentle bot counter-attacks when it's p2's turn
  useEffect(() => {
    if (mode !== 'same_device' || status !== 'playing' || currentTurnUid !== pB || !state) return;
    const t = window.setTimeout(async () => {
      const botEnergy = state.energy[pB] ?? 60;
      const action = botEnergy >= 80 ? 'super' : botEnergy >= 25 ? 'attack' : 'defend';
      await executeAction(pB, pA, action, p2Name);
    }, 750);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, currentTurnUid, state]);

  if (!state) return null;

  const executeAction = async (
    actorUid: string,
    targetUid: string,
    action: 'attack' | 'defend' | 'super',
    actorName: string
  ) => {
    if (status !== 'playing') return;
    const curHpA = state.hp[pA] ?? 100;
    const curHpB = state.hp[pB] ?? 100;
    const myHp = actorUid === pA ? curHpA : curHpB;
    const oppHp = actorUid === pA ? curHpB : curHpA;
    const myEnergy = state.energy[actorUid] ?? 60;
    const oppEnergy = state.energy[targetUid] ?? 60;
    const oppDefending = Boolean(state.defending[targetUid]);

    if (action === 'attack' && myEnergy < 20) return;
    if (action === 'super' && myEnergy < 70) return;

    audioEngine.playTap();
    let dmg = 0;
    let nextMyEnergy = myEnergy;
    let nextDefend = false;
    let log = '';

    if (action === 'defend') {
      nextDefend = true;
      nextMyEnergy = Math.min(100, myEnergy + 35);
      log = `${actorName} mengangkat perisai bantal & memulihkan +35 energi!`;
    } else if (action === 'attack') {
      const raw = 18 + Math.floor(Math.random() * 8);
      dmg = oppDefending ? Math.max(4, Math.floor(raw * 0.25)) : raw;
      nextMyEnergy = Math.max(0, myEnergy - 20);
      log = `${actorName} melempar bantal empuk (-${dmg} HP)${oppDefending ? ' · Diblokir!' : '!'}`;
    } else {
      const raw = 36 + Math.floor(Math.random() * 10);
      dmg = oppDefending ? Math.max(10, Math.floor(raw * 0.35)) : raw;
      nextMyEnergy = Math.max(0, myEnergy - 70);
      log = `${actorName} melancarkan SUPER PILLOW SLAM (-${dmg} HP)!`;
    }

    const nextOppHp = Math.max(0, oppHp - dmg);
    const nextHp = actorUid === pA ? { [pA]: myHp, [pB]: nextOppHp } : { [pA]: nextOppHp, [pB]: myHp };
    const finished = nextOppHp <= 0;

    await pushState({
      status: finished ? 'finished' : 'playing',
      currentTurnUid: finished ? '' : targetUid,
      winnerUid: finished ? actorUid : '',
      gameState: {
        hp: nextHp,
        energy: {
          [actorUid]: nextMyEnergy,
          [targetUid]: Math.min(100, oppEnergy + 10),
        },
        defending: {
          [actorUid]: nextDefend,
          [targetUid]: false,
        },
        lastLog: log,
        hitTargetUid: dmg > 0 ? targetUid : null,
      },
    });
  };

  const handlePlayerMove = async (action: 'attack' | 'defend' | 'super') => {
    if (cooldown || !isMyTurn || status !== 'playing') return;
    if (mode === 'same_device' && currentTurnUid !== pA) return;
    setCooldown(true);
    const actorUid = mode === 'online' ? user.uid : pA;
    const targetUid = actorUid === pA ? pB : pA;
    const actorName = actorUid === pA ? p1Name : p2Name;
    await executeAction(actorUid, targetUid, action, actorName);
    window.setTimeout(() => setCooldown(false), 350);
  };

  const myUid = mode === 'online' ? user.uid : pA;
  const oppUid = myUid === pA ? pB : pA;
  const myEnergy = state.energy[myUid] ?? 60;
  const canAct = status === 'playing' && !cooldown && (mode === 'online' ? isMyTurn : currentTurnUid === pA);

  return (
    <div className="max-w-2xl mx-auto pb-8">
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
          <h2 className="font-display font-bold text-lg text-[#2B2130]">Pillow Battle</h2>
          <p className="text-xs text-[#6E5F74]">{mode === 'online' ? `Room ${room?.roomId}` : 'Duel Refleks'}</p>
        </div>
        <div className="w-16" />
      </div>

      {/* Arena */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <div className="grid grid-cols-2 gap-4 mb-6">
          {[
            { uid: myUid, name: myUid === pA ? p1Name : p2Name, tint: '#FFE2CE', bar: '#FF7F6B' },
            { uid: oppUid, name: oppUid === pA ? p1Name : p2Name, tint: '#E5D9F8', bar: '#6C4D8B' },
          ].map((fighter) => {
            const hp = state.hp[fighter.uid] ?? 100;
            const en = state.energy[fighter.uid] ?? 60;
            const isHit = state.hitTargetUid === fighter.uid;
            const isDef = state.defending[fighter.uid];
            return (
              <div
                key={fighter.uid}
                className={`rounded-2xl p-4 transition-transform duration-150 ${isHit ? 'scale-95 ring-2 ring-red-400' : ''}`}
                style={{ backgroundColor: fighter.tint }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-display font-bold text-sm text-[#2B2130] truncate">{fighter.name}</span>
                  {isDef && <Shield className="w-4 h-4 text-[#6C4D8B] shrink-0" />}
                </div>
                <div className="text-xs font-mono text-[#2B2130] mb-1 tabular-nums">HP: {hp}/100</div>
                <div className="h-2.5 rounded-full bg-white/75 overflow-hidden mb-2.5">
                  <div className="h-full rounded-full transition-all duration-200" style={{ width: `${hp}%`, backgroundColor: fighter.bar }} />
                </div>
                <div className="text-xs font-mono text-[#6E5F74] mb-1 tabular-nums">Energi: {en}/100</div>
                <div className="h-2 rounded-full bg-white/75 overflow-hidden">
                  <div className="h-full rounded-full bg-[#EAB308] transition-all duration-200" style={{ width: `${en}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-3.5 rounded-2xl bg-[#FFF9F2] text-center mb-5">
          <p className="font-display font-bold text-sm text-[#2B2130]">
            {winnerUid
              ? `${winnerUid === pA ? p1Name : p2Name} Menang Duel Bantal!`
              : canAct
                ? 'Giliranmu! Pilih serangan atau bertahan'
                : `Menunggu aksi ${oppUid === pA ? p1Name : p2Name}...`}
          </p>
          <p className="text-xs text-[#6E5F74] mt-0.5">{state.lastLog}</p>
        </div>

        {status === 'finished' ? (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => rematch(createInitialPillowState(pA, pB))}
              className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Duel Ulang</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={!canAct || myEnergy < 20}
              onClick={() => handlePlayerMove('attack')}
              className="min-h-[54px] p-3 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-xs sm:text-sm flex flex-col items-center justify-center gap-1 disabled:opacity-45 active:scale-95 transition-transform"
            >
              <Zap className="w-4 h-4" />
              <span>Serang (-20E)</span>
            </button>
            <button
              type="button"
              disabled={!canAct}
              onClick={() => handlePlayerMove('defend')}
              className="min-h-[54px] p-3 rounded-2xl bg-[#6C4D8B] text-white font-display font-bold text-xs sm:text-sm flex flex-col items-center justify-center gap-1 disabled:opacity-45 active:scale-95 transition-transform"
            >
              <Shield className="w-4 h-4" />
              <span>Bertahan (+35E)</span>
            </button>
            <button
              type="button"
              disabled={!canAct || myEnergy < 70}
              onClick={() => handlePlayerMove('super')}
              className="min-h-[54px] p-3 rounded-2xl bg-[#EAB308] text-[#2B2130] font-display font-bold text-xs sm:text-sm flex flex-col items-center justify-center gap-1 disabled:opacity-45 active:scale-95 transition-transform"
            >
              <Sparkles className="w-4 h-4" />
              <span>Super (-70E)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
