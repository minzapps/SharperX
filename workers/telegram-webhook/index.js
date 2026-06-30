/**
 * Telegram Webhook Worker — SharperX V1 (Smart Multi-Turn)
 * Handles morning goal setting, evening check-in confirmation,
 * and manual check-ins. Merges auto-tracked data with user corrections.
 * Input: POST from Telegram
 * Output: 200 OK
 */

import { parseCheckin, formatConfirmation, formatHelp } from './parse.js';
import { getDayMetrics, calcDelta } from '../lib/compare.js';

const APP_NAMES = ['labanvang', 'shadora', 'health-tracker'];
const APP_MAP = { 1: 'labanvang', 2: 'shadora', 3: 'health-tracker' };
const APP_EMOJIS = { labanvang: '\u{1F7E1}', shadora: '\u{1F311}', 'health-tracker': '\u{1F3E5}' };

export default {
  async fetch(request, env) {
    try {
      if (request.method !== 'POST') {
        return new Response('Method not allowed', { status: 405 });
      }

      const body = await request.json();
      const message = body?.message;
      if (!message || !message.text) {
        return new Response('OK', { status: 200 });
      }

      const chatId = message.chat.id;
      const text = message.text.trim();

      if (String(chatId) !== String(env.TELEGRAM_CHAT_ID)) {
        return new Response('OK', { status: 200 });
      }

      const today = new Date().toISOString().split('T')[0];

      const handled = await tryMorningFlow(chatId, text, today, env);
      if (handled) return new Response('OK', { status: 200 });

      const handledEvening = await tryEveningConfirm(chatId, text, today, env);
      if (handledEvening) return new Response('OK', { status: 200 });

      await handleManualCheckin(chatId, text, env);
      return new Response('OK', { status: 200 });
    } catch (err) {
      console.error(`${new Date().toISOString()} telegram-webhook error: ${err.message}`);
      return new Response('OK', { status: 200 });
    }
  }
};

async function tryMorningFlow(chatId, text, today, env) {
  const { rows: goalsToday } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT app_id FROM daily_goals WHERE date = ?',
    [today]
  );
  const goalAppIds = new Set(goalsToday.map(g => g.app_id));

  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name FROM apps',
    []
  );

  const unsetApps = apps.filter(a => !goalAppIds.has(a.id));

  if (unsetApps.length === 0) return false;

  // App selection reply
  const selMatch = text.match(/^(\d(?:,\d)*|all|rest)$/i);
  if (selMatch) {
    const selected = selMatch[1].toLowerCase();
    if (selected === 'all') {
      await sendTelegram(chatId, 'Got it! Goals for today:\n\nReply:\n' +
        unsetApps.map(a => `${a.name}: [your goal]`).join('\n'), env);
      return true;
    }
    if (selected === 'rest') {
      await sendTelegram(chatId, 'Rest day! \u{1F634} See you tomorrow.', env);
      return true;
    }
    const nums = selected.split(',').map(Number).filter(n => APP_MAP[n]);
    const selectedApps = nums.map(n => APP_MAP[n]).filter(s => unsetApps.some(u => u.name === s));
    if (selectedApps.length === 0) return false;
    await sendTelegram(chatId, 'Got it! Goals for today:\n\nReply:\n' +
      selectedApps.map(a => `${a}: [your goal]`).join('\n'), env);
    return true;
  }

  // Goal setting reply
  const goalLines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const goalPairs = [];
  for (const line of goalLines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();
    if (unsetApps.some(a => a.name === key) && val) {
      goalPairs.push({ name: key, goal: val });
    }
  }
  if (goalPairs.length > 0) {
    for (const gp of goalPairs) {
      const app = apps.find(a => a.name === gp.name);
      if (!app) continue;
      await queryTurso(
        env.TURSO_URL, env.tursoauthtoken,
        'INSERT INTO daily_goals (app_id, date, goal) VALUES (?, ?, ?)',
        [app.id, today, gp.goal]
      );
    }
    const lines = ['Locked \u{1F4AA}', ''];
    for (const gp of goalPairs) {
      lines.push(`${APP_EMOJIS[gp.name] || ''} *${gp.name}* \u{2192} ${gp.goal}`);
    }
    lines.push('');
    lines.push('Check-in at 9PM.');
    await sendTelegram(chatId, lines.join('\n'), env);
    return true;
  }

  return false;
}

