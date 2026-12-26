import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle, Home, HardDrive, Film } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getMovieDetails, getTVDetails, hasTmdbToken } from "@/lib/tmdb";
import { Button } from "@/components/ui/button";
import { getOfflineStreamUrl } from "@/lib/downloads/manager";
import { getLocalSessionFile } from "@/lib/downloads/local-session";
import { useDownloadStore } from "@/store/downloads";
import { resolveArchiveStream, type ArchiveSubtitleTrack } from "@/lib/providers/internet-archive";
import VideoPlayer from "@/components/player/VideoPlayer";

const PlayerPage = () => {
    const { id } = useParams<{ id: string }>();
    const [queryParams] = useSearchParams();
    const navigate = useNavigate();

    const iaId = queryParams.get("ia")?.trim() || null;
    const iaTitle = queryParams.get("title")?.trim() || null;
    const localKey = queryParams.get("localKey")?.trim() || null;
    const isArchive = Boolean(iaId);
    const isLocalSession = Boolean(localKey);

    const mediaType = (queryParams.get("type") ?? "movie") as "movie" | "tv";
    const isMovie = mediaType === "movie";
    const numId = isArchive || isLocalSession ? 0 : Number(id);
    const season = parseInt(queryParams.get("s") || "1", 10);
    const episode = parseInt(queryParams.get("e") || "1", 10);

    const offlineLibrary = useDownloadStore((state) => state.offlineLibrary);
    const episodeLibrary = useDownloadStore((state) => state.episodeLibrary);

    const containerRef = useRef<HTMLDivElement>(null);
    const [showUI, setShowUI] = useState(true);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [streamUrl, setStreamUrl] = useState<string | null>(null);
    const [archiveTitle, setArchiveTitle] = useState<string | null>(null);
    const [localTitle, setLocalTitle] = useState<string | null>(null);
    const [archiveSubtitles, setArchiveSubtitles] = useState<ArchiveSubtitleTrack[]>([]);
    const [archiveError, setArchiveError] = useState<string | null>(null);
    const [resolving, setResolving] = useState(true);

    const localTask = useMemo(() => {
        if (isArchive || isLocalSession || !numId || isNaN(numId)) return undefined;
        if (isMovie) {
            return offlineLibrary[numId];
        }
        return episodeLibrary[`${numId}:s${season}e${episode}`];
    }, [isArchive, isLocalSession, isMovie, numId, season, episode, offlineLibrary, episodeLibrary]);

    const filePath = isArchive
        ? `ia:${iaId}`
        : isLocalSession
          ? `device:${localTitle ?? localKey}`
          : localTask?.filePath;

    const nextEpisodeKey = useMemo(() => {
        if (isArchive || isLocalSession || isMovie || !numId || isNaN(numId)) return undefined;
        const key = `${numId}:s${season}e${episode + 1}`;
        return episodeLibrary[key] ? key : undefined;
    }, [isArchive, isLocalSession, isMovie, numId, season, episode, episodeLibrary]);

    // Optional metadata enrichment — never blocks offline playback if TMDB is unreachable.
    const { data: tmdbData } = useQuery<any>({
        queryKey: ["playerMeta", numId, mediaType],
        queryFn: () => (isMovie ? getMovieDetails(numId) : getTVDetails(numId)),
        enabled: !isArchive && !isLocalSession && !!numId && !isNaN(numId) && hasTmdbToken(),
        retry: 0,
    });

    const title = useMemo(() => {
        if (isLocalSession) return localTitle || "Device Video";
        if (isArchive) return iaTitle || archiveTitle || iaId || "Public Domain Classic";
        if (localTask?.media?.title) return localTask.media.title;
        if (tmdbData) {
            const base = isMovie ? tmdbData.title : tmdbData.name;
            if (!isMovie && base) return `${base} - S${season}:E${episode}`;
            return base || `Title ${numId}`;
        }
        return `Title ${numId}`;
    }, [isLocalSession, localTitle, isArchive, iaTitle, archiveTitle, iaId, localTask, tmdbData, isMovie, season, episode, numId]);

    useEffect(() => {
        let cancelled = false;
        setResolving(true);
        setArchiveError(null);
        setArchiveSubtitles([]);

        const resolveUrl = async () => {
            if (isLocalSession && localKey) {
                const entry = getLocalSessionFile(localKey);
                if (!cancelled) {
                    if (entry) {
                        setStreamUrl(entry.url);
                        setLocalTitle(entry.title);
                    } else {
                        setStreamUrl(null);
                        setLocalTitle(null);
                    }
                    setResolving(false);
                }
                return;
            }

            if (isArchive && iaId) {
                try {
                    const resolved = await resolveArchiveStream(iaId);
                    if (!cancelled) {
                        if (resolved) {
                            setStreamUrl(resolved.streamUrl);
                            setArchiveTitle(resolved.title);
                            setArchiveSubtitles(resolved.subtitles);
                        } else {
                            setStreamUrl(null);
                            setArchiveError("No browser-playable MP4 or WebM file was found for this item.");
                        }
                        setResolving(false);
                    }
                } catch (err) {
                    if (!cancelled) {
                        setStreamUrl(null);
                        setArchiveError(err instanceof Error ? err.message : String(err));
                        setResolving(false);
                    }
                }
                return;
            }

            if (!numId || isNaN(numId)) {
                if (!cancelled) {
                    setStreamUrl(null);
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
                setStreamUrl(url);
                setResolving(false);
            }
        };

        resolveUrl();
        return () => {
            cancelled = true;
        };
    }, [isLocalSession, localKey, isArchive, iaId, numId, isMovie, season, episode, localTask?.filePath]);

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
                    {isArchive
                        ? "Loading public-domain stream..."
                        : isLocalSession
                          ? "Opening device video..."
                          : "Loading local media..."}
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
                        onClick={() =>
                            window.history.length > 2
                                ? navigate(-1)
                                : navigate(
                                      isArchive
                                          ? "/archive"
                                          : isLocalSession
                                            ? "/downloads"
                                            : `/title/${numId}?type=${mediaType}`
                                  )
                        }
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
                            {isArchive
                                ? "Public Domain · Internet Archive"
                                : isLocalSession
                                  ? "Device Video Playback"
                                  : "Local Library Playback"}
                        </span>
                    </div>
                </div>
            </div>

            {/* Content Area */}
            <div className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden">
                {!streamUrl ? (
                    <div className="flex flex-col items-center justify-center text-center p-8 gap-6 max-w-lg">
                        <div className="p-4 rounded-full bg-yellow-500/10 border border-yellow-500/20">
                            {isArchive ? (
                                <Film className="w-10 h-10 text-[#34C759]" />
                            ) : localTask ? (
                                <AlertTriangle className="w-10 h-10 text-yellow-500" />
                            ) : (
                                <HardDrive className="w-10 h-10 text-[#AEAEB2]" />
                            )}
                        </div>
                        <div>
                            <h2 className="text-white text-xl font-bold mb-2">
                                {isArchive
                                    ? "Could not play this Archive item"
                                    : isLocalSession
                                      ? "Video session expired"
                                      : "No local file in your library"}
                            </h2>
                            <p className="text-[#AEAEB2] text-sm">
                                {isArchive
                                    ? archiveError || "Internet Archive did not return a playable video file for this title."
                                    : isLocalSession
                                      ? "Pick the video file again from Library to resume playback on this device."
                                      : `Add this ${isMovie ? "movie" : "episode"} to your StreamVault library folder and scan it from Library to watch offline.`}
                            </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-3">
                            {isArchive ? (
                                <Button
                                    onClick={() => navigate("/archive")}
                                    className="bg-[#34C759] hover:bg-[#28a745] text-black font-bold rounded-full px-6"
                                >
                                    Back to Classics
                                </Button>
                            ) : isLocalSession ? (
                                <Button
                                    onClick={() => navigate("/downloads")}
                                    className="bg-[#E50914] hover:bg-[#B00610] text-white rounded-full px-6"
                                >
                                    Open Library
                                </Button>
                            ) : (
                                <>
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
                                </>
                            )}
                        </div>
                    </div>
                ) : (
                    <VideoPlayer
                        mediaId={numId}
                        offlineSrc={streamUrl}
                        filePath={filePath}
                        nextEpisodeKey={nextEpisodeKey}
                        title={title}
                        containerRef={containerRef}
                        isRemoteStream={isArchive || isLocalSession}
                        externalSubtitles={isArchive ? archiveSubtitles : []}
                    />
                )}
            </div>
        </div>
    );
};

export default PlayerPage;
