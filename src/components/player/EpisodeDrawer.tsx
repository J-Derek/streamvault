import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Play, Check, Tv } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { getTVSeasonDetails, backdropUrl } from "@/lib/tmdb";
import { useDownloadStore } from "@/store/downloads";

interface EpisodeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  showId: number;
  showTitle: string;
  seasons: { id: number; season_number: number }[];
  currentSeason: number;
  currentEpisode: number;
  onSelectEpisode: (season: number, episode: number) => void;
}

export const EpisodeDrawer = ({
  open,
  onOpenChange,
  showId,
  showTitle,
  seasons,
  currentSeason,
  currentEpisode,
  onSelectEpisode,
}: EpisodeDrawerProps) => {
  const [viewSeason, setViewSeason] = useState(currentSeason);
  const episodeLibrary = useDownloadStore((s) => s.episodeLibrary);

  useEffect(() => {
    if (open) setViewSeason(currentSeason);
  }, [open, currentSeason]);

  const { data: seasonData, isLoading } = useQuery({
    queryKey: ["tvSeason", showId, viewSeason],
    queryFn: () => getTVSeasonDetails(showId, viewSeason),
    enabled: open && showId > 0,
  });

  const regularSeasons = seasons.filter((s) => s.season_number > 0);
  const episodes = seasonData?.episodes ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-[88vw] max-w-md bg-[#0C0E13] border-l border-white/10 text-white p-0 flex flex-col z-[150]"
      >
        <SheetHeader className="p-4 border-b border-white/10 text-left space-y-3">
          <SheetTitle className="font-display text-lg font-extrabold text-white truncate pr-6">
            {showTitle}
          </SheetTitle>

          <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-0.5">
            {regularSeasons.map((s) => {
              const active = viewSeason === s.season_number;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setViewSeason(s.season_number)}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors shrink-0 ${
                    active
                      ? "bg-[#F59E0B] border-[#F59E0B] text-[#08090C]"
                      : "bg-[#111318] border-white/10 text-[#94A3B8] hover:text-white"
                  }`}
                >
                  S{s.season_number}
                </button>
              );
            })}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl bg-[#111318]" />
            ))}

          {!isLoading &&
            episodes.map((ep: any) => {
              const isCurrent =
                viewSeason === currentSeason && ep.episode_number === currentEpisode;
              const isSaved = !!episodeLibrary[`${showId}:s${viewSeason}e${ep.episode_number}`];

              return (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => {
                    onSelectEpisode(viewSeason, ep.episode_number);
                    onOpenChange(false);
                  }}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-colors ${
                    isCurrent
                      ? "bg-[#F59E0B]/15 border-[#F59E0B]/50"
                      : "bg-[#111318] border-white/[0.06] hover:border-white/20"
                  }`}
                >
                  <div className="relative w-24 aspect-video rounded-lg overflow-hidden bg-[#191C24] shrink-0">
                    {ep.still_path ? (
                      <img
                        src={backdropUrl(ep.still_path, "w300")}
                        alt={ep.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Tv className="w-4 h-4 text-[#64748B]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center ${
                          isCurrent ? "bg-[#F59E0B] text-[#08090C]" : "bg-black/65 text-white"
                        }`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-[#F59E0B]">
                        E{ep.episode_number}
                      </span>
                      {isCurrent && (
                        <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#08090C] font-bold">
                          Playing
                        </span>
                      )}
                      {isSaved && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#34C759]/15 text-[#34C759]">
                          <Check className="w-2.5 h-2.5" />
                          Saved
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-white truncate mt-0.5">
                      {ep.name}
                    </p>
                    {ep.runtime && (
                      <p className="font-mono text-[10px] text-[#64748B] mt-0.5">
                        {ep.runtime}m
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
        </div>
      </SheetContent>
    </Sheet>
  );
};
