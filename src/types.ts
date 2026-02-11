export type ListenEntry = {
  listenId: string;
  title: string;
  artist: string;
  album: string | null;
  videoId: string | null;
  startedAt: number;
  endedAt: number | null;
  playMs: number;
};

export type TrackMeta = {
  title: string;
  artist: string;
  album: string | null;
};

export type ActiveListen = {
  trackKey: string;
  isPlaying: boolean;
  listenId: string;
  dateKey: string;
  segmentStartAt: number | null;
  playMs: number;
};
