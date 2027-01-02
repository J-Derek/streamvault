import { useState, useMemo, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MovieCard from "@/components/MovieCard";
import { DownloadDetailDialog } from "@/components/DownloadDetailDialog";
import { useDownloadStore, type DownloadTask } from "@/store/downloads";
import { getOfflineStreamUrl, scanAndSyncLibrary } from "@/lib/downloads/manager";
import { useSettingsStore } from "@/store/settings";
import { useToast } from "@/hooks/use-toast";
import { posterUrl, backdropUrl } from "@/lib/tmdb";
import { isAndroid, isDesktopTauri, isTauri, openExternalVideoAndroid } from "@/lib/platform";
import { Button } from "@/components/ui/button";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
    Download,
    HardDrive,
    Trash2,
    ChevronDown,
    ChevronRight,
    PlaySquare,
    Users,
    Activity,
    X,
    Tv,
    Film,
    Power,
    Loader2,
    LayoutGrid,
    List,
    Play,
    RefreshCw,
} from "lucide-react";

const openInExternalPlayer = async (
    id: number,
    downloadTask?: DownloadTask,
    toast?: any,
    season?: number,
    episode?: number
) => {
    if (!isTauri) return;
    const filePath =
        downloadTask?.filePath && downloadTask.filePath !== "p2p-engine"
            ? downloadTask.filePath
            : null;

    if (isAndroid) {
        const httpUrl = await getOfflineStreamUrl(id, season, episode);
        const launched = openExternalVideoAndroid({
            filePath,
            httpUrl,
            title: downloadTask?.media?.title || "Video",
        });
        if (!launched) {
            toast?.({
                title: "Cannot open external player",
                description: "Install a video player like VLC or Just Player and try again.",
                variant: "destructive",
            });
        }
        return;
    }

    if (!isDesktopTauri) return;
    try {
        const { invoke } = await import("@tauri-apps/api/core");
        const { preferredExternalPlayer, customPlayerPath } = useSettingsStore.getState();
        const pathArg =
            preferredExternalPlayer === "vlc"
                ? "vlc"
                : preferredExternalPlayer === "mpv"
                  ? "mpv"
                  : preferredExternalPlayer === "custom"
                    ? customPlayerPath || null
                    : null;

        await invoke("open_in_external_player", { id, filePath, playerPath: pathArg });
    } catch (e) {
        console.error("Failed to open external player:", e);
        toast?.({
            title: "Failed to open player",
            description: String(e),
            variant: "destructive",
        });
    }
};

function formatBytes(bytes?: number): string {
    if (!bytes || bytes <= 0) return "0 MB";
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
    return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
}

