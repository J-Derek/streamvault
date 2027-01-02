import { Play, Users, HardDrive, Download } from "lucide-react";
import { useNavigate } from "react-router-dom";
import DownloadButton from "@/components/DownloadButton";
import { normalizeMedia } from "@/lib/tmdb-types";
import { useToast } from "@/hooks/use-toast";

interface StreamRowProps {
    stream: any;
    idx: number;
    numId: number;
    mediaType: "movie" | "tv";
    title: string;
    selectedSeason: number;
    selectedEpisode: number;
    isTauri: boolean;
    details: any;
}

const qualityBadgeClass = (s: any) => {
    if (s.is4K) return "bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30";
    if (s.is1080) return "bg-white/10 text-white border-white/15";
    return "bg-white/5 text-[#94A3B8] border-white/10";
};

export const StreamRow = ({
    stream,
    numId,
    mediaType,
    title,
    selectedSeason,
    selectedEpisode,
    isTauri,
    details,
}: StreamRowProps) => {
    const navigate = useNavigate();
    const { toast } = useToast();

    const qualLabel = stream.is4K
        ? "4K"
        : stream.is1080
          ? "1080p"
          : stream.is720
            ? "720p"
            : "SD";
    const fullLabel = stream.isHDR ? `${qualLabel} HDR` : qualLabel;

    const handlePlay = () => {
        if (!isTauri) {
            toast({
                title: "P2P requires the StreamVault app",
                description:
                    "Browsers cannot run BitTorrent directly. Use an Instant Streaming Server above or open the Android/Windows app.",
            });
            return;
        }
        navigate(
            `/watch/${numId}?type=${mediaType}&source=torrentio&infoHash=${stream.infoHash}&fileIdx=${stream.fileIdx ?? 0}${
                mediaType === "tv" ? `&s=${selectedSeason}&e=${selectedEpisode}` : ""
            }&title=${encodeURIComponent(title)}`
        );
    };

    const metaParts: string[] = [];
    if (stream.sizeStr) metaParts.push(stream.sizeStr);
    metaParts.push(`${stream.seeds ?? 0} seeds`);
    if (stream.provider) metaParts.push(stream.provider);

    return (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#111318] border border-white/[0.08] hover:border-[#F59E0B]/40 transition-colors">
            {/* Two-line readable mobile layout — never squashes filename */}
            <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2 min-w-0">
                    <span
                        className={`shrink-0 px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold uppercase tracking-wide ${qualityBadgeClass(
                            stream
                        )}`}
                    >
                        {fullLabel}
                    </span>
                    <p className="text-xs sm:text-sm font-semibold text-white truncate">
                        {stream.fileName}
                    </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#94A3B8] truncate">
                    {stream.sizeStr && (
                        <span className="inline-flex items-center gap-1 shrink-0">
                            <HardDrive className="w-3 h-3 text-[#64748B]" />
                            {stream.sizeStr}
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1 shrink-0">
                        <Users className="w-3 h-3 text-[#64748B]" />
                        {stream.seeds ?? 0}
                    </span>
                    {stream.provider && (
                        <span className="truncate text-[#64748B] capitalize">
                            · {stream.provider}
                        </span>
                    )}
                </div>
            </div>

            {/* Always-visible right-aligned portrait-friendly actions */}
            <div className="shrink-0 flex items-center gap-1.5">
                {isTauri && (
                    <DownloadButton
                        media={normalizeMedia(details, mediaType)}
                        streamUrl={
                            stream.url ||
                            (stream.infoHash
                                ? `magnet:?xt=urn:btih:${stream.infoHash}&dn=${encodeURIComponent(
                                      stream.fileName
                                  )}`
                                : undefined)
                        }
                        infoHash={stream.infoHash}
                        variant="ghost"
                        size="icon"
                        className="w-10 h-10 rounded-xl bg-[#191C24] border border-white/10 text-[#CBD5E1] hover:text-[#F59E0B] hover:border-[#F59E0B]/40 flex items-center justify-center p-0"
                    />
                )}
                <button
                    type="button"
                    onClick={handlePlay}
                    className="h-10 px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] flex items-center justify-center gap-1.5 text-xs font-bold active:scale-95 transition-transform shrink-0"
                    aria-label="Play this P2P source"
                >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span className="hidden sm:inline">Play</span>
                </button>
            </div>
        </div>
    );
};
