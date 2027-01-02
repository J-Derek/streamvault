import { useEffect, useState } from "react";
import { Download, ExternalLink, Loader2, Sparkles, Wrench, Zap } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
    checkForGitHubUpdate,
    type UpdateInfo,
    type StructuredReleaseNotes,
} from "@/lib/updater";
import { downloadAndInstallAndroidApk, isAndroid, isDesktopTauri } from "@/lib/platform";
import { useToast } from "@/hooks/use-toast";

const DISMISSED_KEY = "sv_dismissed_update_tag";

export function ReleaseNotesView({ notes }: { notes: StructuredReleaseNotes }) {
    const groups: {
        title: string;
        items: string[];
        icon: React.ComponentType<{ className?: string }>;
        color: string;
    }[] = [
        { title: "Added", items: notes.added, icon: Sparkles, color: "text-[#FBBF24]" },
        { title: "Fixed", items: notes.fixed, icon: Wrench, color: "text-[#34D399]" },
        { title: "Improved", items: notes.improved, icon: Zap, color: "text-[#60A5FA]" },
    ].filter((g) => g.items.length > 0);

    if (groups.length === 0 && notes.other.length === 0) {
        return <p className="text-xs text-[#94A3B8]">Bug fixes and performance improvements.</p>;
    }

    return (
        <div className="space-y-4 max-h-[45vh] overflow-y-auto pr-1 scrollbar-hide">
            {groups.map(({ title, items, icon: Icon, color }) => (
                <div key={title} className="space-y-1.5">
                    <h4 className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider ${color}`}>
                        <Icon className="w-3.5 h-3.5" />
                        {title}
                    </h4>
                    <ul className="space-y-1.5 pl-1">
                        {items.map((item, idx) => (
                            <li key={idx} className="text-xs text-[#CBD5E1] leading-relaxed flex items-start gap-2">
                                <span className="w-1 h-1 rounded-full bg-white/35 mt-2 shrink-0" />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
            {notes.other.length > 0 && (
                <ul className="space-y-1.5 pl-1">
                    {notes.other.map((item, idx) => (
                        <li key={idx} className="text-xs text-[#94A3B8] leading-relaxed">
                            {item}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

interface UpdateModalProps {
    externalUpdate?: UpdateInfo | null;
    onExternalClose?: () => void;
}

export const UpdateModal = ({ externalUpdate, onExternalClose }: UpdateModalProps) => {
    const { toast } = useToast();
    const [autoUpdate, setAutoUpdate] = useState<UpdateInfo | null>(null);
    const [downloading, setDownloading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const activeUpdate = externalUpdate ?? autoUpdate;
    const isOpen = !!activeUpdate;

    // Auto-check once on launch
    useEffect(() => {
        let cancelled = false;
        const timer = setTimeout(async () => {
            const info = await checkForGitHubUpdate();
            if (cancelled || !info) return;
            const dismissed = localStorage.getItem(DISMISSED_KEY);
            if (dismissed === info.tagName) return;
            setAutoUpdate(info);
        }, 3500);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, []);

    // Listen for Android native APK download progress
    useEffect(() => {
        const onProgress = (e: Event) => {
            const detail = (e as CustomEvent<{ percent: number; status: string; error?: string }>).detail;
            if (!detail) return;
            setProgress(detail.percent ?? 0);
            if (detail.status === "ready") {
                setDownloading(false);
            } else if (detail.status === "error") {
                setDownloading(false);
                setErrorMsg(detail.error || "Update download failed.");
            }
        };
        window.addEventListener("android-update-progress", onProgress);
        return () => window.removeEventListener("android-update-progress", onProgress);
    }, []);

    const handleClose = () => {
        if (activeUpdate && !externalUpdate) {
            localStorage.setItem(DISMISSED_KEY, activeUpdate.tagName);
        }
        setAutoUpdate(null);
        setDownloading(false);
        setProgress(0);
        setErrorMsg(null);
        onExternalClose?.();
    };

    const handleInstall = async () => {
        if (!activeUpdate) return;
        setErrorMsg(null);

        if (!activeUpdate.assetUrl) {
            window.open(activeUpdate.htmlUrl, "_blank", "noopener,noreferrer");
            return;
        }

        if (isAndroid) {
            setDownloading(true);
            setProgress(0);
            const started = downloadAndInstallAndroidApk(activeUpdate.assetUrl, activeUpdate.version);
            if (!started) {
                setDownloading(false);
                window.open(activeUpdate.assetUrl, "_blank", "noopener,noreferrer");
            }
            return;
        }

        if (isDesktopTauri) {
            setDownloading(true);
            try {
                const { invoke } = await import("@tauri-apps/api/core");
                await invoke("download_and_launch_installer", {
                    url: activeUpdate.assetUrl,
                    filename: activeUpdate.assetName || `StreamVault-${activeUpdate.version}-Setup.exe`,
                });
                toast({
                    title: "Installer launched",
                    description: `StreamVault v${activeUpdate.version} setup has started.`,
                });
                handleClose();
            } catch (err) {
                setErrorMsg(String(err));
            } finally {
                setDownloading(false);
            }
            return;
        }

        window.open(activeUpdate.htmlUrl, "_blank", "noopener,noreferrer");
    };

    if (!activeUpdate) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleClose(); }}>
            <DialogContent className="bg-[#111318] border-[#262A36] text-white max-w-md rounded-2xl">
                <DialogHeader>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/35 font-mono text-[10px] font-bold text-[#FBBF24] uppercase">
                            v{activeUpdate.version}
                        </span>
                        <span className="text-[11px] text-[#94A3B8]">Update Available</span>
                    </div>
                    <DialogTitle className="font-display text-xl font-bold text-white">
                        New StreamVault Release
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#94A3B8]">
                        Here is what was added, fixed, and improved in this update:
                    </DialogDescription>
                </DialogHeader>

                <ReleaseNotesView notes={activeUpdate.notes} />

                {downloading && (
                    <div className="space-y-1.5 pt-2">
                        <div className="flex items-center justify-between text-xs font-mono text-[#CBD5E1]">
                            <span>Downloading update…</span>
                            <span>{progress > 0 ? `${progress}%` : ""}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                                className="h-full bg-[#F59E0B] transition-all duration-200"
                                style={{ width: `${progress > 0 ? progress : 15}%` }}
                            />
                        </div>
                    </div>
                )}

                {errorMsg && (
                    <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                        {errorMsg}
                    </p>
                )}

                <DialogFooter className="gap-2 sm:gap-2 pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleClose}
                        disabled={downloading}
                        className="bg-transparent border-white/15 text-[#CBD5E1] hover:text-white rounded-xl"
                    >
                        Later
                    </Button>
                    <Button
                        type="button"
                        onClick={handleInstall}
                        disabled={downloading}
                        className="bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold rounded-xl gap-2"
                    >
                        {downloading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : activeUpdate.assetUrl ? (
                            <Download className="w-4 h-4" />
                        ) : (
                            <ExternalLink className="w-4 h-4" />
                        )}
                        {downloading
                            ? "Downloading…"
                            : activeUpdate.assetUrl
                              ? "Download & Install"
                              : "View Release"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
