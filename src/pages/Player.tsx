import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle, Home, HardDrive } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getMovieDetails, getTVDetails } from "@/lib/tmdb";
import { Button } from "@/components/ui/button";
import { getOfflineStreamUrl } from "@/lib/downloads/manager";
import { useDownloadStore } from "@/store/downloads";
import VideoPlayer from "@/components/player/VideoPlayer";

const PlayerPage = () => {
    const { id } = useParams<{ id: string }>();
    const [queryParams] = useSearchParams();
    const navigate = useNavigate();

    const mediaType = (queryParams.get("type") ?? "movie") as "movie" | "tv";
    const isMovie = mediaType === "movie";
    const numId = Number(id);
    const season = parseInt(queryParams.get("s") || "1", 10);
    const episode = parseInt(queryParams.get("e") || "1", 10);

    const offlineLibrary = useDownloadStore((state) => state.offlineLibrary);
    const episodeLibrary = useDownloadStore((state) => state.episodeLibrary);

    const containerRef = useRef<HTMLDivElement>(null);
    const [showUI, setShowUI] = useState(true);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [offlineUrl, setOfflineUrl] = useState<string | null>(null);
    const [resolving, setResolving] = useState(true);

    const localTask = useMemo(() => {
        if (!numId || isNaN(numId)) return undefined;
        if (isMovie) {
            return offlineLibrary[numId];
        }
        return episodeLibrary[`${numId}:s${season}e${episode}`];
    }, [isMovie, numId, season, episode, offlineLibrary, episodeLibrary]);

    const filePath = localTask?.filePath;

    const nextEpisodeKey = useMemo(() => {
        if (isMovie || !numId || isNaN(numId)) return undefined;
        const key = `${numId}:s${season}e${episode + 1}`;
        return episodeLibrary[key] ? key : undefined;
    }, [isMovie, numId, season, episode, episodeLibrary]);

    // Optional metadata enrichment — never blocks offline playback if TMDB is unreachable.
    const { data: tmdbData } = useQuery<any>({
        queryKey: ["playerMeta", numId, mediaType],
        queryFn: () => (isMovie ? getMovieDetails(numId) : getTVDetails(numId)),
        enabled: !!numId && !isNaN(numId) && !!import.meta.env.VITE_TMDB_READ_TOKEN,
        retry: 0,
    });

    const title = useMemo(() => {
        if (localTask?.media?.title) return localTask.media.title;
        if (tmdbData) {
            const base = isMovie ? tmdbData.title : tmdbData.name;
            if (!isMovie && base) return `${base} - S${season}:E${episode}`;
            return base || `Title ${numId}`;
        }
        return `Title ${numId}`;
    }, [localTask, tmdbData, isMovie, season, episode, numId]);

    useEffect(() => {
        let cancelled = false;
        setResolving(true);

        const resolveUrl = async () => {
            if (!numId || isNaN(numId)) {
                if (!cancelled) {
                    setOfflineUrl(null);
                    setResolving(false);
                }
                return;
            }
            const url = await getOfflineStreamUrl(
                numId,
                isMovie ? undefined : season,
                isMovie ? undefined : episode
            );
            if (!cancelled) {
                setOfflineUrl(url);
                setResolving(false);
            }
        };

        resolveUrl();
        return () => {
            cancelled = true;
        };
    }, [numId, isMovie, season, episode, filePath]);

    const handleMouseMove = useCallback(() => {
        setShowUI(true);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setShowUI(false), 3000);
    }, []);

    useEffect(() => {
        window.addEventListener("mousemove", handleMouseMove);
        handleMouseMove();
        return () => {
            window.removeEventListener("mousemove", handleMouseMove);
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [handleMouseMove]);

    if (resolving) {
        return (
            <div className="w-screen h-screen bg-[#0D0D0D] flex items-center justify-center text-white gap-3">
                <div className="w-8 h-8 rounded-full border-2 border-[#E50914] border-t-transparent animate-spin" />
                <span className="font-black text-xs uppercase tracking-widest animate-pulse">
                    Loading local media...
                </span>
            </div>
        );
    }

    return (
        <div ref={containerRef} className="relative w-screen h-screen bg-black overflow-hidden font-sans">
            {/* Safe Top Bar */}
            <div
                className={`absolute top-0 left-0 right-0 h-24 z-[100] px-6 pt-4 flex items-start justify-between transition-all duration-500 bg-gradient-to-b from-black/90 via-black/40 to-transparent pointer-events-none ${
                    showUI ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-full"
                }`}
            >
                <div className="flex items-start gap-4 pointer-events-auto">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => (window.history.length > 2 ? navigate(-1) : navigate(`/title/${numId}?type=${mediaType}`))}
                        className="rounded-full bg-white/5 hover:bg-white/10 text-white mt-1"
                        title="Go Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => navigate("/")}
                        className="rounded-full bg-white/5 hover:bg-white/10 text-white mt-1"
                        title="Go Home"
                    >
                        <Home className="w-5 h-5" />
                    </Button>
                    <div className="flex flex-col">
                        <h1 className="text-white font-bold text-lg leading-tight">{title}</h1>
                        <span className="text-white/40 text-[10px] uppercase tracking-widest">
                            Local Library Playback
                        </span>
                    </div>
                </div>
            </div>

            {/* Content Area */}
            <div className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden">
                {!offlineUrl ? (
                    <div className="flex flex-col items-center justify-center text-center p-8 gap-6 max-w-lg">
                        <div className="p-4 rounded-full bg-yellow-500/10 border border-yellow-500/20">
                            {localTask ? (
                                <AlertTriangle className="w-10 h-10 text-yellow-500" />
                            ) : (
                                <HardDrive className="w-10 h-10 text-[#AEAEB2]" />
                            )}
                        </div>
                        <div>
                            <h2 className="text-white text-xl font-bold mb-2">
                                No local file in your library
                            </h2>
                            <p className="text-[#AEAEB2] text-sm">
                                Add this {isMovie ? "movie" : "episode"} to your StreamVault library folder and scan it from Library to watch offline.
                            </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-3">
                            <Button
                                onClick={() => navigate(`/title/${numId}?type=${mediaType}`)}
                                className="bg-[#E50914] hover:bg-[#B00610] rounded-full px-6"
                            >
                                View Title Details
                            </Button>
                            <Button
                                onClick={() => navigate("/downloads")}
                                variant="outline"
                                className="border-[#3A3A3C] text-white hover:bg-white/5 rounded-full px-6"
                            >
                                Open Library
                            </Button>
                        </div>
                    </div>
                ) : (
                    <VideoPlayer
                        mediaId={numId}
                        offlineSrc={offlineUrl}
                        filePath={filePath}
                        nextEpisodeKey={nextEpisodeKey}
                        title={title}
                        containerRef={containerRef}
                    />
                )}
            </div>
        </div>
    );
};

export default PlayerPage;
