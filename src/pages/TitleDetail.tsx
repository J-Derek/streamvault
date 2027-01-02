import { useState, useRef } from "react";
import { useParams, useSearchParams, useNavigate, Link } from "react-router-dom";
import {
    ChevronLeft,
    ChevronRight,
    Play,
    Plus,
    Star,
    Check,
    ChevronDown,
    Server,
    Film,
    Maximize2,
    Minimize2,
    X,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
    DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MovieCard from "@/components/MovieCard";
import {
    getMovieDetails,
    getTVDetails,
    getTVSeasonDetails,
    getExternalIds,
    getWatchProviders,
    backdropUrl,
    posterUrl,
    profileUrl,
} from "@/lib/tmdb";
import { normalizeMedia, mapTMDBStatus, PROVIDERS } from "@/lib/tmdb-types";
import { useWatchlist, type WatchStatus } from "@/store/watchlist";
import { TorrentioStreams } from "@/components/title/TorrentioStreams";
import EpisodeList from "@/components/title/EpisodeList";
import { DirectDownloadPanel } from "@/components/DirectDownloadPanel";
import { UnifiedDownload } from "@/components/download/UnifiedDownload";
import { useDownloadStore } from "@/store/downloads";
import { useSettingsStore } from "@/store/settings";
import { isAndroid, isDesktopTauri, isTauri, setAndroidFullscreen } from "@/lib/platform";

const openInExternalPlayer = async (id: number, toast: any) => {
    if (!isDesktopTauri) return;
    try {
        const { invoke } = await import("@tauri-apps/api/core");
        const item = useDownloadStore.getState().offlineLibrary[id];
        const filePath = item?.filePath && item.filePath !== "p2p-engine" ? item.filePath : null;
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

function formatRuntime(minutes?: number): string {
    if (!minutes) return "";
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatMoney(n?: number): string {
    if (!n || n === 0) return "";
    return `$${n.toLocaleString()}`;
}

function formatDate(str?: string): string {
    if (!str) return "";
    return new Date(str).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

const STATUS_COLORS: Record<string, string> = {
    completed: "bg-[#34C759]/15 text-[#34C759] border-[#34C759]/30",
    ongoing: "bg-[#00B4D8]/15 text-[#00B4D8] border-[#00B4D8]/30",
    cancelled: "bg-[#64748B]/15 text-[#94A3B8] border-[#64748B]/30",
    new: "bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30",
    leaving: "bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/30",
};

const TitleDetailPage = () => {
    const { id } = useParams<{ id: string }>();
    const [queryParams] = useSearchParams();
    const navigate = useNavigate();
    const { toast } = useToast();
    const tabsRef = useRef<HTMLDivElement>(null);

    const mediaType = (queryParams.get("type") ?? "movie") as "movie" | "tv";
    const numId = Number(id);

    const [activeTab, setActiveTab] = useState<string>(mediaType === "tv" ? "episodes" : "overview");
    const [synopsisExpanded, setSynopsisExpanded] = useState(false);
    const [expandedReviews, setExpandedReviews] = useState<Set<string>>(new Set());
    const [selectedSeason, setSelectedSeason] = useState(1);
    const [selectedEpisode, setSelectedEpisode] = useState(1);
    const [posterError, setPosterError] = useState(false);
    const [trailerOpen, setTrailerOpen] = useState(false);
    const [trailerFullscreen, setTrailerFullscreen] = useState(false);
    const tabSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

    const { addItem, removeItem, updateStatus, isInWatchlist } = useWatchlist();
    const inWatchlist = isInWatchlist(numId);
    const offlineItem = useDownloadStore((s) => s.offlineLibrary[numId]);
    const { preferredExternalPlayer } = useSettingsStore();

    const getPlayerLabel = () => {
        if (preferredExternalPlayer === "vlc") return "VLC";
        if (preferredExternalPlayer === "mpv") return "MPV";
        if (preferredExternalPlayer === "custom") return "Player";
        return "External";
    };

    const { data: details, isLoading, isError } = useQuery<any>({
        queryKey: ["titleDetail", numId, mediaType],
        queryFn: () => (mediaType === "movie" ? getMovieDetails(numId) : getTVDetails(numId)),
        enabled: !!numId,
        retry: 1,
    });

    const { data: providers } = useQuery<any>({
        queryKey: ["watchProviders", numId, mediaType],
        queryFn: () => getWatchProviders(numId, mediaType),
        enabled: !!numId,
    });

    const { data: seasonData, isLoading: isLoadingSeason } = useQuery<any>({
        queryKey: ["tvSeason", numId, selectedSeason],
        queryFn: () => getTVSeasonDetails(numId, selectedSeason),
        enabled: mediaType === "tv" && !!numId,
    });

    const { data: externalIds } = useQuery<any>({
        queryKey: ["externalIds", numId, mediaType],
        queryFn: () => getExternalIds(numId, mediaType),
        enabled: !!numId,
    });

    const imdbId = externalIds?.imdb_id;
    const torrentioType = mediaType === "movie" ? "movie" : "series";
    const torrentioId = mediaType === "movie" ? imdbId : `${imdbId}:${selectedSeason}:${selectedEpisode}`;

    const { data: torrentData, isLoading: isLoadingTorrents } = useQuery<any>({
        queryKey: ["torrentio", torrentioId],
        queryFn: async () => {
            if (!imdbId) return null;
            const res = await fetch(`https://torrentio.strem.fun/stream/${torrentioType}/${torrentioId}.json`);
            return res.json();
        },
        enabled: !!imdbId,
    });

    const handleWatchlist = () => {
        if (!details) return;
        const itemTitle = mediaType === "movie" ? details.title : details.name;
        if (inWatchlist) {
            removeItem(numId);
            toast({ title: "Removed from watchlist", description: itemTitle });
        } else {
            addItem({
                id: numId,
                mediaType,
                title: itemTitle,
                posterPath: details.poster_path ?? null,
                rating: details.vote_average ?? 0,
                year: ((mediaType === "movie" ? details.release_date : details.first_air_date) ?? "").slice(0, 4),
                genres: (details.genres ?? []).map((g: any) => g.name),
                contentStatus: mapTMDBStatus(details.status),
            });
            toast({ title: "Added to watchlist", description: itemTitle });
        }
    };

    const handleStatusChange = (status: WatchStatus) => {
        if (!inWatchlist && details) {
            addItem({
                id: numId,
                mediaType,
                title: mediaType === "movie" ? details.title : details.name,
                posterPath: details.poster_path ?? null,
                rating: details.vote_average ?? 0,
                year: ((mediaType === "movie" ? details.release_date : details.first_air_date) ?? "").slice(0, 4),
                genres: (details.genres ?? []).map((g: any) => g.name),
                contentStatus: mapTMDBStatus(details.status),
            });
        }
        updateStatus(numId, status);
        toast({ title: `Moved to ${status === "want" ? "Want to Watch" : status}` });
    };

    const jumpToSources = () => {
        setActiveTab("sources");
        setTimeout(() => {
            tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 40);
    };

    if (isError) {
        return (
            <div className="min-h-screen bg-[#08090C] flex items-center justify-center px-4">
                <Navbar />
                <div className="text-center max-w-sm">
                    <div className="w-16 h-16 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/25 flex items-center justify-center mx-auto mb-5">
                        <Film className="w-8 h-8 text-[#F59E0B]" />
                    </div>
                    <h2 className="font-display text-xl font-bold text-white mb-2">Couldn't load this title</h2>
                    <p className="text-sm text-[#94A3B8] mb-6">
                        Check your connection or try picking another movie or show.
                    </p>
                    <Button
                        onClick={() => navigate(-1)}
                        className="bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold px-8 min-h-[44px]"
                    >
                        Go Back
                    </Button>
                </div>
            </div>
        );
    }

    if (isLoading || !details) {
        return (
            <div className="min-h-screen bg-[#08090C] text-white flex flex-col">
                <Navbar />
                <div className="pt-20 md:pt-24 max-w-[1160px] w-full mx-auto px-4 md:px-8 space-y-6">
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-full bg-[#111318] border border-white/10 text-xs font-semibold text-[#CBD5E1] hover:text-white transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" />
                        Back
                    </button>
                    <div className="flex items-end gap-4 md:gap-7 animate-pulse">
                        <div className="w-[104px] sm:w-[126px] md:w-[176px] aspect-[2/3] rounded-xl bg-[#111318] shrink-0" />
                        <div className="flex-1 space-y-3 pb-1">
                            <div className="h-7 md:h-10 w-3/4 rounded-lg bg-[#111318]" />
                            <div className="h-4 w-1/2 rounded bg-[#111318]" />
                            <div className="flex gap-2">
                                <div className="h-6 w-16 rounded-full bg-[#111318]" />
                                <div className="h-6 w-20 rounded-full bg-[#111318]" />
                            </div>
                        </div>
                    </div>
                    <div className="h-12 w-full md:w-56 rounded-xl bg-[#111318] animate-pulse" />
                    <div className="grid grid-cols-3 gap-2.5 animate-pulse">
                        <div className="h-12 rounded-xl bg-[#111318]" />
                        <div className="h-12 rounded-xl bg-[#111318]" />
                        <div className="h-12 rounded-xl bg-[#111318]" />
                    </div>
                    <div className="space-y-2 animate-pulse">
                        <div className="h-3.5 w-full rounded bg-[#111318]" />
                        <div className="h-3.5 w-5/6 rounded bg-[#111318]" />
                        <div className="h-3.5 w-2/3 rounded bg-[#111318]" />
                    </div>
                </div>
            </div>
        );
    }

    const isMovie = mediaType === "movie";
    const d = details as any;
    const title = isMovie ? d.title : d.name;
    const year = ((isMovie ? d.release_date : d.first_air_date) ?? "").slice(0, 4);
    const runtime = isMovie
        ? formatRuntime(d.runtime)
        : d.number_of_seasons
          ? `${d.number_of_seasons} ${d.number_of_seasons === 1 ? "Season" : "Seasons"}`
          : "";
    const status = mapTMDBStatus(d.status);
    const genres = ((d.genres ?? []) as { id: number; name: string }[]).slice(0, 3);
    const cast = (d.credits?.cast ?? []).slice(0, 15);
    const crew = d.credits?.crew ?? [];
    const directors = crew.filter((c: any) => c.job === "Director");
    const writers = crew.filter((c: any) => c.department === "Writing").slice(0, 8);
    const similar = (d.similar?.results ?? []).slice(0, 12);
    const reviews = (d.reviews?.results ?? []).slice(0, 5);
    const trailerVideo = (d.videos?.results ?? []).find(
        (v: any) => v.site === "YouTube" && v.type === "Trailer"
    );
    const flatrateProviders = providers?.flatrate ?? [];
    const embedServers = PROVIDERS.filter((p) => p.id !== "torrentio");
    const torrentCount = torrentData?.streams?.length ?? 0;

    const secondaryCount = 1 + (isTauri ? 1 : 0) + (trailerVideo ? 1 : 0);
    const secondaryGridCols =
        secondaryCount === 3 ? "grid-cols-3" : secondaryCount === 2 ? "grid-cols-2" : "grid-cols-1";

    const watchUrl = `/watch/${numId}?type=${mediaType}${isMovie ? "" : `&s=${selectedSeason}&e=${selectedEpisode}`}`;
    const playLabel = offlineItem
        ? isDesktopTauri
            ? `Play Offline in ${getPlayerLabel()}`
            : "Play Offline"
        : isMovie
          ? "Play Now"
          : `Play S${selectedSeason} · E${selectedEpisode}`;

    const tabsList = [
        ...(!isMovie ? [{ id: "episodes", label: "Episodes" }] : []),
        { id: "overview", label: "Overview" },
        { id: "sources", label: "Sources" },
        { id: "cast", label: "Cast" },
        { id: "similar", label: "Similar" },
        { id: "reviews", label: "Reviews" },
    ];

    return (
        <div className="min-h-screen bg-[#08090C] text-white flex flex-col">
            <Navbar />

            {/* ── Zone 1: Compact Cinematic Stage & Media Anchor ── */}
            <header className="relative w-full pt-20 pb-6 md:pt-24 md:pb-8 overflow-hidden">
                {d.backdrop_path && (
                    <img
                        src={backdropUrl(
                            d.backdrop_path,
                            typeof window !== "undefined" && window.innerWidth < 768 ? "w780" : "w1280"
                        )}
                        alt=""
                        aria-hidden="true"
                        decoding="async"
                        className="absolute inset-0 w-full h-full object-cover object-top opacity-45"
                    />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/80 to-[#08090C]/50" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#08090C]/90 via-[#08090C]/45 to-transparent" />

                <div className="relative z-10 max-w-[1160px] mx-auto px-4 md:px-8 space-y-5">
                    {/* Top inline back button — never collides with Navbar */}
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-full bg-[#111318]/90 border border-white/10 text-xs font-semibold text-[#CBD5E1] hover:text-white hover:border-white/25 transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" />
                        Back
                    </button>

                    {/* Poster + Identity Lockup (visible on both mobile & desktop) */}
                    <div className="flex items-end gap-4 md:gap-7">
                        <div className="w-[104px] sm:w-[126px] md:w-[176px] aspect-[2/3] rounded-xl overflow-hidden shrink-0 bg-[#111318] ring-1 ring-white/15 shadow-2xl">
                            {d.poster_path && !posterError ? (
                                <img
                                    src={posterUrl(d.poster_path, "w342")}
                                    alt={title}
                                    decoding="async"
                                    onError={() => setPosterError(true)}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center bg-[#191C24]">
                                    <Film className="w-8 h-8 text-[#64748B]" />
                                </div>
                            )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-2.5 pb-1">
                            <h1 className="font-display text-2xl sm:text-3xl md:text-5xl font-extrabold tracking-tight text-[#F8FAFC] leading-[1.08] text-balance">
                                {title}
                            </h1>

                            {/* Miller's Law: Single scannable metadata row */}
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-xs text-[#CBD5E1]">
                                {d.vote_average > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#FBBF24] font-semibold">
                                        <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                                        {d.vote_average.toFixed(1)}
                                    </span>
                                )}
                                {year && <span>{year}</span>}
                                {runtime && <span>· {runtime}</span>}
                                {d.original_language && (
                                    <span className="uppercase">· {d.original_language}</span>
                                )}
                                {status && (!isMovie || status === "leaving") && (
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                            STATUS_COLORS[status] ?? ""
                                        }`}
                                    >
                                        {status}
                                    </span>
                                )}
                            </div>

                            {/* Max 3 clickable genre chips */}
                            {genres.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {genres.map((g) => (
                                        <Link
                                            key={g.id}
                                            to={`/browse?genres=${g.id}`}
                                            className="px-2.5 py-1 rounded-full bg-[#111318]/85 border border-white/10 text-[11px] font-medium text-[#CBD5E1] hover:border-[#F59E0B]/50 hover:text-white transition-colors"
                                        >
                                            {g.name}
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* ── Zone 2: Primary / Secondary / Tertiary Action Hierarchy ── */}
            <section className="max-w-[1160px] w-full mx-auto px-4 md:px-8 space-y-3">
                {/* Primary CTA + Secondary Row */}
                <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                    {isDesktopTauri && offlineItem ? (
                        <Button
                            onClick={() => openInExternalPlayer(numId, toast)}
                            className="w-full md:w-auto md:min-w-[220px] h-12 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold text-sm md:text-base gap-2 shadow-lg"
                        >
                            <Play className="w-5 h-5 fill-current" />
                            {playLabel}
                        </Button>
                    ) : (
                        <Button
                            asChild
                            className="w-full md:w-auto md:min-w-[220px] h-12 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold text-sm md:text-base gap-2 shadow-lg"
                        >
                            <Link to={offlineItem ? `${watchUrl}&offline=true` : watchUrl}>
                                <Play className="w-5 h-5 fill-current" />
                                {playLabel}
                            </Link>
                        </Button>
                    )}

                    {/* Equal-width thumb-friendly Secondary Row */}
                    <div className={`grid ${secondaryGridCols} md:flex gap-2.5 md:items-center`}>
                        {/* Watchlist tile */}
                        {inWatchlist ? (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        className="w-full md:w-auto md:px-4 min-h-[48px] px-2.5 rounded-xl bg-[#34C759]/10 border border-[#34C759]/35 text-[#34C759] text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#34C759]/20 transition-colors"
                                    >
                                        <Check className="w-4 h-4 shrink-0" />
                                        <span className="truncate">In List</span>
                                        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent className="bg-[#111318] border-[#262A36] text-white">
                                    {(["watching", "done", "paused", "want"] as WatchStatus[]).map((s) => (
                                        <DropdownMenuItem
                                            key={s}
                                            onClick={() => handleStatusChange(s)}
                                            className="hover:bg-[#191C24] cursor-pointer capitalize min-h-[40px]"
                                        >
                                            Move to {s === "want" ? "Want to Watch" : s}
                                        </DropdownMenuItem>
                                    ))}
                                    <DropdownMenuItem
                                        onClick={() => {
                                            removeItem(numId);
                                            toast({ title: "Removed from watchlist", description: title });
                                        }}
                                        className="text-[#F59E0B] hover:bg-[#191C24] cursor-pointer min-h-[40px]"
                                    >
                                        Remove from list
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        ) : (
                            <button
                                type="button"
                                onClick={handleWatchlist}
                                className="w-full md:w-auto md:px-4 min-h-[48px] px-2.5 rounded-xl bg-[#111318] border border-[#262A36] text-[#F8FAFC] text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#191C24] hover:border-[#64748B] transition-colors"
                            >
                                <Plus className="w-4 h-4 shrink-0" />
                                <span className="truncate">My List</span>
                            </button>
                        )}

                        {/* Download tile (Desktop & Android Tauri — powered by rqbit / in-process librqbit) */}
                        {isTauri && (
                            <div className="w-full md:w-auto md:min-w-[132px]">
                                <UnifiedDownload
                                    media={normalizeMedia(d, mediaType)}
                                    torrentData={torrentData}
                                    imdbId={imdbId}
                                    details={d}
                                    mediaType={mediaType}
                                    isTauri={isTauri}
                                    variant="tile"
                                />
                            </div>
                        )}

                        {/* Trailer tile */}
                        {trailerVideo && (
                            <Dialog
                                open={trailerOpen}
                                onOpenChange={(open) => {
                                    setTrailerOpen(open);
                                    if (!open) {
                                        setTrailerFullscreen(false);
                                        if (isAndroid) setAndroidFullscreen(false);
                                    }
                                }}
                            >
                                <DialogTrigger asChild>
                                    <button
                                        type="button"
                                        className="w-full md:w-auto md:px-4 min-h-[48px] px-2.5 rounded-xl bg-[#111318] border border-[#262A36] text-[#F8FAFC] text-xs md:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#191C24] hover:border-[#64748B] transition-colors"
                                    >
                                        <Play className="w-4 h-4 shrink-0" />
                                        <span className="truncate">Trailer</span>
                                    </button>
                                </DialogTrigger>
                                <DialogContent
                                    className={
                                        trailerFullscreen
                                            ? "fixed inset-0 translate-x-0 translate-y-0 left-0 top-0 w-screen h-[100dvh] max-w-none p-0 bg-black border-0 rounded-none overflow-hidden [&>button]:hidden"
                                            : "max-w-4xl p-0 bg-black border-[#262A36] aspect-video overflow-hidden [&>button]:hidden"
                                    }
                                >
                                    <DialogTitle className="sr-only">{title} Official Trailer</DialogTitle>
                                    <DialogDescription className="sr-only">
                                        YouTube trailer preview for {title}.
                                    </DialogDescription>
                                    <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = !trailerFullscreen;
                                                setTrailerFullscreen(next);
                                                if (isAndroid) setAndroidFullscreen(next);
                                            }}
                                            aria-label={trailerFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                                            className="h-9 px-3 rounded-full bg-black/75 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black"
                                        >
                                            {trailerFullscreen ? (
                                                <Minimize2 className="w-3.5 h-3.5" />
                                            ) : (
                                                <Maximize2 className="w-3.5 h-3.5" />
                                            )}
                                            <span>{trailerFullscreen ? "Exit" : "Fullscreen"}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setTrailerOpen(false);
                                                setTrailerFullscreen(false);
                                                if (isAndroid) setAndroidFullscreen(false);
                                            }}
                                            aria-label="Close trailer"
                                            className="w-9 h-9 rounded-full bg-black/75 border border-white/20 text-white flex items-center justify-center hover:bg-black"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <iframe
                                        width="100%"
                                        height="100%"
                                        className="w-full h-full border-0"
                                        src={`https://www.youtube.com/embed/${trailerVideo.key}?autoplay=1&fs=1&playsinline=1&rel=0`}
                                        title={`${title} Trailer`}
                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                                        allowFullScreen
                                    />
                                </DialogContent>
                            </Dialog>
                        )}
                    </div>
                </div>

                {/* Discoverable 1-Tap Streaming Servers Strip */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
                            <Server className="w-3.5 h-3.5 text-[#F59E0B]" />
                            Quick Stream Servers
                        </span>
                        <button
                            type="button"
                            onClick={jumpToSources}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#F59E0B] hover:underline focus:outline-none"
                        >
                            {torrentCount > 0 ? `All Sources (${torrentCount} P2P)` : "All Sources"}
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-0.5" data-horizontal-scroll>
                        {embedServers.map((p) => {
                            const labelMatch = p.name.match(/\(([^)]+)\)/);
                            const shortName = labelMatch ? labelMatch[1] : p.name;
                            const isDefault = p.id === "vidlink";
                            return (
                                <Link
                                    key={p.id}
                                    to={`/watch/${numId}?type=${mediaType}&source=${p.id}${
                                        !isMovie ? `&s=${selectedSeason}&e=${selectedEpisode}` : ""
                                    }&title=${encodeURIComponent(title)}`}
                                    className={`shrink-0 min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                                        isDefault
                                            ? "bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#FBBF24] hover:bg-[#F59E0B]/25"
                                            : "bg-[#111318] border-white/[0.08] text-[#CBD5E1] hover:text-white hover:border-white/25"
                                    }`}
                                >
                                    <Play className="w-3 h-3 fill-current" />
                                    {shortName}
                                </Link>
                            );
                        })}
                    </div>
                </div>

                {/* ── Zone 3: Concise Expandable Synopsis ── */}
                {d.overview && (
                    <div className="pt-1 max-w-3xl">
                        <p
                            className={`text-sm text-[#94A3B8] leading-relaxed ${
                                synopsisExpanded ? "" : "line-clamp-3"
                            }`}
                        >
                            {d.overview}
                        </p>
                        {d.overview.length > 180 && (
                            <button
                                type="button"
                                onClick={() => setSynopsisExpanded((v) => !v)}
                                className="text-xs font-semibold text-[#F59E0B] hover:underline mt-1 min-h-[32px]"
                            >
                                {synopsisExpanded ? "Show less" : "Read more"}
                            </button>
                        )}
                    </div>
                )}
            </section>

            {/* ── Zone 4: Sticky Controlled Tab Bar (Horizontal Swipe Enabled) ── */}
            <main
                ref={tabsRef}
                onTouchStart={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest("[data-horizontal-scroll]")) {
                        tabSwipeStartRef.current = null;
                        return;
                    }
                    const touch = e.touches[0];
                    if (touch) tabSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
                }}
                onTouchEnd={(e) => {
                    const start = tabSwipeStartRef.current;
                    tabSwipeStartRef.current = null;
                    if (!start) return;
                    const touch = e.changedTouches[0];
                    if (!touch) return;
                    const dx = touch.clientX - start.x;
                    const dy = touch.clientY - start.y;
                    if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                        const curIdx = tabsList.findIndex((t) => t.id === activeTab);
                        if (curIdx === -1) return;
                        const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
                        if (nextIdx >= 0 && nextIdx < tabsList.length) {
                            setActiveTab(tabsList[nextIdx].id);
                        }
                    }
                }}
                className="flex-1 w-full max-w-[1160px] mx-auto px-4 md:px-8 mt-5 pb-24 md:pb-12 scroll-mt-16"
            >
                <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <TabsList
                        data-horizontal-scroll
                        className="w-full justify-start bg-[#08090C] border-b border-white/10 rounded-none p-0 h-auto sticky top-16 z-20 overflow-x-auto scrollbar-hide"
                    >
                        {tabsList.map((tab) => (
                            <TabsTrigger
                                key={tab.id}
                                value={tab.id}
                                className="px-4 sm:px-5 min-h-[48px] shrink-0 rounded-none text-xs sm:text-sm font-semibold data-[state=active]:text-white data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-[#F59E0B] data-[state=inactive]:text-[#64748B] bg-transparent hover:text-white transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
                            >
                                {tab.label}
                                {tab.id === "sources" && torrentCount > 0 && (
                                    <span className="ml-1.5 font-mono text-[10px] text-[#F59E0B]">
                                        {torrentCount}
                                    </span>
                                )}
                            </TabsTrigger>
                        ))}
                    </TabsList>

                    {/* Episodes Tab (TV default) */}
                    {!isMovie && (
                        <TabsContent value="episodes" className="pt-5">
                            <EpisodeList
                                seasons={d.seasons ?? []}
                                seasonData={seasonData}
                                isLoadingSeason={isLoadingSeason}
                                selectedSeason={selectedSeason}
                                selectedEpisode={selectedEpisode}
                                onSeasonChange={setSelectedSeason}
                                onEpisodeChange={setSelectedEpisode}
                                numId={numId}
                                title={title}
                                imdbId={imdbId}
                                isTauri={isTauri}
                                formatDate={formatDate}
                                posterPath={d.poster_path}
                                backdropPath={d.backdrop_path}
                            />
                        </TabsContent>
                    )}

                    {/* Sources Tab — Fast Embed Servers first, then P2P, then Direct */}
                    <TabsContent value="sources" className="pt-5 space-y-6">
                        <div className="space-y-3">
                            <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[#94A3B8]">
                                Instant Streaming Servers
                            </h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {embedServers.map((p) => (
                                    <Link
                                        key={p.id}
                                        to={`/watch/${numId}?type=${mediaType}&source=${p.id}${
                                            !isMovie ? `&s=${selectedSeason}&e=${selectedEpisode}` : ""
                                        }&title=${encodeURIComponent(title)}`}
                                        className="min-h-[52px] px-4 rounded-xl bg-[#111318] border border-white/[0.08] hover:border-[#F59E0B]/50 hover:bg-[#191C24] flex items-center justify-between gap-3 transition-colors group"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                            </span>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-white truncate">
                                                    {p.name}
                                                </p>
                                                <p className="font-mono text-[10px] text-[#64748B]">
                                                    {p.id === "vidlink" ? "Recommended · Default" : `${p.reliability} reliability`}
                                                </p>
                                            </div>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-[#64748B] group-hover:text-[#F59E0B] shrink-0" />
                                    </Link>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-3">
                            <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[#94A3B8]">
                                P2P Torrent Streams
                            </h2>
                            <TorrentioStreams
                                torrentData={torrentData}
                                isLoadingTorrents={isLoadingTorrents}
                                numId={numId}
                                mediaType={mediaType}
                                title={title}
                                selectedSeason={selectedSeason}
                                selectedEpisode={selectedEpisode}
                                details={d}
                                isTauri={isTauri}
                                hideFallbackServers
                            />
                        </div>

                        {isTauri && (
                            <div className="space-y-3">
                                <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[#94A3B8]">
                                    Direct Download Links
                                </h2>
                                <DirectDownloadPanel
                                    imdbId={imdbId}
                                    media={normalizeMedia(d, mediaType)}
                                    season={!isMovie ? selectedSeason : undefined}
                                    episode={!isMovie ? selectedEpisode : undefined}
                                    isAccordionMode
                                />
                            </div>
                        )}
                    </TabsContent>

                    {/* Overview Tab */}
                    <TabsContent value="overview" className="pt-5 space-y-6">
                        {d.tagline && (
                            <p className="text-[#CBD5E1] italic text-sm sm:text-base">
                                "{d.tagline}"
                            </p>
                        )}

                        {flatrateProviders.length > 0 && (
                            <div className="space-y-2.5">
                                <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[#64748B]">
                                    Official Streaming
                                </h2>
                                <div className="flex flex-wrap gap-2.5">
                                    {flatrateProviders.slice(0, 6).map((p: any) => (
                                        <div
                                            key={p.provider_id}
                                            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111318] border border-white/[0.08]"
                                        >
                                            <img
                                                src={profileUrl(p.logo_path, "w92")}
                                                alt={p.provider_name}
                                                className="w-6 h-6 rounded object-cover"
                                            />
                                            <span className="text-xs font-medium text-[#CBD5E1]">
                                                {p.provider_name}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#111318] rounded-xl p-5 border border-white/[0.08]">
                            {[
                                { label: "Status", value: d.status },
                                { label: "Original Language", value: d.original_language?.toUpperCase() },
                                { label: "Votes", value: d.vote_count ? d.vote_count.toLocaleString() : "" },
                                ...(isMovie
                                    ? [
                                          { label: "Budget", value: formatMoney(d.budget) },
                                          { label: "Revenue", value: formatMoney(d.revenue) },
                                      ]
                                    : []),
                                {
                                    label: "Production",
                                    value: (d.production_companies ?? [])
                                        .map((c: any) => c.name)
                                        .slice(0, 4)
                                        .join(", "),
                                },
                            ]
                                .filter((row) => row.value)
                                .map(({ label, value }) => (
                                    <div key={label}>
                                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] mb-1">
                                            {label}
                                        </p>
                                        <p className="text-sm text-[#F8FAFC]">{value}</p>
                                    </div>
                                ))}
                        </div>
                    </TabsContent>

                    {/* Cast Tab */}
                    <TabsContent value="cast" className="pt-5 space-y-7">
                        {[
                            { label: "Cast", people: cast, getSubtitle: (p: any) => p.character },
                            { label: "Director", people: directors, getSubtitle: (p: any) => p.job },
                            { label: "Writers", people: writers, getSubtitle: (p: any) => p.job },
                        ]
                            .filter(({ people }) => people.length > 0)
                            .map(({ label, people, getSubtitle }) => (
                                <div key={label}>
                                    <h3 className="text-white font-display font-bold text-lg mb-3">
                                        {label}
                                    </h3>
                                    <div data-horizontal-scroll className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                                        {people.map((person: any) => (
                                            <div
                                                key={`${person.id}-${person.character ?? person.job}`}
                                                className="shrink-0 w-[92px] text-center"
                                            >
                                                <img
                                                    src={profileUrl(person.profile_path, "w185")}
                                                    alt={person.name}
                                                    loading="lazy"
                                                    decoding="async"
                                                    className="w-20 h-20 rounded-full object-cover mx-auto bg-[#111318] border border-white/10"
                                                />
                                                <p className="text-white text-xs font-semibold mt-2 leading-tight line-clamp-2">
                                                    {person.name}
                                                </p>
                                                <p className="text-[#64748B] text-[10px] mt-0.5 line-clamp-2">
                                                    {getSubtitle(person)}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                    </TabsContent>

                    {/* Similar Tab — reuses MovieCard */}
                    <TabsContent value="similar" className="pt-5">
                        {similar.length === 0 ? (
                            <p className="text-[#94A3B8] text-center py-12 text-sm">
                                No similar titles found.
                            </p>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {similar.map((item: any) => {
                                    const m = normalizeMedia(item, mediaType);
                                    return (
                                        <div key={m.id} className="[&_a]:w-full">
                                            <MovieCard media={m} />
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </TabsContent>

                    {/* Reviews Tab */}
                    <TabsContent value="reviews" className="pt-5">
                        {reviews.length === 0 ? (
                            <p className="text-[#94A3B8] text-center py-12 text-sm">
                                No reviews yet.
                            </p>
                        ) : (
                            <div className="divide-y divide-white/[0.08]">
                                {reviews.map((review: any) => {
                                    const isExpanded = expandedReviews.has(review.id);
                                    const rating = review.author_details?.rating;
                                    return (
                                        <div key={review.id} className="py-5">
                                            <div className="flex items-start justify-between gap-4 mb-2">
                                                <div>
                                                    <p className="text-white text-sm font-semibold">
                                                        {review.author}
                                                    </p>
                                                    <p className="font-mono text-[10px] text-[#64748B]">
                                                        {formatDate(review.created_at)}
                                                    </p>
                                                </div>
                                                {rating != null && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F59E0B]/15 font-mono text-xs text-[#FBBF24] shrink-0">
                                                        <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                                                        {(rating / 2).toFixed(1)}
                                                    </span>
                                                )}
                                            </div>
                                            <p
                                                className={`text-[#94A3B8] text-sm leading-relaxed ${
                                                    isExpanded ? "" : "line-clamp-4"
                                                }`}
                                            >
                                                {String(review.content ?? "")
                                                    .replace(/\*\*(.*?)\*\*/g, "$1")
                                                    .replace(/__(.*?)__/g, "$1")
                                                    .replace(/_(.*?)_/g, "$1")
                                                    .replace(/^#+\s*/gm, "")
                                                    .replace(/_{3,}/g, "")}
                                            </p>
                                            {String(review.content ?? "").length > 300 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedReviews((prev) => {
                                                            const next = new Set(prev);
                                                            if (next.has(review.id)) next.delete(review.id);
                                                            else next.add(review.id);
                                                            return next;
                                                        })
                                                    }
                                                    className="text-[#F59E0B] text-xs font-semibold mt-1.5 hover:underline min-h-[32px]"
                                                >
                                                    {isExpanded ? "Show less" : "Show more"}
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </main>

            <Footer />
        </div>
    );
};

export default TitleDetailPage;
