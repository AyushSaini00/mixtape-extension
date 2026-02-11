/*
this is a small state machine that turns player state into clean listen session records.
*/

import type { ActiveListen, ListenEntry, TrackMeta } from "./types";

const POLL_MS = 1_000;
const DEDUPE_WINDOW_MS = 5_000;

let lastLoggedTrackKey: string | null = null;
let lastLoggedAt = 0;
let lastVideId: string | null = null;
let forceReeval = false;
let activeListen: ActiveListen | null = null;

function hasRuntime() {
  return Boolean(chrome?.runtime?.id);
}

function getMediaSessionTrack() {
  const metadata = navigator.mediaSession.metadata;
  if (!metadata) return null;

  const title = (metadata.title || "").trim();
  const artist = (metadata.artist || "").trim();
  const album = (metadata.album || "").trim();

  if (!title && !artist && !album) return null;
  return { title, artist, album: album || null };
}

function buildTrackKey(track: TrackMeta) {
  return `${track.title}::${track.artist}::${track.album || ""}`;
}

function buildDateKey(ts = Date.now()) {
  const now = new Date(ts);
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");

  return `${yyyy}-${mm}-${dd}`;
}

function buildListenId(ts: number) {
  return `${ts}-${Math.random().toString(36).slice(2, 10)}`;
}

// storage helpers
async function readDateList(dateKey: string): Promise<ListenEntry[]> {
  return new Promise((res) => {
    try {
      if (!hasRuntime()) return res([]);

      chrome.storage.local.get(dateKey, (data) => {
        const list = Array.isArray(data[dateKey]) ? data[dateKey] : [];
        res(list);
      });
    } catch (err) {
      console.log("Failed to read date list from chrome storage: ", err);
      res([]);
    }
  });
}

async function writeDateList(dateKey: string, list: ListenEntry[]) {
  return new Promise((res) => {
    try {
      if (!hasRuntime()) return res(false);

      chrome.storage.local.set(
        {
          [dateKey]: list,
        },
        () => res(true)
      );
    } catch (err) {
      console.log("Failed to write to date list: ", err);
      res(false);
    }
  });
}
// storage helpers ends

function shouldLogNow(trackKey: string, now: number) {
  if (trackKey === lastLoggedTrackKey && now - lastLoggedAt < DEDUPE_WINDOW_MS)
    return false;

  return true;
}

async function pauseActive(now: number) {
  if (!activeListen || !activeListen.isPlaying || !activeListen.segmentStartAt)
    return;

  const delta = Math.max(0, now - activeListen.segmentStartAt);
  activeListen.playMs += delta;
  activeListen.isPlaying = false;
  activeListen.segmentStartAt = null;

  await updateActiveEntry({
    playMs: activeListen.playMs,
    endedAt: now,
  });
}

async function resumeActive(now: number) {
  if (!activeListen || activeListen.isPlaying) return;

  activeListen.isPlaying = true;
  activeListen.segmentStartAt = now;

  await updateActiveEntry({
    playMs: activeListen.playMs,
    endedAt: null,
  });
}

async function closeActive(now: number) {
  if (!activeListen) return;

  if (activeListen.isPlaying && activeListen.segmentStartAt) {
    const delta = Math.max(0, now - activeListen.segmentStartAt);
    activeListen.playMs += delta;
  }

  await updateActiveEntry({
    playMs: activeListen.playMs,
    endedAt: now,
  });

  activeListen = null;
}

async function updateActiveEntry(partialListenEntry: Partial<ListenEntry>) {
  if (!activeListen) return;

  const list = await readDateList(activeListen.dateKey);
  const idx = list.findIndex(
    (item) => item.listenId === activeListen?.listenId
  );
  if (idx < 0) return;

  list[idx] = {
    ...list[idx],
    ...partialListenEntry,
  };

  await writeDateList(activeListen.dateKey, list);
}

async function createListen(
  track: TrackMeta,
  videoId: string | null,
  now: number
) {
  const dateKey = buildDateKey(now);
  const listenId = buildListenId(now);

  const entry: ListenEntry = {
    listenId,
    title: track.title,
    artist: track.artist,
    album: track.album,
    videoId: videoId || null,
    startedAt: now,
    endedAt: null,
    playMs: 0,
  };

  const list = await readDateList(dateKey);
  list.push(entry);
  await writeDateList(dateKey, list);

  activeListen = {
    listenId,
    dateKey,
    trackKey: buildTrackKey(track),
    isPlaying: true,
    segmentStartAt: now,
    playMs: 0,
  };
  lastLoggedTrackKey = activeListen.trackKey;
  lastLoggedAt = now;
  forceReeval = false;
}

async function poll() {
  if (!hasRuntime()) return;

  const now = Date.now();
  const playbackState = navigator.mediaSession.playbackState || "none";
  const currVideoId = new URL(location.href).searchParams.get("v") || null;

  if (currVideoId && currVideoId !== lastVideId) {
    lastVideId = currVideoId;
    forceReeval = true;
  }

  const track = getMediaSessionTrack();
  if (!track) {
    if (activeListen && activeListen.isPlaying && playbackState !== "playing") {
      await pauseActive(now);
    }

    return;
  }

  const trackKey = buildTrackKey(track);

  if (activeListen && activeListen.trackKey === trackKey) {
    if (playbackState === "playing") {
      if (!activeListen.isPlaying) await resumeActive(now);
    } else if (activeListen.isPlaying) {
      await pauseActive(now);
    }

    return;
  }

  if (activeListen && activeListen.trackKey !== trackKey) {
    await closeActive(now);
  }

  const canLog = shouldLogNow(trackKey, now) || forceReeval;
  if (!canLog || playbackState !== "playing") return;

  await createListen(track, currVideoId, now);
}

const pollTimer = setInterval(() => {
  poll();
}, POLL_MS);

// "pagehide" fires when the page is being hidden/navigated away
window.addEventListener(
  "pagehide",
  () => {
    clearInterval(pollTimer);
    closeActive(Date.now());
  },
  {
    once: true,
  }
);
