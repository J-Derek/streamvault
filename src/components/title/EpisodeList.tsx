import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Check, Play, Square, CheckSquare, ListChecks } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { downloadEpisode, pickBestTorrentioStream } from "@/lib/downloads/manager";
import { useDownloadStore } from "@/store/downloads";
import { useSettingsStore } from "@/store/settings";
import { backdropUrl } from "@/lib/tmdb";
import { StreamVaultMedia } from "@/lib/tmdb-types";

interface EpisodeListProps {
    seasons: { id: number; season_number: number }[];
    seasonData: any;
    isLoadingSeason: boolean;
    selectedSeason: number;
    selectedEpisode: number;
    onSeasonChange: (season: number) => void;
    onEpisodeChange: (episode: number) => void;
    numId: number;
    title: string;
    imdbId: string | undefined;
    isTauri: boolean;
    formatDate: (str?: string) => string;
    posterPath?: string | null;
    backdropPath?: string | null;
}

const EpisodeList = ({
    seasons,
    seasonData,
    isLoadingSeason,
    selectedSeason,
    selectedEpisode,
    onSeasonChange,
    onEpisodeChange,
    numId,
    title,
    imdbId,
    isTauri,
    formatDate,
    posterPath,
    backdropPath,
}: EpisodeListProps) => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [batchMode, setBatchMode] = useState(false);
    const [seasonDownloading, setSeasonDownloading] = useState(false);
    const [selectedEps, setSelectedEps] = useState<Set<number>>(new Set());

    const downloadsStore = useDownloadStore();
    const episodes = seasonData?.episodes ?? [];
    const allSelected =
        episodes.length > 0 && episodes.every((ep: any) => selectedEps.has(ep.episode_number));

    const isEpisodeAvailableOrQueued = (epNum: number) => {
        const epKey = `${numId}:s${selectedSeason}e${epNum}`;
        const isDownloaded = !!downloadsStore.episodeLibrary[epKey];
        const isInTasks = Object.keys(downloadsStore.tasks).some((k) => k.startsWith(epKey));
        return isDownloaded || isInTasks;
    };

    const toggleEp = (num: number) => {
        setSelectedEps((prev) => {
            const next = new Set(prev);
            if (next.has(num)) next.delete(num);
            else next.add(num);
            return next;
        });
    };

    const toggleAll = () => {
        if (allSelected) {
            setSelectedEps(new Set());
        } else {
            const selectable = episodes
                .map((ep: any) => ep.episode_number)
                .filter((n: number) => !isEpisodeAvailableOrQueued(n));
            setSelectedEps(new Set(selectable));
        }
    };

    const playEpisode = (epNumber: number) => {
        onEpisodeChange(epNumber);
        navigate(`/watch/${numId}?type=tv&s=${selectedSeason}&e=${epNumber}`);
    };

    const selectedList = Array.from(selectedEps);
    const selectedNotAlreadyDownloadedOrQueued = selectedList.filter(
        (epNum) => !isEpisodeAvailableOrQueued(epNum)
    );
    const isDownloadDisabled =
        selectedEps.size === 0 || selectedNotAlreadyDownloadedOrQueued.length === 0;

    const downloadSelected = async () => {
        if (!imdbId || selectedNotAlreadyDownloadedOrQueued.length === 0) return;
        setSeasonDownloading(true);

        toast({
            title: "Adding to queue",
            description: `Queuing ${selectedNotAlreadyDownloadedOrQueued.length} episode(s)...`,
        });

        let queuedCount = 0;
        for (const ep of selectedNotAlreadyDownloadedOrQueued) {
            try {
                const torrentioUrl = `https://torrentio.strem.fun/stream/series/${imdbId}:${selectedSeason}:${ep}.json`;
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 8000);
                const res = await fetch(torrentioUrl, { signal: controller.signal });
                clearTimeout(timeoutId);
                const data = await res.json();

                if (!data?.streams?.length) {
                    continue;
                }

                const { defaultQuality, maxDownloadSizeGb } = useSettingsStore.getState();
                const bestStream =
                    pickBestTorrentioStream(data.streams, defaultQuality, maxDownloadSizeGb) ||
                    data.streams[0];

                const streamUrl = bestStream?.url;
                const streamInfoHash = bestStream?.infoHash;
                const magnetUrl = streamUrl?.startsWith("magnet:")
                    ? streamUrl
                    : streamInfoHash
                      ? `magnet:?xt=urn:btih:${streamInfoHash}`
                      : null;
                if (!magnetUrl) continue;

                const infoHash = streamInfoHash || magnetUrl.match(/btih:([a-fA-F0-9]+)/)?.[1];
                if (!infoHash) continue;

                const episodeKey = `${numId}:s${selectedSeason}e${ep}`;
                const taskKey = `${episodeKey}::${infoHash}`;
                const episodeMedia: StreamVaultMedia = {
                    id: numId,
                    mediaType: "tv",
                    title: `${title} - S${selectedSeason}:E${ep}`,
                    posterPath: posterPath || null,
                    backdropPath: backdropPath || null,
                    year: "",
                    rating: 0,
                    genres: [],
                    status: null,
                };

                downloadsStore.addTask(
                    episodeMedia,
                    infoHash,
                    magnetUrl || undefined,
                    streamUrl || undefined,
                    taskKey
                );
                queuedCount += 1;
            } catch (e) {
                console.error(`Failed to queue episode ${title} S${selectedSeason}:E${ep}:`, e);
            }
            await new Promise((r) => setTimeout(r, 400));
        }

        if (queuedCount > 0) {
            toast({
                title: "Added to downloads",
                description: `Queued ${queuedCount} of ${selectedNotAlreadyDownloadedOrQueued.length} episode(s). Open Downloads to track progress.`,
            });
        } else {
            toast({
                title: "No downloadable sources found",
                description: "Try selecting a different season or streaming directly.",
                variant: "destructive",
            });
        }

        setSelectedEps(new Set());
        setBatchMode(false);
        setSeasonDownloading(false);
    };

    const regularSeasons = seasons.filter((s) => s.season_number > 0);

    return (
        <div className="space-y-5">
            {/* Horizontal season selector (compact above episodes on mobile & desktop) */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1 max-w-full">
                    {regularSeasons.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                                onSeasonChange(s.season_number);
                                onEpisodeChange(1);
                                setSelectedEps(new Set());
                            }}
                            className={`px-4 min-h-[40px] rounded-full text-xs font-bold transition-colors whitespace-nowrap shrink-0 border ${
                                selectedSeason === s.season_number
                                    ? "bg-[#F59E0B] border-[#F59E0B] text-[#08090C]"
                                    : "bg-[#111318] border-[#262A36] text-[#94A3B8] hover:text-white"
                            }`}
                        >
                            Season {s.season_number}
                        </button>
                    ))}
                </div>

                {isTauri && episodes.length > 0 && (
                    <div className="flex items-center gap-2">
                        {batchMode ? (
                            <>
                                <button
                                    type="button"
                                    onClick={toggleAll}
                                    className="text-xs font-semibold text-[#94A3B8] hover:text-white min-h-[36px] px-2"
                                >
                                    {allSelected ? "Clear" : "Select All"}
                                </button>
                                <Button
                                    size="sm"
                                    disabled={isDownloadDisabled || seasonDownloading}
                                    onClick={downloadSelected}
                                    className="min-h-[38px] bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold text-xs"
                                >
                                    <Download className="w-3.5 h-3.5 mr-1.5" />
                                    {seasonDownloading ? "Queuing…" : `Queue (${selectedEps.size})`}
                                </Button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setBatchMode(false);
                                        setSelectedEps(new Set());
                                    }}
                                    className="text-xs font-semibold text-[#64748B] hover:text-white min-h-[36px] px-2"
                                >
                                    Done
                                </button>
                            </>
                        ) : (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setBatchMode(true)}
                                className="min-h-[38px] border-[#262A36] bg-[#111318] text-[#94A3B8] hover:text-white text-xs gap-1.5"
                            >
                                <ListChecks className="w-3.5 h-3.5" />
                                Batch Download
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {isLoadingSeason ? (
                <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-24 w-full rounded-xl bg-[#111318]" />
                    ))}
                </div>
            ) : (
                <div className="space-y-2.5">
                    {episodes.map((ep: any) => {
                        const epKey = `${numId}:s${selectedSeason}e${ep.episode_number}`;
                        const isDownloaded = !!downloadsStore.episodeLibrary[epKey];
                        const isInTasks = Object.keys(downloadsStore.tasks).some((k) =>
                            k.startsWith(epKey)
                        );
                        const isSelected = selectedEpisode === ep.episode_number;

                        return (
                            <div
                                key={ep.id}
                                className={`group p-2.5 sm:p-3 rounded-xl border transition-colors flex items-center gap-3 ${
                                    isSelected
                                        ? "bg-[#F59E0B]/[0.08] border-[#F59E0B]/40"
                                        : "bg-[#111318] border-white/[0.06] hover:border-[#262A36]"
                                }`}
                            >
                                {batchMode && isTauri && (
                                    <button
                                        type="button"
                                        disabled={isDownloaded || isInTasks}
                                        onClick={() => toggleEp(ep.episode_number)}
                                        className={`shrink-0 p-1.5 rounded-md ${
                                            isDownloaded || isInTasks
                                                ? "text-[#262A36] cursor-not-allowed"
                                                : "text-[#94A3B8] hover:text-white"
                                        }`}
                                        aria-label={
                                            selectedEps.has(ep.episode_number)
                                                ? "Deselect episode"
                                                : "Select episode"
                                        }
                                    >
                                        {isDownloaded ? (
                                            <CheckSquare className="w-5 h-5 text-[#34C759]/50" />
                                        ) : isInTasks ? (
                                            <CheckSquare className="w-5 h-5 text-[#F59E0B]/50" />
                                        ) : selectedEps.has(ep.episode_number) ? (
                                            <CheckSquare className="w-5 h-5 text-[#F59E0B]" />
                                        ) : (
                                            <Square className="w-5 h-5" />
                                        )}
                                    </button>
                                )}

                                {/* 1-tap play thumbnail with always-visible touch indicator on mobile */}
                                <button
                                    type="button"
                                    onClick={() => playEpisode(ep.episode_number)}
                                    className="relative w-28 sm:w-32 aspect-video shrink-0 rounded-lg overflow-hidden bg-[#08090C] ring-1 ring-white/10"
                                    aria-label={`Play Episode ${ep.episode_number}: ${ep.name}`}
                                >
                                    <img
                                        src={backdropUrl(ep.still_path, "w300")}
                                        alt={ep.name}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-cover"
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/35 md:bg-black/45 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                        <span className="w-9 h-9 rounded-full bg-[#F59E0B]/95 flex items-center justify-center shadow-lg">
                                            <Play className="w-4 h-4 text-[#08090C] fill-[#08090C] ml-0.5" />
                                        </span>
                                    </div>
                                </button>

                                {/* 1-tap play text column */}
                                <button
                                    type="button"
                                    onClick={() => playEpisode(ep.episode_number)}
                                    className="flex-1 min-w-0 text-left"
                                >
                                    <div className="flex items-center gap-1.5 mb-0.5">
                                        <span className="font-mono text-[11px] font-medium text-[#F59E0B]">
                                            E{ep.episode_number}
                                        </span>
                                        {ep.air_date && (
                                            <>
                                                <span className="text-[#64748B] text-[10px]">·</span>
                                                <span className="font-mono text-[10px] text-[#64748B]">
                                                    {formatDate(ep.air_date)}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                    <h4 className="text-sm font-semibold text-white truncate group-hover:text-[#FBBF24] transition-colors">
                                        {ep.name}
                                    </h4>
                                    <p className="text-xs text-[#94A3B8] line-clamp-2 mt-0.5 leading-snug">
                                        {ep.overview || "No description available."}
                                    </p>
                                </button>

                                {isTauri && !batchMode && (
                                    <div className="shrink-0">
                                        {isDownloaded ? (
                                            <span
                                                className="w-10 h-10 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center"
                                                title="Downloaded"
                                            >
                                                <Check className="w-4 h-4" />
                                            </span>
                                        ) : isInTasks ? (
                                            <span
                                                className="w-10 h-10 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center text-[10px] font-mono font-bold"
                                                title="In Queue"
                                            >
                                                …
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    downloadEpisode(
                                                        numId,
                                                        title,
                                                        selectedSeason,
                                                        ep.episode_number,
                                                        imdbId || "",
                                                        posterPath,
                                                        backdropPath
                                                    )
                                                }
                                                aria-label={`Download Episode ${ep.episode_number}`}
                                                title={`Download Episode ${ep.episode_number}`}
                                                className="w-10 h-10 rounded-full bg-[#191C24] border border-white/10 text-[#94A3B8] hover:text-[#F59E0B] hover:border-[#F59E0B]/40 flex items-center justify-center transition-colors"
                                            >
                                                <Download className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default EpisodeList;
