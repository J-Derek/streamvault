import { useNavigate } from "react-router-dom";
import { Check, Play } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useDownloadStore } from "@/store/downloads";
import { backdropUrl } from "@/lib/tmdb";

interface EpisodeListProps {
    seasons: { id: number; season_number: number }[];
    seasonData: any;
    isLoadingSeason: boolean;
    selectedSeason: number;
    selectedEpisode: number;
    onSeasonChange: (season: number) => void;
    onEpisodeChange: (episode: number) => void;
    numId: number;
    formatDate: (str?: string) => string;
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
    formatDate,
}: EpisodeListProps) => {
    const navigate = useNavigate();
    const episodeLibrary = useDownloadStore((s) => s.episodeLibrary);
    const episodes = seasonData?.episodes ?? [];

    return (
        <div className="flex flex-col md:flex-row gap-6">
            <div className="w-full md:w-48 shrink-0 space-y-2">
                <h3 className="text-white font-bold mb-3">Seasons</h3>
                <div className="flex flex-row md:flex-col gap-2 overflow-x-auto pb-2">
                    {seasons
                        .filter((s) => s.season_number > 0)
                        .map((s) => (
                            <button
                                key={s.id}
                                onClick={() => {
                                    onSeasonChange(s.season_number);
                                    onEpisodeChange(1);
                                }}
                                className={`px-4 py-2 rounded-lg text-sm text-left transition-all whitespace-nowrap ${
                                    selectedSeason === s.season_number
                                        ? "bg-[#E50914] text-white"
                                        : "bg-[#1C1C1E] text-[#AEAEB2] hover:text-white border border-[#3A3A3C]"
                                }`}
                            >
                                Season {s.season_number}
                            </button>
                        ))}
                </div>
            </div>
            <div className="flex-1 space-y-4">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-white font-bold">
                        {seasonData?.name || `Season ${selectedSeason}`}
                        <span className="text-[#636366] font-normal ml-2 text-sm">
                            {episodes.length} Episodes
                        </span>
                    </h3>
                </div>
                {isLoadingSeason ? (
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <Skeleton key={i} className="h-20 w-full bg-[#1C1C1E]" />
                        ))}
                    </div>
                ) : (
                    <div className="grid gap-3">
                        {episodes.map((ep: any) => {
                            const epKey = `${numId}:s${selectedSeason}e${ep.episode_number}`;
                            const isInLibrary = !!episodeLibrary[epKey];
                            return (
                                <div
                                    key={ep.id}
                                    className={`group p-3 rounded-xl border transition-all flex items-center gap-4 ${
                                        selectedEpisode === ep.episode_number
                                            ? "bg-[#E50914]/10 border-[#E50914]/50"
                                            : "bg-[#1C1C1E] border-[#3A3A3C] hover:border-[#636366]"
                                    }`}
                                >
                                    <div className="relative w-32 aspect-video shrink-0 rounded-lg overflow-hidden bg-[#0D0D0D]">
                                        <img
                                            src={backdropUrl(ep.still_path, "w300")}
                                            alt={ep.name}
                                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                                        />
                                        {isInLibrary && (
                                            <button
                                                onClick={() => {
                                                    onEpisodeChange(ep.episode_number);
                                                    navigate(`/watch/${numId}?type=tv&offline=true&s=${selectedSeason}&e=${ep.episode_number}`);
                                                }}
                                                className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity"
                                                aria-label={`Play episode ${ep.episode_number}`}
                                            >
                                                <Play className="w-8 h-8 text-white fill-current" />
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-[#E50914] text-xs font-bold uppercase tracking-wider">
                                                Episode {ep.episode_number}
                                            </span>
                                            {ep.air_date && (
                                                <>
                                                    <span className="text-[#636366] text-xs">•</span>
                                                    <span className="text-[#636366] text-xs">
                                                        {formatDate(ep.air_date)}
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                        <h4 className="text-white font-semibold truncate group-hover:text-[#E50914] transition-colors">
                                            {ep.name}
                                        </h4>
                                        <p className="text-[#AEAEB2] text-xs line-clamp-2 mt-1 pr-4">
                                            {ep.overview || "No overview available for this episode."}
                                        </p>
                                    </div>
                                    {isInLibrary && (
                                        <div className="shrink-0 flex items-center gap-2">
                                            <span className="flex items-center gap-1.5 bg-[#34C759]/10 text-[#34C759] border border-[#34C759]/20 px-2.5 py-1 rounded-full text-xs font-semibold">
                                                <Check className="w-3.5 h-3.5" />
                                                In Library
                                            </span>
                                            <Button
                                                size="sm"
                                                onClick={() => {
                                                    onEpisodeChange(ep.episode_number);
                                                    navigate(`/watch/${numId}?type=tv&offline=true&s=${selectedSeason}&e=${ep.episode_number}`);
                                                }}
                                                className="bg-[#E50914] hover:bg-[#B00610] text-white h-8 px-3 gap-1"
                                            >
                                                <Play className="w-3.5 h-3.5 fill-current" />
                                                Play
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default EpisodeList;
