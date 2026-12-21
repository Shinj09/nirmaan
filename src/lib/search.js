// Ranking for the Ctrl+K search: exact starts beat word starts, which beat anywhere-in-the-text,
// which beat keyword matches. Letters typed in order ("atnd" → Attendance) still match, last.

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim();

function subsequence(needle, hay) {
  let i = 0;
  for (const ch of hay) if (ch === needle[i]) i++;
  return i === needle.length;
}

/** @returns {number} 0 means no match. */
export function scoreCommand(query, command) {
  const q = norm(query);
  if (!q) return 1;
  const label = norm(command.label);
  if (label === q) return 100;
  if (label.startsWith(q)) return 80;
  if (label.split(/\s+/).some((w) => w.startsWith(q))) return 60;
  if (label.includes(q)) return 40;
  const words = norm(command.keywords);
  if (words.split(/\s+/).some((w) => w.startsWith(q))) return 30;
  if (words.includes(q)) return 20;
  if (q.length >= 3 && subsequence(q.replace(/\s+/g, ""), label.replace(/\s+/g, ""))) return 10;
  return 0;
}

/** Matching commands, best first; ties keep their original order. */
export function rankCommands(query, commands) {
  return commands
    .map((c, i) => ({ c, i, s: scoreCommand(query, c) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.c);
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", or a date for older. */
export function timeAgo(iso, now = Date.now()) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const min = Math.max(0, Math.round((now - then) / 60000));
  if (min < 1) return "just now";
  if (min < 60) return min + " min ago";
  const h = Math.round(min / 60);
  if (h < 24) return h + " h ago";
  const d = Math.round(h / 24);
  if (d === 1) return "yesterday";
  if (d < 7) return d + " days ago";
  return new Date(then).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
