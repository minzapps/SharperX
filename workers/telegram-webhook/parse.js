/**
 * Check-in message parser for Telegram webhook
 * Fuzzy-parses freeform check-in messages into structured data.
 * Input: raw text string
 * Output: { app, shipped, hours, bugs_found, bugs_fixed, talks, blocked, blocked_reason } or null
 */

const FIELD_ALIASES = {
  app: ['app', 'application', 'project'],
  shipped: ['shipped', 'done', 'built', 'what', 'work'],
  hours: ['hours', 'hrs', 'time', 'focus_hours'],
  bugs_found: ['bugs_found', 'found', 'bugs found'],
  bugs_fixed: ['bugs_fixed', 'fixed', 'bugs fixed'],
  talks: ['talks', 'talk', 'calls', 'user_talks', 'users'],
  blocked: ['blocked', 'block', 'stuck'],
  blocked_reason: ['blocked_reason', 'reason', 'why']
};

export function parseCheckin(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const fields = {};

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      if (aliases.some(a => key === a || key.endsWith(a))) {
        fields[field] = val;
        break;
      }
    }
  }

  if (!fields.app) return null;

  fields.hours = parseFloat(fields.hours) || 0;
  fields.bugs_found = parseInt(fields.bugs_found, 10) || 0;
  fields.bugs_fixed = parseInt(fields.bugs_fixed, 10) || 0;
  fields.talks = parseInt(fields.talks, 10) || 0;
  fields.blocked = /^(yes|true|y|1)$/i.test(fields.blocked);
  fields.shipped = fields.shipped || '';

  return fields;
}

/** Format confirmation message for Telegram reply */
export function formatConfirmation(app, parsed, dashboardUrl) {
  const date = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const blockedStr = parsed.blocked ? ` ⛔ Blocked: ${parsed.blocked_reason || 'yes'}` : '';

  return [
    `✅ *${app.display_name.toUpperCase()}* logged — ${date}`,
    `→ ${parsed.hours}hrs | ${parsed.bugs_found} bugs found | ${parsed.bugs_fixed} fixed | ${parsed.talks} talk${parsed.talks !== 1 ? 's' : ''}${blockedStr}`,
    parsed.shipped ? `→ Shipped: ${parsed.shipped}` : '',
    `[View dashboard](${dashboardUrl})`
  ].filter(Boolean).join('\n');
}

/** Format help message */
export function formatHelp() {
  return [
    '⚠️ *Could not parse your check-in.*',
    '',
    'Please use this format:',
    '```',
    'app: labanvang',
    'shipped: Fixed Stripe webhook',
    'hours: 6',
    'bugs_found: 2',
    'bugs_fixed: 1',
    'talks: 1',
    'blocked: no',
    '```',
    'Fields can be in any order. Only `app` is required.'
  ].join('\n');
}
