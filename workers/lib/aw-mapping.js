const IGNORE_APPS = ['loginwindow', 'ScreenSaverEngine'];

const PROJECT_KEYWORDS = {
  labanvang: ['labanvang', 'laban-vang', 'labanVang', 'la ban vang', 'lbv', 'labanvang.app'],
  shadora: ['shadora', 'minzapps/shadora', 'macro radar', 'macroradar'],
  anan: ['anan'],
  sharperx: ['sharperx', 'sharperx.com', 'sharperx.pages', 'opencode', 'activitywatch', 'turso']
};

const CATEGORY_RULES = {
  research: {
    apps: ['Finder'],
    domains: ['stackoverflow.com', 'developer.mozilla.org', 'docs.',
             'github.com/search', 'devdocs.io', 'kagi.com', 'perplexity.ai']
  },
  planning: {
    apps: ['Notion', 'Figma', 'Miro', 'Excalidraw', 'Notes'],
    domains: ['notion.so', 'figma.com', 'miro.com', 'docs.google.com']
  },
  communication: {
    apps: ['Telegram', 'Slack', 'Mail', 'Discord', 'WhatsApp', 'Messages'],
    domains: ['mail.google.com', 'web.telegram.org', 'discord.com']
  },
  distraction: {
    apps: ['YouTube', 'TikTok'],
    domains: ['youtube.com', 'reddit.com', 'twitter.com', 'x.com',
             'instagram.com', 'tiktok.com', 'news.ycombinator.com',
             'cnn.com', 'bbc.com', 'vnexpress.net', 'tuoitre.vn',
             'netflix.com', 'twitch.tv']
  },
  recovery: {
    apps: ['Spotify', 'Music', 'Calm', 'Headspace', 'Opera Air'],
    domains: ['spotify.com', 'soundcloud.com']
  },
  ai_assist: {
    apps: ['Claude', 'ChatGPT', 'Cursor', 'OpenCode'],
    domains: ['claude.ai', 'chatgpt.com', 'chat.openai.com',
             'gemini.google.com', 'deepseek.com', 'openrouter.ai',
             'aistudio.google.com', 'google gemini', 'deepseek v4',
             'claude', 'api keys']
  }
};

function categorize(appName, windowTitle) {
  const titleLower = (windowTitle || '').toLowerCase();
  const appLower = (appName || '').toLowerCase();

  if (IGNORE_APPS.some(a => appLower === a.toLowerCase())) {
    return { category: 'ignored', project: null };
  }

  for (const [projectName, keywords] of Object.entries(PROJECT_KEYWORDS)) {
    if (keywords.some(kw => titleLower.includes(kw.toLowerCase()))) {
      return { category: 'project', project: projectName };
    }
  }

  for (const [category, rules] of Object.entries(CATEGORY_RULES)) {
    if (rules.domains.some(d => titleLower.includes(d))) {
      return { category, project: null };
    }
  }

  for (const [category, rules] of Object.entries(CATEGORY_RULES)) {
    if (rules.apps.some(a => appLower === a.toLowerCase())) {
      return { category, project: null };
    }
  }

  return { category: 'unknown', project: null };
}

module.exports = { categorize, IGNORE_APPS, PROJECT_KEYWORDS, CATEGORY_RULES };