async function tryEveningConfirm(chatId, text, today, env) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const fields = {};
  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();
    fields[key] = val;
  }

  const hasHours = Object.keys(fields).some(k => k.endsWith('hours'));
  const hasGoalCheck = Object.keys(fields).some(k => k === 'goal_achieved');
  if (!hasHours && !hasGoalCheck) return false;

  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name, display_name FROM apps',
    []
  );

  const results = [];

  for (const app of apps) {
    const hoursKey = Object.keys(fields).find(k => k.startsWith(app.name) && k.endsWith('hours'));
    const noteKey = Object.keys(fields).find(k => k.startsWith(app.name) && (k.endsWith('note') || k.endsWith('_note')));
    const goalAchieved = fields.goal_achieved || fields[`${app.name}_achieved`];

    if (!hoursKey && !goalAchieved) continue;

    const hours = hoursKey ? parseFloat(fields[hoursKey]) || null : null;
    const note = noteKey ? fields[noteKey] : '';

    // Merge with existing checkin or insert new
    const { rows: existing } = await queryTurso(
      env.TURSO_URL, env.tursoauthtoken,
      'SELECT id FROM checkins WHERE app_id = ? AND date = ?',
      [app.id, today]
    );

    if (existing.length > 0) {
      const updates = [];
      const params = [];
      if (hours !== null) { updates.push('hours_corrected = ?'); params.push(hours); }
      if (note) { updates.push('talk_note = ?'); params.push(note); }
      if (goalAchieved === 'yes' || goalAchieved === 'no') { updates.push('goal_achieved = ?'); params.push(goalAchieved === 'yes' ? 1 : 0); }
      if (updates.length > 0) {
        params.push(app.id, today);
        await queryTurso(
          env.TURSO_URL, env.tursoauthtoken,
          `UPDATE checkins SET ${updates.join(', ')} WHERE app_id = ? AND date = ?`,
          params
        );
      }
    } else {
      await queryTurso(
        env.TURSO_URL, env.tursoauthtoken,
        `INSERT INTO checkins (app_id, date, focus_hours, talk_note, goal_achieved, auto_hours_est, hours_corrected)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [app.id, today, hours || 0, note, goalAchieved === 'yes' ? 1 : 0, null, hours]
      );
    }

    // Update streak
    await upsertStreak(app.id, today, env);

    const ga = goalAchieved ? (goalAchieved === 'yes' ? '\u{2705}' : '\u{274C}') : '';
    results.push(`${APP_EMOJIS[app.name] || ''} *${app.display_name}*: ${hours || '?'}hrs ${ga}`);
  }

  if (results.length > 0) {
    results.unshift('\u{2705} *Logged!*');
    results.push('');

    // Daily delta
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    for (const app of apps) {
      const wasLogged = results.some(r => r.includes(app.display_name));
      if (!wasLogged) continue;
      try {
        const [yToday, yYesterday] = await Promise.all([
          getDayMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, today),
          getDayMetrics(env.TURSO_URL, env.tursoauthtoken, app.id, yesterday)
        ]);
        const delta = calcDelta(yToday, yYesterday);
        const parts = [];
        if (delta.hours_trend !== 'flat') parts.push(`hours ${delta.hours_delta > 0 ? '+' : ''}${delta.hours_delta}%`);
        if (delta.commits_trend !== 'flat') parts.push(`commits ${delta.commits_delta > 0 ? '+' : ''}${delta.commits_delta}%`);
        if (parts.length > 0) {
          results.push(`${APP_EMOJIS[app.name] || ''} vs yesterday: ${parts.join(', ')}`);
        }
      } catch (_) {}
    }

    await sendTelegram(chatId, results.join('\n'), env);
    return true;
  }

  return false;
}

async function upsertStreak(appId, today, env) {
  const { rows: existing } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT current_streak, longest_streak, last_checkin_date FROM streak WHERE app_id = ?',
    [appId]
  );

  if (existing.length > 0) {
    const s = existing[0];
    const lastDate = s.last_checkin_date;
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    const newStreak = lastDate === yesterday ? (s.current_streak || 0) + 1 : 1;
    const longest = Math.max(newStreak, s.longest_streak || 0);
    await queryTurso(
      env.TURSO_URL, env.tursoauthtoken,
      'UPDATE streak SET current_streak = ?, longest_streak = ?, last_checkin_date = ? WHERE app_id = ?',
      [newStreak, longest, today, appId]
    );
  } else {
    await queryTurso(
      env.TURSO_URL, env.tursoauthtoken,
      'INSERT INTO streak (app_id, current_streak, longest_streak, last_checkin_date) VALUES (?, 1, 1, ?)',
      [appId, today]
    );
  }
}

async function handleManualCheckin(chatId, text, env) {
  const parsed = parseCheckin(text);
  if (!parsed) {
    await sendTelegram(chatId, formatHelp(), env);
    return;
  }

  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.tursoauthtoken,
    'SELECT id, name, display_name, color FROM apps WHERE LOWER(name) = ?',
    [parsed.app.toLowerCase()]
  );

  if (apps.length === 0) {
    await sendTelegram(chatId, `\u{274C} Unknown app "${parsed.app}". Try: labanvang, shadora, health-tracker`, env);
    return;
  }

  const app = apps[0];
  const today = new Date().toISOString().split('T')[0];

  await queryTurso(env.TURSO_URL, env.tursoauthtoken, `INSERT INTO checkins
    (app_id, date, shipped, focus_hours, bugs_fixed, bugs_found, user_talks, blocked, blocked_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
    app.id, today, parsed.shipped, parsed.hours,
    parsed.bugs_fixed, parsed.bugs_found, parsed.talks,
    parsed.blocked ? 1 : 0, parsed.blocked_reason || ''
  ]);

  await upsertStreak(app.id, today, env);

  const confirmText = formatConfirmation(app, parsed, env.DASHBOARD_URL);
  await sendTelegram(chatId, confirmText, env);
}

async function queryTurso(url, token, sql, params) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ statements: [{ q: sql, params }] })
  });
  const data = await resp.json();
  const result = Array.isArray(data) ? data[0] : data;
  if (result.error) throw new Error(result.error.message || JSON.stringify(result.error));
  const cols = result.results?.columns || [];
  const rows = result.results?.rows || [];
  return { rows: rows.map(r => {
    const obj = {};
    cols.forEach((col, i) => { obj[col] = r[i] ?? null; });
    return obj;
  })};
}

async function sendTelegram(chatId, text, env) {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: Number(chatId), text, parse_mode: 'Markdown' })
  });
}
