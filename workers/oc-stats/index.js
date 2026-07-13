/**
 * OpenCode Stats Worker — SharperX V2 (multi-source)
 * POST /ingest  — receive daily stats from opencode/claude-code/claude-desktop
 * GET  /data    — serve stats to frontend dashboard
 * GET  /daily   — daily breakdown
 * GET  /models  — model breakdown (grouped by source)
 */
export default {
  async fetch(request, env) {
    const corsHeaders = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'Content-Type, X-API-Key'
    };
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
      const url = new URL(request.url);
      const path = url.pathname;

      if (path === '/ingest') {
        if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
        return handleIngest(request, env, corsHeaders);
      }
      if (path === '/data') {
        return handleGetData(request, env, corsHeaders);
      }
      if (path === '/daily') {
        return handleGetDaily(url, env, corsHeaders);
      }
      if (path === '/models') {
        return handleGetModels(url, env, corsHeaders);
      }

      return new Response('SharperX OC-Stats V2: /ingest /data /daily /models', {
        status: 200, headers: corsHeaders
      });
    } catch (err) {
      console.error(`${new Date().toISOString()} oc-stats error: ${err.message}`);
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500, headers: { 'content-type': 'application/json', ...corsHeaders }
      });
    }
  }
};

async function handleIngest(request, env, corsHeaders) {
  const apiKey = request.headers.get('X-API-Key');
  if (!apiKey || apiKey !== env.OC_STATS_API_KEY) {
    return new Response('Unauthorized', { status: 401 });
  }

  const body = await request.json();
  const { date, daily_models, source } = body;
  if (!date) return new Response('Missing date', { status: 400 });

  const src = source || 'opencode';
  const entries = daily_models?.entries || [];
  const totalCost = entries.reduce((s, e) => s + (e.cost || 0), 0);
  const totalTokens = entries.reduce((s, e) => s + (e.total || e.input + e.output + (e.cacheRead || e.cache_read || 0)), 0);
  const totalInput = entries.reduce((s, e) => s + (e.input || 0), 0);
  const totalOutput = entries.reduce((s, e) => s + (e.output || 0), 0);
  const totalCacheRead = entries.reduce((s, e) => s + (e.cacheRead || e.cache_read || 0), 0);
  const totalCacheWrite = entries.reduce((s, e) => s + (e.cacheWrite || e.cache_write || 0), 0);
  const totalRequests = entries.reduce((s, e) => s + (e.requests || e.request_count || 0), 0);
  const totalMessages = entries.reduce((s, e) => s + (e.messageCount || e.message_count || 0), 0);
  const modelCount = entries.length;

  // Upsert snapshot (merge all sources into same daily snapshot)
  await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
    INSERT INTO oc_snapshots (date, total_cost, total_tokens, total_input, total_output, total_cache_read, total_cache_write, total_messages, total_requests, model_count, raw_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      total_cost = total_cost + excluded.total_cost,
      total_tokens = total_tokens + excluded.total_tokens,
      total_input = total_input + excluded.total_input,
      total_output = total_output + excluded.total_output,
      total_cache_read = total_cache_read + excluded.total_cache_read,
      total_cache_write = total_cache_write + excluded.total_cache_write,
      total_messages = total_messages + excluded.total_messages,
      total_requests = total_requests + excluded.total_requests,
      model_count = model_count + excluded.model_count,
      raw_json = excluded.raw_json
  `, [date, totalCost, totalTokens, totalInput, totalOutput, totalCacheRead, totalCacheWrite, totalMessages, totalRequests, modelCount, JSON.stringify(daily_models)]);

  // Get snapshot id
  const { rows: snapRows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken,
    'SELECT id FROM oc_snapshots WHERE date = ?', [date]);
  const snapshotId = snapRows[0]?.id;
  if (!snapshotId) return new Response('Failed to create snapshot', { status: 500 });

  // Delete old entries for this source on this date, then insert new
  await queryTurso(env.TURSO_URL, env.tursoauthtoken,
    'DELETE FROM oc_model_stats WHERE snapshot_id = ? AND source = ?', [snapshotId, src]);

  for (const entry of entries) {
    const model = entry.model || entry.resolved || 'unknown';
    const provider = entry.provider || entry.client || '';
    const input = entry.input || 0;
    const output = entry.output || 0;
    const cacheRead = entry.cacheRead || entry.cache_read || 0;
    const cacheWrite = entry.cacheWrite || entry.cache_write || 0;
    const total = input + output + cacheRead + cacheWrite;
    const cost = entry.cost || 0;
    const requests = entry.requests || entry.request_count || 0;
    const messages = entry.messageCount || entry.message_count || 0;

    await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
      INSERT INTO oc_model_stats (snapshot_id, model, provider, input, output, cache_read, cache_write, total, cost, requests, messages, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [snapshotId, model, provider, input, output, cacheRead, cacheWrite, total, cost, requests, messages, src]);
  }

  const topModels = entries
    .map(e => ({ model: e.model || e.resolved || 'unknown', total: e.total || e.input + e.output + (e.cacheRead || e.cache_read || 0), cost: e.cost || 0, source: src }))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 5);

  return new Response(JSON.stringify({
    date, source: src, cost: totalCost, tokens: totalTokens, requests: totalRequests, model_count: modelCount, top_models: topModels
  }), { status: 200, headers: { 'content-type': 'application/json', ...corsHeaders } });
}

async function handleGetData(request, env, corsHeaders) {
  const { rows: snapshots } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
    SELECT date, total_cost, total_tokens, total_input, total_output, total_cache_read, total_cache_write, total_messages, total_requests, model_count, raw_json
    FROM oc_snapshots ORDER BY date DESC LIMIT 90
  `);

  const latest = snapshots[0];
  let models = [];
  if (latest) {
    const { rows: modelRows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
      SELECT model, provider, source, input, output, cache_read, cache_write, total, cost, requests, messages
      FROM oc_model_stats ms
      JOIN oc_snapshots s ON ms.snapshot_id = s.id
      WHERE s.date = ?
      ORDER BY cost DESC
    `, [latest.date]);
    models = modelRows;
  }

  return new Response(JSON.stringify({ snapshots, latestModels: models }), {
    status: 200, headers: { 'content-type': 'application/json', ...corsHeaders }
  });
}

async function handleGetDaily(url, env, corsHeaders) {
  const limit = parseInt(url.searchParams.get('limit') || '30');
  const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, `
    SELECT date, total_cost, total_tokens, total_input, total_output, total_cache_read, total_cache_write, total_messages, total_requests, model_count
    FROM oc_snapshots ORDER BY date DESC LIMIT ?
  `, [limit]);
  return new Response(JSON.stringify(rows.reverse()), {
    status: 200, headers: { 'content-type': 'application/json', ...corsHeaders }
  });
}

async function handleGetModels(url, env, corsHeaders) {
  const date = url.searchParams.get('date');
  const src = url.searchParams.get('source');

  if (date) {
    let sql = `SELECT ms.* FROM oc_model_stats ms JOIN oc_snapshots s ON ms.snapshot_id = s.id WHERE s.date = ?`;
    const params = [date];
    if (src) { sql += ` AND ms.source = ?`; params.push(src); }
    sql += ` ORDER BY ms.cost DESC`;
    const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, sql, params);
    return new Response(JSON.stringify(rows), {
      status: 200, headers: { 'content-type': 'application/json', ...corsHeaders }
    });
  }

  // Aggregate across all snapshots, grouped by model + source
  let sql = `SELECT ms.model, ms.source, SUM(ms.input) as input, SUM(ms.output) as output,
           SUM(ms.cache_read) as cache_read, SUM(ms.cache_write) as cache_write,
           SUM(ms.total) as total, SUM(ms.cost) as cost, SUM(ms.requests) as requests
    FROM oc_model_stats ms`;
  const params = [];
  if (src) { sql += ` WHERE ms.source = ?`; params.push(src); }
  sql += ` GROUP BY ms.model, ms.source ORDER BY cost DESC`;
  const { rows } = await queryTurso(env.TURSO_URL, env.tursoauthtoken, sql, params);
  return new Response(JSON.stringify(rows), {
    status: 200, headers: { 'content-type': 'application/json', ...corsHeaders }
  });
}

async function queryTurso(url, token, sql, params) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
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