// ─── Active Queue Row (compact, scannable, thumb-friendly) ────────────────
const ActiveQueueRow = ({
    taskKey,
    onOpen,
    onCancel,
}: {
    taskKey: string;
    onOpen: () => void;
    onCancel: () => void;
}) => {
    const task = useDownloadStore((s) => s.tasks[taskKey]);
    const [imgError, setImgError] = useState(false);

    if (!task?.media) return null;

    const isQueued = task.status === "queued";
    const isError = task.status === "error";
    const isPaused = task.status === "paused";
    const pct = Math.max(0, Math.min(100, Math.round(task.progress ?? 0)));
    const isConnecting = !isQueued && !isError && !isPaused && pct === 0;

    const statusLine = isError
        ? task.error || "Download failed — tap to inspect"
        : isQueued
          ? "Waiting in queue"
          : isPaused
            ? "Paused"
            : isConnecting
              ? task.infoHash
                  ? "Connecting to peers…"
                  : "Starting…"
              : task.speed || "Downloading";

    const barColor = isError
        ? "bg-red-500"
        : isPaused
          ? "bg-[#64748B]"
          : isQueued
            ? "bg-[#262A36]"
            : "bg-[#F59E0B]";

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen();
                }
            }}
            className="flex items-center gap-3 p-3 rounded-xl bg-[#111318] border border-white/[0.08] hover:border-[#F59E0B]/40 transition-colors cursor-pointer"
        >
            {/* Thumbnail */}
            <div className="w-12 aspect-[2/3] rounded-lg overflow-hidden bg-[#191C24] shrink-0 ring-1 ring-white/10">
                {task.media.posterPath && !imgError ? (
                    <img
                        src={posterUrl(task.media.posterPath, "w92")}
                        alt={task.media.title}
                        decoding="async"
                        onError={() => setImgError(true)}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <div className="w-full h-full flex items-center justify-center">
                        <Film className="w-4 h-4 text-[#64748B]" />
                    </div>
                )}
            </div>

            {/* Info + Progress */}
            <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white truncate">
                        {task.media.title}
                    </h3>
                    {!isError && (
                        <span className="font-mono text-xs font-semibold text-[#FBBF24] shrink-0 tabular-nums">
                            {pct}%
                        </span>
                    )}
                </div>

                <div className="w-full h-1.5 bg-[#191C24] rounded-full overflow-hidden">
                    <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${isError ? 100 : pct}%` }}
                    />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                        className={`truncate font-medium ${
                            isError ? "text-red-400" : "text-[#94A3B8]"
                        }`}
                    >
                        {statusLine}
                    </span>
                    {!isError && task.peers !== undefined && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#64748B] shrink-0">
                            <Users className="w-3 h-3" />
                            {task.peers}
                        </span>
                    )}
                </div>
            </div>

            {/* Always-visible touch cancel button */}
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onCancel();
                }}
                aria-label={`Cancel ${task.media.title}`}
                title="Cancel download"
                className="w-10 h-10 rounded-full bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-white hover:border-[#F59E0B]/50 flex items-center justify-center shrink-0 transition-colors"
            >
                <X className="w-4 h-4" />
            </button>
        </div>
    );
};

// ─── Offline Movie Grid Card ──────────────────────────────────────────────
const OfflineGridCard = ({
    id,
    onDelete,
}: {
    id: number;
    onDelete: () => void;
}) => {
    const task = useDownloadStore((s) => s.offlineLibrary[id]);
    const navigate = useNavigate();
    const { toast } = useToast();

    if (!task?.media) return null;

    return (
        <div className="flex flex-col gap-2">
            <MovieCard
                media={task.media}
                onClick={() => navigate(`/watch/${task.media!.id}?offline=true`)}
                subtitle={`${formatBytes(task.size)}${task.media.year ? ` · ${task.media.year}` : ""}`}
            />

            <div className="flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => navigate(`/watch/${task.media!.id}?offline=true`)}
                    className="flex-1 min-h-[38px] rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] text-xs font-bold flex items-center justify-center gap-1 transition-colors"
                >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play
                </button>

                {isTauri && (
                    <button
                        type="button"
                        onClick={() => openInExternalPlayer(task.media!.id, task, toast)}
                        title="Open in external player"
                        aria-label="Open in external player"
                        className="w-9 h-[38px] rounded-lg bg-[#111318] border border-white/10 text-[#94A3B8] hover:text-white flex items-center justify-center transition-colors shrink-0"
                    >
                        <PlaySquare className="w-4 h-4" />
                    </button>
                )}

                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <button
                            type="button"
                            title="Delete download"
                            aria-label={`Delete ${task.media.title}`}
                            className="w-9 h-[38px] rounded-lg bg-[#111318] border border-white/10 text-[#94A3B8] hover:text-red-400 hover:border-red-500/40 flex items-center justify-center transition-colors shrink-0"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white">
                        <AlertDialogHeader>
                            <AlertDialogTitle>Delete from Library?</AlertDialogTitle>
                            <AlertDialogDescription className="text-[#94A3B8]">
                                Remove "{task.media.title}" and delete the downloaded file from your device?
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel className="bg-transparent border-[#262A36] text-white hover:bg-white/5">
                                Keep
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={onDelete}
                                className="bg-red-600 hover:bg-red-700 text-white"
                            >
                                Delete
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </div>
    );
};

// ─── Offline Movie List Row ───────────────────────────────────────────────
const OfflineListRow = ({
    task,
    onDelete,
}: {
    task: DownloadTask;
    onDelete: () => void;
}) => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [imgError, setImgError] = useState(false);

    if (!task?.media) return null;

    return (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-[#111318] border border-white/[0.08] hover:border-[#F59E0B]/40 transition-colors">
            <button
                type="button"
                onClick={() => navigate(`/watch/${task.media!.id}?offline=true`)}
                className="flex items-center gap-3 flex-1 min-w-0 text-left"
            >
                <div className="w-12 aspect-[2/3] rounded-lg overflow-hidden bg-[#191C24] shrink-0 ring-1 ring-white/10">
                    {task.media.posterPath && !imgError ? (
                        <img
                            src={posterUrl(task.media.posterPath, "w92")}
                            alt={task.media.title}
                            decoding="async"
                            onError={() => setImgError(true)}
                            className="w-full h-full object-cover"
                        />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center">
                            <Film className="w-4 h-4 text-[#64748B]" />
                        </div>
                    )}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{task.media.title}</p>
                    <p className="font-mono text-[11px] text-[#94A3B8] mt-0.5">
                        {formatBytes(task.size)}
                        {task.media.year ? ` · ${task.media.year}` : ""}
                    </p>
                </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
                <button
                    type="button"
                    onClick={() => navigate(`/watch/${task.media!.id}?offline=true`)}
                    aria-label={`Play ${task.media.title}`}
                    className="w-10 h-10 rounded-full bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] flex items-center justify-center transition-colors"
                >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                </button>

                {isTauri && (
                    <button
                        type="button"
                        onClick={() => openInExternalPlayer(task.media!.id, task, toast)}
                        title="Open in external player"
                        aria-label="Open in external player"
                        className="w-10 h-10 rounded-full bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-white flex items-center justify-center transition-colors"
                    >
                        <PlaySquare className="w-4 h-4" />
                    </button>
                )}

                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <button
                            type="button"
                            title="Delete download"
                            aria-label={`Delete ${task.media.title}`}
                            className="w-10 h-10 rounded-full bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-red-400 hover:border-red-500/40 flex items-center justify-center transition-colors"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white">
                        <AlertDialogHeader>
                            <AlertDialogTitle>Delete from Library?</AlertDialogTitle>
                            <AlertDialogDescription className="text-[#94A3B8]">
                                Remove "{task.media.title}" and delete the downloaded file from your device?
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel className="bg-transparent border-[#262A36] text-white hover:bg-white/5">
                                Keep
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={onDelete}
                                className="bg-red-600 hover:bg-red-700 text-white"
                            >
                                Delete
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </div>
    );
};

// ─── Series Grouping ──────────────────────────────────────────────────────
interface SeriesGroup {
    showId: number;
    title: string;
    episodes: { episodeKey: string; label: string; task: DownloadTask; sizeBytes: number }[];
    activeTasks: { taskKey: string; label: string; task: DownloadTask }[];
}

const seasonDetailsCache: Record<string, Record<number, { name: string; still_path: string | null }>> = {};

const useSeasonDetails = (showId: number, season: number) => {
    const [details, setDetails] = useState<Record<number, { name: string; still_path: string | null }>>({});

    useEffect(() => {
        const cacheKey = `${showId}:${season}`;
        if (seasonDetailsCache[cacheKey]) {
            setDetails(seasonDetailsCache[cacheKey]);
            return;
        }
        const token = import.meta.env.VITE_TMDB_READ_TOKEN;
        if (!token) return;
        fetch(`https://api.themoviedb.org/3/tv/${showId}/season/${season}`, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then((r) => r.json())
            .then((data) => {
                const map: Record<number, { name: string; still_path: string | null }> = {};
                for (const ep of data.episodes || []) {
                    map[ep.episode_number] = { name: ep.name, still_path: ep.still_path };
                }
                seasonDetailsCache[cacheKey] = map;
                setDetails(map);
            })
            .catch(() => {});
    }, [showId, season]);

    return details;
};

