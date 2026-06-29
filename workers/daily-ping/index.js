/**
 * Daily Ping Worker — Weekly Work Tracker
 * Sends morning goal prompt and evening check-in reminder via Telegram.
 * Cron: 2AM UTC (9AM Vietnam) and 2PM UTC (9PM Vietnam), Mon-Sat.
 * Input: ScheduledEvent from Cloudflare cron
 * Output: Telegram messages
 */

export default {
  async scheduled(event, env) {
    try {
      const now = new Date();
      const hour = now.getUTCHours();
      const day = now.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat

      const appInfo = getAppForDay(day);
      if (!appInfo) return; // rest day

      if (hour < 6) {
        // Morning ping (9AM Vietnam = 2AM UTC)
        await sendTelegram(env, formatMorning(appInfo));
      } else {
        // Evening ping (9PM Vietnam = 2PM UTC)
        await sendTelegram(env, formatEvening(appInfo));
      }
    } catch (err) {
      console.error(`${new Date().toISOString()} daily-ping error: ${err.message}`);
    }
  },

  async fetch(request, env) {
    // Allow manual trigger via HTTP for testing
    const now = new Date();
    const day = now.getUTCDay();
    const appInfo = getAppForDay(day);
    if (!appInfo) {
      return new Response('Today is a rest day. No ping sent.', { status: 200 });
    }
    await sendTelegram(env, formatMorning(appInfo));
    await sendTelegram(env, formatEvening(appInfo));
    return new Response(`Pings sent for ${appInfo.name}`, { status: 200 });
  }
};

/** Map weekday to the app being worked on */
function getAppForDay(day) {
  const map = {
    1: { name: 'labanvang', display: 'Labanvang', emoji: '🟡', label: 'LABANVANG day' },
    2: { name: 'labanvang', display: 'Labanvang', emoji: '🟡', label: 'LABANVANG day' },
    3: { name: 'shadora', display: 'Shadora', emoji: '🌑', label: 'SHADORA day' },
    4: { name: 'shadora', display: 'Shadora', emoji: '🌑', label: 'SHADORA day' },
    5: { name: 'health-tracker', display: 'Health Tracker', emoji: '🏥', label: 'HEALTH TRACKER day' },
    6: { name: 'flex', display: 'Flex', emoji: '🔧', label: 'FLEX day — choose any project' },
  };
  return map[day] || null;
}

/** Format morning goal prompt */
function formatMorning(app) {
  return [
    `${app.emoji} *Good morning!* Today: *${app.label}*`,
    '',
    `What's your ONE goal?`,
    `Reply with your goal and I'll log it.`
  ].join('\n');
}

/** Format evening check-in reminder */
function formatEvening(app) {
  return [
    `${app.emoji} *${app.display.toUpperCase()} check-in time!*`,
    '',
    'Reply format:',
    '```',
    `app: ${app.name}`,
    'shipped: [what you built]',
    'hours: [number]',
    'bugs_found: [number]',
    'bugs_fixed: [number]',
    'talks: [number]',
    'blocked: yes/no',
    '```'
  ].join('\n');
}

/** Send message via Telegram Bot API */
async function sendTelegram(env, text) {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: Number(env.TELEGRAM_CHAT_ID),
      text,
      parse_mode: 'Markdown'
    })
  });
}
