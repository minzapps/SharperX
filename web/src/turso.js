/**
 * Turso HTTP API client for the browser
 * Sends SQL queries to Turso's HTTP endpoint directly (no backend needed for V0).
 */

const TURSO_URL = import.meta.env.VITE_TURSO_URL;
const TURSO_AUTH_TOKEN = import.meta.env.VITE_TURSO_AUTH_TOKEN;

export async function query(sql, params = []) {
  const resp = await fetch(TURSO_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TURSO_AUTH_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ statements: [{ q: sql, params }] }),
  });

  const data = await resp.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));

  const result = data.results?.[0]?.response?.result;
  if (!result) return [];

  return result.rows.map((row) => {
    const obj = {};
    result.columns.forEach((col, i) => {
      obj[col] = row[i]?.value ?? null;
    });
    return obj;
  });
}
