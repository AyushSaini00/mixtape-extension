export function isDateKey(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key);
}

export function toDateKey(date: Date): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function formatPlayTime(ms: number): string {
  if (ms < 0 || !Number.isFinite(ms)) return "0min";
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes < 60) return `${totalMinutes}min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
}

export function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  const hours = d.getHours();
  const mins = d.getMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";
  const h12 = hours % 12 || 12;
  return `${h12}:${String(mins).padStart(2, "0")} ${ampm}`;
}

/** Last 7 days ending today (oldest first for chart left-to-right) */
export function getRolling7Days(): {
  dateKey: string;
  label: string;
  dayName: string;
}[] {
  const out: { dateKey: string; label: string; dayName: string }[] = [];
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateKey = toDateKey(d);
    const dayName = dayNames[d.getDay()];
    const label = `${dayName} ${d.getDate()}`;
    out.push({ dateKey, label, dayName });
  }
  return out;
}
