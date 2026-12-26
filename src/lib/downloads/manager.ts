import { useDownloadStore } from "@/store/downloads";
import { saveToDisk } from "@/lib/persistence";
import { isTauri } from "@/lib/platform";
import { normalizeMedia } from "@/lib/tmdb-types";

export { useDownloadStore };

let proxyPort = 8083;
let proxyToken = "";
let proxyConfigPromise: Promise<void> | null = null;
let isScanning = false;

export const getProxyPort = () => proxyPort;
export const getProxyToken = () => proxyToken;

export const ensureProxyConfig = async (): Promise<void> => {
    if (!isTauri) return;
    if (proxyToken) return;
    if (proxyConfigPromise) return proxyConfigPromise;

    proxyConfigPromise = (async () => {
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const config = await invoke<{ port: number; token: string }>("get_proxy_config");
            if (config && typeof config.port === "number" && config.token) {
                proxyPort = config.port;
                proxyToken = config.token;
            }
        } catch (e) {
            console.error("Failed to fetch local media server config:", e);
            proxyConfigPromise = null;
        }
    })();

    return proxyConfigPromise;
};

const encodeFilePath = (path: string): string => {
    try {
        return encodeURIComponent(btoa(unescape(encodeURIComponent(path))));
    } catch {
        return encodeURIComponent(path);
    }
};

export const buildLocalMediaUrl = (filePath: string): string => {
    return `http://127.0.0.1:${proxyPort}/media?path=${encodeFilePath(filePath)}&token=${encodeURIComponent(proxyToken)}`;
};

export const initDownloadManager = async (): Promise<void> => {
    if (!isTauri) return;

    await ensureProxyConfig();

    // Debounce initial library scan so it doesn't compete with first render.
    setTimeout(() => {
        scanAndSyncLibrary().catch((e) => console.error("Auto-scan failed:", e));
    }, 3000);
};

export const getOfflineStreamUrl = async (
    id: number,
    season?: number,
    episode?: number
): Promise<string | null> => {
    const store = useDownloadStore.getState();
    let filePath: string | undefined;

    if (season !== undefined && episode !== undefined) {
        const episodeKey = `${id}:s${season}e${episode}`;
        filePath = store.episodeLibrary[episodeKey]?.filePath;
    } else {
        filePath = store.offlineLibrary[id]?.filePath;
    }

    if (isTauri && filePath) {
        if (!proxyToken) {
            await ensureProxyConfig();
        }
        return buildLocalMediaUrl(filePath);
    }

    if (season === undefined || episode === undefined) {
        const item = store.offlineLibrary[id];
        if (item?.blobId) {
            return item.blobId;
        }
    }

    return null;
};

export interface ScannedFile {
    file_path: string;
    parsed_title: string;
    parsed_year: number | null;
    file_size: number;
    media_type: "movie" | "tv";
    season: number | null;
    episode: number | null;
}

