import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, FolderOpen, FolderPlus, Trash2, Loader2, Globe, KeyRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { useSettingsStore, WATCH_REGIONS, type PreferredExternalPlayer, type WatchRegionCode } from "@/store/settings";
import { isDesktopTauri } from "@/lib/platform";
import { scanAndSyncLibrary } from "@/lib/downloads/manager";
import { clearTmdbCache, hasTmdbToken } from "@/lib/tmdb";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const PLAYBACK_OPTIONS: { value: PreferredExternalPlayer; label: string; desc: string }[] = [
    { value: "system", label: "System Default", desc: "Open files using your operating system's default media player" },
    { value: "vlc", label: "VLC Media Player", desc: "Recommended. Supports MKV, extra codecs, and subtitle tracks" },
    { value: "mpv", label: "MPV Player", desc: "Lightweight, high-performance minimalist media player" },
    { value: "custom", label: "Custom Executable Path", desc: "Browse and select any custom player executable" },
];

interface LibraryFoldersResponse {
    default_folder: string;
    extra_folders: string[];
}

const SettingsPage = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { toast } = useToast();
    const {
        preferredExternalPlayer,
        customPlayerPath,
        watchRegion,
        tmdbReadToken,
        setPreferredExternalPlayer,
        setCustomPlayerPath,
        setWatchRegion,
        setTmdbReadToken,
    } = useSettingsStore();

    const [defaultFolder, setDefaultFolder] = useState<string>("");
    const [extraFolders, setExtraFolders] = useState<string[]>([]);
    const [folderBusy, setFolderBusy] = useState(false);
    const [tokenInput, setTokenInput] = useState(tmdbReadToken);

    const tokenConfigured = hasTmdbToken();

    useEffect(() => {
        setTokenInput(tmdbReadToken);
    }, [tmdbReadToken]);

    useEffect(() => {
        if (!isDesktopTauri) return;
        let cancelled = false;
        const loadFolders = async () => {
            try {
                const { invoke } = await import("@tauri-apps/api/core");
                const res = await invoke<LibraryFoldersResponse>("get_library_folders");
                if (!cancelled) {
                    setDefaultFolder(res.default_folder);
                    setExtraFolders(res.extra_folders);
                }
            } catch (err) {
                console.error("Failed to load library folders:", err);
            }
        };
        loadFolders();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleBrowseCustomPath = async () => {
        if (!isDesktopTauri) return;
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

    const handleAddFolder = async () => {
        if (!isDesktopTauri) return;
        setFolderBusy(true);
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const picked = await invoke<string | null>("browse_library_folder");
            if (!picked) return;
            const updated = await invoke<string[]>("add_library_folder", { folderPath: picked });
            setExtraFolders(updated);
            await scanAndSyncLibrary();
            toast({ title: "Library folder added", description: `${picked} has been scanned.` });
        } catch (err) {
            toast({
                title: "Could not add folder",
                description: String(err),
                variant: "destructive",
            });
        } finally {
            setFolderBusy(false);
        }
    };

    const handleRemoveFolder = async (folderPath: string) => {
        if (!isDesktopTauri) return;
        setFolderBusy(true);
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const updated = await invoke<string[]>("remove_library_folder", { folderPath });
            setExtraFolders(updated);
            await scanAndSyncLibrary();
            toast({ title: "Library folder removed", description: "Your library list has been updated." });
        } catch (err) {
            toast({
                title: "Could not remove folder",
                description: String(err),
                variant: "destructive",
            });
        } finally {
            setFolderBusy(false);
        }
    };

    const handleSaveToken = () => {
        const trimmed = tokenInput.trim();
        setTmdbReadToken(trimmed);
        clearTmdbCache();
        queryClient.invalidateQueries();
        toast({
            title: trimmed ? "TMDB token saved" : "TMDB token cleared",
            description: trimmed
                ? "Discovery, search, and legal watch providers are now enabled on this device."
                : "Your saved token has been removed from this device.",
        });
    };

    const handleClearToken = () => {
        setTokenInput("");
        setTmdbReadToken("");
        clearTmdbCache();
        queryClient.invalidateQueries();
        toast({
            title: "TMDB token cleared",
            description: "Removed the saved TMDB token from this device.",
        });
    };

    return (
        <div className="min-h-screen bg-[#0D0D0D] text-white">
            <Navbar />
            <div className="pt-24 pb-20 px-4 md:px-8 max-w-[600px] mx-auto">
                <button
                    onClick={() => navigate(-1)}
                    className="flex items-center gap-2 text-[#AEAEB2] hover:text-white mb-6 transition-colors group"
                >
                    <ChevronLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                    <span className="font-semibold text-sm">Back</span>
                </button>

                <h1 className="text-3xl font-black tracking-tight mb-2">Settings</h1>
                <p className="text-[#AEAEB2] text-sm mb-10">
                    {isDesktopTauri
                        ? "Configure library folders, TMDB token, legal watch region, and playback preferences"
                        : "Configure your TMDB token and legal watch region on this device"}
                </p>

                {/* TMDB Read Access Token */}
                <section className="mb-10">
                    <div className="flex items-center justify-between gap-2 mb-2">
                        <h2 className="text-sm font-black uppercase tracking-widest text-[#AEAEB2] flex items-center gap-2">
                            <KeyRound className="w-4 h-4" />
                            TMDB Read Access Token
                        </h2>
                        {tokenConfigured && (
                            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#34C759]/15 text-[#34C759] border border-[#34C759]/30">
                                Configured
                            </span>
                        )}
                    </div>
                    <p className="text-[#636366] text-xs mb-3 leading-relaxed">
                        Optional. Saved strictly on this device in local storage and never baked into the app. Unlocks Home, Browse, Discover, Search, and Where to Watch. Classics and local video playback work without it.
                    </p>
                    <div className="space-y-3">
                        <input
                            type="password"
                            value={tokenInput}
                            onChange={(e) => setTokenInput(e.target.value)}
                            placeholder="Paste your TMDB v4 Read Access Token..."
                            autoComplete="off"
                            spellCheck={false}
                            className="w-full h-10 px-3 rounded-lg bg-[#1C1C1E] border border-[#3A3A3C] text-xs font-mono text-white placeholder:text-[#636366] focus:outline-none focus:border-[#E50914]"
                        />
                        <div className="flex items-center gap-2">
                            <Button
                                size="sm"
                                onClick={handleSaveToken}
                                className="bg-[#E50914] hover:bg-[#B00610] text-white font-semibold h-9 px-4"
                            >
                                Save Token
                            </Button>
                            {(tmdbReadToken || tokenInput) && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={handleClearToken}
                                    className="bg-transparent border-[#3A3A3C] text-[#AEAEB2] hover:text-white hover:bg-white/5 h-9 px-4"
                                >
                                    Clear
                                </Button>
                            )}
                        </div>
                    </div>
                </section>

                {/* Library Folders (Desktop Tauri only) */}
                {isDesktopTauri && (
                    <section className="mb-10">
                        <div className="flex items-center justify-between gap-3 mb-3">
                            <div>
                                <h2 className="text-sm font-black uppercase tracking-widest text-[#AEAEB2]">
                                    Library Folders
                                </h2>
                                <p className="text-[#636366] text-xs mt-1">
                                    StreamVault scans these folders for videos you own. Entire drives are blocked for safety.
                                </p>
                            </div>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={handleAddFolder}
                                disabled={folderBusy}
                                className="shrink-0 gap-2 bg-[#1C1C1E] border-[#3A3A3C] text-white hover:bg-[#2C2C2E] h-9"
                            >
                                {folderBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderPlus className="w-3.5 h-3.5" />}
                                Add Folder
                            </Button>
                        </div>

                        <div className="space-y-2">
                            <div className="p-3 rounded-xl bg-[#1C1C1E] border border-[#3A3A3C] flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <FolderOpen className="w-4 h-4 text-[#AEAEB2] shrink-0" />
                                    <span className="text-xs font-mono text-white/90 truncate">
                                        {defaultFolder || "Downloads/StreamVault"}
                                    </span>
                                </div>
                                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#34C759]/15 text-[#34C759] border border-[#34C759]/30">
                                    Default
                                </span>
                            </div>

                            {extraFolders.map((folder) => (
                                <div
                                    key={folder}
                                    className="p-3 rounded-xl bg-[#1C1C1E] border border-[#3A3A3C] flex items-center justify-between gap-3"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <FolderOpen className="w-4 h-4 text-[#AEAEB2] shrink-0" />
                                        <span className="text-xs font-mono text-white/90 truncate">{folder}</span>
                                    </div>
                                    <Button
                                        size="icon"
                                        variant="ghost"
                                        onClick={() => handleRemoveFolder(folder)}
                                        disabled={folderBusy}
                                        className="w-8 h-8 text-[#636366] hover:text-[#E50914] hover:bg-[#E50914]/10 shrink-0"
                                        aria-label={`Remove folder ${folder}`}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Watch Region */}
                <section className="mb-10">
                    <h2 className="text-sm font-black uppercase tracking-widest text-[#AEAEB2] mb-2 flex items-center gap-2">
                        <Globe className="w-4 h-4" />
                        Watch Region
                    </h2>
                    <p className="text-[#636366] text-xs mb-3">
                        Used to show official streaming, rental, and purchase providers. Falls back to US when no local listings exist.
                    </p>
                    <Select value={watchRegion} onValueChange={(v) => setWatchRegion(v as WatchRegionCode)}>
                        <SelectTrigger className="w-full max-w-[260px] bg-[#1C1C1E] border-[#3A3A3C] text-white h-10">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-[#1C1C1E] border-[#3A3A3C] text-white">
                            {WATCH_REGIONS.map((region) => (
                                <SelectItem
                                    key={region.code}
                                    value={region.code}
                                    className="hover:bg-[#2C2C2E] focus:bg-[#2C2C2E] cursor-pointer"
                                >
                                    {region.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </section>

                {/* Playback Settings (Desktop Tauri only) */}
                {isDesktopTauri && (
                    <section className="mb-8">
                        <h2 className="text-sm font-black uppercase tracking-widest text-[#AEAEB2] mb-3">
                            Offline Playback Fallback
                        </h2>
                        <p className="text-[#636366] text-xs mb-4">
                            Choose which external media player to use when the built-in player cannot decode a file, or when launching externally.
                        </p>
                        <div className="space-y-2">
                            {PLAYBACK_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    onClick={() => {
                                        setPreferredExternalPlayer(opt.value);
                                        if (opt.value === "custom" && !customPlayerPath) {
                                            handleBrowseCustomPath();
                                        }
                                    }}
                                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                                        preferredExternalPlayer === opt.value
                                            ? "bg-[#E50914]/10 border-[#E50914]/50 text-white"
                                            : "bg-[#1C1C1E] border-[#3A3A3C] text-[#AEAEB2] hover:border-[#636366]"
                                    }`}
                                >
                                    <div
                                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                            preferredExternalPlayer === opt.value ? "border-[#E50914]" : "border-[#636366]"
                                        }`}
                                    >
                                        {preferredExternalPlayer === opt.value && (
                                            <div className="w-2 h-2 rounded-full bg-[#E50914]" />
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium">{opt.label}</p>
                                        <p className="text-[10px] text-[#636366] mt-0.5">{opt.desc}</p>
                                    </div>
                                </button>
                            ))}
                        </div>

                        {preferredExternalPlayer === "custom" && (
                            <div className="mt-3 p-3 rounded-xl bg-[#1C1C1E] border border-[#3A3A3C] flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                    <p className="text-[10px] font-semibold text-[#AEAEB2] uppercase tracking-wider mb-1">
                                        Executable Path
                                    </p>
                                    <p className="text-xs font-mono text-[#636366] truncate">
                                        {customPlayerPath || "No path selected yet..."}
                                    </p>
                                </div>
                                <button
                                    onClick={handleBrowseCustomPath}
                                    className="shrink-0 px-3 py-1.5 rounded-md bg-[#2C2C2E] hover:bg-[#3A3A3C] text-xs font-bold text-white transition-colors border border-[#3A3A3C]"
                                >
                                    Browse
                                </button>
                            </div>
                        )}
                    </section>
                )}
            </div>
        </div>
    );
};

export default SettingsPage;
