import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
    Volume2,
    VolumeX,
    Bookmark,
    Play,
    Info,
    Share2,
    Star,
    AlertCircle,
    Loader2,
    Maximize2,
    Minimize2,
    RotateCcw,
    RotateCw,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import Navbar from "@/components/Navbar";
import { useWatchlist } from "@/store/watchlist";
import { isAndroid, setAndroidFullscreen } from "@/lib/platform";
import {
    getTrendingAllPaginated,
    getUpcoming,
    getTopRatedMovies,
    getPopularTVShows,
    getVideos,
    getGenres,
    backdropUrl,
    posterUrl,
} from "@/lib/tmdb";

interface TrailerItem {
    id: number;
    title?: string;
    name?: string;
    overview?: string;
    backdrop_path: string | null;
    poster_path: string | null;
    release_date?: string;
    first_air_date?: string;
    vote_average: number;
    genre_ids?: number[];
    media_type: "movie" | "tv";
    trailerKey: string;
}

type PreviewCategory = "mix" | "trending" | "upcoming" | "movie" | "tv";

const PREVIEW_CATEGORIES: { id: PreviewCategory; label: string }[] = [
    { id: "mix", label: "Mix" },
    { id: "trending", label: "Trending" },
    { id: "upcoming", label: "Upcoming" },
    { id: "movie", label: "Movies" },
    { id: "tv", label: "TV" },
];

const SEEN_KEY = "sv_preview_seen";
const MAX_SEEN = 120;

function getSeenIds(): Set<number> {
    try {
        const raw = localStorage.getItem(SEEN_KEY);
        const arr = raw ? (JSON.parse(raw) as number[]) : [];
        return new Set(Array.isArray(arr) ? arr : []);
    } catch {
        return new Set();
    }
}

function markSeen(id: number) {
    try {
        const list = Array.from(getSeenIds());
        if (!list.includes(id)) list.push(id);
        const trimmed = list.slice(-MAX_SEEN);
        localStorage.setItem(SEEN_KEY, JSON.stringify(trimmed));
    } catch {
        // Ignore storage errors
    }
}

