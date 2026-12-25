export interface ArchiveFilm {
    identifier: string;
    title: string;
    year?: string;
    description?: string;
    creator?: string;
    downloads?: number;
    thumbnailUrl: string;
    detailsUrl: string;
}

export interface ArchiveFileEntry {
    name: string;
    format?: string;
    size?: string;
    length?: string;
    source?: string;
}

export interface ArchiveSubtitleTrack {
    label: string;
    src: string;
}

export interface ArchiveStreamResult {
    identifier: string;
    title: string;
    streamUrl: string;
    fileName: string;
    format: string;
    sizeBytes: number;
    subtitles: ArchiveSubtitleTrack[];
    detailsUrl: string;
}

const ARCHIVE_BASE = 'https://archive.org';
const searchCache = new Map<string, ArchiveFilm[]>();
const streamCache = new Map<string, ArchiveStreamResult | null>();
const matchCache = new Map<string, ArchiveFilm | null>();

function normalizeTextField(value: unknown): string | undefined {
    if (typeof value === 'string') return value.trim() || undefined;
    if (Array.isArray(value)) {
        const first = value.find((v) => typeof v === 'string' && v.trim());
        return typeof first === 'string' ? first.trim() : undefined;
    }
    return undefined;
}

function encodeArchivePath(name: string): string {
    return name
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
}

/**
 * Picks the best browser-playable video file from an Internet Archive item's file list.
 * Prefers full MP4 over WebM over `_512kb.mp4`, skipping thumbnails and samples.
 */
export function selectBestArchiveVideoFile(files: ArchiveFileEntry[]): ArchiveFileEntry | null {
    const candidates = files.filter((file) => {
        if (!file?.name) return false;
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.mp4') && !lower.endsWith('.webm')) return false;
        if (lower.includes('thumb') || lower.includes('sample') || lower.includes('preview') || lower.includes('trailer')) {
            return false;
        }
        return true;
    });

    if (candidates.length === 0) return null;

    const score = (entry: ArchiveFileEntry): [number, number] => {
        const lower = entry.name.toLowerCase();
        const is512 = lower.includes('_512kb.mp4');
        const isMp4 = lower.endsWith('.mp4');
        const tier = isMp4 && !is512 ? 3 : lower.endsWith('.webm') ? 2 : 1;
        const numericSize = Number(entry.size ?? 0);
        return [tier, Number.isFinite(numericSize) ? numericSize : 0];
    };

    return [...candidates].sort((a, b) => {
        const [tierA, sizeA] = score(a);
        const [tierB, sizeB] = score(b);
        if (tierA !== tierB) return tierB - tierA;
        return sizeB - sizeA;
    })[0];
}

