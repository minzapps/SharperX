export function getDateStr(d) {
  return d.toISOString().split('T')[0];
}

export function getWeekStart(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

export function getWeekNumber(date) {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = (date - start + (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60000) / 86400000;
  return Math.ceil((diff + start.getDay() + 1) / 7);
}

export function ordinalWeekLabel(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  const wom = Math.ceil(d.getUTCDate() / 7);
  const s = wom === 1 ? 'st' : wom === 2 ? 'nd' : wom === 3 ? 'rd' : 'th';
  return `${wom}${s} W`;
}

export function monthLabel(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function countCommits(commits, appName, start, end) {
  return commits.filter(c => {
    if (c.app_name !== appName || !c.committed_at) return false;
    const d = c.committed_at.split('T')[0];
    return d >= start && d < end;
  }).length;
}
