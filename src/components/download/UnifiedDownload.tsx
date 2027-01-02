import { useState } from "react";
import { Download, Magnet, HardDrive, Settings, Loader2, AlertTriangle, RefreshCw, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useSettingsStore } from "@/store/settings";
import { startDownload } from "@/lib/downloads/manager";
import { useDownloadStore } from "@/store/downloads";
import { findDirectOnlyLink } from "@/lib/downloads/scraper";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Props {
    media: any;
    torrentData: any;
    imdbId: string | undefined | null;
    details: any;
    mediaType: "movie" | "tv";
    isTauri: boolean;
    variant?: "pill" | "tile";
}

export function UnifiedDownload({
    media,
    torrentData,
    imdbId,
    variant = "pill",
}: Props) {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState<string | null>(null);
    const { defaultQuality, preferredSource } = useSettingsStore();
    const [duplicateDialog, setDuplicateDialog] = useState<{ type: "torrent" | "direct"; url: string } | null>(null);

    const offlineItem = useDownloadStore((s) => s.offlineLibrary[media.id]);
    const activeTask = useDownloadStore((s) =>
        Object.values(s.tasks).find(
            (t) =>
                t.media?.id === media.id &&
                (t.status === "downloading" || t.status === "queued" || t.status === "paused")
        )
    );

    const findBestTorrent = () => {
        const streams = torrentData?.streams || [];
        if (!streams.length) return null;
        const norm: any[] = streams.map((s: any) => {
            const raw = ((s.name ?? "") + " " + (s.title ?? "")).toLowerCase();
            return {
                ...s,
                res: raw.includes("2160") ? "4K" : raw.includes("1080") ? "1080p" : raw.includes("720") ? "720p" : "HD",
            };
        });
        const qualityOrder =
            defaultQuality === "4K"
                ? ["4K", "1080p", "720p", "HD"]
                : defaultQuality === "1080p"
                  ? ["1080p", "720p", "HD", "4K"]
                  : ["720p", "HD", "1080p", "4K"];
        for (const q of qualityOrder) {
            const match = norm.find((s) => s.res === q && (s.url || s.infoHash));
            if (match) return match;
        }
        return norm[0] || null;
    };

    const checkDuplicate = (url?: string): "exists" | "completed" | null => {
        const store = useDownloadStore.getState();
        const infoHash = url?.match(/btih:([a-fA-F0-9]+)/)?.[1];
        const taskKey = infoHash ? `${media.id}::${infoHash}` : String(media.id);
        if (store.tasks[taskKey] && (store.tasks[taskKey].status === "downloading" || store.tasks[taskKey].status === "queued")) {
            return "exists";
        }
        if (store.offlineLibrary[media.id]) {
            return "completed";
        }
        return null;
    };

    const doDownload = (url: string) => {
        setOpen(false);
        setLoading(null);
        navigate("/downloads");
        startDownload(media, url).catch((e) => console.error("Background download failed:", e));
    };

    const doRestartDownload = async (url: string) => {
        setDuplicateDialog(null);
        const store = useDownloadStore.getState();
        const infoHash = url.match(/btih:([a-fA-F0-9]+)/)?.[1];
        const taskKey = infoHash ? `${media.id}::${infoHash}` : String(media.id);
        if (store.tasks[taskKey]) await store.removeTask(taskKey);
        if (store.offlineLibrary[media.id]) await store.deleteOfflineItem(media.id);
        doDownload(url);
    };

    const startTorrentDownload = () => {
        setLoading("torrent");
        const stream = findBestTorrent();
        if (!stream) {
            toast({ title: "No torrent found", description: "No compatible torrent stream available.", variant: "destructive" });
            setLoading(null);
            return;
        }
        const url =
            stream.url ||
            (stream.infoHash
                ? `magnet:?xt=urn:btih:${stream.infoHash}&dn=${encodeURIComponent(media.title || "video")}`
                : null);
        if (!url) {
            toast({ title: "No URL", description: "Could not build download URL from stream.", variant: "destructive" });
            setLoading(null);
            return;
        }
        const dup = checkDuplicate(url);
        if (dup) {
            setOpen(false);
            setDuplicateDialog({ type: "torrent", url });
            setLoading(null);
            return;
        }
        doDownload(url);
    };

    const startDirectDownload = async () => {
        setLoading("direct");
        try {
            const timeout = new Promise<null>((_, reject) =>
                setTimeout(() => reject(new Error("Scraper timed out")), 12000)
            );
            const linkUrl = await Promise.race([findDirectOnlyLink(media, imdbId || ""), timeout]);
            if (linkUrl) {
                const dup = checkDuplicate(linkUrl);
                if (dup) {
                    setOpen(false);
                    setDuplicateDialog({ type: "direct", url: linkUrl });
                    setLoading(null);
                    return;
                }
                doDownload(linkUrl);
                return;
            }
            const stream = findBestTorrent();
            if (stream) {
                const url =
                    stream.url ||
                    (stream.infoHash
                        ? `magnet:?xt=urn:btih:${stream.infoHash}&dn=${encodeURIComponent(media.title || "video")}`
                        : null);
                if (url) {
                    toast({
                        title: "Falling back to torrent",
                        description: "No direct HTTP source found. Starting torrent download instead.",
                    });
                    doDownload(url);
                    return;
                }
            }
            toast({
                title: "No sources available",
                description: "No direct HTTP or torrent sources found for this title.",
                variant: "destructive",
            });
        } catch (e) {
            console.error("Direct download failed:", e);
            toast({
                title: "Direct download failed",
                description: "An error occurred while searching for sources.",
                variant: "destructive",
            });
        }
        setLoading(null);
        setOpen(false);
    };

    const handleClick = () => {
        if (offlineItem || activeTask) {
            navigate("/downloads");
            return;
        }
        if (preferredSource === "torrent") {
            startTorrentDownload();
        } else if (preferredSource === "direct") {
            startDirectDownload();
        } else {
            setOpen(true);
        }
    };

    const pct = Math.round(activeTask?.progress ?? 0);
    const labelText = loading
        ? loading === "torrent"
            ? "Finding…"
            : "Searching…"
        : offlineItem
          ? "Saved"
          : activeTask
            ? `${pct}%`
            : "Download";

    const renderTriggerIcon = () => {
        if (loading) return <Loader2 className="w-4 h-4 animate-spin" />;
        if (offlineItem) return <Check className="w-4 h-4 text-[#34C759]" />;
        return <Download className={`w-4 h-4 ${activeTask ? "text-[#F59E0B]" : ""}`} />;
    };

    return (
        <>
            {variant === "tile" ? (
                <button
                    type="button"
                    onClick={handleClick}
                    disabled={!!loading}
                    className={`w-full min-h-[48px] px-3 rounded-xl border text-xs md:text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                        offlineItem
                            ? "bg-[#34C759]/10 border-[#34C759]/35 text-[#34C759] hover:bg-[#34C759]/20"
                            : activeTask
                              ? "bg-[#F59E0B]/10 border-[#F59E0B]/40 text-[#FBBF24] hover:bg-[#F59E0B]/20"
                              : "bg-[#111318] border-[#262A36] text-[#F8FAFC] hover:bg-[#191C24] hover:border-[#64748B]"
                    }`}
                    aria-label={labelText}
                >
                    {renderTriggerIcon()}
                    <span className="truncate">{labelText}</span>
                </button>
            ) : (
                <Button
                    onClick={handleClick}
                    disabled={!!loading}
                    variant="outline"
                    className="h-11 px-5 gap-2 bg-[#111318] border-white/15 hover:bg-[#191C24] text-white font-semibold rounded-full"
                >
                    {renderTriggerIcon()}
                    {labelText}
                </Button>
            )}

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-sm bg-[#111318] border-[#262A36] text-white p-0 overflow-hidden gap-0">
                    <DialogHeader className="px-5 pt-5 pb-3 border-b border-white/[0.06] text-left">
                        <DialogTitle className="font-display text-lg font-bold text-white">
                            Download {media.title}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-[#94A3B8]">
                            Preferred quality: <span className="font-mono text-[#FBBF24]">{defaultQuality}</span>
                        </DialogDescription>
                    </DialogHeader>

                    <div className="p-3 space-y-2">
                        <button
                            type="button"
                            onClick={startTorrentDownload}
                            disabled={loading === "torrent"}
                            className="w-full min-h-[60px] flex items-center gap-3.5 px-4 py-3 rounded-xl bg-[#191C24] hover:bg-[#262A36] border border-white/[0.06] transition-colors text-left disabled:opacity-50"
                        >
                            <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 flex items-center justify-center shrink-0">
                                <Magnet className="w-5 h-5 text-[#F59E0B]" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-white text-sm font-semibold">Torrent (P2P)</p>
                                <p className="text-[#94A3B8] text-xs truncate">
                                    {torrentData?.streams?.length
                                        ? `Best ${defaultQuality} · ${torrentData.streams.length} sources`
                                        : "No torrents available"}
                                </p>
                            </div>
                            {loading === "torrent" && <Loader2 className="w-4 h-4 animate-spin text-[#F59E0B] shrink-0" />}
                        </button>

                        <button
                            type="button"
                            onClick={startDirectDownload}
                            disabled={loading === "direct"}
                            className="w-full min-h-[60px] flex items-center gap-3.5 px-4 py-3 rounded-xl bg-[#191C24] hover:bg-[#262A36] border border-white/[0.06] transition-colors text-left disabled:opacity-50"
                        >
                            <div className="w-10 h-10 rounded-lg bg-[#00B4D8]/15 flex items-center justify-center shrink-0">
                                <HardDrive className="w-5 h-5 text-[#00B4D8]" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-white text-sm font-semibold">Direct HTTP</p>
                                <p className="text-[#94A3B8] text-xs truncate">
                                    Tries direct link, falls back to P2P
                                </p>
                            </div>
                            {loading === "direct" && <Loader2 className="w-4 h-4 animate-spin text-[#00B4D8] shrink-0" />}
                        </button>
                    </div>

                    <div className="border-t border-white/[0.06] px-4 py-3 flex justify-end">
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                navigate("/settings");
                            }}
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8] hover:text-white transition-colors min-h-[36px] px-2"
                        >
                            <Settings className="w-3.5 h-3.5" />
                            Download Settings
                        </button>
                    </div>
                </DialogContent>
            </Dialog>

            <AlertDialog open={!!duplicateDialog} onOpenChange={(v) => { if (!v) setDuplicateDialog(null); }}>
                <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5 text-[#F59E0B]" />
                            Already in Library
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-[#94A3B8]">
                            This title is already in your download queue or offline library. What would you like to do?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel
                            className="bg-transparent border-[#262A36] text-white hover:bg-white/5"
                            onClick={() => setDuplicateDialog(null)}
                        >
                            Keep Existing
                        </AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold"
                            onClick={() => {
                                if (duplicateDialog) doRestartDownload(duplicateDialog.url);
                            }}
                        >
                            <RefreshCw className="w-4 h-4 mr-1.5" />
                            Restart Download
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