function shuffle<T>(arr: T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function formatTime(sec: number): string {
    if (!Number.isFinite(sec) || sec <= 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function postYouTubeCommand(
    iframe: HTMLIFrameElement | null,
    func: "playVideo" | "pauseVideo" | "mute" | "unMute" | "seekTo",
    args: unknown[] = []
) {
    if (!iframe?.contentWindow) return;
    try {
        iframe.contentWindow.postMessage(
            JSON.stringify({ event: "command", func, args }),
            "*"
        );
    } catch {
        // Ignore cross-origin errors
    }
}

const PreviewPage = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const { addItem, removeItem, isInWatchlist } = useWatchlist();

    const [category, setCategory] = useState<PreviewCategory>("mix");
    const [trailers, setTrailers] = useState<TrailerItem[]>([]);
    const [activeIndex, setActiveIndex] = useState<number>(0);

    // TikTok-style playback state: NEVER auto-play on load or scroll
    const [activePlayingId, setActivePlayingId] = useState<number | null>(null);
    const [isPaused, setIsPaused] = useState<boolean>(true);
    const [isMuted, setIsMuted] = useState<boolean>(true);
    const [iframeReady, setIframeReady] = useState<boolean>(false);
    const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
    const [currentTime, setCurrentTime] = useState<number>(0);
    const [duration, setDuration] = useState<number>(0);
    const [pulseIcon, setPulseIcon] = useState<"play" | "pause" | null>(null);

    const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
    const [isLoadingNextPage, setIsLoadingNextPage] = useState<boolean>(false);
    const [isError, setIsError] = useState<boolean>(false);
    const [hasMore, setHasMore] = useState<boolean>(true);
    const [genresMap, setGenresMap] = useState<Record<number, string>>({});

    const pageRef = useRef<number>(1);
    const containerRef = useRef<HTMLDivElement>(null);
    const iframeRefs = useRef<Record<number, HTMLIFrameElement | null>>({});
    const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const loadGenres = async () => {
            try {
                const [movieGenres, tvGenres] = await Promise.all([
                    getGenres("movie"),
                    getGenres("tv"),
                ]);
                const map: Record<number, string> = {};
                movieGenres.genres?.forEach((g) => (map[g.id] = g.name));
                tvGenres.genres?.forEach((g) => (map[g.id] = g.name));
                setGenresMap(map);
            } catch {
                // Ignore genre lookup errors
            }
        };
        loadGenres();
    }, []);

    // Listen to YouTube IFrame time updates for the progress scrubber
    useEffect(() => {
        const onMessage = (event: MessageEvent) => {
            if (typeof event.data !== "string") return;
            try {
                const data = JSON.parse(event.data);
                if (data?.event === "infoDelivery" && data?.info) {
                    if (typeof data.info.currentTime === "number") {
                        setCurrentTime(data.info.currentTime);
                    }
                    if (typeof data.info.duration === "number" && data.info.duration > 0) {
                        setDuration(data.info.duration);
                    }
                }
            } catch {
                // Non-JSON postMessage ignored
            }
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, []);

    // Sync Android fullscreen exit event
    useEffect(() => {
        const onFs = (e: Event) => {
            const detail = (e as CustomEvent<{ fullscreen: boolean }>).detail;
            setIsFullscreen(!!detail?.fullscreen);
        };
        window.addEventListener("android-fullscreen", onFs);
        return () => {
            window.removeEventListener("android-fullscreen", onFs);
            if (isAndroid) setAndroidFullscreen(false);
        };
    }, []);

    const fetchPage = async (cat: PreviewCategory, pageNum: number): Promise<TrailerItem[]> => {
        let rawList: any[] = [];
        if (cat === "mix") {
            const [trend, up, tv] = await Promise.all([
                getTrendingAllPaginated(pageNum),
                pageNum === 1 ? getUpcoming() : getTopRatedMovies(),
                getPopularTVShows(),
            ]);
            rawList = shuffle([
                ...(trend.results || []).slice(0, 6),
                ...(up.results || []).slice(0, 4).map((m: any) => ({ ...m, media_type: "movie" })),
                ...(tv.results || []).slice(0, 4).map((t: any) => ({ ...t, media_type: "tv" })),
            ]);
        } else if (cat === "trending") {
            const res = await getTrendingAllPaginated(pageNum);
            rawList = shuffle((res.results || []).slice(0, 12));
        } else if (cat === "upcoming") {
            const res = await getUpcoming();
            rawList = shuffle((res.results || []).slice(0, 12).map((m: any) => ({ ...m, media_type: "movie" })));
        } else if (cat === "movie") {
            const res = await getTopRatedMovies();
            rawList = shuffle((res.results || []).slice(0, 12).map((m: any) => ({ ...m, media_type: "movie" })));
        } else {
            const res = await getPopularTVShows();
            rawList = shuffle((res.results || []).slice(0, 12).map((t: any) => ({ ...t, media_type: "tv" })));
        }

        // Deduplicate & push previously seen trailers to the back
        const unique = Array.from(new Map(rawList.map((i) => [i.id, i])).values());
        const seen = getSeenIds();
        const unseen = unique.filter((i) => !seen.has(i.id));
        const pool = unseen.length >= 6 ? unseen : unique;
        if (unseen.length < 3 && seen.size > 0) {
            localStorage.removeItem(SEEN_KEY);
        }

        const enriched = await Promise.all(
            pool.slice(0, 10).map(async (item) => {
                try {
                    const mediaType = (item.media_type || (item.title ? "movie" : "tv")) as "movie" | "tv";
                    const videoData = await getVideos(mediaType, item.id);
                    const trailer = videoData.results?.find(
                        (v) => v.type === "Trailer" && v.site === "YouTube"
                    );
                    if (trailer) {
                        return {
                            ...item,
                            media_type: mediaType,
                            trailerKey: trailer.key,
                        } as TrailerItem;
                    }
                } catch {
                    // Skip items without playable trailers
                }
                return null;
            })
        );

        return enriched.filter(Boolean) as TrailerItem[];
    };

    useEffect(() => {
        let cancelled = false;
        const init = async () => {
            setIsInitialLoading(true);
            setIsError(false);
            setActiveIndex(0);
            setActivePlayingId(null);
            setIsPaused(true);
            setIsMuted(true);
            setCurrentTime(0);
            setDuration(0);
            setHasMore(true);
            if (containerRef.current) containerRef.current.scrollTop = 0;

            try {
                pageRef.current = 1;
                let items = await fetchPage(category, 1);
                if (items.length === 0) {
                    items = await fetchPage(category, 2);
                    pageRef.current = 2;
                }
                if (!cancelled) {
                    setTrailers(items);
                    if (items[0]) markSeen(items[0].id);
                }
            } catch (e) {
                console.error("Failed to fetch trailers:", e);
                if (!cancelled) setIsError(true);
            } finally {
                if (!cancelled) setIsInitialLoading(false);
            }
        };
        init();
        return () => {
            cancelled = true;
            if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
        };
    }, [category]);

    const loadMoreTrailers = useCallback(async () => {
        if (isLoadingNextPage || !hasMore || category === "upcoming") return;
        setIsLoadingNextPage(true);
        try {
            const nextPage = pageRef.current + 1;
            const more = await fetchPage(category, nextPage);
            if (more.length > 0) {
                setTrailers((prev) => {
                    const seen = new Set(prev.map((t) => t.id));
                    return [...prev, ...more.filter((m) => !seen.has(m.id))];
                });
                pageRef.current = nextPage;
            } else {
                setHasMore(false);
            }
        } catch {
            // Stop silently on pagination error
        } finally {
            setIsLoadingNextPage(false);
        }
    }, [isLoadingNextPage, hasMore, category]);

    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const container = e.currentTarget;
        if (container.clientHeight <= 0) return;
        const index = Math.round(container.scrollTop / container.clientHeight);
        if (index !== activeIndex && index >= 0 && index < trailers.length) {
            setActiveIndex(index);
            setActivePlayingId(null);
            setIsPaused(true);
            setIsMuted(true);
            setIframeReady(false);
            setCurrentTime(0);
            setDuration(0);
            setPulseIcon(null);
            if (trailers[index]) markSeen(trailers[index].id);
        }

        if (index >= trailers.length - 3 && !isLoadingNextPage && hasMore) {
            loadMoreTrailers();
        }
    };

    const flashPulse = (icon: "play" | "pause") => {
        setPulseIcon(icon);
        if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = setTimeout(() => setPulseIcon(null), 600);
    };

    const handleCardTap = (item: TrailerItem) => {
        if (activePlayingId !== item.id) {
            setActivePlayingId(item.id);
            setIsPaused(false);
            setIsMuted(true);
            setIframeReady(false);
            setCurrentTime(0);
            setDuration(0);
            flashPulse("play");
            return;
        }

        const iframe = iframeRefs.current[item.id];
        if (isPaused) {
            postYouTubeCommand(iframe, "playVideo");
            setIsPaused(false);
            flashPulse("play");
        } else {
            postYouTubeCommand(iframe, "pauseVideo");
            setIsPaused(true);
            flashPulse("pause");
        }
    };

    const handleToggleMute = (item: TrailerItem) => {
        const iframe = iframeRefs.current[item.id];
        const nextMuted = !isMuted;
        setIsMuted(nextMuted);

        if (activePlayingId === item.id) {
            postYouTubeCommand(iframe, nextMuted ? "mute" : "unMute");
        } else if (!nextMuted) {
            setActivePlayingId(item.id);
            setIsPaused(false);
            setIframeReady(false);
        }
    };

    const handleSeek = (item: TrailerItem, targetSeconds: number) => {
        const clamped = Math.max(0, duration > 0 ? Math.min(duration, targetSeconds) : targetSeconds);
        setCurrentTime(clamped);
        postYouTubeCommand(iframeRefs.current[item.id], "seekTo", [clamped, true]);
    };

    const handleToggleFullscreen = (item: TrailerItem) => {
        const next = !isFullscreen;
        setIsFullscreen(next);
        if (next && activePlayingId !== item.id) {
            setActivePlayingId(item.id);
            setIsPaused(false);
            setIframeReady(false);
        }
        if (isAndroid) {
            setAndroidFullscreen(next);
        }
    };

    const handleShare = (item: TrailerItem) => {
        const titleText = item.title || item.name || "Title";
        const shareUrl = `${window.location.origin}/title/${item.id}?type=${item.media_type}`;
        navigator.clipboard
            .writeText(shareUrl)
            .then(() => {
                toast({
                    title: "Link copied",
                    description: `Share link for "${titleText}" copied.`,
                });
            })
            .catch(() => {
                toast({
                    title: "Action failed",
                    description: "Unable to copy link.",
                    variant: "destructive",
                });
            });
    };

    const handleWatchlistToggle = (item: TrailerItem) => {
        const titleText = item.title || item.name || "Untitled";
        const releaseYear = ((item.release_date || item.first_air_date) ?? "").slice(0, 4);
        if (isInWatchlist(item.id)) {
            removeItem(item.id);
            toast({ title: "Removed from Watchlist", description: titleText });
        } else {
            addItem(
                {
                    id: item.id,
                    mediaType: item.media_type,
                    title: titleText,
                    posterPath: item.poster_path,
                    rating: item.vote_average,
                    year: releaseYear,
                    genres: item.genre_ids
                        ? item.genre_ids.map((id) => genresMap[id]).filter(Boolean).slice(0, 3)
                        : [],
                    contentStatus: null,
                },
                "want"
            );
            toast({ title: "Saved to Watchlist", description: titleText });
        }
    };

    const ActionButton = ({
        onClick,
        icon: Icon,
        label,
        active = false,
    }: {
        onClick: () => void;
        icon: React.ComponentType<{ className?: string }>;
        label: string;
        active?: boolean;
    }) => (
        <button
            type="button"
            onClick={(e) => {
                e.stopPropagation();
                onClick();
            }}
            aria-label={label}
            className="flex flex-col items-center gap-1 active:scale-90 transition-transform focus:outline-none"
        >
            <span
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border transition-colors ${
                    active
                        ? "bg-[#F59E0B] border-[#F59E0B] text-[#08090C]"
                        : "bg-[#111318]/85 border-white/15 text-white hover:bg-[#191C24]"
                }`}
            >
                <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${active ? "fill-current" : ""}`} />
            </span>
            <span className="text-[10px] font-semibold text-white/90 tracking-wide drop-shadow">
                {label}
            </span>
        </button>
    );

    return (
        <div className="relative h-[100dvh] w-screen bg-[#08090C] overflow-hidden">
            {!isFullscreen && <Navbar />}

            {/* Category Pill Strip (floats cleanly below Navbar) */}
            {!isFullscreen && (
                <div className="fixed top-[68px] left-0 right-0 z-30 flex items-center gap-2 overflow-x-auto scrollbar-hide px-4 md:justify-center">
                    {PREVIEW_CATEGORIES.map((cat) => {
                        const active = category === cat.id;
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => setCategory(cat.id)}
                                className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors shrink-0 focus:outline-none ${
                                    active
                                        ? "bg-[#F59E0B] border-[#F59E0B] text-[#08090C]"
                                        : "bg-black/65 border-white/15 text-white/90 hover:bg-black/85"
                                }`}
                            >
                                {cat.label}
                            </button>
                        );
                    })}
                </div>
            )}

            {isInitialLoading ? (
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-[#94A3B8]">
                    <Loader2 className="w-8 h-8 text-[#F59E0B] animate-spin" />
                    <span className="font-mono text-xs uppercase tracking-widest">Loading trailers…</span>
                </div>
            ) : isError || trailers.length === 0 ? (
                <div className="h-full w-full flex flex-col items-center justify-center gap-4 px-6 text-center">
                    <AlertCircle className="w-10 h-10 text-[#F59E0B]" />
                    <p className="text-white font-semibold">Couldn't load trailers</p>
                    <button
                        type="button"
                        onClick={() => setCategory(category === "mix" ? "trending" : "mix")}
                        className="px-5 min-h-[42px] rounded-xl bg-[#F59E0B] text-[#08090C] text-xs font-bold"
                    >
                        Try Again
                    </button>
                </div>
            ) : (
                <div
                    ref={containerRef}
                    onScroll={handleScroll}
                    className={`h-[100dvh] w-full scrollbar-hide ${
                        isFullscreen ? "overflow-hidden" : "overflow-y-scroll snap-y snap-mandatory"
                    }`}
                >
                    {trailers.map((item, index) => {
                        const isActive = index === activeIndex;
                        const isPlayingHere = activePlayingId === item.id;
                        const titleText = item.title || item.name || "Untitled";
                        const releaseYear = ((item.release_date || item.first_air_date) ?? "").slice(0, 4);
                        const watchlisted = isInWatchlist(item.id);
                        const itemGenres = item.genre_ids
                            ? item.genre_ids.map((id) => genresMap[id]).filter(Boolean).slice(0, 2)
                            : [];
                        const iframeSrc = `https://www.youtube-nocookie.com/embed/${item.trailerKey}?autoplay=1&mute=1&playsinline=1&controls=0&loop=1&playlist=${item.trailerKey}&enablejsapi=1&modestbranding=1&rel=0&fs=1`;
                        const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

                        return (
                            <section
                                key={item.id}
                                className="relative w-full h-[100dvh] snap-start snap-always shrink-0 overflow-hidden bg-[#08090C]"
                            >
                                <img
                                    src={posterUrl(item.poster_path, "w500")}
                                    alt={titleText}
                                    decoding="async"
                                    className="md:hidden absolute inset-0 w-full h-full object-cover"
                                />
                                <img
                                    src={backdropUrl(item.backdrop_path || item.poster_path, "w1280")}
                                    alt={titleText}
                                    decoding="async"
                                    className="hidden md:block absolute inset-0 w-full h-full object-cover"
                                />

                                {isActive && isPlayingHere && (
                                    <div className="absolute inset-0 bg-black flex items-center justify-center pointer-events-none">
                                        <iframe
                                            ref={(el) => {
                                                iframeRefs.current[item.id] = el;
                                            }}
                                            src={iframeSrc}
                                            title={titleText}
                                            className={
                                                isFullscreen
                                                    ? "w-full h-full border-0 pointer-events-none"
                                                    : "w-full h-full md:max-w-5xl md:aspect-video md:h-auto border-0 pointer-events-none"
                                            }
                                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                                            allowFullScreen
                                            onLoad={() => {
                                                setIframeReady(true);
                                                const iframe = iframeRefs.current[item.id];
                                                try {
                                                    iframe?.contentWindow?.postMessage(
                                                        JSON.stringify({ event: "listening", id: item.id }),
                                                        "*"
                                                    );
                                                } catch {
                                                    // ignore
                                                }
                                                if (!isMuted) {
                                                    postYouTubeCommand(iframe, "unMute");
                                                }
                                            }}
                                        />
                                    </div>
                                )}

                                {!isFullscreen && (
                                    <>
                                        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/30 to-transparent pointer-events-none" />
                                        <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-black/95 via-black/55 to-transparent pointer-events-none" />
                                    </>
                                )}

                                {/* Full-card tap surface */}
                                <button
                                    type="button"
                                    onClick={() => handleCardTap(item)}
                                    aria-label={
                                        !isPlayingHere
                                            ? `Play ${titleText} trailer muted`
                                            : isPaused
                                              ? `Resume ${titleText} trailer`
                                              : `Pause ${titleText} trailer`
                                    }
                                    className="absolute inset-0 z-10 w-full h-full flex items-center justify-center bg-transparent cursor-pointer focus:outline-none"
                                >
                                    {!isPlayingHere && (
                                        <span className="flex flex-col items-center gap-2.5">
                                            <span className="w-16 h-16 rounded-full bg-black/60 border border-white/25 flex items-center justify-center shadow-2xl">
                                                <Play className="w-7 h-7 text-white fill-white ml-1" />
                                            </span>
                                            <span className="px-3 py-1 rounded-full bg-black/65 border border-white/15 font-mono text-[10px] font-semibold uppercase tracking-wider text-white/90">
                                                Tap to play muted
                                            </span>
                                        </span>
                                    )}

                                    {isPlayingHere && !iframeReady && (
                                        <span className="w-14 h-14 rounded-full bg-black/60 flex items-center justify-center">
                                            <Loader2 className="w-7 h-7 text-[#F59E0B] animate-spin" />
                                        </span>
                                    )}

                                    {isPlayingHere && iframeReady && isPaused && (
                                        <span className="w-16 h-16 rounded-full bg-black/65 border border-white/25 flex items-center justify-center">
                                            <Play className="w-7 h-7 text-white fill-white ml-1" />
                                        </span>
                                    )}

                                    {isPlayingHere && iframeReady && !isPaused && pulseIcon === "play" && (
                                        <span className="w-16 h-16 rounded-full bg-black/50 flex items-center justify-center animate-ping">
                                            <Play className="w-7 h-7 text-white fill-white ml-0.5" />
                                        </span>
                                    )}
                                </button>

                                {/* Exit fullscreen floating button */}
                                {isFullscreen && isActive && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleFullscreen(item);
                                        }}
                                        aria-label="Exit fullscreen"
                                        className="absolute top-4 right-4 z-30 h-10 px-3.5 rounded-full bg-black/75 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                    >
                                        <Minimize2 className="w-4 h-4" />
                                        Exit
                                    </button>
                                )}

                                {/* Right Action Rail */}
                                {!isFullscreen && (
                                    <div className="absolute right-3 md:right-6 bottom-28 md:bottom-16 z-20 flex flex-col items-center gap-3.5">
                                        <ActionButton
                                            onClick={() => handleToggleMute(item)}
                                            icon={isMuted ? VolumeX : Volume2}
                                            label={isMuted ? "Unmute" : "Mute"}
                                            active={!isMuted && isPlayingHere}
                                        />
                                        <ActionButton
                                            onClick={() => handleToggleFullscreen(item)}
                                            icon={Maximize2}
                                            label="Full"
                                        />
                                        <ActionButton
                                            onClick={() => handleWatchlistToggle(item)}
                                            icon={Bookmark}
                                            label={watchlisted ? "Saved" : "List"}
                                            active={watchlisted}
                                        />
                                        <ActionButton
                                            onClick={() => handleShare(item)}
                                            icon={Share2}
                                            label="Share"
                                        />
                                        <ActionButton
                                            onClick={() => navigate(`/title/${item.id}?type=${item.media_type}`)}
                                            icon={Info}
                                            label="Details"
                                        />
                                    </div>
                                )}

                                {/* Bottom Metadata + Scrubber / Seek Controls */}
                                {!isFullscreen && (
                                    <div className="absolute left-4 right-16 md:left-10 md:right-28 bottom-24 md:bottom-10 z-20 space-y-2.5 max-w-xl">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="px-2 py-0.5 rounded bg-[#F59E0B] text-[#08090C] font-mono text-[10px] font-bold uppercase tracking-wider">
                                                {item.media_type === "tv" ? "Series" : "Film"}
                                            </span>
                                            {releaseYear && (
                                                <span className="font-mono text-xs text-white/85">{releaseYear}</span>
                                            )}
                                            {item.vote_average > 0 && (
                                                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#FBBF24]">
                                                    <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                                                    {item.vote_average.toFixed(1)}
                                                </span>
                                            )}
                                            {itemGenres.map((g) => (
                                                <span
                                                    key={g}
                                                    className="px-2 py-0.5 rounded-full bg-white/10 text-white/90 text-[10px] font-medium"
                                                >
                                                    {g}
                                                </span>
                                            ))}
                                        </div>

                                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight drop-shadow">
                                            {titleText}
                                        </h2>

                                        {item.overview && (
                                            <p className="text-xs sm:text-sm text-white/80 line-clamp-2 leading-relaxed">
                                                {item.overview}
                                            </p>
                                        )}

                                        {/* Seek / Scrubber Bar when playing */}
                                        {isPlayingHere && iframeReady && (
                                            <div className="flex items-center gap-2 pt-1">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleSeek(item, currentTime - 10);
                                                    }}
                                                    aria-label="Rewind 10 seconds"
                                                    className="w-8 h-8 rounded-full bg-black/65 border border-white/15 text-white flex items-center justify-center hover:bg-black shrink-0"
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                </button>
                                                <input
                                                    type="range"
                                                    min={0}
                                                    max={Math.max(duration, 100)}
                                                    step={1}
                                                    value={Math.min(currentTime, Math.max(duration, 100))}
                                                    onClick={(e) => e.stopPropagation()}
                                                    onChange={(e) => handleSeek(item, Number(e.target.value))}
                                                    aria-label="Seek trailer"
                                                    className="flex-1 h-1.5 accent-[#F59E0B] cursor-pointer bg-white/25 rounded-full"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleSeek(item, currentTime + 10);
                                                    }}
                                                    aria-label="Forward 10 seconds"
                                                    className="w-8 h-8 rounded-full bg-black/65 border border-white/15 text-white flex items-center justify-center hover:bg-black shrink-0"
                                                >
                                                    <RotateCw className="w-3.5 h-3.5" />
                                                </button>
                                                {duration > 0 && (
                                                    <span className="font-mono text-[10px] text-white/80 shrink-0">
                                                        {formatTime(currentTime)}
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        <div className="flex items-center gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    navigate(`/watch/${item.id}?type=${item.media_type}&title=${encodeURIComponent(titleText)}`);
                                                }}
                                                className="min-h-[40px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] text-xs font-bold inline-flex items-center gap-1.5"
                                            >
                                                <Play className="w-3.5 h-3.5 fill-current" />
                                                Watch Now
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    navigate(`/title/${item.id}?type=${item.media_type}`);
                                                }}
                                                className="min-h-[40px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/15 text-white text-xs font-semibold"
                                            >
                                                More Info
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Subtle hairline progress indicator at bottom */}
                                {isPlayingHere && duration > 0 && (
                                    <div className="absolute inset-x-0 bottom-16 md:bottom-0 h-0.5 bg-white/10 z-20 pointer-events-none">
                                        <div
                                            className="h-full bg-[#F59E0B] transition-all duration-300"
                                            style={{ width: `${progressPct}%` }}
                                        />
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default PreviewPage;
