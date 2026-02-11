import { useEffect, useState } from "react";
import type { ListenEntry } from "./types";
import {
  formatTime,
  formatPlayTime,
  getRolling7Days,
  isDateKey,
  toDateKey,
} from "./utils";
import Header from "./components/Header";

type DataMap = Record<string, ListenEntry[]>;

const VERSION_NUMBER = "0.1.0";
const SECTION_SPACING = "py-5";
const BORDER = "border-b border-[var(--border)]";
const TITLE_CLASS =
  "m-0 mb-4 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]";
const EMPTY_TEXT = "text-[13px] text-[var(--text-muted)]";

function getTopTracksToday(
  entries: ListenEntry[],
  limit: number
): { title: string; artist: string; count: number }[] {
  const byTrack = new Map<
    string,
    { title: string; artist: string; count: number }
  >();
  for (const e of entries) {
    const key = `${e.title}::${e.artist}`;
    const existing = byTrack.get(key);
    if (existing) existing.count += 1;
    else byTrack.set(key, { title: e.title, artist: e.artist, count: 1 });
  }
  return [...byTrack.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

function App() {
  const [data, setData] = useState<DataMap>({});
  const [loading, setLoading] = useState(true);
  const [showAllSongs, setShowAllSongs] = useState(false);

  const todayKey = toDateKey(new Date());
  const todayRows = data[todayKey] ?? [];
  // Sort by startedAt descending (newest first)
  const sortedTodayRows = [...todayRows].sort(
    (a, b) => (b.startedAt || 0) - (a.startedAt || 0)
  );
  const todayPlayMs = todayRows.reduce((sum, e) => sum + (e.playMs || 0), 0);
  const rolling7 = getRolling7Days();
  const maxListens = Math.max(
    1,
    ...rolling7.map(({ dateKey }) => (data[dateKey] ?? []).length)
  );
  const topTracks = getTopTracksToday(todayRows, 5);

  useEffect(() => {
    let alive = true;

    const load = () => {
      chrome.storage.local.get(null, (storageData) => {
        if (!alive) return;
        const filtered = Object.fromEntries(
          Object.entries(storageData).filter(
            ([key, value]) => isDateKey(key) && Array.isArray(value)
          )
        ) as DataMap;
        setData(filtered);
        setLoading(false);
      });
    };

    load();

    const onChanged: Parameters<
      typeof chrome.storage.onChanged.addListener
    >[0] = (changes, areaName) => {
      if (areaName !== "local") return;
      const keys = Object.keys(changes).filter(isDateKey);
      if (keys.length === 0) return;

      // Incremental update: avoid re-reading all history on every write.
      setData((prev) => {
        let next: DataMap | null = null;
        for (const key of keys) {
          const change = changes[key];
          if (!change) continue;
          if (!next) next = { ...prev };

          const newValue = change.newValue;
          if (Array.isArray(newValue)) next[key] = newValue as ListenEntry[];
          else delete next[key];
        }
        return next ?? prev;
      });
      setLoading(false);
    };

    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  return (
    <div className="flex min-h-[640px] w-[380px] flex-col overflow-hidden bg-[var(--bg)]">
      <Header versionNumber={VERSION_NUMBER} />

      <main className="flex flex-1 flex-col px-5 pb-5 pt-4">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-12">
            <p className="text-[13px] text-[var(--text-muted)]">Loading...</p>
          </div>
        ) : (
          <>
            {/* Today's stats */}
            <section className={`${SECTION_SPACING} ${BORDER} text-center`}>
              <p className="m-0 text-[56px] font-extrabold leading-[0.95] tracking-tight text-[var(--text-primary)]">
                {todayRows.length}
              </p>
              <p className="m-0 mt-1 text-[13px] font-medium text-[var(--text-secondary)]">
                Today&apos;s Listens
              </p>
              {todayRows.length > 0 ? (
                <p className="m-0 mt-2 text-[15px] font-semibold text-[var(--accent)]">
                  {formatPlayTime(todayPlayMs)} played
                </p>
              ) : (
                <p className={`m-0 mt-2 ${EMPTY_TEXT}`}>
                  No listens yet today. Play something to start tracking.
                </p>
              )}
            </section>

            {/* Rolling 7 days */}
            <section className={`${SECTION_SPACING} ${BORDER}`}>
              <h2 className={TITLE_CLASS}>Last 7 Days</h2>
              {rolling7.some(
                ({ dateKey }) => (data[dateKey] ?? []).length > 0
              ) ? (
                <div
                  className="flex h-[180px] items-end justify-between gap-2"
                  aria-label="Rolling 7 days listen count"
                >
                  {rolling7.map(({ dateKey, label, dayName }) => {
                    const listens = (data[dateKey] ?? []).length;
                    const pct =
                      maxListens > 0 ? (listens / maxListens) * 100 : 0;
                    return (
                      <div
                        className="flex min-w-0 flex-1 flex-col items-center gap-2"
                        key={dateKey}
                      >
                        <div className="flex h-[132px] w-full items-end justify-center">
                          <div
                            className="w-full max-w-[36px] rounded-t-md bg-[var(--chart-bar)] transition-[height] duration-200"
                            style={{
                              height:
                                listens > 0 ? `${Math.max(pct, 6)}%` : "0",
                              minHeight: listens > 0 ? "10px" : "0",
                            }}
                            title={`${label}: ${listens} listens`}
                          />
                        </div>
                        <span
                          className="truncate text-center text-[11px] font-medium text-[var(--text-muted)]"
                          title={label}
                        >
                          {dayName}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-lg border border-[var(--border)] border-dashed bg-[var(--bg-elevated)] py-10 px-4 text-center">
                  <p className={`m-0 ${EMPTY_TEXT}`}>
                    No activity in the last 7 days.
                  </p>
                  <p className="m-0 mt-1 text-[12px] text-(--text-muted) opacity-80">
                    Your listen history will appear here.
                  </p>
                </div>
              )}
            </section>

            {/* Top 5 today */}
            <section className={SECTION_SPACING}>
              <div className="mb-4 flex items-center justify-between">
                <h2 className={TITLE_CLASS + " mb-0"}>Top Tracks Today</h2>
                {todayRows.length > 0 && (
                  <button
                    onClick={() => setShowAllSongs(!showAllSongs)}
                    className="rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--border)] hover:text-[var(--text-primary)] active:opacity-80"
                    aria-label={
                      showAllSongs ? "Hide all songs" : "Show all songs"
                    }
                  >
                    {showAllSongs
                      ? "Hide All"
                      : `View All (${todayRows.length})`}
                  </button>
                )}
              </div>
              {topTracks.length > 0 ? (
                <ol className="m-0 list-decimal space-y-3 pl-5">
                  {topTracks.map((t, i) => (
                    <li
                      className="border-b border-[var(--border)] pb-3 text-[13px] leading-snug text-[var(--text-secondary)] last:mb-0 last:border-0 last:pb-0"
                      key={`${t.title}-${t.artist}-${i}`}
                    >
                      <span className="font-medium text-[var(--text-primary)]">
                        {t.title}
                      </span>
                      {t.artist ? (
                        <>
                          {" — "}
                          <span className="text-[var(--text-muted)]">
                            {t.artist}
                          </span>
                        </>
                      ) : null}
                      <span className="ml-1 text-[11px] font-medium text-[var(--text-muted)]">
                        ({t.count} {t.count === 1 ? "listen" : "listens"})
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-lg border border-[var(--border)] border-dashed bg-[var(--bg-elevated)] py-10 px-4 text-center">
                  <p className={`m-0 ${EMPTY_TEXT}`}>
                    No tracks played today yet.
                  </p>
                  <p className="m-0 mt-1 text-[12px] text-[var(--text-muted)] opacity-80">
                    Play some music to see your top tracks.
                  </p>
                </div>
              )}
            </section>

            {/* All songs listened today */}
            {showAllSongs && todayRows.length > 0 && (
              <section className={`${SECTION_SPACING} ${BORDER}`}>
                <h2 className={TITLE_CLASS}>All Songs Today</h2>
                <ol className="m-0 list-decimal space-y-3 pl-5">
                  {sortedTodayRows.map((entry, i) => (
                    <li
                      className="border-b border-[var(--border)] pb-3 text-[13px] leading-snug text-[var(--text-secondary)] last:mb-0 last:border-0 last:pb-0"
                      key={entry.listenId || i}
                    >
                      <span className="font-medium text-[var(--text-primary)]">
                        {entry.title || "Unknown Title"}
                      </span>
                      {entry.artist ? (
                        <>
                          {" — "}
                          <span className="text-[var(--text-muted)]">
                            {entry.artist}
                          </span>
                        </>
                      ) : null}
                      {entry.startedAt && (
                        <span className="ml-1 text-[11px] font-medium text-[var(--text-muted)]">
                          ({formatTime(entry.startedAt)})
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
