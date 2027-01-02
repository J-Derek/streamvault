export interface RecentWatchItem {
  key: string;
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string | null;
  season?: number;
  episode?: number;
  lastWatched: number;
  source?: string;
}

const STORAGE_KEY = "sv_recent_watch";
const MAX_ITEMS = 15;

export function getRecentWatches(): RecentWatchItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentWatch(item: Omit<RecentWatchItem, "key" | "lastWatched">) {
  try {
    const key = item.mediaType === "tv" ? `tv:${item.id}` : `movie:${item.id}`;
    const entry: RecentWatchItem = {
      ...item,
      key,
      lastWatched: Date.now(),
    };
    const existing = getRecentWatches().filter((x) => x.key !== key);
    const updated = [entry, ...existing].slice(0, MAX_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("sv-recent-watch-updated"));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeRecentWatch(key: string) {
  try {
    const updated = getRecentWatches().filter((x) => x.key !== key);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("sv-recent-watch-updated"));
  } catch {
    // Ignore storage errors
  }
}