export async function scanAndSyncLibrary(): Promise<void> {
    if (!isTauri || isScanning) return;
    isScanning = true;

    try {
        const { invoke } = await import("@tauri-apps/api/core");
        const scannedFiles: ScannedFile[] = await invoke("scan_local_library");

        const { hasTmdbToken } = await import("@/lib/tmdb");
        const hasToken = hasTmdbToken();
        if (hasToken) {
            const { searchMovies, searchTVShows } = await import("@/lib/tmdb");

            for (const file of scannedFiles) {
                try {
                    const store = useDownloadStore.getState();
                    if (file.media_type === "tv") {
                        const results = await searchTVShows(file.parsed_title);
                        if (!results?.results?.length) continue;

                        const match = results.results[0];
                        const showId = match.id;
                        const season = file.season ?? 1;
                        const episode = file.episode ?? 1;
                        const paddedSeason = String(season).padStart(2, "0");
                        const paddedEpisode = String(episode).padStart(2, "0");
                        const formattedTitle = `${match.name} - S${paddedSeason}:E${paddedEpisode}`;

                        await invoke("db_save_download", {
                            record: {
                                id: showId,
                                title: formattedTitle,
                                year: match.first_air_date
                                    ? parseInt(match.first_air_date.substring(0, 4), 10)
                                    : file.parsed_year,
                                file_path: file.file_path,
                                file_size: file.file_size,
                                info_hash: null,
                                status: "complete",
                                downloaded_at: new Date().toISOString(),
                            },
                        });

                        const episodeMedia = {
                            id: showId,
                            mediaType: "tv" as const,
                            title: `${match.name} - S${season}:E${episode}`,
                            posterPath: match.poster_path,
                            backdropPath: match.backdrop_path,
                            year: match.first_air_date
                                ? match.first_air_date.substring(0, 4)
                                : String(file.parsed_year || ""),
                            rating: match.vote_average ?? 0,
                            genres: [],
                            status: null,
                        };

                        const episodeKey = `${showId}:s${season}e${episode}`;
                        const taskKey = `${episodeKey}::scanned`;

                        if (!store.tasks[taskKey]) {
                            store.addTask(episodeMedia, undefined, taskKey);
                        }

                        await store.completeEpisodeDownload(
                            episodeKey,
                            taskKey,
                            file.file_path,
                            file.file_size
                        );
                    } else {
                        const results = await searchMovies(file.parsed_title);
                        if (!results?.results?.length) continue;

                        const match = results.results[0];

                        await invoke("db_save_download", {
                            record: {
                                id: match.id,
                                title: match.title,
                                year: match.release_date
                                    ? parseInt(match.release_date.substring(0, 4), 10)
                                    : file.parsed_year,
                                file_path: file.file_path,
                                file_size: file.file_size,
                                info_hash: null,
                                status: "complete",
                                downloaded_at: new Date().toISOString(),
                            },
                        });

                        const normalized = normalizeMedia(match, "movie");
                        await store.completeDownload(
                            String(match.id),
                            file.file_path,
                            file.file_size,
                            normalized
                        );
                    }
                } catch (err) {
                    console.error(`Failed to match "${file.parsed_title}":`, err);
                }
            }
        }

        // Remove orphaned records whose files no longer exist on disk.
        const currentPaths = new Set(
            scannedFiles.map((f) => f.file_path.replace(/\\/g, "/").toLowerCase())
        );
        const latestStore = useDownloadStore.getState();

        for (const [idStr, item] of Object.entries(latestStore.offlineLibrary)) {
            const normalizedPath = item.filePath
                ? item.filePath.replace(/\\/g, "/").toLowerCase()
                : "";
            const hasValidFile =
                item.filePath &&
                item.filePath !== "p2p-engine" &&
                currentPaths.has(normalizedPath);

            if (!hasValidFile) {
                try {
                    const id = Number(idStr);
                    await invoke("db_remove_download", { id });
                    await useDownloadStore.getState().deleteOfflineItem(id, false);
                } catch (e) {
                    console.error("Failed to remove orphaned item:", e);
                }
            }
        }

        const episodeLibrary = useDownloadStore.getState().episodeLibrary;
        let episodeLibraryChanged = false;
        const newEpisodeLibrary = { ...episodeLibrary };

        for (const [episodeKey, item] of Object.entries(episodeLibrary)) {
            const normalizedPath = item.filePath
                ? item.filePath.replace(/\\/g, "/").toLowerCase()
                : "";
            const hasValidFile =
                item.filePath &&
                item.filePath !== "p2p-engine" &&
                currentPaths.has(normalizedPath);

            if (!hasValidFile) {
                delete newEpisodeLibrary[episodeKey];
                episodeLibraryChanged = true;
            }
        }

        if (episodeLibraryChanged) {
            useDownloadStore.setState({ episodeLibrary: newEpisodeLibrary });
            const fresh = useDownloadStore.getState();
            saveToDisk("downloads", {
                tasks: fresh.tasks,
                offlineLibrary: fresh.offlineLibrary,
                episodeLibrary: newEpisodeLibrary,
            });
        }
    } finally {
        isScanning = false;
    }
}