const SeasonSection = ({
    showId,
    season,
    episodes,
    activeTasks,
    removeEpisodeDownload,
    removeTask,
    onSelectTask,
    navigate,
}: {
    showId: number;
    season: number;
    episodes: SeriesGroup["episodes"];
    activeTasks: SeriesGroup["activeTasks"];
    removeEpisodeDownload: (key: string) => void;
    removeTask: (key: string) => void;
    onSelectTask: (taskKey: string) => void;
    navigate: any;
}) => {
    const details = useSeasonDetails(showId, season);
    const { toast } = useToast();

    const rows = useMemo(() => {
        const list: Array<{
            episodeKey?: string;
            taskKey?: string;
            episodeNum: number;
            task: DownloadTask;
            isCompleted: boolean;
        }> = [];

        for (const ep of episodes) {
            const m = ep.episodeKey.match(/s(\d+)e(\d+)/);
            list.push({
                episodeKey: ep.episodeKey,
                episodeNum: m ? parseInt(m[2]) : 1,
                task: ep.task,
                isCompleted: true,
            });
        }
        for (const at of activeTasks) {
            const m = at.taskKey.match(/:s(\d+)e(\d+)/i);
            list.push({
                taskKey: at.taskKey,
                episodeNum: m ? parseInt(m[2]) : 1,
                task: at.task,
                isCompleted: false,
            });
        }
        return list.sort((a, b) => a.episodeNum - b.episodeNum);
    }, [episodes, activeTasks]);

    if (rows.length === 0) return null;

    return (
        <div className="p-3 space-y-2.5">
            <div className="flex items-center justify-between px-1">
                <p className="font-mono text-[10px] font-semibold text-[#94A3B8] uppercase tracking-[0.14em]">
                    Season {season}
                </p>
                <p className="font-mono text-[10px] text-[#64748B]">
                    {episodes.length} saved
                    {activeTasks.length > 0 ? ` · ${activeTasks.length} in queue` : ""}
                </p>
            </div>
            {rows.map((ep) => {
                const meta = details[ep.episodeNum] || {
                    name: `Episode ${ep.episodeNum}`,
                    still_path: null,
                };
                const pct = Math.max(0, Math.min(100, Math.round(ep.task.progress ?? 0)));
                const isQueued = !ep.isCompleted && ep.task.status === "queued";
                const isError = !ep.isCompleted && ep.task.status === "error";
                const isConnecting = !ep.isCompleted && !isQueued && !isError && pct === 0;

                const statusLabel = ep.isCompleted
                    ? formatBytes(ep.task.size)
                    : isError
                      ? ep.task.error || "Failed — tap for details"
                      : isQueued
                        ? "Queued — waiting for previous episode"
                        : isConnecting
                          ? "Connecting to peers…"
                          : [
                                ep.task.speed,
                                ep.task.downloadedBytes && ep.task.size
                                    ? `${formatBytes(ep.task.downloadedBytes)} / ${formatBytes(ep.task.size)}`
                                    : null,
                                ep.task.peers !== undefined ? `${ep.task.peers} peers` : null,
                            ]
                                .filter(Boolean)
                                .join(" · ") || "Downloading";

                return (
                    <div
                        key={ep.episodeKey || ep.taskKey}
                        role={!ep.isCompleted ? "button" : undefined}
                        tabIndex={!ep.isCompleted ? 0 : undefined}
                        onClick={() => {
                            if (!ep.isCompleted && ep.taskKey) onSelectTask(ep.taskKey);
                        }}
                        onKeyDown={(e) => {
                            if (!ep.isCompleted && ep.taskKey && (e.key === "Enter" || e.key === " ")) {
                                e.preventDefault();
                                onSelectTask(ep.taskKey);
                            }
                        }}
                        className={`flex items-center gap-3 p-2.5 sm:p-3 rounded-xl border transition-colors ${
                            !ep.isCompleted
                                ? "bg-[#0B0D12] border-white/[0.08] hover:border-[#F59E0B]/40 cursor-pointer"
                                : "bg-[#08090C]/70 border-white/[0.06]"
                        }`}
                    >
                        <div className="w-20 aspect-video rounded-lg overflow-hidden bg-[#191C24] shrink-0 ring-1 ring-white/10">
                            {meta.still_path ? (
                                <img
                                    src={backdropUrl(meta.still_path, "w300")}
                                    alt={meta.name}
                                    loading="lazy"
                                    decoding="async"
                                    className={`w-full h-full object-cover ${!ep.isCompleted ? "opacity-75" : ""}`}
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                    <Tv className="w-4 h-4 text-[#64748B]" />
                                </div>
                            )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                                    <span className="font-mono text-[#F59E0B] mr-1.5">E{ep.episodeNum}</span>
                                    {meta.name}
                                </p>
                                {!ep.isCompleted && (
                                    <span
                                        className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 tabular-nums ${
                                            isError
                                                ? "bg-red-500/15 text-red-400"
                                                : isQueued
                                                  ? "bg-white/5 text-[#94A3B8]"
                                                  : "bg-[#F59E0B]/15 text-[#FBBF24]"
                                        }`}
                                    >
                                        {isError ? "Failed" : isQueued ? "Queued" : `${pct}%`}
                                    </span>
                                )}
                            </div>

                            {!ep.isCompleted && (
                                <div className="w-full h-1.5 bg-[#191C24] rounded-full overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                            isError
                                                ? "bg-red-500"
                                                : isQueued
                                                  ? "bg-[#334155]"
                                                  : "bg-[#F59E0B]"
                                        }`}
                                        style={{ width: `${isError ? 100 : pct}%` }}
                                    />
                                </div>
                            )}

                            <p
                                className={`font-mono text-[10px] truncate ${
                                    isError ? "text-red-400" : "text-[#94A3B8]"
                                }`}
                            >
                                {statusLabel}
                            </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                            {ep.isCompleted ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            navigate(
                                                `/watch/${showId}?type=tv&offline=true&s=${season}&e=${ep.episodeNum}`
                                            )
                                        }
                                        aria-label={`Play Episode ${ep.episodeNum}`}
                                        className="w-9 h-9 rounded-full bg-[#F59E0B] text-[#08090C] flex items-center justify-center"
                                    >
                                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                    </button>
                                    {isTauri && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                openInExternalPlayer(showId, ep.task, toast, season, ep.episodeNum)
                                            }
                                            title="Open in external player"
                                            aria-label={`Open Episode ${ep.episodeNum} in external player`}
                                            className="w-9 h-9 rounded-full bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-white flex items-center justify-center"
                                        >
                                            <PlaySquare className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <button
                                                type="button"
                                                aria-label={`Delete Episode ${ep.episodeNum}`}
                                                className="w-9 h-9 rounded-full bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-red-400 flex items-center justify-center"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white">
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Delete Episode {ep.episodeNum}?</AlertDialogTitle>
                                                <AlertDialogDescription className="text-[#94A3B8]">
                                                    Remove "{meta.name}" from your device?
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel className="bg-transparent border-[#262A36] text-white hover:bg-white/5">
                                                    Keep
                                                </AlertDialogCancel>
                                                <AlertDialogAction
                                                    onClick={() => removeEpisodeDownload(ep.episodeKey!)}
                                                    className="bg-red-600 hover:bg-red-700 text-white"
                                                >
                                                    Delete
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        removeTask(ep.taskKey!);
                                    }}
                                    aria-label={`Cancel Episode ${ep.episodeNum}`}
                                    className="w-10 h-10 rounded-full bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-white flex items-center justify-center"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

const SeriesCard = ({
    group,
    onSelectTask,
}: {
    group: SeriesGroup;
    onSelectTask: (taskKey: string) => void;
}) => {
    const [expanded, setExpanded] = useState(group.activeTasks.length > 0);
    const navigate = useNavigate();
    const { removeEpisodeDownload, removeTask } = useDownloadStore();

    useEffect(() => {
        if (group.activeTasks.length > 0) setExpanded(true);
    }, [group.activeTasks.length]);

    const completedCount = group.episodes.length;
    const totalCount = completedCount + group.activeTasks.length;
    const totalSize = group.episodes.reduce((acc, e) => acc + e.sizeBytes, 0);
    const downloadingTask = group.activeTasks.find((t) => t.task.status === "downloading");
    const queuedCount = group.activeTasks.filter((t) => t.task.status === "queued").length;
    const overallPct =
        totalCount > 0
            ? Math.round(
                  ((completedCount * 100 +
                      group.activeTasks.reduce((sum, t) => sum + (t.task.progress ?? 0), 0)) /
                      (totalCount * 100)) *
                      100
              )
            : 0;

    const posterPath = useMemo(
        () =>
            group.episodes.find((e) => e.task.media?.posterPath)?.task.media?.posterPath ||
            group.activeTasks.find((t) => t.task.media?.posterPath)?.task.media?.posterPath,
        [group.episodes, group.activeTasks]
    );

    const firstEpisode = useMemo(() => {
        if (!group.episodes.length) return null;
        return [...group.episodes].sort((a, b) => {
            const mA = a.episodeKey.match(/s(\d+)e(\d+)/);
            const mB = b.episodeKey.match(/s(\d+)e(\d+)/);
            const sDiff = (mA ? parseInt(mA[1]) : 1) - (mB ? parseInt(mB[1]) : 1);
            return sDiff !== 0 ? sDiff : (mA ? parseInt(mA[2]) : 1) - (mB ? parseInt(mB[2]) : 1);
        })[0];
    }, [group.episodes]);

    const seasonsList = useMemo(() => {
        const set = new Set<number>();
        for (const ep of group.episodes) {
            const m = ep.episodeKey.match(/s(\d+)/);
            if (m) set.add(parseInt(m[1]));
        }
        for (const at of group.activeTasks) {
            const m = at.taskKey.match(/:s(\d+)e(\d+)/i);
            if (m) set.add(parseInt(m[1]));
        }
        return Array.from(set).sort((a, b) => a - b);
    }, [group.episodes, group.activeTasks]);

    return (
        <div className="bg-[#111318] rounded-xl border border-white/[0.08] overflow-hidden">
            <div
                onClick={() => setExpanded((v) => !v)}
                className="flex items-center gap-3.5 p-3.5 cursor-pointer hover:bg-white/[0.02] transition-colors"
            >
                <div className="w-14 aspect-[2/3] rounded-lg overflow-hidden bg-[#191C24] shrink-0 ring-1 ring-white/10">
                    {posterPath ? (
                        <img
                            src={posterUrl(posterPath, "w185")}
                            alt={group.title}
                            decoding="async"
                            className="w-full h-full object-cover"
                        />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center">
                            <Tv className="w-5 h-5 text-[#64748B]" />
                        </div>
                    )}
                </div>

                <div className="flex-1 min-w-0">
                    <h3 className="text-white text-sm sm:text-base font-bold truncate">
                        {group.title}
                    </h3>
                    <p className="font-mono text-[11px] text-[#94A3B8] mt-0.5">
                        {seasonsList.length} {seasonsList.length === 1 ? "Season" : "Seasons"} ·{" "}
                        {completedCount}/{totalCount} ready
                        {totalSize > 0 ? ` · ${formatBytes(totalSize)}` : ""}
                    </p>
                    {group.activeTasks.length > 0 && (
                        <div className="mt-2 space-y-1">
                            <div className="w-full h-1.5 bg-[#191C24] rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-[#F59E0B] rounded-full transition-all duration-300"
                                    style={{ width: `${overallPct}%` }}
                                />
                            </div>
                            <p className="font-mono text-[10px] text-[#FBBF24] truncate">
                                {downloadingTask
                                    ? `${downloadingTask.label} · ${Math.round(downloadingTask.task.progress ?? 0)}%${downloadingTask.task.speed ? ` · ${downloadingTask.task.speed}` : ""}`
                                    : `${queuedCount} queued`}
                                {downloadingTask && queuedCount > 0 ? ` · +${queuedCount} queued` : ""}
                            </p>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    {firstEpisode && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                const m = firstEpisode.episodeKey.match(/s(\d+)e(\d+)/);
                                navigate(
                                    `/watch/${group.showId}?type=tv&offline=true&s=${m?.[1] ?? 1}&e=${m?.[2] ?? 1}`
                                );
                            }}
                            aria-label={`Play ${group.title}`}
                            className="h-9 px-3 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] text-xs font-bold flex items-center gap-1"
                        >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span className="hidden sm:inline">Play</span>
                        </button>
                    )}

                    {completedCount > 0 && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <button
                                    type="button"
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label={`Delete all episodes of ${group.title}`}
                                    className="w-9 h-9 rounded-lg bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-red-400 flex items-center justify-center"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </AlertDialogTrigger>
                            <AlertDialogContent
                                className="bg-[#111318] border-[#262A36] text-white"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Delete {group.title}?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-[#94A3B8]">
                                        Delete all {completedCount} downloaded episode(s) from your device?
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="bg-transparent border-[#262A36] text-white hover:bg-white/5">
                                        Keep
                                    </AlertDialogCancel>
                                    <AlertDialogAction
                                        onClick={async () => {
                                            for (const ep of group.episodes) {
                                                await removeEpisodeDownload(ep.episodeKey);
                                            }
                                        }}
                                        className="bg-red-600 hover:bg-red-700 text-white"
                                    >
                                        Delete All
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}

                    <span className="text-[#64748B] pl-1">
                        {expanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                    </span>
                </div>
            </div>

            {expanded && (
                <div className="border-t border-white/[0.06] divide-y divide-white/[0.06]">
                    {seasonsList.map((seasonNum) => (
                        <SeasonSection
                            key={seasonNum}
                            showId={group.showId}
                            season={seasonNum}
                            episodes={group.episodes.filter((ep) => {
                                const m = ep.episodeKey.match(/s(\d+)/);
                                return m ? parseInt(m[1]) === seasonNum : false;
                            })}
                            activeTasks={group.activeTasks.filter((at) => {
                                const m = at.taskKey.match(/:s(\d+)e(\d+)/i);
                                return (m ? parseInt(m[1]) : 1) === seasonNum;
                            })}
                            removeEpisodeDownload={removeEpisodeDownload}
                            removeTask={removeTask}
                            onSelectTask={onSelectTask}
                            navigate={navigate}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

// ─── Page ─────────────────────────────────────────────────────────────────
const DownloadsPage = () => {
    const { toast } = useToast();
    const {
        offlineLibrary,
        episodeLibrary,
        tasks,
        deleteOfflineItem,
        removeTask,
        clearTasks,
        p2pEngineReady,
        globalStats,
    } = useDownloadStore();

    const [selectedTaskKey, setSelectedTaskKey] = useState<string | null>(null);
    const [engineStarting, setEngineStarting] = useState(false);
    const [scanning, setScanning] = useState(false);
    const [view, setView] = useState<"grid" | "list">("grid");
    const [activeTab, setActiveTab] = useState<"all" | "movies" | "tv">("all");

    const handleScan = async () => {
        if (!isTauri) return;
        setScanning(true);
        try {
            await scanAndSyncLibrary();
            toast({ title: "Library scanned", description: "Your offline library is up to date." });
        } catch (err) {
            toast({ title: "Scan failed", description: String(err), variant: "destructive" });
        } finally {
            setScanning(false);
        }
    };

    useEffect(() => {
        if (!isTauri) return;
        scanAndSyncLibrary().catch((e) => console.error("On-mount library scan failed:", e));
    }, []);

    const handleStartEngine = async () => {
        if (!isTauri) return;
        setEngineStarting(true);
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            await invoke("spawn_p2p_engine");
            useDownloadStore.getState().setP2pReady(true);
            toast({ title: "Engine started", description: "Download engine is online." });
        } catch (e) {
            console.error("Failed to start engine:", e);
            toast({
                title: "Engine failed to start",
                description: String(e),
                variant: "destructive",
            });
        } finally {
            setEngineStarting(false);
        }
    };

    const handleStopEngine = async () => {
        if (!isTauri) return;
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            await invoke("kill_p2p_engine");
            useDownloadStore.getState().setP2pReady(false);
            useDownloadStore.getState().clearTasks();
            toast({ title: "Engine stopped", description: "Active downloads cleared." });
        } catch (e) {
            console.error("Failed to stop engine:", e);
            toast({
                title: "Failed to stop engine",
                description: String(e),
                variant: "destructive",
            });
        }
    };

    const offlineIds = useMemo(() => Object.keys(offlineLibrary).map(Number), [offlineLibrary]);
    const episodeKeys = useMemo(() => Object.keys(episodeLibrary), [episodeLibrary]);
    const taskKeys = useMemo(() => Object.keys(tasks), [tasks]);
    const activeEpTasks = useMemo(() => taskKeys.filter((k) => k.includes(":s")), [taskKeys]);
    const regularTasks = useMemo(() => taskKeys.filter((k) => !k.includes(":s")), [taskKeys]);

    const seriesGroups = useMemo(() => {
        const groups = new Map<number, SeriesGroup>();
        for (const epKey of episodeKeys) {
            const task = episodeLibrary[epKey];
            if (!task?.media) continue;
            const sid = task.media.id;
            const m = epKey.match(/^(\d+):s(\d+)e(\d+)/);
            const label = m ? `S${m[2]}:E${m[3]}` : epKey;
            const baseTitle = task.media.title.replace(/ - S\d+:E\d+$/, "");
            if (!groups.has(sid)) {
                groups.set(sid, { showId: sid, title: baseTitle, episodes: [], activeTasks: [] });
            }
            groups.get(sid)!.episodes.push({ episodeKey: epKey, label, task, sizeBytes: task.size ?? 0 });
        }
        for (const tKey of activeEpTasks) {
            const task = tasks[tKey];
            if (!task?.media) continue;
            const sid = task.media.id;
            const baseTitle = task.media.title.replace(/ - S\d+:E\d+$/, "");
            const epLabel = task.media.title.match(/S\d+:E\d+/)?.[0] ?? tKey;
            if (!groups.has(sid)) {
                groups.set(sid, { showId: sid, title: baseTitle, episodes: [], activeTasks: [] });
            }
            const group = groups.get(sid)!;
            if (!group.activeTasks.find((a) => a.taskKey === tKey)) {
                group.activeTasks.push({ taskKey: tKey, label: epLabel, task });
            }
        }
        return groups;
    }, [episodeKeys, episodeLibrary, activeEpTasks, tasks]);

    const totalSizeBytes =
        offlineIds.reduce((acc, id) => acc + (offlineLibrary[id]?.size ?? 0), 0) +
        episodeKeys.reduce((acc, key) => acc + (episodeLibrary[key]?.size ?? 0), 0);

    const totalLibraryItems = offlineIds.length + seriesGroups.size;
    const isEmpty = totalLibraryItems === 0 && regularTasks.length === 0;
    const uptimeMin = Math.floor((globalStats?.uptime_seconds ?? 0) / 60);

    return (
        <div className="min-h-screen bg-[#08090C] text-white flex flex-col">
            <Navbar />

            <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 md:px-8 pt-24 pb-28 md:pb-12 space-y-6">
                {/* ── Zone 1: Compact Header ── */}
                <header className="flex items-start justify-between gap-3">
                    <div>
                        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F8FAFC]">
                            Downloads
                        </h1>
                        <p className="font-mono text-xs text-[#94A3B8] mt-1">
                            {totalLibraryItems} saved
                            {totalSizeBytes > 0 ? ` · ${formatBytes(totalSizeBytes)}` : ""}
                            {regularTasks.length + activeEpTasks.length > 0
                                ? ` · ${regularTasks.length + activeEpTasks.length} active`
                                : ""}
                        </p>
                    </div>

                    {isTauri && (
                        <Button
                            type="button"
                            onClick={handleScan}
                            disabled={scanning}
                            variant="outline"
                            className="min-h-[40px] px-3.5 rounded-xl bg-[#111318] border-white/10 text-xs font-semibold text-[#CBD5E1] hover:text-white hover:border-[#F59E0B]/40 gap-1.5 shrink-0"
                        >
                            {scanning ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F59E0B]" />
                            ) : (
                                <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            <span>{scanning ? "Scanning…" : "Scan"}</span>
                        </Button>
                    )}
                </header>

                {/* ── Slim Engine Status Bar ── */}
                {isTauri ? (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#111318] border border-white/[0.08]">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <span
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                    p2pEngineReady ? "bg-[#34C759]" : "bg-[#F59E0B]"
                                }`}
                            />
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                                    {p2pEngineReady ? "Engine Online" : "Engine Offline"}
                                </p>
                                {p2pEngineReady && (
                                    <p className="font-mono text-[10px] text-[#94A3B8] flex items-center gap-2">
                                        <span>{globalStats?.live_peers ?? 0} peers</span>
                                        <span>·</span>
                                        <span className="inline-flex items-center gap-1">
                                            <Activity className="w-3 h-3 text-[#34C759]" />
                                            {uptimeMin}m
                                        </span>
                                    </p>
                                )}
                            </div>
                        </div>

                        {p2pEngineReady ? (
                            <Button
                                type="button"
                                onClick={handleStopEngine}
                                size="sm"
                                variant="outline"
                                className="min-h-[38px] px-3.5 rounded-lg border-[#F59E0B]/30 bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20 text-[#FBBF24] text-xs font-bold gap-1.5 shrink-0"
                            >
                                <Power className="w-3.5 h-3.5" />
                                Stop
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                onClick={handleStartEngine}
                                disabled={engineStarting}
                                size="sm"
                                className="min-h-[38px] px-3.5 rounded-lg bg-[#34C759]/15 hover:bg-[#34C759]/25 text-[#34C759] border border-[#34C759]/30 text-xs font-bold gap-1.5 shrink-0"
                            >
                                {engineStarting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <Power className="w-3.5 h-3.5" />
                                )}
                                {engineStarting ? "Starting…" : "Start"}
                            </Button>
                        )}
                    </div>
                ) : (
                    <div className="px-4 py-3 rounded-xl bg-[#111318] border border-white/[0.08] text-xs text-[#94A3B8]">
                        Web Preview — offline downloads run natively in the Desktop and Android apps.
                    </div>
                )}

                {/* ── Zone 2: Active Queue (Compact Progress Rows) ── */}
                {regularTasks.length > 0 && (
                    <section className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                                Active Queue · {regularTasks.length}
                            </h2>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <button
                                        type="button"
                                        className="text-xs font-semibold text-[#F59E0B] hover:text-[#FBBF24] min-h-[32px] px-2"
                                    >
                                        Clear All
                                    </button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Clear active queue?</AlertDialogTitle>
                                        <AlertDialogDescription className="text-[#94A3B8]">
                                            This cancels all {regularTasks.length} queued or active downloads.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="bg-transparent border-[#262A36] text-white hover:bg-white/5">
                                            Keep
                                        </AlertDialogCancel>
                                        <AlertDialogAction
                                            onClick={clearTasks}
                                            className="bg-red-600 hover:bg-red-700 text-white"
                                        >
                                            Clear Queue
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>

                        <div className="space-y-2.5">
                            {regularTasks.map((key) => (
                                <ActiveQueueRow
                                    key={key}
                                    taskKey={key}
                                    onOpen={() => setSelectedTaskKey(key)}
                                    onCancel={() => removeTask(key)}
                                />
                            ))}
                        </div>
                    </section>
                )}

                {/* ── Zone 3: Offline Library ── */}
                {totalLibraryItems > 0 && (
                    <section className="space-y-4">
                        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
                                {(
                                    [
                                        { id: "all", label: `All (${totalLibraryItems})` },
                                        { id: "movies", label: `Movies (${offlineIds.length})` },
                                        { id: "tv", label: `TV (${seriesGroups.size})` },
                                    ] as const
                                ).map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`px-3.5 min-h-[38px] rounded-full text-xs font-semibold whitespace-nowrap transition-colors border ${
                                            activeTab === tab.id
                                                ? "bg-[#F59E0B] border-[#F59E0B] text-[#08090C]"
                                                : "bg-[#111318] border-white/[0.08] text-[#94A3B8] hover:text-white"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            {activeTab !== "tv" && offlineIds.length > 0 && (
                                <div className="flex items-center gap-1 bg-[#111318] p-1 rounded-lg border border-white/[0.08] shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setView("grid")}
                                        aria-label="Grid view"
                                        title="Grid view"
                                        className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${
                                            view === "grid"
                                                ? "bg-[#F59E0B] text-[#08090C]"
                                                : "text-[#64748B] hover:text-white"
                                        }`}
                                    >
                                        <LayoutGrid className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setView("list")}
                                        aria-label="List view"
                                        title="List view"
                                        className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${
                                            view === "list"
                                                ? "bg-[#F59E0B] text-[#08090C]"
                                                : "text-[#64748B] hover:text-white"
                                        }`}
                                    >
                                        <List className="w-4 h-4" />
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Movies */}
                        {offlineIds.length > 0 && (activeTab === "all" || activeTab === "movies") && (
                            view === "grid" ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                    {offlineIds.map((id) => (
                                        <OfflineGridCard
                                            key={id}
                                            id={id}
                                            onDelete={() => deleteOfflineItem(id)}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {Object.values(offlineLibrary).map((task) =>
                                        task?.media ? (
                                            <OfflineListRow
                                                key={task.media.id}
                                                task={task}
                                                onDelete={() => deleteOfflineItem(task.media!.id)}
                                            />
                                        ) : null
                                    )}
                                </div>
                            )
                        )}

                        {/* TV Shows */}
                        {seriesGroups.size > 0 && (activeTab === "all" || activeTab === "tv") && (
                            <div className="space-y-3">
                                {Array.from(seriesGroups.values()).map((group) => (
                                    <SeriesCard
                                        key={group.showId}
                                        group={group}
                                        onSelectTask={(key) => setSelectedTaskKey(key)}
                                    />
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* ── Empty State ── */}
                {isEmpty && (
                    <section className="flex flex-col items-center justify-center py-20 px-4 text-center rounded-2xl bg-[#111318]/60 border border-white/[0.06]">
                        <div className="w-16 h-16 rounded-2xl bg-[#191C24] border border-white/10 flex items-center justify-center mb-5">
                            <HardDrive className="w-8 h-8 text-[#64748B]" />
                        </div>
                        <h2 className="font-display text-xl font-bold text-white mb-2">
                            No Downloads Yet
                        </h2>
                        <p className="text-sm text-[#94A3B8] max-w-xs mb-6 leading-relaxed">
                            Save movies or episodes from any title page to watch offline without internet.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                            <Button
                                asChild
                                className="bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold px-6 min-h-[44px] rounded-xl"
                            >
                                <Link to="/browse">Browse Titles</Link>
                            </Button>
                            {isTauri && (
                                <Button
                                    type="button"
                                    onClick={handleScan}
                                    disabled={scanning}
                                    variant="outline"
                                    className="border-[#262A36] bg-transparent hover:bg-white/5 text-white font-semibold px-5 min-h-[44px] rounded-xl"
                                >
                                    <Download className="w-4 h-4 mr-1.5" />
                                    Scan Device
                                </Button>
                            )}
                        </div>
                    </section>
                )}
            </main>

            <DownloadDetailDialog
                taskKey={selectedTaskKey}
                onClose={() => setSelectedTaskKey(null)}
            />
            <Footer />
        </div>
    );
};

export default DownloadsPage;
