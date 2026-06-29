/**
 * Telegram Webhook Worker — Weekly Work Tracker
 * Receives check-in messages from Telegram Bot API, parses them,
 * and inserts into Turso DB. Replies with confirmation or help text.
 * Input: POST from Telegram
 * Output: 200 OK
 */

import { parseCheckin, formatConfirmation, formatHelp } from './parse.js';

export default {
  async fetch(request, env) {
    try {
      if (request.method !== 'POST') {
        return new Response('Method not allowed', { status: 405 });
      }

      const body = await request.json();

      // Telegram sends update in body.message
      const message = body?.message;
      if (!message || !message.text) {
        return new Response('OK', { status: 200 });
      }

      const chatId = message.chat.id;
      const text = message.text.trim();

      // Only respond to the configured chat
      if (String(chatId) !== String(env.TELEGRAM_CHAT_ID)) {
        return new Response('OK', { status: 200 });
      }

      const parsed = parseCheckin(text);

      if (!parsed) {
        await sendTelegram(chatId, formatHelp(), env);
        return new Response('OK', { status: 200 });
      }

      // Look up app
      const { rows: apps } = await queryTurso(
        env.TURSO_URL,
        env.TURSO_AUTH_TOKEN,
        'SELECT id, name, display_name, color FROM apps WHERE LOWER(name) = ?',
        [parsed.app.toLowerCase()]
      );

      if (apps.length === 0) {
        await sendTelegram(chatId, `❌ Unknown app "${parsed.app}". Try: labanvang, shadora, health-tracker`, env);
        return new Response('OK', { status: 200 });
      }

      const app = apps[0];

      // Insert checkin
      await queryTurso(env.TURSO_URL, env.TURSO_AUTH_TOKEN, `INSERT INTO checkins
        (app_id, date, shipped, focus_hours, bugs_fixed, bugs_found, user_talks, blocked, blocked_reason)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        app.id,
        new Date().toISOString().split('T')[0],
        parsed.shipped,
        parsed.hours,
        parsed.bugs_fixed,
        parsed.bugs_found,
        parsed.talks,
        parsed.blocked ? 1 : 0,
        parsed.blocked_reason || ''
      ]);

      const confirmText = formatConfirmation(app, parsed, env.DASHBOARD_URL);
      await sendTelegram(chatId, confirmText, env);

      return new Response('OK', { status: 200 });
    } catch (err) {
      console.error(`${new Date().toISOString()} telegram-webhook error: ${err.message}`);
      return new Response('OK', { status: 200 });
    }
  }
};

/** Query Turso via HTTP API */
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
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  return { rows: (data.results?.[0]?.response?.result?.rows || []).map(r => {
    const obj = {};
    const cols = data.results[0].response.result.columns;
    cols.forEach((col, i) => { obj[col] = r[i]?.value ?? null; });
    return obj;
  })};
}

/** Send a message via Telegram Bot API */
async function sendTelegram(chatId, text, env) {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: Number(chatId), text, parse_mode: 'Markdown' })
  });
}
