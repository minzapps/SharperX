/**
 * Rules Engine (Blindspot Flags) — SharperX V1
 * Utility module that detects behavioral red flags from daily data.
 * NOT a standalone worker.
 * Input: aggregated daily data per app
 * Output: array of flag objects
 */

export const RULES = [
  {
    name: 'low_output',
    check: (d) => d.hours > 6 && d.commits < 2,
    flag: '\u26A0\uFE0F Long session, low commits. Distracted?',
    severity: 'warning'
  },
  {
    name: 'quality_disconnect',
    check: (d) => (d.quality_self || 0) > 4 && (d.bugs_found || 0) > 3,
    flag: '\u26A0\uFE0F Self-rating high but bugs rising. Check reality.',
    severity: 'warning'
  },
  {
    name: 'building_vacuum',
    check: (d) => (d.user_talks_week || 0) === 0 && (d.days_in_week || 0) >= 5,
    flag: '\u{1F6A9} Zero user talks this week. Building in vacuum.',
    severity: 'critical'
  },
  {
    name: 'avoided_debt',
    check: (d) => (d.same_debt_note_weeks || 0) >= 2,
    flag: '\u26A0\uFE0F Same tech debt 2+ weeks. Avoiding it.',
    severity: 'warning'
  },
  {
    name: 'cost_creep',
    check: (d) => (d.cost_trend_rising_weeks || 0) >= 3,
    flag: '\u{1F4B0} AI cost rising 3 weeks. Same output. Dependency creep.',
    severity: 'warning'
  },
  {
    name: 'hours_skip',
    check: (d) => (d.hours_actual || 0) < ((d.hours_planned || 1) * 0.5),
    flag: '\u{1F4C9} Less than 50% planned hours. Discipline check.',
    severity: 'warning'
  },
  {
    name: 'stale_app',
    check: (d) => (d.days_since_last_commit || 0) >= 3,
    flag: '\u{1F634} No commits in 3 days. App going stale.',
    severity: 'critical'
  },
  {
    name: 'changelog_missing',
    check: (d) => (d.commits || 0) > 0 && (d.changelog_updates || 0) === 0,
    flag: '\u{1F4DD} Commits with no CHANGELOG update. Update it.',
    severity: 'info'
  }
];

/**
 * Run all rules against a day's data for an app
 * Returns array of triggered flags
 */
export function runRules(data) {
  const triggered = [];
  for (const rule of RULES) {
    try {
      if (rule.check(data)) {
        triggered.push({
          name: rule.name,
          flag: rule.flag,
          severity: rule.severity
        });
      }
    } catch (_) {
      // skip rule on error
    }
  }
  return triggered;
}

/**
 * Get the most severe flag from a list
 */
export function getTopFlag(flags) {
  const order = { critical: 0, warning: 1, info: 2 };
  flags.sort((a, b) => (order[a.severity] || 99) - (order[b.severity] || 99));
  return flags[0] || null;
}
