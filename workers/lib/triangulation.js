/**
 * Triangulation Engine — SharperX V2
 * Detects 4 patterns by combining AW + commits + self-report.
 * Rule-based (no AI API). Each pattern has a message + pattern key.
 * Input: awData, commitsData, checkinData
 * Output: Array of { pattern, message }
 */

export function triangulate(awData, commitsData, checkinData) {
  const insights = [];

  // Pattern 1: Screen on, mind off
  if (awData.digital_focus_ratio > 0.75 && commitsData.count < 2) {
    insights.push({
      pattern: 'screen_on_mind_off',
      message: '\u26A0\uFE0F High screen time, low output. Mind elsewhere?'
    });
  }

  // Pattern 2: Deep thinking mode
  if (awData.digital_focus_ratio < 0.5 && commitsData.count > 4) {
    insights.push({
      pattern: 'deep_thinking',
      message: '\u2705 Less screen time, more output. Quality session.'
    });
  }

  // Pattern 3: Distraction spike
  if (awData.distraction_mins > 90) {
    insights.push({
      pattern: 'distraction_spike',
      message: '\uD83D\uDEA9 ' + Math.round(awData.distraction_mins / 60 * 10) / 10 + 'hrs distraction today.'
    });
  }

  // Pattern 4: Over-reported hours
  if (checkinData.hours_reported && awData.project_mins) {
    const reportedMins = checkinData.hours_reported * 60;
    if (reportedMins > awData.project_mins * 1.5) {
      insights.push({
        pattern: 'over_reporting',
        message: '\uD83E\uDD14 Reported hours >> AW shows. Offline work?'
      });
    }
  }

  return insights;
}
