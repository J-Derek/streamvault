import { useState, useMemo, useEffect, useRef } from "react";
import Navbar from "@/components/Navbar";
import { useDownloadStore, type DownloadTask } from "@/store/downloads";
import { scanAndSyncLibrary } from "@/lib/downloads/manager";
import { registerLocalFile } from "@/lib/downloads/local-session";
import MovieCard from "@/components/MovieCard";
import {
    HardDrive, Trash2, ChevronLeft, ChevronDown, ChevronRight,
    PlaySquare, Tv, Film, Loader2, LayoutGrid, List, Play, RefreshCw, FolderPlus, Upload
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { isDesktopTauri, isTauri, openExternalPlayer } from "@/lib/platform";
import { getTVSeasonDetails, hasTmdbToken } from "@/lib/tmdb";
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

const launchExternal = async (id: number, task: DownloadTask | undefined, toast: ReturnType<typeof useToast>["toast"]) => {
    try {
        await openExternalPlayer(id, task?.filePath ?? null);
    } catch (e) {
        console.error("Failed to open external player:", e);
        toast({
            title: "Failed to open player",
            description: String(e),
            variant: "destructive",
        });
    }
};

// ─── Offline Library Card ─────────────────────────────────────────────────
const OfflineCard = ({
    id,
    onDelete,
}: {
    id: number;
    onDelete: () => void;
}) => {
    const task = useDownloadStore((s) => s.offlineLibrary[id]);
    const navigate = useNavigate();
    const { toast } = useToast();
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    if (!task?.media) return null;

    const sizeMB = ((task.size ?? 0) / (1024 * 1024)).toFixed(0);

    return (
        <div className="group relative animate-in fade-in zoom-in-95 duration-300">
            <MovieCard
                media={task.media}
                onClick={() => navigate(`/watch/${task.media.id}?offline=true`)}
                subtitle={`${sizeMB} MB${task.media.year ? ` • ${task.media.year}` : ""}`}
            />

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogTrigger asChild>
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsDeleteDialogOpen(true);
                        }}
                        className="absolute top-2 right-2 p-1.5 bg-black/60 backdrop-blur-md rounded-lg text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#E50914] z-10"
                        aria-label="Delete from library"
                    >
                        <Trash2 className="w-3 h-3" />
                    </button>
                </AlertDialogTrigger>
                <AlertDialogContent className="bg-[#1C1C1E] border-[#3A3A3C] text-white">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete from Library?</AlertDialogTitle>
                        <AlertDialogDescription className="text-[#AEAEB2]">
                            Are you sure you want to permanently delete "{task.media.title}"? This removes the local file from your device and cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel
                            className="bg-transparent border-[#3A3A3C] text-white hover:bg-white/5 hover:text-white"
                            onClick={(e) => e.stopPropagation()}
                        >
                            Keep
                        </AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-[#E50914] hover:bg-[#B00610] text-white"
                            onClick={(e) => {
                                e.stopPropagation();
                                onDelete();
                                setIsDeleteDialogOpen(false);
                            }}
                        >
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <div className="mt-2 flex items-center justify-between px-1">
                <span className="text-[10px] font-bold text-[#34C759] uppercase flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34C759]" />
                    Ready
                </span>
                {isDesktopTauri && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            launchExternal(task.media.id, task, toast);
                        }}
                        className="text-[10px] font-bold text-[#AEAEB2] hover:text-[#E50914] uppercase flex items-center gap-1 transition-colors"
                        title="Open in external player"
                    >
                        <PlaySquare className="w-3 h-3" />
                        External
                    </button>
                )}
            </div>
        </div>
    );
};

// ─── Series Card (grouped view) ──────────────────────────────────────────
interface SeriesGroup {
    showId: number;
    title: string;
    episodes: { episodeKey: string; label: string; task: DownloadTask; sizeMB: string }[];
}

