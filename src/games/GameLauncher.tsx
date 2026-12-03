import React from 'react';
import { CoupleRoom, GameId, PlayMode, UserProfile } from '../types/duo';
import { BlanketThiefGame, createInitialBlanketThiefState } from './blanket-thief/BlanketThiefGame';
import { createInitialDoodleState, DoodleDuelGame } from './doodle-duel/DoodleDuelGame';
import { createInitialDontFinishState, DontFinishFirstGame } from './dont-finish-first/DontFinishFirstGame';
import { createInitialGuessState, GuessMyChoiceGame } from './guess-my-choice/GuessMyChoiceGame';
import { createInitialHeartState, HeartConnectionGame } from './heart-connection/HeartConnectionGame';
import { createInitialKissState, KissAndMissGame } from './kiss-and-miss/KissAndMissGame';
import { createInitialLudoState, LudoGame } from './ludo/LudoGame';
import { createInitialPillowState, PillowBattleGame } from './pillow-battle/PillowBattleGame';
import { createInitialSizeMattersState, SizeMattersGame } from './size-matters/SizeMattersGame';
import { createInitialSnackAttackState, SnackAttackGame } from './snack-attack/SnackAttackGame';
import { createInitialSnakeRaceState, SnakeRaceGame } from './snake-race/SnakeRaceGame';
import { createInitialThisOrThatState, ThisOrThatGame } from './this-or-that/ThisOrThatGame';
import { UnoGame } from './uno/UnoGame';

export function buildInitialOnlineGameState(
  gameId: GameId,
  hostUid: string,
  partnerUid: string
): Record<string, unknown> {
  switch (gameId) {
    case 'ludo':
      return createInitialLudoState(hostUid, partnerUid);
    case 'this-or-that':
      return createInitialThisOrThatState('Semua');
    case 'guess-my-choice':
      return createInitialGuessState(hostUid, partnerUid);
    case 'heart-connection':
      return createInitialHeartState();
    case 'pillow-battle':
      return createInitialPillowState(hostUid, partnerUid);
    case 'doodle-duel':
      return createInitialDoodleState(hostUid, partnerUid);
    case 'dont-finish-first':
      return createInitialDontFinishState(hostUid, partnerUid);
    case 'kiss-and-miss':
      return createInitialKissState(hostUid, partnerUid);
    case 'snake-race':
      return createInitialSnakeRaceState(hostUid, partnerUid);
    case 'blanket-thief':
      return createInitialBlanketThiefState(hostUid, partnerUid);
    case 'snack-attack':
      return createInitialSnackAttackState(hostUid, partnerUid);
    case 'size-matters':
      return createInitialSizeMattersState(hostUid, partnerUid);
    default:
      return {};
  }
}

interface GameLauncherProps {
  gameId: GameId;
  mode: PlayMode;
  roomId?: string;
  user: UserProfile;
  partner?: UserProfile | null;
  couple?: CoupleRoom | null;
  onExit: () => void;
  onLocalMatchEnd?: (gameId: GameId, winnerName: string, scores: Record<string, number>) => void;
}

export const GameLauncher: React.FC<GameLauncherProps> = ({
  gameId,
  mode,
  roomId,
  user,
  partner,
  couple,
  onExit,
  onLocalMatchEnd,
}) => {
  const handleLocalEnd = (winnerName: string, scores: Record<string, number>) => {
    onLocalMatchEnd?.(gameId, winnerName, scores);
  };

  const common = {
    mode,
    roomId,
    user,
    partner,
    couple,
    onExit,
    onLocalMatchEnd: handleLocalEnd,
  };

  switch (gameId) {
    case 'uno':
      return <UnoGame {...common} />;
    case 'ludo':
      return <LudoGame {...common} />;
    case 'this-or-that':
      return <ThisOrThatGame {...common} />;
    case 'guess-my-choice':
      return <GuessMyChoiceGame {...common} />;
    case 'heart-connection':
      return <HeartConnectionGame {...common} />;
    case 'pillow-battle':
      return <PillowBattleGame {...common} />;
    case 'doodle-duel':
      return <DoodleDuelGame {...common} />;
    case 'snake-race':
      return <SnakeRaceGame {...common} />;
    case 'blanket-thief':
      return <BlanketThiefGame {...common} />;
    case 'snack-attack':
      return <SnackAttackGame {...common} />;
    case 'size-matters':
      return <SizeMattersGame {...common} />;
    case 'kiss-and-miss':
      return <KissAndMissGame {...common} />;
    case 'dont-finish-first':
      return <DontFinishFirstGame {...common} />;
  }
};
