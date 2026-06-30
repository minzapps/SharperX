/**
 * Efficiency Score Engine — SharperX V1
 * Utility module for calculating composite efficiency scores
 * and week-over-week deltas. NOT a standalone worker.
 * Input: daily check-in + auto-track data per app
 * Output: efficiency score (0-100) + delta object
 */

const TARGET_COMMIT_RATE = 2; // commits per hour target

/**
 * Calculate composite efficiency score for a single app's day
 * Score: 0-100, higher = better
 * Components: commit rate (25), bug fix rate (25), hours adherence (25), goal achievement (25)
 */
export function calcEfficiencyScore(data) {
  const commitRate = Math.min(25, ((data.commits || 0) / Math.max(data.hours || 1, 0.1)) / TARGET_COMMIT_RATE * 25);
  const bugFixRate = Math.min(25, ((data.bugs_fixed || 0) / Math.max(data.bugs_found || 1, 1)) * 25);
  const hoursAdherence = Math.min(25, ((data.hours || 0) / Math.max(data.planned_hours || 1, 1)) * 25);
  const goalAchievement = data.goal_achieved ? 25 : 0;
  return Math.round(Math.min(100, commitRate + bugFixRate + hoursAdherence + goalAchievement));
}

/**
 * Calculate week-over-week delta between two weekly summaries
 * Returns percentage change for each metric
 */
export function calcDelta(thisWeek, lastWeek) {
  const delta = (curr, prev) => {
    if (!prev || prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };
  return {
    commits_per_hour: delta(thisWeek.commits_per_hour, lastWeek.commits_per_hour),
    bug_fix_rate: delta(thisWeek.bug_fix_rate, lastWeek.bug_fix_rate),
    hours_adherence: delta(thisWeek.hours_adherence, lastWeek.hours_adherence),
    efficiency_score: delta(thisWeek.efficiency_score, lastWeek.efficiency_score)
  };
}

/**
 * Aggregate daily data into weekly summary
 */
export function aggregateWeek(days) {
  const total = {
    total_hours: 0,
    total_commits: 0,
    bugs_found: 0,
    bugs_fixed: 0,
    goals_set: 0,
    goals_achieved: 0,
    day_count: 0
  };

  for (const d of days) {
    total.total_hours += d.focus_hours || 0;
    total.total_commits += d.commits || 0;
    total.bugs_found += d.bugs_found || 0;
    total.bugs_fixed += d.bugs_fixed || 0;
    if (d.goal_achieved !== null && d.goal_achieved !== undefined) {
      total.goals_set++;
      if (d.goal_achieved) total.goals_achieved++;
    }
    total.day_count++;
  }

  return {
    total_hours: Math.round(total.total_hours * 10) / 10,
    total_commits: total.total_commits,
    bugs_found: total.bugs_found,
    bugs_fixed: total.bugs_fixed,
    goal_achievement_rate: total.goals_set > 0
      ? Math.round((total.goals_achieved / total.goals_set) * 100)
      : 0,
    commits_per_hour: total.total_hours > 0
      ? Math.round((total.total_commits / total.total_hours) * 100) / 100
      : 0,
    bug_fix_rate: total.bugs_found > 0
      ? Math.round((total.bugs_fixed / total.bugs_found) * 100)
      : 100,
    hours_adherence: 100,
    efficiency_score: 0,
    day_count: total.day_count
  };
}
