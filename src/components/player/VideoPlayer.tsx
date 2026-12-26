import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Play,
    Pause,
    SkipBack,
    SkipForward,
    Volume2,
    VolumeX,
    Maximize,
    Minimize,
    ExternalLink,
    ArrowRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useSettingsStore, type PreferredExternalPlayer } from '@/store/settings';
import { buildLocalMediaUrl, ensureProxyConfig } from '@/lib/downloads/manager';
import { isDesktopTauri, openExternalPlayer as launchExternalPlayer } from '@/lib/platform';
import { useToast } from '@/hooks/use-toast';

interface ExternalSubtitleTrack {
    label: string;
    src: string;
}

interface VideoPlayerProps {
    mediaId: number;
    offlineSrc: string;
    title: string;
    containerRef: React.RefObject<HTMLDivElement>;
    filePath?: string;
    nextEpisodeKey?: string;
    isRemoteStream?: boolean;
    externalSubtitles?: ExternalSubtitleTrack[];
}

const formatTime = (time: number) => {
    if (isNaN(time) || !isFinite(time)) return "00:00";
    const hours = Math.floor(time / 3600);
    const minutes = Math.floor((time % 3600) / 60);
    const seconds = Math.floor(time % 60);
    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

const fileBasename = (path: string) => {
    const parts = path.split(/[/\\]/);
    return parts[parts.length - 1] || path;
};

export default function VideoPlayer({
    mediaId,
    offlineSrc,
    title,
    containerRef,
    filePath,
    nextEpisodeKey,
    isRemoteStream = false,
    externalSubtitles = [],
}: VideoPlayerProps) {
    const navigate = useNavigate();
    const { toast } = useToast();
    const videoRef = useRef<HTMLVideoElement>(null);
    const scrubberRef = useRef<HTMLDivElement>(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(1);
    const [isMuted, setIsMuted] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const isFullscreenRef = useRef(false);

    useEffect(() => {
        isFullscreenRef.current = isFullscreen;
    }, [isFullscreen]);

    const [isBuffering, setIsBuffering] = useState(false);
    const [playbackRate, setPlaybackRate] = useState(1);
    const [showControls, setShowControls] = useState(true);
    const [showSpeedMenu, setShowSpeedMenu] = useState(false);
    const [playbackFailed, setPlaybackFailed] = useState(false);

    const [showPlayAnim, setShowPlayAnim] = useState(false);
    const [playAnimType, setPlayAnimType] = useState<'play' | 'pause'>('play');

    const [isDragging, setIsDragging] = useState(false);
    const [hoverTime, setHoverTime] = useState<number | null>(null);
    const [hoverPos, setHoverPos] = useState(0);

    const [showNextOverlay, setShowNextOverlay] = useState(false);
    const [nextCountdown, setNextCountdown] = useState(5);
    const nextTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const [subtitles, setSubtitles] = useState<string[]>([]);
    const [showPlayerModal, setShowPlayerModal] = useState(false);
    const {
        preferredExternalPlayer,
        customPlayerPath,
        setPreferredExternalPlayer,
        setCustomPlayerPath,
    } = useSettingsStore();

    const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setPlaybackFailed(false);
    }, [offlineSrc, filePath]);

    useEffect(() => {
        return () => {
            if (nextTimerRef.current) clearInterval(nextTimerRef.current);
            if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
        };
    }, []);

    const openExternalPlayer = async (playerType: PreferredExternalPlayer, customPath?: string) => {
        if (!isDesktopTauri || isRemoteStream) return;
        try {
            await launchExternalPlayer(mediaId, filePath || null, playerType, customPath);
            toast({
                title: "External Player Launched",
                description: `Started ${playerType === 'system' ? 'System Default' : playerType.toUpperCase()} player.`,
            });
        } catch (e: unknown) {
            console.error("Failed to open in external player", e);
            toast({
                title: "Launch Failure",
                description: e instanceof Error ? e.message : String(e),
                variant: "destructive",
            });
        }
    };

    const handlePointerMove = useCallback(() => {
        setShowControls(true);
        if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
        controlsTimerRef.current = setTimeout(() => {
            if (!isDragging && isPlaying) {
                setShowControls(false);
                setShowSpeedMenu(false);
            }
        }, 3000);
    }, [isDragging, isPlaying]);

    useEffect(() => {
        handlePointerMove();
        return () => {
            if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
        };
    }, [handlePointerMove]);

    // Subtitle discovery for local files
    useEffect(() => {
        if (!filePath || !isDesktopTauri || isRemoteStream) {
            setSubtitles([]);
            return;
        }
        let cancelled = false;
        const scanSubtitles = async () => {
            try {
                await ensureProxyConfig();
                const { invoke } = await import('@tauri-apps/api/core');
                const subs = await invoke<string[]>('find_subtitle_files', { filePath });
                if (!cancelled) setSubtitles(subs);
            } catch (e) {
                console.error("Failed to find subtitles:", e);
            }
        };
        scanSubtitles();
        return () => {
            cancelled = true;
        };
    }, [filePath, isRemoteStream]);

    // Auto-resume load
    useEffect(() => {
        if (!filePath || !videoRef.current) return;
        const savedTimeStr = localStorage.getItem(`resume:${filePath}`);
        if (savedTimeStr) {
            videoRef.current.dataset.resumeTime = savedTimeStr;
        } else {
            delete videoRef.current.dataset.resumeTime;
        }
    }, [filePath, offlineSrc]);

    // Auto-resume save every 5s while playing
    useEffect(() => {
        if (!filePath) return;
        const resumeKey = `resume:${filePath}`;
        const lastWatchedKey = `lastWatched:${filePath}`;
        const interval = setInterval(() => {
            const video = videoRef.current;
            if (video && !video.paused && isFinite(video.duration)) {
                const ct = video.currentTime;
                const dur = video.duration;
                if (ct > 30 && dur - ct > 60) {
                    localStorage.setItem(resumeKey, ct.toString());
                    localStorage.setItem(lastWatchedKey, Date.now().toString());
                } else if (dur - ct <= 60) {
                    localStorage.removeItem(resumeKey);
                    localStorage.removeItem(lastWatchedKey);
                }
            }
        }, 5000);
        return () => clearInterval(interval);
    }, [filePath]);

    const togglePlay = () => {
        if (!videoRef.current) return;
        if (videoRef.current.paused) {
            videoRef.current.play().catch(() => setPlaybackFailed(true));
            setPlayAnimType('play');
        } else {
            videoRef.current.pause();
            setPlayAnimType('pause');
        }
        setShowPlayAnim(true);
        setTimeout(() => setShowPlayAnim(false), 500);
    };

    const handleTimeUpdate = () => {
        const video = videoRef.current;
        if (!video || isDragging || !video.duration) return;
        const ct = video.currentTime;
        setCurrentTime(ct);
        setProgress((ct / video.duration) * 100);
    };

    const handleLoadedMetadata = () => {
        const video = videoRef.current;
        if (!video) return;
        const dur = video.duration;
        setDuration(dur);
        if (filePath && isFinite(dur)) {
            localStorage.setItem(`duration:${filePath}`, dur.toString());
        }
        const savedTime = video.dataset.resumeTime;
        if (savedTime) {
            const st = parseFloat(savedTime);
            if (st > 30 && dur - st > 60) {
                video.currentTime = st;
            }
        }
    };

    const playNextEpisode = () => {
        if (nextTimerRef.current) clearInterval(nextTimerRef.current);
        const match = nextEpisodeKey?.match(/(\d+):s(\d+)e(\d+)/);
        if (match) {
            const showId = match[1];
            const season = match[2];
            const episode = match[3];
            navigate(`/watch/${showId}?type=tv&s=${season}&e=${episode}&offline=true`);
        }
    };

    const handleVideoEnd = () => {
        if (!nextEpisodeKey) return;
        setShowNextOverlay(true);
        setNextCountdown(5);
        if (nextTimerRef.current) clearInterval(nextTimerRef.current);
        nextTimerRef.current = setInterval(() => {
            setNextCountdown((prev) => {
                if (prev <= 1) {
                    playNextEpisode();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
    };

    const cancelNextEpisode = () => {
        if (nextTimerRef.current) clearInterval(nextTimerRef.current);
        setShowNextOverlay(false);
    };

    const seekToPointer = (clientX: number) => {
        if (!scrubberRef.current || !videoRef.current || !videoRef.current.duration) return;
        const rect = scrubberRef.current.getBoundingClientRect();
        const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        setProgress(pos * 100);
        const newTime = pos * videoRef.current.duration;
        setCurrentTime(newTime);
        videoRef.current.currentTime = newTime;
    };

    const handleScrubberPointerDown = (e: React.PointerEvent) => {
        setIsDragging(true);
        seekToPointer(e.clientX);
    };

    const handleScrubberPointerMove = (e: React.PointerEvent) => {
        if (!scrubberRef.current || !videoRef.current || !videoRef.current.duration) return;
        const rect = scrubberRef.current.getBoundingClientRect();
        const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        setHoverPos(pos * 100);
        setHoverTime(pos * videoRef.current.duration);
        if (isDragging) seekToPointer(e.clientX);
    };

    useEffect(() => {
        const handleGlobalPointerUp = () => setIsDragging(false);
        const handleGlobalPointerMove = (e: PointerEvent) => {
            if (isDragging) seekToPointer(e.clientX);
        };
        window.addEventListener('pointerup', handleGlobalPointerUp);
        if (isDragging) window.addEventListener('pointermove', handleGlobalPointerMove);
        return () => {
            window.removeEventListener('pointerup', handleGlobalPointerUp);
            window.removeEventListener('pointermove', handleGlobalPointerMove);
        };
    }, [isDragging]);

    const toggleFullscreen = useCallback(async () => {
        if (isDesktopTauri) {
            try {
                const { getCurrentWindow } = await import('@tauri-apps/api/window');
                const appWindow = getCurrentWindow();
                const nextFS = !isFullscreenRef.current;

                if (nextFS) {
                    await appWindow.setDecorations(false);
                    await appWindow.setFullscreen(true);
                } else {
                    await appWindow.setFullscreen(false);
                    await appWindow.setDecorations(true);
                }

                setIsFullscreen(nextFS);
                isFullscreenRef.current = nextFS;
                document.body.classList.toggle('is-fullscreen', nextFS);
                window.dispatchEvent(new CustomEvent("tauri-fullscreen", { detail: { fullscreen: nextFS } }));
            } catch (err) {
                console.error("Tauri setFullscreen failed:", err);
            }
        } else {
            if (!document.fullscreenElement && containerRef.current) {
                containerRef.current.requestFullscreen().catch(console.error);
                setIsFullscreen(true);
                isFullscreenRef.current = true;
            } else if (document.exitFullscreen) {
                document.exitFullscreen().catch(console.error);
                setIsFullscreen(false);
                isFullscreenRef.current = false;
            }
        }
    }, [containerRef]);

    useEffect(() => {
        let unlisten: (() => void) | null = null;

        const updateStates = async () => {
            if (isDesktopTauri) {
                try {
                    const { getCurrentWindow } = await import('@tauri-apps/api/window');
                    const appWindow = getCurrentWindow();
                    const isFS = await appWindow.isFullscreen();
                    setIsFullscreen(isFS);
                    isFullscreenRef.current = isFS;
                    document.body.classList.toggle('is-fullscreen', isFS);
                } catch (e) {
                    console.error("Failed to check fullscreen state in Player:", e);
                }
            } else {
                const isFS = !!document.fullscreenElement;
                setIsFullscreen(isFS);
                isFullscreenRef.current = isFS;
            }
        };

        const handleTauriFullscreen = (e: Event) => {
            const customEvent = e as CustomEvent<{ fullscreen: boolean }>;
            const isFS = !!customEvent.detail?.fullscreen;
            setIsFullscreen(isFS);
            isFullscreenRef.current = isFS;
            document.body.classList.toggle('is-fullscreen', isFS);
        };

        if (isDesktopTauri) {
            const setupListener = async () => {
                try {
                    const { getCurrentWindow } = await import('@tauri-apps/api/window');
                    const appWindow = getCurrentWindow();
                    await updateStates();
                    unlisten = await appWindow.onResized(updateStates);
                } catch (e) {
                    console.error("Failed to setup Tauri resize listener:", e);
                }
            };
            setupListener();
        } else {
            document.addEventListener('fullscreenchange', updateStates);
        }

        window.addEventListener('resize', updateStates);
        window.addEventListener('tauri-fullscreen', handleTauriFullscreen);

        return () => {
            if (unlisten) unlisten();
            document.removeEventListener('fullscreenchange', updateStates);
            window.removeEventListener('resize', updateStates);
            window.removeEventListener('tauri-fullscreen', handleTauriFullscreen);
        };
    }, []);

    const toggleMute = () => {
        if (!videoRef.current) return;
        const newMuted = !videoRef.current.muted;
        videoRef.current.muted = newMuted;
        setIsMuted(newMuted);
        if (!newMuted && volume === 0) setVolume(1);
    };

    const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = parseFloat(e.target.value);
        setVolume(val);
        if (videoRef.current) {
            videoRef.current.volume = val;
            videoRef.current.muted = val === 0;
            setIsMuted(val === 0);
        }
    };

    const togglePiP = async () => {
        if (!videoRef.current) return;
        if (document.pictureInPictureElement) {
            await document.exitPictureInPicture();
        } else {
            await videoRef.current.requestPictureInPicture();
        }
    };

    const skip = (seconds: number) => {
        if (videoRef.current) {
            videoRef.current.currentTime += seconds;
        }
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            const key = e.key.toLowerCase();

            switch (key) {
                case 'escape':
                    if (isFullscreenRef.current) {
                        e.preventDefault();
                        toggleFullscreen();
                    }
                    break;
                case ' ':
                case 'k':
                    e.preventDefault();
                    togglePlay();
                    break;
                case 'm':
                    e.preventDefault();
                    toggleMute();
                    break;
                case 'f':
                    e.preventDefault();
                    toggleFullscreen();
                    break;
                case 'p':
                    e.preventDefault();
                    togglePiP();
                    break;
                case 'arrowleft':
                    e.preventDefault();
                    skip(-10);
                    break;
                case 'arrowright':
                    e.preventDefault();
                    skip(10);
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [toggleFullscreen]);

    if (playbackFailed) {
        if (isRemoteStream) {
            const isDeviceVideo = Boolean(filePath?.startsWith("device:"));
            return (
                <div className="flex flex-col items-center justify-center text-center p-8 gap-6 w-full h-full bg-[#0D0D0D]">
                    <div className="p-4 rounded-full bg-red-500/10 border border-red-500/20">
                        <ExternalLink className="w-12 h-12 text-[#E50914]" />
                    </div>
                    <div>
                        <h2 className="text-white text-2xl font-black tracking-tight mb-2">
                            {isDeviceVideo ? "Could Not Play Device Video" : "Stream Unavailable"}
                        </h2>
                        <p className="text-[#AEAEB2] text-sm max-w-md mx-auto">
                            {isDeviceVideo
                                ? "This video format or codec is not supported by your device WebView. Try an MP4 or WebM file."
                                : "The built-in player could not load this stream. Check your connection or try another title."}
                        </p>
                    </div>
                    <Button
                        onClick={() => navigate(isDeviceVideo ? '/downloads' : '/archive')}
                        className={
                            isDeviceVideo
                                ? "bg-[#E50914] hover:bg-[#B00610] text-white font-bold rounded-full px-6"
                                : "bg-[#34C759] hover:bg-[#28a745] text-black font-bold rounded-full px-6"
                        }
                    >
                        {isDeviceVideo ? "Back to Library" : "Back to Classics"}
                    </Button>
                </div>
            );
        }

        return (
            <div className="flex flex-col items-center justify-center text-center p-8 gap-6 w-full h-full bg-[#0D0D0D]">
                <div className="p-4 rounded-full bg-red-500/10 border border-red-500/20">
                    <ExternalLink className="w-12 h-12 text-[#E50914]" />
                </div>
                <div>
                    <h2 className="text-white text-2xl font-black tracking-tight mb-2">
                        Format Not Supported Built-In
                    </h2>
                    <p className="text-[#AEAEB2] text-sm max-w-md mx-auto">
                        The built-in player could not decode "{title}". Open it in VLC, MPV, or your system default media player instead.
                    </p>
                </div>

                {isDesktopTauri && (
                    <div className="flex flex-col gap-3 w-full max-w-sm">
                        <Button
                            onClick={() => openExternalPlayer('vlc')}
                            className="bg-[#E50914] hover:bg-[#B00610] text-white rounded-xl py-6 font-bold flex items-center justify-center gap-2 shadow-lg"
                        >
                            <span>Open in VLC Media Player</span>
                            <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full uppercase">Best</span>
                        </Button>

                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                variant="outline"
                                onClick={() => openExternalPlayer('mpv')}
                                className="border-[#3A3A3C] hover:bg-[#1C1C1E] text-white rounded-xl py-5 text-xs font-bold"
                            >
                                Open in MPV
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => openExternalPlayer('system')}
                                className="border-[#3A3A3C] hover:bg-[#1C1C1E] text-white rounded-xl py-5 text-xs font-bold"
                            >
                                System Default
                            </Button>
                        </div>

                        <Button
                            variant="ghost"
                            onClick={async () => {
                                try {
                                    const { invoke } = await import("@tauri-apps/api/core");
                                    const result = await invoke<string | null>("browse_custom_player");
                                    if (result) {
                                        setCustomPlayerPath(result);
                                        setPreferredExternalPlayer("custom");
                                        openExternalPlayer('custom', result);
                                    }
                                } catch (err) {
                                    console.error(err);
                                }
                            }}
                            className="text-[#AEAEB2] hover:text-white text-xs"
                        >
                            {customPlayerPath
                                ? `Open in Custom Player (${fileBasename(customPlayerPath)})`
                                : "Choose Custom Player Executable..."}
                        </Button>

                        <Button
                            variant="link"
                            onClick={() => navigate('/settings')}
                            className="text-[#636366] hover:text-[#AEAEB2] text-[11px]"
                        >
                            Configure default external player in Settings
                        </Button>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div
            className="w-full h-full relative group bg-black overflow-hidden"
            onPointerMove={handlePointerMove}
            onPointerLeave={() => {
                if (isPlaying && !isDragging) setShowControls(false);
            }}
            onDoubleClick={toggleFullscreen}
        >
            {isBuffering && (
                <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none">
                    <div className="w-16 h-16 rounded-full border-4 border-[#E50914] border-t-transparent animate-spin opacity-80" />
                </div>
            )}

            {showPlayAnim && (
                <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                    <div className="animate-ping-once bg-black/40 rounded-full p-6 backdrop-blur-sm">
                        {playAnimType === 'play' ? (
                            <Play className="w-12 h-12 text-white fill-white" />
                        ) : (
                            <Pause className="w-12 h-12 text-white fill-white" />
                        )}
                    </div>
                </div>
            )}

            {showNextOverlay && (
                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/80">
                    <h3 className="text-white text-2xl font-bold mb-6">Up Next</h3>
                    <div className="relative w-24 h-24 flex items-center justify-center mb-8">
                        <svg className="absolute inset-0 w-full h-full transform -rotate-90">
                            <circle cx="48" cy="48" r="45" stroke="#3A3A3C" strokeWidth="6" fill="none" />
                            <circle
                                cx="48"
                                cy="48"
                                r="45"
                                stroke="#E50914"
                                strokeWidth="6"
                                fill="none"
                                strokeDasharray="283"
                                strokeDashoffset={283 - (283 * nextCountdown) / 5}
                                className="transition-all duration-1000 linear"
                            />
                        </svg>
                        <span className="text-white text-3xl font-bold">{nextCountdown}</span>
                    </div>
                    <div className="flex gap-4">
                        <Button onClick={playNextEpisode} className="bg-[#E50914] hover:bg-[#B00610] text-white px-8 rounded-full">
                            Play Now
                        </Button>
                        <Button onClick={cancelNextEpisode} variant="outline" className="text-white border-white/20 hover:bg-white/10 px-8 rounded-full">
                            Cancel
                        </Button>
                    </div>
                </div>
            )}

            <video
                ref={videoRef}
                src={offlineSrc}
                crossOrigin={isRemoteStream && externalSubtitles.length > 0 ? "anonymous" : undefined}
                className="w-full h-full"
                onClick={togglePlay}
                onDoubleClick={toggleFullscreen}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onCanPlay={() => setIsBuffering(false)}
                onWaiting={() => setIsBuffering(true)}
                onEnded={handleVideoEnd}
                onError={() => setPlaybackFailed(true)}
            >
                {isRemoteStream
                    ? externalSubtitles.map((sub) => (
                        <track
                            key={sub.src}
                            kind="subtitles"
                            src={sub.src}
                            label={sub.label}
                        />
                    ))
                    : subtitles.map((sub) => (
                        <track
                            key={sub}
                            kind="subtitles"
                            src={buildLocalMediaUrl(sub)}
                            label={fileBasename(sub)}
                        />
                    ))}
            </video>

            {/* Controls Overlay */}
            <div
                className={`absolute inset-0 pointer-events-none transition-opacity duration-300 flex flex-col justify-end ${
                    showControls ? 'opacity-100' : 'opacity-0'
                }`}
                style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 30%, transparent 100%)' }}
            >
                <div className="pointer-events-auto p-4 flex flex-col gap-2">
                    {nextEpisodeKey && showControls && !showNextOverlay && (
                        <div className="absolute top-6 right-6 pointer-events-auto">
                            <Button
                                onClick={playNextEpisode}
                                className="bg-black/60 hover:bg-[#E50914] border border-white/10 text-white backdrop-blur-md rounded-lg gap-2 transition-colors"
                            >
                                Next Episode <ArrowRight className="w-4 h-4" />
                            </Button>
                        </div>
                    )}

                    {/* Scrubber Bar */}
                    <div
                        className="w-full h-8 flex items-center cursor-pointer group relative"
                        ref={scrubberRef}
                        onPointerDown={handleScrubberPointerDown}
                        onPointerMove={handleScrubberPointerMove}
                        onPointerLeave={() => setHoverTime(null)}
                    >
                        {hoverTime !== null && (
                            <div
                                className="absolute bottom-full mb-2 bg-[#1C1C1E] text-white text-xs px-2 py-1 rounded pointer-events-none transform -translate-x-1/2 shadow-lg border border-[#3A3A3C]"
                                style={{ left: `${hoverPos}%` }}
                            >
                                {formatTime(hoverTime)}
                            </div>
                        )}
                        <div className="w-full bg-white/20 h-1 group-hover:h-2 transition-all rounded-full relative">
                            {hoverTime !== null && (
                                <div
                                    className="absolute top-0 left-0 h-full bg-white/40 rounded-full"
                                    style={{ width: `${hoverPos}%` }}
                                />
                            )}
                            <div
                                className="absolute top-0 left-0 h-full bg-[#E50914] rounded-full"
                                style={{ width: `${progress}%` }}
                            >
                                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full opacity-0 group-hover:opacity-100 transform translate-x-1/2 shadow" />
                            </div>
                        </div>
                    </div>

                    {/* Controls Row */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <button onClick={togglePlay} className="text-white hover:text-[#E50914] transition-colors" aria-label={isPlaying ? "Pause" : "Play"}>
                                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current" />}
                            </button>
                            <button onClick={() => skip(-10)} className="text-white hover:text-white/70 transition-colors" aria-label="Back 10 seconds">
                                <SkipBack className="w-5 h-5" />
                            </button>
                            <button onClick={() => skip(10)} className="text-white hover:text-white/70 transition-colors" aria-label="Forward 10 seconds">
                                <SkipForward className="w-5 h-5" />
                            </button>

                            <div className="flex items-center gap-2 group/volume relative">
                                <button onClick={toggleMute} className="text-white hover:text-white/70 transition-colors" aria-label={isMuted ? "Unmute" : "Mute"}>
                                    {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                                </button>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    value={isMuted ? 0 : volume}
                                    onChange={handleVolumeChange}
                                    className="w-0 opacity-0 group-hover/volume:w-20 group-hover/volume:opacity-100 transition-all duration-300 origin-left accent-[#E50914] h-1"
                                    aria-label="Volume"
                                />
                            </div>

                            <div className="text-white text-sm font-medium ml-2 font-mono">
                                {formatTime(currentTime)} <span className="text-white/40">/</span> {formatTime(duration)}
                            </div>
                        </div>

                        <div className="flex items-center gap-4 relative">
                            {showSpeedMenu && (
                                <div className="absolute bottom-full right-0 mb-4 bg-[#1C1C1E] border border-[#3A3A3C] rounded-lg shadow-xl overflow-hidden min-w-[120px] z-50">
                                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
                                        <button
                                            key={speed}
                                            onClick={() => {
                                                setPlaybackRate(speed);
                                                if (videoRef.current) videoRef.current.playbackRate = speed;
                                                setShowSpeedMenu(false);
                                            }}
                                            className={`w-full text-left px-4 py-2 text-sm hover:bg-white/10 transition-colors ${
                                                playbackRate === speed ? 'text-[#E50914] font-bold bg-[#E50914]/10' : 'text-white'
                                            }`}
                                        >
                                            {speed}x
                                        </button>
                                    ))}
                                </div>
                            )}

                            <button
                                onClick={() => setShowSpeedMenu(!showSpeedMenu)}
                                className={`text-sm font-bold transition-colors ${
                                    playbackRate !== 1 ? 'text-[#E50914]' : 'text-white hover:text-white/70'
                                }`}
                                title="Playback speed"
                            >
                                {playbackRate}x
                            </button>

                            {isDesktopTauri && !isRemoteStream && (
                                <button
                                    onClick={() => {
                                        if (preferredExternalPlayer !== 'custom' || customPlayerPath) {
                                            openExternalPlayer(preferredExternalPlayer);
                                        } else {
                                            setShowPlayerModal(true);
                                        }
                                    }}
                                    onContextMenu={(e) => {
                                        e.preventDefault();
                                        setShowPlayerModal(true);
                                    }}
                                    className="text-white hover:text-[#E50914] transition-colors pointer-events-auto"
                                    title={`Open in External Player (${
                                        preferredExternalPlayer === 'system'
                                            ? 'System Default'
                                            : preferredExternalPlayer === 'custom'
                                              ? 'Custom'
                                              : preferredExternalPlayer.toUpperCase()
                                    }) - Right click to change`}
                                >
                                    <ExternalLink className="w-5 h-5" />
                                </button>
                            )}

                            <button onClick={toggleFullscreen} className="text-white hover:text-white/70 transition-colors" title="Fullscreen (F)">
                                {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {showPlayerModal && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm pointer-events-auto">
                    <div className="bg-[#1C1C1E] border border-[#3A3A3C] w-full max-w-md p-6 rounded-2xl shadow-2xl flex flex-col gap-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-white text-lg font-black tracking-tight flex items-center gap-2">
                                <ExternalLink className="w-5 h-5 text-[#E50914]" />
                                External Player Settings
                            </h3>
                            <button
                                onClick={() => setShowPlayerModal(false)}
                                className="text-[#AEAEB2] hover:text-white text-xs font-bold bg-[#2C2C2E] px-3 py-1 rounded-md"
                            >
                                Close
                            </button>
                        </div>

                        <div className="flex flex-col gap-2">
                            {([
                                { id: 'system', name: 'System Default Player', desc: 'OS default association for this file extension' },
                                { id: 'vlc', name: 'VLC Media Player', desc: 'Recommended for MKV and unusual codecs' },
                                { id: 'mpv', name: 'MPV Player', desc: 'High performance, lightweight, minimal' },
                                { id: 'custom', name: 'Custom Executable Path', desc: 'Point to any player executable on your drive' },
                            ] as const).map((p) => (
                                <button
                                    key={p.id}
                                    onClick={async () => {
                                        if (p.id === 'custom') {
                                            try {
                                                const { invoke } = await import("@tauri-apps/api/core");
                                                const path = await invoke<string | null>("browse_custom_player");
                                                if (path) {
                                                    setCustomPlayerPath(path);
                                                    setPreferredExternalPlayer('custom');
                                                }
                                            } catch (e) {
                                                console.error("Failed to browse custom player", e);
                                            }
                                        } else {
                                            setPreferredExternalPlayer(p.id);
                                        }
                                    }}
                                    className={`flex flex-col text-left p-3 rounded-xl border transition-all ${
                                        preferredExternalPlayer === p.id
                                            ? 'bg-[#E50914]/10 border-[#E50914]'
                                            : 'bg-[#2C2C2E]/50 border-transparent hover:border-[#3A3A3C]'
                                    }`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-white text-sm font-bold">{p.name}</span>
                                        {preferredExternalPlayer === p.id && (
                                            <span className="w-2 h-2 rounded-full bg-[#E50914]" />
                                        )}
                                    </div>
                                    <span className="text-[#AEAEB2] text-[10px] mt-0.5">{p.desc}</span>
                                </button>
                            ))}

                            {preferredExternalPlayer === 'custom' && (
                                <div className="bg-[#2C2C2E]/30 border border-[#3A3A3C] p-3 rounded-xl flex flex-col gap-2 mt-1">
                                    <span className="text-[#AEAEB2] text-[10px] font-bold uppercase tracking-wider">Executable Path</span>
                                    <span className="text-white text-xs font-mono break-all bg-black/40 p-2 rounded-lg border border-[#3A3A3C]">
                                        {customPlayerPath || "Not chosen yet"}
                                    </span>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={async () => {
                                            try {
                                                const { invoke } = await import("@tauri-apps/api/core");
                                                const path = await invoke<string | null>("browse_custom_player");
                                                if (path) setCustomPlayerPath(path);
                                            } catch (e) {
                                                console.error(e);
                                            }
                                        }}
                                        className="text-xs text-white border-[#3A3A3C] hover:bg-[#1C1C1E] self-start"
                                    >
                                        Browse File System
                                    </Button>
                                </div>
                            )}
                        </div>

                        <Button
                            onClick={() => {
                                openExternalPlayer(preferredExternalPlayer);
                                setShowPlayerModal(false);
                            }}
                            disabled={preferredExternalPlayer === 'custom' && !customPlayerPath}
                            className="bg-[#E50914] hover:bg-[#B00610] text-white rounded-xl py-6 font-bold flex items-center justify-center gap-2 shadow-lg"
                        >
                            Launch External Player Now
                        </Button>
                    </div>
                </div>
            )}

            <style>{`
                .animate-ping-once {
                    animation: ping-once 0.5s cubic-bezier(0, 0, 0.2, 1) forwards;
                }
                @keyframes ping-once {
                    0% { transform: scale(1); opacity: 1; }
                    50% { transform: scale(1.5); opacity: 0; }
                    100% { transform: scale(1.5); opacity: 0; }
                }
            `}</style>
        </div>
    );
}
