/**
 * CommitCount — shows today + this week commit count for an app
 */

export default function CommitCount({ app, commits }) {
  const appCommits = commits.filter((c) => c.app_name === app.name);
  const today = appCommits.filter((c) => isToday(c.committed_at)).length;
  const week = appCommits.filter((c) => isThisWeek(c.committed_at)).length;

  return (
    <div>
      <span style={{ color: app.color, fontWeight: 600 }}>{app.emoji} {app.display}</span>
      {' '}{today} today / {week} this week
    </div>
  );
}

function isToday(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

function isThisWeek(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay() + (now.getDay() === 0 ? -6 : 1));
  startOfWeek.setHours(0, 0, 0, 0);
  return d >= startOfWeek;
}
