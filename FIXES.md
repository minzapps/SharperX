# Fixes Log

## 2026-06-29

### Turso protocol mismatch
- **Bug**: Worker failed with `Fetch API cannot load: libsql://...`
- **Fix**: Changed `TURSO_URL` from `libsql://` to `https://` in `.env` and redeployed secrets
- **Root cause**: Turso `db show --url` returns libsql protocol, but Workers require HTTPS

### Turso response parsing
- **Bug**: `queryTurso()` function parsed response as `data.results[0].response.result.rows` instead of `data[0].results.rows`
- **Fix**: Corrected the response path in both `telegram-webhook/index.js` and `github-sync/index.js`
- **Root cause**: Incorrect Turso HTTP API response structure in initial implementation

### Dashboard JSON parse error
- **Bug**: Dashboard showed `JSON.parse: unexpected end of data` because `VITE_TURSO_URL` and `VITE_TURSO_AUTH_TOKEN` were undefined at build time
- **Fix**: Created `web/.env` with VITE-prefixed vars and rebuilt
