import { ArrowLeft, RefreshCw, Shield, Sparkles, Zap } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { OnlineRoomLobby } from '../../components/Room/OnlineRoomLobby';
import { audioEngine } from '../../services/audio/audioEngine';
import { CoupleRoom, PlayMode, UserProfile } from '../../types/duo';
import { useMultiplayerGameRoom } from '../shared/useMultiplayerRoom';

interface PillowState extends Record<string, unknown> {
  hp: Record<string, number>;
  energy: Record<string, number>;
  lastEnergyAt: Record<string, number>;
  shieldUntil: Record<string, number>;
  lastLog: string;
  hitTargetUid: string | null;
  hitAt: number;
}

export function createInitialPillowState(p1: string, p2: string): PillowState {
  const now = Date.now();
  return {
    hp: { [p1]: 100, [p2]: 100 },
    energy: { [p1]: 60, [p2]: 60 },
    lastEnergyAt: { [p1]: now, [p2]: now },
    shieldUntil: { [p1]: 0, [p2]: 0 },
    lastLog: 'Duel refleks real-time! Serang dan bertahan kapan saja.',
    hitTargetUid: null,
    hitAt: 0,
  };
}

function computeRegenEnergy(baseEnergy: number, lastAt: number, now: number): number {
  const elapsedSec = Math.max(0, (now - lastAt) / 1000);
  return Math.min(100, Math.floor(baseEnergy + elapsedSec * 12));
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
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const {
    room,
    state,
    status,
    winnerUid,
    p1Uid,
    p2Uid,
    p1Name,
    p2Name,
    isWaitingLobby,
    isCancelled,
    transactState,
    rematch,
    cancelRoom,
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
  const nameA = pA === user.uid ? p1Name : p2Name;
  const nameB = pB === user.uid ? p1Name : p2Name;

  // Smooth local energy regen + shield visual timer
  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(t);
  }, [status]);

  // Bot periodic actions only in same_device mode
  useEffect(() => {
    if (mode !== 'same_device' || status !== 'playing' || !state) return;
    const t = window.setInterval(() => {
      const now = Date.now();
      const botEn = computeRegenEnergy(state.energy[pB] ?? 60, state.lastEnergyAt[pB] ?? now, now);
      const action = botEn >= 70 ? 'super' : botEn >= 25 ? 'attack' : 'defend';
      executeAction(pB, pA, action, nameB);
    }, 1700);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, state]);

  if (isWaitingLobby || isCancelled) {
    return (
      <OnlineRoomLobby
        gameName="Pillow Battle"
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

  if (!state) return null;

  const executeAction = async (
    actorUid: string,
    targetUid: string,
    action: 'attack' | 'defend' | 'super',
    actorName: string
  ) => {
    if (status !== 'playing') return;

    audioEngine.playTap();
    await transactState((latest, latestRoom) => {
      if (latestRoom && latestRoom.status !== 'playing') return null;
      const now = Date.now();
      const a = latestRoom?.playerIds[0] || pA;
      const b = latestRoom?.playerIds[1] || pB;
      const curActorHp = latest.hp[actorUid] ?? 100;
      const curTargetHp = latest.hp[targetUid] ?? 100;
      if (curActorHp <= 0 || curTargetHp <= 0) return null;

      const curActorEnergy = computeRegenEnergy(
        latest.energy[actorUid] ?? 60,
        latest.lastEnergyAt[actorUid] ?? now,
        now
      );
      const curTargetEnergy = computeRegenEnergy(
        latest.energy[targetUid] ?? 60,
        latest.lastEnergyAt[targetUid] ?? now,
        now
      );
      const targetShielded = (latest.shieldUntil[targetUid] || 0) > now;

      if (action === 'attack' && curActorEnergy < 25) return null;
      if (action === 'super' && curActorEnergy < 70) return null;

      let dmg = 0;
      let nextActorEnergy = curActorEnergy;
      let nextShield = latest.shieldUntil[actorUid] || 0;
      let log = '';

      if (action === 'defend') {
        nextShield = now + 2200;
        nextActorEnergy = Math.min(100, curActorEnergy + 25);
        log = `${actorName} mengangkat perisai bantal 2.2 detik & +25 energi!`;
      } else if (action === 'attack') {
        const raw = 15 + Math.floor(Math.random() * 6);
        dmg = targetShielded ? Math.max(4, Math.floor(raw * 0.3)) : raw;
        nextActorEnergy = Math.max(0, curActorEnergy - 25);
        log = `${actorName} melempar bantal (-${dmg} HP)${targetShielded ? ' · Ditahan perisai!' : '!'}`;
      } else {
        const raw = 32 + Math.floor(Math.random() * 9);
        dmg = targetShielded ? Math.max(10, Math.floor(raw * 0.4)) : raw;
        nextActorEnergy = Math.max(0, curActorEnergy - 70);
        log = `${actorName} melancarkan SUPER PILLOW SLAM (-${dmg} HP)!`;
      }

      const nextTargetHp = Math.max(0, curTargetHp - dmg);
      const finished = nextTargetHp <= 0;

      return {
        status: finished ? 'finished' : 'playing',
        winnerUid: finished ? actorUid : '',
        gameState: {
          hp: {
            [a]: actorUid === a ? curActorHp : nextTargetHp,
            [b]: actorUid === b ? curActorHp : nextTargetHp,
          },
          energy: {
            [a]: actorUid === a ? nextActorEnergy : curTargetEnergy,
            [b]: actorUid === b ? nextActorEnergy : curTargetEnergy,
          },
          lastEnergyAt: { [a]: now, [b]: now },
          shieldUntil: {
            ...latest.shieldUntil,
            [actorUid]: nextShield,
          },
          lastLog: log,
          hitTargetUid: dmg > 0 ? targetUid : null,
          hitAt: dmg > 0 ? now : latest.hitAt,
        },
      };
    });
  };

  const myUid = mode === 'online' ? user.uid : pA;
  const oppUid = myUid === pA ? pB : pA;
  const myName = myUid === pA ? nameA : nameB;
  const oppName = oppUid === pA ? nameA : nameB;

  const myEnergy = computeRegenEnergy(state.energy[myUid] ?? 60, state.lastEnergyAt[myUid] ?? nowMs, nowMs);
  const oppEnergy = computeRegenEnergy(state.energy[oppUid] ?? 60, state.lastEnergyAt[oppUid] ?? nowMs, nowMs);
  const onCooldown = nowMs < cooldownUntil;
  const canAct = status === 'playing' && !onCooldown;

  const handlePlayerMove = async (action: 'attack' | 'defend' | 'super') => {
    if (!canAct) return;
    setCooldownUntil(Date.now() + 950);
    await executeAction(myUid, oppUid, action, myName);
  };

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
        <div className="text-xs font-semibold px-3 py-2 rounded-xl bg-emerald-100 text-emerald-700">
          {status === 'finished' ? 'Selesai' : 'Real-Time'}
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#2B2130]/10">
        <div className="grid grid-cols-2 gap-4 mb-6">
          {[
            { uid: myUid, name: myName, en: myEnergy, tint: '#FFE2CE', bar: '#FF7F6B' },
            { uid: oppUid, name: oppName, en: oppEnergy, tint: '#E5D9F8', bar: '#6C4D8B' },
          ].map((fighter) => {
            const hp = state.hp[fighter.uid] ?? 100;
            const isHit = state.hitTargetUid === fighter.uid && nowMs - (state.hitAt || 0) < 600;
            const isDef = (state.shieldUntil[fighter.uid] || 0) > nowMs;
            return (
              <div
                key={fighter.uid}
                className={`rounded-2xl p-4 transition-transform duration-150 ${isHit ? 'scale-95 ring-2 ring-red-400' : ''}`}
                style={{ backgroundColor: fighter.tint }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-display font-bold text-sm text-[#2B2130] truncate">{fighter.name}</span>
                  {isDef && <Shield className="w-4 h-4 text-[#6C4D8B] shrink-0 animate-pulse" />}
                </div>
                <div className="text-xs font-mono text-[#2B2130] mb-1 tabular-nums">HP: {hp}/100</div>
                <div className="h-2.5 rounded-full bg-white/75 overflow-hidden mb-2.5">
                  <div className="h-full rounded-full transition-all duration-200" style={{ width: `${hp}%`, backgroundColor: fighter.bar }} />
                </div>
                <div className="text-xs font-mono text-[#6E5F74] mb-1 tabular-nums">Energi: {fighter.en}/100</div>
                <div className="h-2 rounded-full bg-white/75 overflow-hidden">
                  <div className="h-full rounded-full bg-[#EAB308] transition-all duration-150" style={{ width: `${fighter.en}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-3.5 rounded-2xl bg-[#FFF9F2] text-center mb-5">
          <p className="font-display font-bold text-sm text-[#2B2130]">
            {winnerUid
              ? `${winnerUid === pA ? nameA : nameB} Menang Duel Bantal!`
              : onCooldown
                ? 'Mengisi ulang ayunan bantal...'
                : 'Siap serang atau aktifkan perisai sekarang!'}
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
              disabled={!canAct || myEnergy < 25}
              onClick={() => handlePlayerMove('attack')}
              className="min-h-[54px] p-3 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-xs sm:text-sm flex flex-col items-center justify-center gap-1 disabled:opacity-45 active:scale-95 transition-transform"
            >
              <Zap className="w-4 h-4" />
              <span>Serang (-25E)</span>
            </button>
            <button
              type="button"
              disabled={!canAct}
              onClick={() => handlePlayerMove('defend')}
              className="min-h-[54px] p-3 rounded-2xl bg-[#6C4D8B] text-white font-display font-bold text-xs sm:text-sm flex flex-col items-center justify-center gap-1 disabled:opacity-45 active:scale-95 transition-transform"
            >
              <Shield className="w-4 h-4" />
              <span>Perisai (+25E)</span>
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
