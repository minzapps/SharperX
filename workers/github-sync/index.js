/**
 * GitHub Sync Worker — Weekly Work Tracker
 * Fetches recent commits from all tracked repos and stores them in Turso.
 * Cron: Midnight daily (0 0 * * *).
 * Input: ScheduledEvent
 * Output: Commits upserted into Turso commits table
 */

const FIX_KEYWORDS = /\b(fix|bug|hotfix|patch|bugfix)\b/i;

export default {
  async scheduled(event, env) {
    try {
      await syncCommits(env);
    } catch (err) {
      console.error(`${new Date().toISOString()} github-sync error: ${err.message}`);
    }
  },

  async fetch(request, env) {
    const result = await syncCommits(env);
    return new Response(JSON.stringify(result), { status: 200 });
  }
};

async function syncCommits(env) {
  const stats = { total: 0, new: 0, skipped: 0, errors: 0 };

  // Fetch all apps from Turso
  const { rows: apps } = await queryTurso(
    env.TURSO_URL, env.TURSO_AUTH_TOKEN,
    'SELECT id, name, github_repo FROM apps WHERE github_repo != ""',
    []
  );

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  for (const app of apps) {
    try {
      const commits = await fetchGitHubCommits(app.github_repo, since, env.GITHUB_TOKEN);
      if (!commits) continue;

      for (const c of commits) {
        const sha = c.sha;
        const message = c.commit?.message || '';
        const additions = c.stats?.additions ?? 0;
        const deletions = c.stats?.deletions ?? 0;
        const committedAt = c.commit?.committer?.date || c.commit?.author?.date || '';
        const isFix = FIX_KEYWORDS.test(message) ? 1 : 0;

        try {
          await queryTurso(
            env.TURSO_URL, env.TURSO_AUTH_TOKEN,
            `INSERT INTO commits (app_id, commit_sha, message, additions, deletions, is_fix_commit, committed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [app.id, sha, message, additions, deletions, isFix, committedAt]
          );
          stats.new++;
        } catch (e) {
          // Duplicate SHA — skip silently
          if (e.message && e.message.includes('UNIQUE')) {
            stats.skipped++;
          } else {
            throw e;
          }
        }
        stats.total++;
      }
    } catch (err) {
      console.error(`${new Date().toISOString()} github-sync error for ${app.name}: ${err.message}`);
      stats.errors++;
    }
  }

  return stats;
}

/** Fetch commits from GitHub API for last 24 hours */
async function fetchGitHubCommits(repo, since, token) {
  const url = `https://api.github.com/repos/${repo}/commits?since=${encodeURIComponent(since)}&per_page=100`;
  const resp = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'sharperx'
    }
  });

  if (resp.status === 401 || resp.status === 403) {
    console.error(`${new Date().toISOString()} github-sync: token expired or rate limited for ${repo}`);
    return null;
  }

  if (!resp.ok) {
    console.error(`${new Date().toISOString()} github-sync: HTTP ${resp.status} for ${repo}`);
    return null;
  }

  const data = await resp.json();
  if (!Array.isArray(data)) return null;

  // Fetch commit stats for each commit (additions/deletions)
  const withStats = await Promise.all(
    data.map(async (c) => {
      try {
        const detailResp = await fetch(c.url, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github+json',
            'User-Agent': 'sharperx'
          }
        });
        if (detailResp.ok) {
          const detail = await detailResp.json();
          c.stats = detail.stats || { additions: 0, deletions: 0 };
        }
      } catch (_) {}
      return c;
    })
  );

  return withStats;
}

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