export function normalizeTitleForMatch(title: string): string {
    return title
        .toLowerCase()
        .replace(/\(.*?\)|\[.*?\]/g, ' ')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\b(the|a|an)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function isStrongTitleMatch(
    targetTitle: string,
    candidateTitle: string,
    targetYear?: string | number,
    candidateYear?: string | number
): boolean {
    const targetNorm = normalizeTitleForMatch(targetTitle);
    const candidateNorm = normalizeTitleForMatch(candidateTitle);
    if (!targetNorm || !candidateNorm) return false;

    const exactMatch = candidateNorm === targetNorm;
    const prefixWithParens =
        candidateTitle.toLowerCase().trim().startsWith(targetTitle.toLowerCase().trim()) &&
        /^\s*(\(|\[|\-|:|\d{4})/.test(
            candidateTitle.trim().slice(targetTitle.trim().length)
        );

    if (!exactMatch && !prefixWithParens) {
        return false;
    }

    const tYear = targetYear ? Number(String(targetYear).slice(0, 4)) : NaN;
    const cYear = candidateYear ? Number(String(candidateYear).slice(0, 4)) : NaN;
    if (Number.isFinite(tYear) && Number.isFinite(cYear)) {
        return Math.abs(tYear - cYear) <= 1;
    }

    return true;
}

function mapDocToFilm(doc: Record<string, unknown>): ArchiveFilm | null {
    const identifier = normalizeTextField(doc.identifier);
    if (!identifier) return null;
    const title = normalizeTextField(doc.title) ?? identifier;
    const yearRaw = normalizeTextField(doc.year) ?? normalizeTextField(doc.publicdate);
    const year = yearRaw ? yearRaw.match(/\d{4}/)?.[0] : undefined;
    return {
        identifier,
        title,
        year,
        description: normalizeTextField(doc.description),
        creator: normalizeTextField(doc.creator),
        downloads: typeof doc.downloads === 'number' ? doc.downloads : Number(doc.downloads) || undefined,
        thumbnailUrl: `${ARCHIVE_BASE}/services/img/${encodeURIComponent(identifier)}`,
        detailsUrl: `${ARCHIVE_BASE}/details/${encodeURIComponent(identifier)}`,
    };
}

async function fetchArchiveSearch(queryExpr: string, sort: string, limit: number): Promise<ArchiveFilm[]> {
    const cacheKey = `${queryExpr}|${sort}|${limit}`;
    if (searchCache.has(cacheKey)) {
        return searchCache.get(cacheKey)!;
    }

    const url = new URL(`${ARCHIVE_BASE}/advancedsearch.php`);
    url.searchParams.set('q', queryExpr);
    ['identifier', 'title', 'year', 'publicdate', 'description', 'creator', 'downloads'].forEach((f) =>
        url.searchParams.append('fl[]', f)
    );
    url.searchParams.append('sort[]', sort);
    url.searchParams.set('rows', String(limit));
    url.searchParams.set('output', 'json');

    const res = await fetch(url.toString());
    if (!res.ok) {
        throw new Error(`Internet Archive search failed: ${res.status}`);
    }
    const data = await res.json();
    const docs: Record<string, unknown>[] = Array.isArray(data?.response?.docs) ? data.response.docs : [];
    const films = docs.map(mapDocToFilm).filter((f): f is ArchiveFilm => f !== null);
    searchCache.set(cacheKey, films);
    return films;
}

export function getFeaturedPublicDomainFilms(limit = 24): Promise<ArchiveFilm[]> {
    const query = 'mediatype:movies AND collection:(feature_films OR prelinger) AND format:MPEG4';
    return fetchArchiveSearch(query, 'downloads desc', limit);
}

export function searchPublicDomainFilms(query: string, limit = 24): Promise<ArchiveFilm[]> {
    const clean = query.replace(/[()"\\:]/g, ' ').trim();
    if (!clean) {
        return getFeaturedPublicDomainFilms(limit);
    }
    const expr = `mediatype:movies AND (collection:feature_films OR collection:publicdomain OR subject:"public domain") AND format:MPEG4 AND title:(${clean})`;
    return fetchArchiveSearch(expr, 'downloads desc', limit);
}

export async function resolveArchiveStream(identifier: string): Promise<ArchiveStreamResult | null> {
    const cleanId = identifier.trim();
    if (!cleanId) return null;
    if (streamCache.has(cleanId)) {
        return streamCache.get(cleanId)!;
    }

    const res = await fetch(`${ARCHIVE_BASE}/metadata/${encodeURIComponent(cleanId)}`);
    if (!res.ok) {
        throw new Error(`Internet Archive metadata failed: ${res.status}`);
    }
    const data = await res.json();
    const files: ArchiveFileEntry[] = Array.isArray(data?.files) ? data.files : [];
    const best = selectBestArchiveVideoFile(files);
    if (!best) {
        streamCache.set(cleanId, null);
        return null;
    }

    const subtitles: ArchiveSubtitleTrack[] = files
        .filter((f) => f?.name && f.name.toLowerCase().endsWith('.vtt'))
        .slice(0, 8)
        .map((f) => ({
            label: f.name.split('/').pop() ?? f.name,
            src: `${ARCHIVE_BASE}/download/${encodeURIComponent(cleanId)}/${encodeArchivePath(f.name)}`,
        }));

    const result: ArchiveStreamResult = {
        identifier: cleanId,
        title: normalizeTextField(data?.metadata?.title) ?? cleanId,
        streamUrl: `${ARCHIVE_BASE}/download/${encodeURIComponent(cleanId)}/${encodeArchivePath(best.name)}`,
        fileName: best.name,
        format: best.format ?? (best.name.toLowerCase().endsWith('.webm') ? 'WebM' : 'MP4'),
        sizeBytes: Number(best.size ?? 0) || 0,
        subtitles,
        detailsUrl: `${ARCHIVE_BASE}/details/${encodeURIComponent(cleanId)}`,
    };
    streamCache.set(cleanId, result);
    return result;
}

export async function findPublicDomainMatch(
    title: string,
    year?: string | number
): Promise<ArchiveFilm | null> {
    const key = `${normalizeTitleForMatch(title)}|${year ?? ''}`;
    if (!normalizeTitleForMatch(title)) return null;
    if (matchCache.has(key)) {
        return matchCache.get(key)!;
    }

    const candidates = await searchPublicDomainFilms(title, 8);
    const match =
        candidates.find((film) => isStrongTitleMatch(title, film.title, year, film.year)) ?? null;
    matchCache.set(key, match);
    return match;
}