const useSeasonDetails = (showId: number, season: number) => {
    const [details, setDetails] = useState<
        Record<number, { name: string; still_path: string | null; overview: string }>
    >({});

    useEffect(() => {
        if (!hasTmdbToken()) return;
        let cancelled = false;
        getTVSeasonDetails(showId, season)
            .then((data) => {
                if (cancelled) return;
                const map: Record<number, { name: string; still_path: string | null; overview: string }> = {};
                for (const ep of data?.episodes || []) {
                    map[ep.episode_number] = {
                        name: ep.name,
                        still_path: ep.still_path,
                        overview: ep.overview,
                    };
                }
                setDetails(map);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [showId, season]);

    return details;
};

const SeasonSection = ({
    showId,
    season,
    episodes,
    removeEpisodeDownload,
    navigate,
}: {
    showId: number;
    season: number;
    episodes: SeriesGroup["episodes"];
    removeEpisodeDownload: (key: string) => void;
    navigate: ReturnType<typeof useNavigate>;
}) => {
    const details = useSeasonDetails(showId, season);

    const seasonEpisodes = useMemo(() => {
        return episodes
            .map((ep) => {
                const match = ep.episodeKey.match(/s(\d+)e(\d+)/);
                const epNum = match ? parseInt(match[2], 10) : 1;
                return {
                    episodeKey: ep.episodeKey,
                    episodeNum: epNum,
                    task: ep.task,
                    sizeText: `${ep.sizeMB} MB`,
                };
            })
            .sort((a, b) => a.episodeNum - b.episodeNum);
    }, [episodes]);

    if (seasonEpisodes.length === 0) return null;

    return (
        <div className="px-4 py-3">
            <p className="text-[10px] font-bold text-[#636366] uppercase tracking-wider mb-3">
                Season {season}
            </p>
            <div className="flex flex-col gap-3">
                {seasonEpisodes.map((ep) => {
                    const epDetails = details[ep.episodeNum] || {
                        name: `Episode ${ep.episodeNum}`,
                        still_path: null,
                        overview: "No description available.",
                    };

                    const stillUrl = epDetails.still_path
                        ? `https://image.tmdb.org/t/p/w300${epDetails.still_path}`
                        : null;

                    return (
                        <div
                            key={ep.episodeKey}
                            className="flex gap-4 p-3 rounded-lg bg-black/20 border border-[#3A3A3C]/40 hover:bg-white/[0.02] transition-colors relative"
                        >
                            {stillUrl ? (
                                <img
                                    src={stillUrl}
                                    alt={epDetails.name}
                                    className="w-24 h-[54px] aspect-video object-cover rounded-md shrink-0 bg-black/40"
                                />
                            ) : (
                                <div className="w-24 h-[54px] aspect-video rounded-md bg-[#1C1C1E] border border-[#3A3A3C] flex items-center justify-center shrink-0">
                                    <Tv className="w-4 h-4 text-[#636366]" />
                                </div>
                            )}

                            <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                                <div className="flex justify-between items-baseline gap-4">
                                    <h4 className="text-white text-sm font-semibold truncate">
                                        E{ep.episodeNum} · {epDetails.name}
                                    </h4>
                                    <span className="text-[#636366] text-[10px] font-bold shrink-0">
                                        {ep.sizeText}
                                    </span>
                                </div>

                                <div className="flex justify-between items-center gap-4 mt-1">
                                    <p className="text-[#AEAEB2] text-xs line-clamp-2 flex-1 leading-tight">
                                        {epDetails.overview || "No description available."}
                                    </p>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <button
                                            onClick={() => navigate(`/watch/${showId}?type=tv&offline=true&s=${season}&e=${ep.episodeNum}`)}
                                            className="text-[#E50914] hover:text-white transition-colors p-1"
                                            aria-label="Play episode"
                                        >
                                            <Play className="w-3.5 h-3.5 fill-current" />
                                        </button>
                                        <button
                                            onClick={() => removeEpisodeDownload(ep.episodeKey)}
                                            className="text-[#636366] hover:text-[#E50914] transition-colors p-1"
                                            aria-label="Delete episode"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

const SeriesCard = ({ group }: { group: SeriesGroup }) => {
    const [expanded, setExpanded] = useState(false);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const navigate = useNavigate();
    const { removeEpisodeDownload } = useDownloadStore();

    const completedCount = group.episodes.length;
    const totalSize = group.episodes.reduce((acc, e) => acc + (e.task.size ?? 0), 0);
    const sizeText =
        totalSize >= 1024 ** 3
            ? `${(totalSize / 1024 ** 3).toFixed(1)} GB`
            : `${(totalSize / 1024 ** 2).toFixed(0)} MB`;

    const posterPath = useMemo(() => {
        return group.episodes.find((e) => e.task.media?.posterPath)?.task.media?.posterPath;
    }, [group.episodes]);

    const firstEpisode = useMemo(() => {
        if (group.episodes.length === 0) return null;
        return [...group.episodes].sort((a, b) => {
            const mA = a.episodeKey.match(/s(\d+)e(\d+)/);
            const mB = b.episodeKey.match(/s(\d+)e(\d+)/);
            const sA = mA ? parseInt(mA[1], 10) : 1;
            const eA = mA ? parseInt(mA[2], 10) : 1;
            const sB = mB ? parseInt(mB[1], 10) : 1;
            const eB = mB ? parseInt(mB[2], 10) : 1;
            return sA !== sB ? sA - sB : eA - eB;
        })[0];
    }, [group.episodes]);

    const seasonsList = useMemo(() => {
        const set = new Set<number>();
        for (const ep of group.episodes) {
            const match = ep.episodeKey.match(/s(\d+)/);
            if (match) set.add(parseInt(match[1], 10));
        }
        return Array.from(set).sort((a, b) => a - b);
    }, [group.episodes]);

    const seasonsText = seasonsList.length === 1 ? `Season ${seasonsList[0]}` : `${seasonsList.length} Seasons`;

    return (
        <div className="bg-[#1C1C1E] rounded-xl border border-[#3A3A3C] overflow-hidden transition-colors">
            <div
                onClick={() => setExpanded(!expanded)}
                className="w-full flex gap-4 p-4 hover:bg-white/[0.02] transition-colors cursor-pointer text-left items-center justify-between"
            >
                <div className="flex gap-4 items-center min-w-0 flex-1">
                    {posterPath ? (
                        <img
                            src={`https://image.tmdb.org/t/p/w185${posterPath}`}
                            alt={group.title}
                            className="w-16 aspect-[2/3] object-cover rounded-lg shrink-0 border border-[#3A3A3C] bg-black/40"
                        />
                    ) : (
                        <div className="w-16 aspect-[2/3] rounded-lg bg-[#1D1D1F] border border-[#3A3A3C] flex items-center justify-center shrink-0">
                            <Tv className="w-6 h-6 text-[#636366]" />
                        </div>
                    )}

                    <div className="min-w-0 flex-1 flex flex-col justify-center">
                        <h3 className="text-white text-base font-bold truncate leading-tight">
                            {group.title}
                        </h3>
                        <p className="text-[#AEAEB2] text-xs font-medium mt-1 leading-none">
                            {seasonsText} · {completedCount} episode{completedCount > 1 ? "s" : ""} · {sizeText}
                        </p>

                        {firstEpisode && (
                            <div className="flex">
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const m = firstEpisode.episodeKey.match(/s(\d+)e(\d+)/);
                                        const s = m ? m[1] : "1";
                                        const ep = m ? m[2] : "1";
                                        navigate(`/watch/${group.showId}?type=tv&offline=true&s=${s}&e=${ep}`);
                                    }}
                                    className="mt-3 bg-[#E50914] hover:bg-[#B00610] text-white flex items-center gap-1.5 h-8 px-4 rounded-md text-xs font-semibold transition-colors"
                                >
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    Play First
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 px-2">
                    {completedCount > 0 && (
                        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                            <AlertDialogTrigger asChild>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteDialogOpen(true);
                                    }}
                                    className="text-[#636366] hover:text-[#E50914] transition-colors p-1"
                                    title="Delete entire show"
                                    aria-label="Delete entire show"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </AlertDialogTrigger>
                            <AlertDialogContent
                                className="bg-[#1C1C1E] border-[#3A3A3C] text-white"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Delete entire show?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-[#AEAEB2]">
                                        Are you sure you want to permanently delete all {completedCount} local episode{completedCount > 1 ? "s" : ""} of "{group.title}"? This cannot be undone.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="bg-transparent border-[#3A3A3C] text-white hover:bg-white/5 hover:text-white">
                                        Keep
                                    </AlertDialogCancel>
                                    <AlertDialogAction
                                        className="bg-[#E50914] hover:bg-[#B00610] text-white"
                                        onClick={async () => {
                                            for (const ep of group.episodes) {
                                                await removeEpisodeDownload(ep.episodeKey);
                                            }
                                            setDeleteDialogOpen(false);
                                        }}
                                    >
                                        Delete All
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                    {expanded ? (
                        <ChevronDown className="w-5 h-5 text-[#AEAEB2]" />
                    ) : (
                        <ChevronRight className="w-5 h-5 text-[#AEAEB2]" />
                    )}
                </div>
            </div>

            {expanded && (
                <div className="border-t border-[#3A3A3C] divide-y divide-[#3A3A3C]/50">
                    {seasonsList.map((seasonNum) => {
                        const eps = group.episodes.filter((ep) => {
                            const match = ep.episodeKey.match(/s(\d+)/);
                            return match ? parseInt(match[1], 10) === seasonNum : false;
                        });
                        return (
                            <SeasonSection
                                key={seasonNum}
                                showId={group.showId}
                                season={seasonNum}
                                episodes={eps}
                                removeEpisodeDownload={removeEpisodeDownload}
                                navigate={navigate}
                            />
                        );
                    })}
                </div>
            )}
        </div>
    );
};

// ─── Page ────────────────────────────────────────────────────────────────
const DownloadsPage = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const { offlineLibrary, episodeLibrary, deleteOfflineItem } = useDownloadStore();
    const [scanning, setScanning] = useState(false);
    const [addingFolder, setAddingFolder] = useState(false);
    const [view, setView] = useState<"grid" | "list">("grid");
    const [activeTab, setActiveTab] = useState<"all" | "movies" | "tv">("all");
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handlePickDeviceVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const entry = registerLocalFile(file);
        e.target.value = "";
        navigate(`/watch/device?localKey=${encodeURIComponent(entry.key)}`);
    };

    const handleScan = async () => {
        if (!isDesktopTauri) return;
        setScanning(true);
        try {
            await scanAndSyncLibrary();
            toast({ title: "Library scan complete", description: "Your local library is up to date." });
        } catch (err) {
            toast({ title: "Scan failed", description: String(err), variant: "destructive" });
        } finally {
            setScanning(false);
        }
    };

    const handleAddFolder = async () => {
        if (!isDesktopTauri) return;
        setAddingFolder(true);
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const picked = await invoke<string | null>("browse_library_folder");
            if (!picked) return;
            await invoke<string[]>("add_library_folder", { folderPath: picked });
            await scanAndSyncLibrary();
            toast({ title: "Library folder added", description: `${picked} has been scanned.` });
        } catch (err) {
            toast({ title: "Could not add folder", description: String(err), variant: "destructive" });
        } finally {
            setAddingFolder(false);
        }
    };

    useEffect(() => {
        if (isDesktopTauri) {
            scanAndSyncLibrary().catch((e) => console.error("On-mount library scan failed:", e));
        }
    }, []);

    const offlineIds = useMemo(() => Object.keys(offlineLibrary).map(Number), [offlineLibrary]);
    const episodeKeys = useMemo(() => Object.keys(episodeLibrary), [episodeLibrary]);

    const seriesGroups = useMemo(() => {
        const groups = new Map<number, SeriesGroup>();
        for (const epKey of episodeKeys) {
            const task = episodeLibrary[epKey];
            if (!task?.media) continue;
            const sid = task.media.id;
            const match = epKey.match(/^(\d+):s(\d+)e(\d+)/);
            const label = match ? `S${match[2]}:E${match[3]}` : epKey;
            const baseTitle = task.media.title.replace(/ - S\d+:E\d+$/, "");
            const sizeMB = ((task.size ?? 0) / (1024 * 1024)).toFixed(0);
            if (!groups.has(sid)) {
                groups.set(sid, { showId: sid, title: baseTitle, episodes: [] });
            }
            groups.get(sid)!.episodes.push({ episodeKey: epKey, label, task, sizeMB });
        }
        return groups;
    }, [episodeKeys, episodeLibrary]);

    const isEmpty = offlineIds.length === 0 && episodeKeys.length === 0;

    return (
        <div className="min-h-screen bg-[#0D0D0D] text-white">
            <Navbar />
            <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handlePickDeviceVideo}
                className="hidden"
            />
            <div className="pt-24 pb-20 px-4 md:px-8 max-w-[1400px] mx-auto">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10 pb-6 border-b border-white/5">
                    <div className="flex items-center gap-4">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => navigate(-1)}
                            className="w-10 h-10 rounded-full bg-[#1C1C1E] border border-[#3A3A3C] text-[#AEAEB2] hover:text-white"
                            aria-label="Go back"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </Button>
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-[#E50914]/10 flex items-center justify-center border border-[#E50914]/20">
                                <HardDrive className="w-6 h-6 text-[#E50914]" />
                            </div>
                            <div>
                                <div className="flex items-center gap-4">
                                    <h1 className="text-3xl font-black tracking-tight">Library</h1>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => setView("grid")}
                                            className={`p-2 rounded-lg transition-colors ${
                                                view === "grid"
                                                    ? "bg-[#E50914]/10 text-[#E50914]"
                                                    : "text-[#636366] hover:text-white"
                                            }`}
                                            aria-label="Grid view"
                                        >
                                            <LayoutGrid className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => setView("list")}
                                            className={`p-2 rounded-lg transition-colors ${
                                                view === "list"
                                                    ? "bg-[#E50914]/10 text-[#E50914]"
                                                    : "text-[#636366] hover:text-white"
                                            }`}
                                            aria-label="List view"
                                        >
                                            <List className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                                <p className="text-[#AEAEB2] text-sm font-medium">
                                    {isDesktopTauri ? "Your local offline library" : "Play videos from your device offline"}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
                        <Button
                            onClick={() => fileInputRef.current?.click()}
                            size="sm"
                            className="h-9 px-4 gap-2 text-xs uppercase font-bold tracking-widest bg-[#E50914] hover:bg-[#B00610] text-white"
                        >
                            <Upload className="w-3.5 h-3.5" />
                            Play Video from Device
                        </Button>
                        {isDesktopTauri && (
                            <>
                                <Button
                                    onClick={handleAddFolder}
                                    disabled={addingFolder || scanning}
                                    size="sm"
                                    variant="outline"
                                    className="h-9 px-4 gap-2 text-xs uppercase font-bold tracking-widest bg-transparent border-[#3A3A3C] text-[#AEAEB2] hover:text-white hover:bg-white/5"
                                >
                                    {addingFolder ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <FolderPlus className="w-3.5 h-3.5" />
                                    )}
                                    Add Folder
                                </Button>
                                <Button
                                    onClick={handleScan}
                                    disabled={scanning || addingFolder}
                                    size="sm"
                                    variant="outline"
                                    className="h-9 px-4 gap-2 text-xs uppercase font-bold tracking-widest bg-transparent border-[#3A3A3C] text-[#AEAEB2] hover:text-white hover:bg-white/5"
                                >
                                    {scanning ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <RefreshCw className="w-3.5 h-3.5" />
                                    )}
                                    {scanning ? "Scanning..." : "Scan Library"}
                                </Button>
                            </>
                        )}
                    </div>
                </div>

                {/* Empty State */}
                {isEmpty && (
                    <div className="flex flex-col items-center justify-center py-24 text-center animate-in fade-in max-w-md mx-auto">
                        <div className="w-20 h-20 rounded-full bg-[#1C1C1E] flex items-center justify-center mb-6 border border-[#3A3A3C]/40 shadow-[0_8px_30px_rgb(0,0,0,0.4)]">
                            <HardDrive className="w-10 h-10 text-[#636366]" />
                        </div>
                        <h2 className="text-xl font-bold mb-2 text-white">Your Library Is Empty</h2>
                        <p className="text-[#AEAEB2] text-sm max-w-sm mb-8 leading-relaxed">
                            {isDesktopTauri
                                ? "Add movies or TV episodes you own to your Downloads/StreamVault folder (or pick extra folders with Add Folder), then click Scan Library to play them offline."
                                : "Pick any MP4 or WebM video stored on your device to watch it offline right away, or browse free public-domain Classics."}
                        </p>
                        <div className="flex flex-wrap justify-center gap-3">
                            <Button
                                onClick={() => fileInputRef.current?.click()}
                                className="bg-[#E50914] hover:bg-[#B00610] text-white px-6 h-11 rounded-md text-sm font-semibold gap-2"
                            >
                                <Upload className="w-4 h-4" />
                                Play Video from Device
                            </Button>
                            {isDesktopTauri && (
                                <Button
                                    onClick={handleScan}
                                    disabled={scanning}
                                    variant="outline"
                                    className="border-[#3A3A3C] text-white hover:bg-white/5 px-6 h-11 rounded-md text-sm font-semibold"
                                >
                                    {scanning ? "Scanning..." : "Scan Library"}
                                </Button>
                            )}
                            <Button asChild variant="outline" className="border-[#34C759]/40 text-[#34C759] hover:bg-[#34C759]/10 px-6 h-11 rounded-md text-sm font-semibold">
                                <Link to="/archive">Browse Free Classics</Link>
                            </Button>
                            <Button asChild variant="outline" className="border-[#3A3A3C] text-white hover:bg-white/5 px-6 h-11 rounded-md text-sm font-semibold">
                                <Link to="/">Explore Titles</Link>
                            </Button>
                        </div>
                    </div>
                )}

                {/* Offline Library */}
                {(offlineIds.length > 0 || seriesGroups.size > 0) && (
                    <section>
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-white/5 pb-4">
                            <div className="flex items-center gap-1.5 bg-[#1C1C1E] p-1 rounded-xl border border-[#3A3A3C] w-fit">
                                <button
                                    onClick={() => setActiveTab("all")}
                                    className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center gap-1 ${
                                        activeTab === "all"
                                            ? "bg-[#E50914] text-white shadow-md shadow-[#E50914]/20"
                                            : "text-[#AEAEB2] hover:text-white"
                                    }`}
                                >
                                    All ({offlineIds.length + seriesGroups.size})
                                </button>
                                <button
                                    onClick={() => setActiveTab("movies")}
                                    className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center gap-1.5 ${
                                        activeTab === "movies"
                                            ? "bg-[#E50914] text-white shadow-md shadow-[#E50914]/20"
                                            : "text-[#AEAEB2] hover:text-white"
                                    }`}
                                >
                                    <Film className="w-3 h-3" />
                                    Movies ({offlineIds.length})
                                </button>
                                <button
                                    onClick={() => setActiveTab("tv")}
                                    className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center gap-1.5 ${
                                        activeTab === "tv"
                                            ? "bg-[#E50914] text-white shadow-md shadow-[#E50914]/20"
                                            : "text-[#AEAEB2] hover:text-white"
                                    }`}
                                >
                                    <Tv className="w-3 h-3" />
                                    TV Shows ({seriesGroups.size})
                                </button>
                            </div>
                        </div>

                        {offlineIds.length > 0 && (activeTab === "all" || activeTab === "movies") &&
                            (view === "grid" ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6 mb-8">
                                    {offlineIds.map((id) => (
                                        <OfflineCard
                                            key={id}
                                            id={id}
                                            onDelete={() => deleteOfflineItem(id)}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col gap-2 mb-8">
                                    {Object.values(offlineLibrary).map((task) => {
                                        if (!task?.media) return null;
                                        return (
                                            <div
                                                key={task.media.id}
                                                onClick={() => navigate(`/watch/${task.media.id}?offline=true`)}
                                                className="flex items-center gap-4 p-3 rounded-xl bg-[#1C1C1E] border border-[#3A3A3C] hover:border-[#E50914]/50 cursor-pointer transition-colors"
                                            >
                                                <img
                                                    src={`https://image.tmdb.org/t/p/w92${task.media.posterPath}`}
                                                    alt={task.media.title}
                                                    className="w-[48px] aspect-[2/3] object-cover rounded-md shrink-0"
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-white font-semibold truncate">
                                                        {task.media.title}
                                                    </p>
                                                    <p className="text-[#636366] text-xs mt-0.5">
                                                        {task.media.year} • {((task.size ?? 0) / 1024 ** 3).toFixed(2)} GB
                                                    </p>
                                                </div>
                                                <Play className="w-4 h-4 text-[#636366] shrink-0" />
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}

                        {seriesGroups.size > 0 && (activeTab === "all" || activeTab === "tv") && (
                            <div className="space-y-3">
                                {Array.from(seriesGroups.values()).map((group) => (
                                    <SeriesCard key={group.showId} group={group} />
                                ))}
                            </div>
                        )}
                    </section>
                )}
            </div>
        </div>
    );
};

export default DownloadsPage;
