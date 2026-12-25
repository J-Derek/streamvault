import type { WatchStatus, WatchlistItem } from '@/store/watchlist';

export interface PickdEntry {
    tmdbId: number;
    mediaType: 'movie' | 'tv';
    title?: string;
    year?: string;
    posterPath?: string | null;
    rating?: number;
    genres?: string[];
    status: WatchStatus;
}

export interface PickdParseResult {
    entries: PickdEntry[];
    skippedCount: number;
}

const VALID_STATUSES: Record<string, WatchStatus> = {
    want: 'want',
    watchlist: 'want',
    planned: 'want',
    to_watch: 'want',
    'want to watch': 'want',
    watching: 'watching',
    in_progress: 'watching',
    done: 'done',
    watched: 'done',
    completed: 'done',
    paused: 'paused',
    on_hold: 'paused',
};

function normalizeStatus(raw: unknown): WatchStatus {
    if (typeof raw !== 'string') return 'want';
    return VALID_STATUSES[raw.trim().toLowerCase()] ?? 'want';
}

function normalizeMediaType(raw: unknown): 'movie' | 'tv' {
    if (typeof raw !== 'string') return 'movie';
    const lower = raw.trim().toLowerCase();
    if (lower === 'tv' || lower === 'show' || lower === 'series' || lower === 'tv_show') {
        return 'tv';
    }
    return 'movie';
}

function extractRawArray(parsed: unknown): unknown[] {
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        for (const key of ['watchlist', 'items', 'movies', 'titles']) {
            if (Array.isArray(obj[key])) {
                return obj[key] as unknown[];
            }
        }
    }
    throw new Error('Expected a JSON array or an object containing watchlist, items, movies, or titles.');
}

function parseEntry(raw: unknown): PickdEntry | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;

    const idCandidate = obj.tmdbId ?? obj.tmdb_id ?? obj.id;
    const tmdbId = typeof idCandidate === 'number' ? idCandidate : Number(idCandidate);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
        return null;
    }

    const mediaType = normalizeMediaType(obj.mediaType ?? obj.media_type ?? obj.type);
    const titleRaw = obj.title ?? obj.name;
    const title = typeof titleRaw === 'string' && titleRaw.trim() ? titleRaw.trim() : undefined;

    const yearRaw = obj.year ?? obj.releaseYear ?? obj.release_year ?? obj.release_date;
    const yearStr = yearRaw !== undefined && yearRaw !== null ? String(yearRaw).match(/\d{4}/)?.[0] : undefined;

    const posterRaw = obj.posterPath ?? obj.poster_path;
    const posterPath = typeof posterRaw === 'string' && posterRaw.trim() ? posterRaw.trim() : null;

    const ratingRaw = obj.rating ?? obj.vote_average ?? obj.voteAverage;
    const ratingNum = ratingRaw !== undefined && ratingRaw !== null ? Number(ratingRaw) : undefined;
    const rating = ratingNum !== undefined && Number.isFinite(ratingNum) ? ratingNum : undefined;

    const genres = Array.isArray(obj.genres)
        ? obj.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
        : undefined;

    const status = normalizeStatus(obj.status ?? obj.watch_status ?? obj.watchStatus);

    return {
        tmdbId,
        mediaType,
        title,
        year: yearStr,
        posterPath,
        rating,
        genres,
        status,
    };
}

export function parsePickdWatchlist(rawJson: string): PickdParseResult {
    let parsed: unknown;
    try {
        parsed = JSON.parse(rawJson);
    } catch {
        throw new Error('Invalid JSON format. Please check the file or pasted text.');
    }

    const rawItems = extractRawArray(parsed);
    const seen = new Set<string>();
    const entries: PickdEntry[] = [];
    let skippedCount = 0;

    for (const raw of rawItems) {
        const entry = parseEntry(raw);
        if (!entry) {
            skippedCount += 1;
            continue;
        }
        const key = `${entry.mediaType}:${entry.tmdbId}`;
        if (seen.has(key)) {
            skippedCount += 1;
            continue;
        }
        seen.add(key);
        entries.push(entry);
    }

    return { entries, skippedCount };
}

export function exportWatchlistToPickdJson(items: WatchlistItem[]): string {
    const payload = {
        source: 'streamvault',
        exportedAt: new Date().toISOString(),
        watchlist: items.map((item) => ({
            tmdbId: item.id,
            mediaType: item.mediaType,
            title: item.title,
            year: item.year,
            posterPath: item.posterPath,
            rating: item.rating,
            genres: item.genres,
            status: item.status,
            addedAt: item.addedAt,
        })),
    };
    return JSON.stringify(payload, null, 2);
}
