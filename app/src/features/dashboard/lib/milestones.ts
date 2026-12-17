export type ConsistencyMilestoneId =
  | 'first_step'
  | 'three_days'
  | 'one_week'
  | 'two_weeks'
  | 'one_month'
  | 'two_months';

export interface ConsistencyMilestone {
  id: ConsistencyMilestoneId;
  days: number;
  unlocked: boolean;
}

export const CONSISTENCY_MILESTONE_TARGETS: readonly {
  id: ConsistencyMilestoneId;
  days: number;
}[] = [
  { id: 'first_step', days: 1 },
  { id: 'three_days', days: 3 },
  { id: 'one_week', days: 7 },
  { id: 'two_weeks', days: 14 },
  { id: 'one_month', days: 30 },
  { id: 'two_months', days: 60 },
];

export interface MilestoneProgressSummary {
  milestones: ConsistencyMilestone[];
  unlockedCount: number;
  nextMilestone: ConsistencyMilestone | null;
  daysRemainingForNext: number;
  progressPercent: number;
}

/**
 * Computes consistency-only streak milestones (never volume-based, per product safety rules).
 */
export function evaluateConsistencyMilestones(
  currentStreak: number,
  bestStreak: number,
): MilestoneProgressSummary {
  const highestStreak = Math.max(0, currentStreak, bestStreak);
  const milestones: ConsistencyMilestone[] = CONSISTENCY_MILESTONE_TARGETS.map((item) => ({
    ...item,
    unlocked: highestStreak >= item.days,
  }));

  const unlockedCount = milestones.filter((item) => item.unlocked).length;
  const nextMilestone = milestones.find((item) => !item.unlocked) ?? null;

  if (!nextMilestone) {
    return {
      milestones,
      unlockedCount,
      nextMilestone: null,
      daysRemainingForNext: 0,
      progressPercent: 100,
    };
  }

  const progressBase = Math.max(0, currentStreak);
  const daysRemainingForNext = Math.max(1, nextMilestone.days - progressBase);
  const progressPercent = Math.min(100, Math.round((progressBase / nextMilestone.days) * 100));

  return {
    milestones,
    unlockedCount,
    nextMilestone,
    daysRemainingForNext,
    progressPercent,
  };
}
