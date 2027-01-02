import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useDownloadStore } from "@/store/downloads";
import { Button } from "@/components/ui/button";
import { posterUrl } from "@/lib/tmdb";
import { Film, Users, ExternalLink, Trash2 } from "lucide-react";

interface DownloadDetailDialogProps {
    taskKey: string | null;
    onClose: () => void;
}

function formatBytes(bytes?: number): string {
    if (!bytes || bytes <= 0) return "—";
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
    return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
}

export const DownloadDetailDialog: React.FC<DownloadDetailDialogProps> = ({
    taskKey,
    onClose,
}) => {
    const navigate = useNavigate();
    const task = useDownloadStore((s) => (taskKey ? s.tasks[taskKey] : null));
    const removeTask = useDownloadStore((s) => s.removeTask);
    const [imgError, setImgError] = useState(false);

    if (!task || !taskKey) return null;

    const pct = Math.max(0, Math.min(100, Math.round(task.progress ?? 0)));
    const isError = task.status === "error";
    const isPaused = task.status === "paused";
    const isQueued = task.status === "queued";
    const isConnecting = !isError && !isPaused && !isQueued && pct === 0;

    const badgeText = isError
        ? "Failed"
        : isQueued
          ? "Queued"
          : isPaused
            ? "Paused"
            : isConnecting
              ? "Connecting"
              : "Downloading";

    const badgeStyle = isError
        ? "bg-red-500/15 border-red-500/30 text-red-400"
        : isPaused || isQueued
          ? "bg-white/5 border-white/10 text-[#94A3B8]"
          : "bg-[#F59E0B]/15 border-[#F59E0B]/30 text-[#FBBF24]";

    const barColor = isError
        ? "bg-red-500"
        : isPaused || isQueued
          ? "bg-[#64748B]"
          : "bg-[#F59E0B]";

    const handleOpenTitle = () => {
        if (!task.media) return;
        const type = task.media.mediaType || "movie";
        onClose();
        navigate(`/title/${task.media.id}?type=${type}`);
    };

    const handleCancel = () => {
        removeTask(taskKey);
        onClose();
    };

    return (
        <Dialog open={!!taskKey} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-2xl bg-[#111318] border border-white/10 text-white p-5 gap-5">
                <DialogHeader className="text-left space-y-0">
                    <div className="flex items-start gap-3.5 pr-6">
                        <div className="w-14 aspect-[2/3] rounded-lg overflow-hidden bg-[#191C24] border border-white/10 shrink-0">
                            {task.media?.posterPath && !imgError ? (
                                <img
                                    src={posterUrl(task.media.posterPath, "w185")}
                                    alt={task.media.title}
                                    onError={() => setImgError(true)}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                    <Film className="w-5 h-5 text-[#64748B]" />
                                </div>
                            )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                            <DialogTitle className="font-display text-lg font-bold text-white leading-snug line-clamp-2">
                                {task.media?.title ?? "Download"}
                            </DialogTitle>
                            <DialogDescription className="flex items-center gap-2 text-xs text-[#94A3B8]">
                                <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full border font-mono text-[10px] font-semibold uppercase tracking-wider ${badgeStyle}`}
                                >
                                    {badgeText}
                                </span>
                                {task.media?.year && (
                                    <span className="font-mono text-[11px]">{task.media.year}</span>
                                )}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                {/* Progress */}
                <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-[#94A3B8] truncate">
                            {isError
                                ? task.error || "Transfer failed. Try another source."
                                : isConnecting
                                  ? "Finding healthy peers…"
                                  : isQueued
                                    ? "Waiting for active download to finish"
                                    : task.speed || "Transferring"}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#FBBF24] tabular-nums shrink-0">
                            {pct}%
                        </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-[#191C24] overflow-hidden">
                        <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${isError ? 100 : pct}%` }}
                        />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] tabular-nums">
                        <span>
                            {task.downloadedBytes && task.size
                                ? `${formatBytes(task.downloadedBytes)} / ${formatBytes(task.size)}`
                                : task.size
                                  ? formatBytes(task.size)
                                  : "Calculating size…"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-[#64748B]" />
                            {task.peers ?? 0} peers
                        </span>
                    </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2 pt-1">
                    {task.media && (
                        <Button
                            type="button"
                            onClick={handleOpenTitle}
                            className="w-full min-h-[44px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold text-sm gap-2"
                        >
                            <ExternalLink className="w-4 h-4" />
                            Open Title
                        </Button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                        <Button
                            type="button"
                            onClick={handleCancel}
                            className="min-h-[42px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs gap-1.5"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Cancel Download
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            className="min-h-[42px] rounded-xl bg-transparent border-white/15 hover:bg-white/5 text-white font-semibold text-xs"
                        >
                            Close
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};
