import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, Unsubscribe, updateDoc } from 'firebase/firestore';
import { DAILY_CHALLENGES, DAILY_QUESTIONS } from '../../data/questionsAndChallenges';
import { computeIslandLevelFromXp } from '../../data/islandCatalog';
import { CoupleRoom, DailyActivity } from '../../types/duo';
import { db, handleFirestoreError, OperationType } from '../firebase/config';

export function getServerDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDailyContentForDate(dateKey: string) {
  const dayNum = Number(dateKey.replace(/-/g, '')) || 1;
  const question = DAILY_QUESTIONS[dayNum % DAILY_QUESTIONS.length];
  const challenge = DAILY_CHALLENGES[dayNum % DAILY_CHALLENGES.length];
  return { question, challenge };
}

export function subscribeTodayActivity(
  coupleId: string,
  onActivity: (activity: DailyActivity | null) => void
): Unsubscribe {
  const dateKey = getServerDateKey();
  const path = `couples/${coupleId}/daily/${dateKey}`;
  return onSnapshot(
    doc(db, 'couples', coupleId, 'daily', dateKey),
    (snap) => {
      onActivity(snap.exists() ? (snap.data() as DailyActivity) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeRecentDailyHistory(
  coupleId: string,
  onHistory: (items: DailyActivity[]) => void
): Unsubscribe {
  const path = `couples/${coupleId}/daily`;
  const q = query(collection(db, 'couples', coupleId, 'daily'), orderBy('dateKey', 'desc'), limit(31));
  return onSnapshot(
    q,
    (snap) => {
      onHistory(snap.docs.map((d) => d.data() as DailyActivity));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function submitDailyQuestionAnswer(
  couple: CoupleRoom,
  uid: string,
  answerText: string,
  currentActivity: DailyActivity | null
): Promise<void> {
  const dateKey = getServerDateKey();
  const { question, challenge } = getDailyContentForDate(dateKey);
  const path = `couples/${couple.coupleId}/daily/${dateKey}`;
  const cleanAnswer = answerText.trim().slice(0, 240);
  if (!cleanAnswer) return;

  if (!currentActivity) {
    try {
      await setDoc(doc(db, 'couples', couple.coupleId, 'daily', dateKey), {
        dateKey,
        questionId: question.id,
        answers: { [uid]: cleanAnswer },
        challengeId: challenge.id,
        challengeProgress: challenge.id === 'dc-question' ? 1 : 0,
        challengeCompleted: false,
        rewardClaimedBy: [],
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    const nextAnswers = { ...currentActivity.answers, [uid]: cleanAnswer };
    const answerCount = Object.keys(nextAnswers).length;
    const nextProgress =
      currentActivity.challengeId === 'dc-question' ? answerCount : currentActivity.challengeProgress;
    const completed =
      currentActivity.challengeCompleted ||
      (currentActivity.challengeId === 'dc-question' && answerCount >= 2);
    try {
      await updateDoc(doc(db, 'couples', couple.coupleId, 'daily', dateKey), {
        answers: nextAnswers,
        challengeProgress: nextProgress,
        challengeCompleted: completed,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function claimDailyReward(
  couple: CoupleRoom,
  uid: string,
  currentActivity: DailyActivity | null
): Promise<void> {
  const dateKey = getServerDateKey();
  const { question, challenge } = getDailyContentForDate(dateKey);
  const path = `couples/${couple.coupleId}/daily/${dateKey}`;

  if (currentActivity?.rewardClaimedBy?.includes(uid)) return;

  if (!currentActivity) {
    try {
      await setDoc(doc(db, 'couples', couple.coupleId, 'daily', dateKey), {
        dateKey,
        questionId: question.id,
        answers: {},
        challengeId: challenge.id,
        challengeProgress: 0,
        challengeCompleted: false,
        rewardClaimedBy: [uid],
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(doc(db, 'couples', couple.coupleId, 'daily', dateKey), {
        rewardClaimedBy: [...currentActivity.rewardClaimedBy, uid],
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  // Update couple streak & reward coins/xp
  const lastDate = couple.lastActivityDate || '';
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  let nextStreak = couple.streakCount || 1;
  if (lastDate !== dateKey) {
    nextStreak = lastDate === yesterday ? nextStreak + 1 : 1;
  }
  const nextBest = Math.max(couple.bestStreak || 1, nextStreak);
  const nextXp = (couple.islandXp || 0) + 30;
  const nextLevel = Math.min(8, computeIslandLevelFromXp(nextXp));

  try {
    await updateDoc(doc(db, 'couples', couple.coupleId), {
      coins: (couple.coins || 0) + 45,
      islandXp: nextXp,
      islandLevel: nextLevel,
      streakCount: nextStreak,
      bestStreak: nextBest,
      lastActivityDate: dateKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `couples/${couple.coupleId}`);
  }
}
