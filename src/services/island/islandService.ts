import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { computeIslandLevelFromXp, IslandDecoration } from '../../data/islandCatalog';
import { CoupleRoom } from '../../types/duo';
import { db, handleFirestoreError, OperationType } from '../firebase/config';

export async function unlockIslandDecoration(
  couple: CoupleRoom,
  deco: IslandDecoration
): Promise<void> {
  const unlocked = couple.unlockedDecorations || [];
  if (unlocked.includes(deco.id)) return;
  if ((couple.coins || 0) < deco.costCoins) {
    throw new Error(`Koin belum cukup! Butuh ${deco.costCoins} koin dari bermain game.`);
  }
  if ((couple.islandLevel || 1) < deco.minLevel) {
    throw new Error(`Pulau perlu mencapai Level ${deco.minLevel} untuk membuka item ini.`);
  }

  const nextUnlocked = [...unlocked, deco.id];
  const nextPlaced = [...(couple.placedDecorations || []), deco.id];
  const nextXp = (couple.islandXp || 0) + 20;
  const nextLevel = Math.min(8, computeIslandLevelFromXp(nextXp));

  const path = `couples/${couple.coupleId}`;
  try {
    await updateDoc(doc(db, 'couples', couple.coupleId), {
      coins: (couple.coins || 0) - deco.costCoins,
      unlockedDecorations: nextUnlocked,
      placedDecorations: nextPlaced,
      islandXp: nextXp,
      islandLevel: nextLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePlacedDecoration(
  couple: CoupleRoom,
  decorationId: string
): Promise<void> {
  const placed = couple.placedDecorations || [];
  const nextPlaced = placed.includes(decorationId)
    ? placed.filter((id) => id !== decorationId)
    : [...placed, decorationId];

  const path = `couples/${couple.coupleId}`;
  try {
    await updateDoc(doc(db, 'couples', couple.coupleId), {
      placedDecorations: nextPlaced,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
