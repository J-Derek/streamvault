import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
    ChevronLeft,
    RotateCcw,
    HardDrive,
    Trash2,
    RefreshCw,
    PlayCircle,
    Download,
    Info,
    Loader2,
    Server,
    FolderOpen,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
    useSettingsStore,
    type DefaultQuality,
    type PreferredSource,
    type PreferredExternalPlayer,
    type MaxDownloadSizeGb,
} from "@/store/settings";
import { useDownloadStore } from "@/store/downloads";
import { scanAndSyncLibrary } from "@/lib/downloads/manager";
import { PROVIDERS } from "@/lib/tmdb-types";
import { isAndroid, isDesktopTauri, isTauri, platform } from "@/lib/platform";
import { useToast } from "@/hooks/use-toast";
import {
    APP_VERSION,
    CURRENT_RELEASE_NOTES,
    checkForGitHubUpdate,
    type UpdateInfo,
} from "@/lib/updater";
import { UpdateModal, ReleaseNotesView } from "@/components/UpdateModal";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

interface StorageInfo {
    library_bytes: number;
    library_files: number;
    cache_bytes: number;
    cache_files: number;
    download_dir: string;
}

const STREAM_SERVERS = PROVIDERS.filter((p) => p.id !== "torrentio");

const QUALITY_OPTIONS: { value: DefaultQuality; label: string; hint: string }[] = [
    { value: "720p", label: "720p", hint: "Light" },
    { value: "1080p", label: "1080p", hint: "HD" },
    { value: "4K", label: "4K", hint: "Max" },
];

const SIZE_CAP_OPTIONS: { value: MaxDownloadSizeGb; label: string }[] = [
    { value: 2, label: "2 GB" },
    { value: 4, label: "4 GB" },
    { value: 8, label: "8 GB" },
    { value: 0, label: "Any" },
];

const SOURCE_OPTIONS: { value: PreferredSource; label: string }[] = [
    { value: "ask", label: "Ask" },
    { value: "torrent", label: "Torrent" },
    { value: "direct", label: "Direct" },
];

const DESKTOP_PLAYER_OPTIONS: { value: PreferredExternalPlayer; label: string; desc: string }[] = [
    { value: "system", label: "System Default", desc: "Use OS default media player" },
    { value: "vlc", label: "VLC Player", desc: "Best codec and subtitle support" },
    { value: "mpv", label: "MPV Player", desc: "Lightweight and fast" },
    { value: "custom", label: "Custom Executable", desc: "Choose a player binary" },
];

function formatBytes(bytes: number): string {
    if (!bytes || bytes <= 0) return "0 MB";
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
    if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function shortServerName(name: string): string {
    const match = name.match(/\(([^)]+)\)/);
    return match ? match[1] : name;
}

const SectionHeader = ({
    icon: Icon,
    title,
}: {
    icon: React.ComponentType<{ className?: string }>;
    title: string;
}) => (
    <div className="flex items-center gap-2 mb-3 px-0.5">
        <Icon className="w-3.5 h-3.5 text-[#F59E0B]" />
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#94A3B8]">
            {title}
        </h2>
    </div>
);

const SettingsPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { toast } = useToast();
    const p2pEngineReady = useDownloadStore((s) => s.p2pEngineReady);

    const {
        defaultQuality,
        maxDownloadSizeGb,
        preferredSource,
        defaultServer,
        autoPlayNextEpisode,
        androidAlwaysExternalPlayer,
        preferredExternalPlayer,
        customPlayerPath,
        setDefaultQuality,
        setMaxDownloadSizeGb,
        setPreferredSource,
        setDefaultServer,
        setAutoPlayNextEpisode,
        setAndroidAlwaysExternalPlayer,
        setPreferredExternalPlayer,
        setCustomPlayerPath,
        resetDefaults,
    } = useSettingsStore();

    const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
    const [loadingStorage, setLoadingStorage] = useState(false);
    const [clearingCache, setClearingCache] = useState(false);
    const [scanning, setScanning] = useState(false);
    const [checkingUpdate, setCheckingUpdate] = useState(false);
    const [foundUpdate, setFoundUpdate] = useState<UpdateInfo | null>(null);
    const [showChangelog, setShowChangelog] = useState(false);

    const handleCheckUpdates = async () => {
        setCheckingUpdate(true);
        try {
            const info = await checkForGitHubUpdate();
            if (info) {
                setFoundUpdate(info);
            } else {
                toast({
                    title: "Up to date",
                    description: `You are running the latest version (v${APP_VERSION}).`,
                });
            }
        } finally {
            setCheckingUpdate(false);
        }
    };

    const refreshStorage = useCallback(async () => {
        if (!isTauri) return;
        setLoadingStorage(true);
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const info = await invoke<StorageInfo>("get_storage_info");
            setStorageInfo(info);
        } catch (err) {
            console.error("Failed to fetch storage info:", err);
        } finally {
            setLoadingStorage(false);
        }
    }, []);

    useEffect(() => {
        refreshStorage();
    }, [refreshStorage]);

    const handleClearCache = async () => {
        setClearingCache(true);
        try {
            queryClient.clear();
            let freedBytes = 0;
            if (isTauri) {
                const { invoke } = await import("@tauri-apps/api/core");
                freedBytes = await invoke<number>("clear_app_cache");
            }
            await refreshStorage();
            toast({
                title: "Cache cleared",
                description:
                    freedBytes > 0
                        ? `Freed ${formatBytes(freedBytes)} of partial downloads and temporary files.`
                        : "No temporary or partial files to remove.",
            });
        } catch (err) {
            toast({
                title: "Failed to clear cache",
                description: String(err),
                variant: "destructive",
            });
        } finally {
            setClearingCache(false);
        }
    };

    const handleScanLibrary = async () => {
        if (!isTauri) return;
        setScanning(true);
        try {
            await scanAndSyncLibrary();
            await refreshStorage();
            toast({
                title: "Library scanned",
                description: "Offline library synced with device storage.",
            });
        } catch (err) {
            toast({
                title: "Scan failed",
                description: String(err),
                variant: "destructive",
            });
        } finally {
            setScanning(false);
        }
    };

    const handleBrowseCustomPath = async () => {
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const result = await invoke<string | null>("browse_custom_player");
            if (result) {
                setCustomPlayerPath(result);
                setPreferredExternalPlayer("custom");
            }
        } catch (err) {
            console.error("Failed to select custom player:", err);
        }
    };

    const handleResetDefaults = () => {
        resetDefaults();
        toast({
            title: "Settings reset",
            description: "All preferences restored to defaults.",
        });
    };

    const platformLabel =
        platform === "android" ? "Android" : platform === "desktop" ? "Desktop" : "Web";

    return (
        <div className="min-h-screen bg-[#08090C] text-white flex flex-col">
            <Navbar />

            <main className="flex-1 w-full max-w-[680px] mx-auto px-4 md:px-8 pt-24 pb-28 md:pb-12 space-y-8">
                {/* Header */}
                <header>
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="inline-flex items-center gap-1.5 text-[#94A3B8] hover:text-white mb-4 transition-colors min-h-[36px]"
                    >
                        <ChevronLeft className="w-4 h-4" />
                        <span className="text-sm font-semibold">Back</span>
                    </button>

                    <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F8FAFC]">
                        Settings
                    </h1>
                    <p className="text-sm text-[#94A3B8] mt-1">
                        Playback, download caps, and local storage
                    </p>
                </header>

                {/* ── 1. Playback & Streaming ── */}
                <section>
                    <SectionHeader icon={PlayCircle} title="Playback & Streaming" />
                    <div className="rounded-2xl bg-[#111318] border border-white/[0.08] divide-y divide-white/[0.06]">
                        {/* Default Streaming Server */}
                        <div className="p-4 space-y-3">
                            <div className="flex items-center gap-2">
                                <Server className="w-4 h-4 text-[#94A3B8]" />
                                <div>
                                    <p className="text-sm font-semibold text-white">Default Streaming Server</p>
                                    <p className="text-xs text-[#64748B]">Used first when tapping Play Now</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                {STREAM_SERVERS.map((server) => {
                                    const active = defaultServer === server.id;
                                    return (
                                        <button
                                            key={server.id}
                                            type="button"
                                            onClick={() => setDefaultServer(server.id)}
                                            className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border transition-colors text-left flex items-center justify-between ${
                                                active
                                                    ? "bg-[#F59E0B]/15 border-[#F59E0B] text-[#FBBF24]"
                                                    : "bg-[#08090C]/60 border-white/[0.08] text-[#94A3B8] hover:text-white hover:border-white/20"
                                            }`}
                                        >
                                            <span className="truncate">{shortServerName(server.name)}</span>
                                            {active && <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Auto-Play Next Episode */}
                        <div className="p-4 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-white">Auto-Play Next Episode</p>
                                <p className="text-xs text-[#64748B]">
                                    Advance automatically after offline TV episodes end
                                </p>
                            </div>
                            <Switch
                                checked={autoPlayNextEpisode}
                                onCheckedChange={setAutoPlayNextEpisode}
                                aria-label="Auto-play next episode"
                                className="data-[state=checked]:bg-[#F59E0B]"
                            />
                        </div>

                        {/* Platform-Aware Offline Player */}
                        {isAndroid && (
                            <div className="p-4 space-y-3">
                                <div>
                                    <p className="text-sm font-semibold text-white">Offline Video Player</p>
                                    <p className="text-xs text-[#64748B]">
                                        External players (VLC, MX, Just Player) decode MKV and H.265 smoothly
                                    </p>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#08090C]/80 border border-white/[0.06]">
                                    <button
                                        type="button"
                                        onClick={() => setAndroidAlwaysExternalPlayer(false)}
                                        className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                                            !androidAlwaysExternalPlayer
                                                ? "bg-[#F59E0B] text-[#08090C]"
                                                : "text-[#94A3B8] hover:text-white"
                                        }`}
                                    >
                                        In-App + Fallback
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAndroidAlwaysExternalPlayer(true)}
                                        className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                                            androidAlwaysExternalPlayer
                                                ? "bg-[#F59E0B] text-[#08090C]"
                                                : "text-[#94A3B8] hover:text-white"
                                        }`}
                                    >
                                        Always External
                                    </button>
                                </div>
                            </div>
                        )}

                        {isDesktopTauri && (
                            <div className="p-4 space-y-3">
                                <div>
                                    <p className="text-sm font-semibold text-white">External Player Fallback</p>
                                    <p className="text-xs text-[#64748B]">
                                        Used when the built-in player cannot decode a downloaded file
                                    </p>
                                </div>
                                <div className="space-y-2">
                                    {DESKTOP_PLAYER_OPTIONS.map((opt) => {
                                        const active = preferredExternalPlayer === opt.value;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => {
                                                    setPreferredExternalPlayer(opt.value);
                                                    if (opt.value === "custom" && !customPlayerPath) {
                                                        handleBrowseCustomPath();
                                                    }
                                                }}
                                                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border transition-colors text-left ${
                                                    active
                                                        ? "bg-[#F59E0B]/10 border-[#F59E0B]/60 text-white"
                                                        : "bg-[#08090C]/50 border-white/[0.06] text-[#94A3B8] hover:border-white/20"
                                                }`}
                                            >
                                                <div
                                                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                                        active ? "border-[#F59E0B]" : "border-[#64748B]"
                                                    }`}
                                                >
                                                    {active && <div className="w-2 h-2 rounded-full bg-[#F59E0B]" />}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium text-white">{opt.label}</p>
                                                    <p className="text-[11px] text-[#64748B]">{opt.desc}</p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                                {preferredExternalPlayer === "custom" && (
                                    <div className="p-3 rounded-xl bg-[#08090C]/60 border border-white/[0.06] flex items-center justify-between gap-3">
                                        <p className="text-xs font-mono text-[#94A3B8] truncate">
                                            {customPlayerPath || "No executable selected"}
                                        </p>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={handleBrowseCustomPath}
                                            className="shrink-0 border-white/15 bg-transparent hover:bg-white/5 text-white text-xs"
                                        >
                                            Browse
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </section>

                {/* ── 2. Downloads ── */}
                <section>
                    <SectionHeader icon={Download} title="Downloads" />
                    <div className="rounded-2xl bg-[#111318] border border-white/[0.08] divide-y divide-white/[0.06]">
                        {/* Default Quality */}
                        <div className="p-4 space-y-3">
                            <div>
                                <p className="text-sm font-semibold text-white">Default Quality</p>
                                <p className="text-xs text-[#64748B]">
                                    Preferred resolution when auto-picking torrent sources
                                </p>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#08090C]/80 border border-white/[0.06]">
                                {QUALITY_OPTIONS.map((opt) => {
                                    const active = defaultQuality === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setDefaultQuality(opt.value)}
                                            className={`min-h-[42px] rounded-lg text-xs font-bold transition-colors flex flex-col items-center justify-center ${
                                                active
                                                    ? "bg-[#F59E0B] text-[#08090C]"
                                                    : "text-[#94A3B8] hover:text-white"
                                            }`}
                                        >
                                            <span>{opt.label}</span>
                                            <span
                                                className={`text-[10px] font-medium ${
                                                    active ? "text-[#08090C]/75" : "text-[#64748B]"
                                                }`}
                                            >
                                                {opt.hint}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Max File Size */}
                        <div className="p-4 space-y-3">
                            <div>
                                <p className="text-sm font-semibold text-white">Max File Size</p>
                                <p className="text-xs text-[#64748B]">
                                    Stops auto-download from grabbing massive 20+ GB files
                                </p>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#08090C]/80 border border-white/[0.06]">
                                {SIZE_CAP_OPTIONS.map((opt) => {
                                    const active = maxDownloadSizeGb === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setMaxDownloadSizeGb(opt.value)}
                                            className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                                                active
                                                    ? "bg-[#F59E0B] text-[#08090C]"
                                                    : "text-[#94A3B8] hover:text-white"
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Preferred Source */}
                        <div className="p-4 space-y-3">
                            <div>
                                <p className="text-sm font-semibold text-white">Download Method</p>
                                <p className="text-xs text-[#64748B]">
                                    Ask each time or start immediately with your default source
                                </p>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#08090C]/80 border border-white/[0.06]">
                                {SOURCE_OPTIONS.map((opt) => {
                                    const active = preferredSource === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setPreferredSource(opt.value)}
                                            className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                                                active
                                                    ? "bg-[#F59E0B] text-[#08090C]"
                                                    : "text-[#94A3B8] hover:text-white"
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </section>

                {/* ── 3. Storage & Cache (Native Tauri only) ── */}
                {isTauri && (
                    <section>
                        <SectionHeader icon={HardDrive} title="Storage & Cache" />
                        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 rounded-xl bg-[#08090C]/60 border border-white/[0.06]">
                                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                                        Saved Library
                                    </p>
                                    <p className="font-mono text-lg font-bold text-white mt-1 tabular-nums">
                                        {loadingStorage
                                            ? "…"
                                            : formatBytes(storageInfo?.library_bytes ?? 0)}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] mt-0.5">
                                        {storageInfo?.library_files ?? 0} file
                                        {(storageInfo?.library_files ?? 0) === 1 ? "" : "s"}
                                    </p>
                                </div>
                                <div className="p-3 rounded-xl bg-[#08090C]/60 border border-white/[0.06]">
                                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
                                        Partial / Cache
                                    </p>
                                    <p
                                        className={`font-mono text-lg font-bold mt-1 tabular-nums ${
                                            (storageInfo?.cache_bytes ?? 0) > 0
                                                ? "text-[#FBBF24]"
                                                : "text-white"
                                        }`}
                                    >
                                        {loadingStorage
                                            ? "…"
                                            : formatBytes(storageInfo?.cache_bytes ?? 0)}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] mt-0.5">
                                        {storageInfo?.cache_files ?? 0} leftover file
                                        {(storageInfo?.cache_files ?? 0) === 1 ? "" : "s"}
                                    </p>
                                </div>
                            </div>

                            {storageInfo?.download_dir && (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#08090C]/50 border border-white/[0.06]">
                                    <FolderOpen className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                                    <p className="font-mono text-[11px] text-[#94A3B8] truncate">
                                        {storageInfo.download_dir}
                                    </p>
                                </div>
                            )}

                            <div className="flex flex-wrap gap-2.5">
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button
                                            type="button"
                                            disabled={clearingCache}
                                            variant="outline"
                                            className="flex-1 min-w-[140px] min-h-[44px] rounded-xl border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-300 hover:text-red-200 font-semibold text-xs gap-2"
                                        >
                                            {clearingCache ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <Trash2 className="w-4 h-4" />
                                            )}
                                            Clear Cache
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white">
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>Clear partial & temp cache?</AlertDialogTitle>
                                            <AlertDialogDescription className="text-[#94A3B8]">
                                                Removes cancelled or orphaned torrent files and temp data.
                                                Your saved library and active downloads are kept safe.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel className="bg-transparent border-[#262A36] text-white hover:bg-white/5">
                                                Cancel
                                            </AlertDialogCancel>
                                            <AlertDialogAction
                                                onClick={handleClearCache}
                                                className="bg-red-600 hover:bg-red-700 text-white"
                                            >
                                                Clear Cache
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>

                                <Button
                                    type="button"
                                    onClick={handleScanLibrary}
                                    disabled={scanning}
                                    variant="outline"
                                    className="flex-1 min-w-[140px] min-h-[44px] rounded-xl border-white/15 bg-transparent hover:bg-white/5 text-white font-semibold text-xs gap-2"
                                >
                                    {scanning ? (
                                        <Loader2 className="w-4 h-4 animate-spin text-[#F59E0B]" />
                                    ) : (
                                        <RefreshCw className="w-4 h-4" />
                                    )}
                                    Scan Library
                                </Button>
                            </div>
                        </div>
                    </section>
                )}

                {/* ── 4. App ── */}
                <section>
                    <SectionHeader icon={Info} title="App" />
                    <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-[#CBD5E1]">
                                StreamVault v{APP_VERSION} · {platformLabel}
                            </span>
                            {isTauri && (
                                <span
                                    className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                                        p2pEngineReady
                                            ? "bg-[#34C759]/10 border-[#34C759]/30 text-[#34C759]"
                                            : "bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#FBBF24]"
                                    }`}
                                >
                                    <span
                                        className={`w-1.5 h-1.5 rounded-full ${
                                            p2pEngineReady ? "bg-[#34C759]" : "bg-[#F59E0B]"
                                        }`}
                                    />
                                    {p2pEngineReady ? "Engine Online" : "Engine Offline"}
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.06]">
                            <Button
                                type="button"
                                onClick={handleCheckUpdates}
                                disabled={checkingUpdate}
                                className="min-h-[44px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] text-xs font-bold gap-2"
                            >
                                {checkingUpdate ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <Download className="w-3.5 h-3.5" />
                                )}
                                Check Updates
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setShowChangelog(true)}
                                className="min-h-[44px] rounded-xl bg-[#08090C]/60 border-white/10 hover:border-white/20 text-white text-xs font-semibold"
                            >
                                What's New
                            </Button>
                        </div>

                        <div className="flex flex-wrap gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => navigate("/onboarding")}
                                className="flex-1 min-w-[150px] min-h-[44px] rounded-xl bg-[#08090C]/60 border-white/10 hover:border-white/20 text-white text-xs font-semibold"
                            >
                                Replay Onboarding
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleResetDefaults}
                                className="flex-1 min-w-[150px] min-h-[44px] rounded-xl bg-transparent border-white/10 hover:bg-white/5 text-[#94A3B8] hover:text-white text-xs font-semibold gap-2"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset Defaults
                            </Button>
                        </div>
                    </div>
                </section>
            </main>

            <UpdateModal externalUpdate={foundUpdate} onExternalClose={() => setFoundUpdate(null)} />

            <Dialog open={showChangelog} onOpenChange={setShowChangelog}>
                <DialogContent className="bg-[#111318] border-[#262A36] text-white max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-display text-xl font-bold text-white">
                            What's New in v{APP_VERSION}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-[#94A3B8]">
                            Summary of additions, bug fixes, and improvements.
                        </DialogDescription>
                    </DialogHeader>
                    <ReleaseNotesView notes={CURRENT_RELEASE_NOTES} />
                </DialogContent>
            </Dialog>

            <Footer />
        </div>
    );
};

export default SettingsPage;
