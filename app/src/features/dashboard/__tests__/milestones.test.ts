import {
  CONSISTENCY_MILESTONE_TARGETS,
  evaluateConsistencyMilestones,
} from '../lib/milestones';

describe('evaluateConsistencyMilestones', () => {
  it('unlocks nothing at 0 streak and points to first_step (1 day)', () => {
    const result = evaluateConsistencyMilestones(0, 0);
    expect(result.unlockedCount).toBe(0);
    expect(result.nextMilestone?.id).toBe('first_step');
    expect(result.daysRemainingForNext).toBe(1);
    expect(result.progressPercent).toBe(0);
  });

  it('unlocks milestones based on best streak even if current streak restarted', () => {
    const result = evaluateConsistencyMilestones(2, 10);
    expect(result.unlockedCount).toBe(3); // 1d, 3d, 7d
    expect(result.milestones.find((m) => m.id === 'one_week')?.unlocked).toBe(true);
    expect(result.milestones.find((m) => m.id === 'two_weeks')?.unlocked).toBe(false);
    expect(result.nextMilestone?.id).toBe('two_weeks');
    expect(result.daysRemainingForNext).toBe(12);
    expect(result.progressPercent).toBe(Math.round((2 / 14) * 100));
  });

  it('returns 100% progress and null nextMilestone when all milestones are unlocked', () => {
    const result = evaluateConsistencyMilestones(65, 65);
    expect(result.unlockedCount).toBe(CONSISTENCY_MILESTONE_TARGETS.length);
    expect(result.nextMilestone).toBeNull();
    expect(result.daysRemainingForNext).toBe(0);
    expect(result.progressPercent).toBe(100);
  });
});
