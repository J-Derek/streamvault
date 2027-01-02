import { useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import MovieCard from "@/components/MovieCard";
import { getRecommendations } from "@/lib/tmdb";
import { normalizeMedia } from "@/lib/tmdb-types";
import { useWatchlist } from "@/store/watchlist";
import { useDownloadStore } from "@/store/downloads";

const PersonalizedRow = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const watchlistItems = useWatchlist((s) => s.items);
  const offlineLibrary = useDownloadStore((s) => s.offlineLibrary);

  const seed = useMemo(() => {
    if (watchlistItems.length > 0) {
      const latest = watchlistItems[0];
      return {
        id: latest.id,
        title: latest.title,
        mediaType: (latest.mediaType === "tv" ? "tv" : "movie") as "movie" | "tv",
        verb: "Saved",
      };
    }
    const offlineValues = Object.values(offlineLibrary).filter((t) => t?.media);
    if (offlineValues.length > 0) {
      const m = offlineValues[0].media!;
      return {
        id: m.id,
        title: m.title,
        mediaType: (m.mediaType === "tv" ? "tv" : "movie") as "movie" | "tv",
        verb: "Downloaded",
      };
    }
    return null;
  }, [watchlistItems, offlineLibrary]);

  const { data, isLoading } = useQuery({
    queryKey: ["personalizedRecs", seed?.mediaType, seed?.id],
    queryFn: () => getRecommendations(seed!.mediaType, seed!.id),
    enabled: !!seed,
  });

  if (!seed) return null;

  const results = data?.results ?? [];
  if (!isLoading && results.length === 0) return null;

  const scroll = (dir: "left" | "right") => {
    scrollRef.current?.scrollBy({ left: dir === "left" ? -400 : 400, behavior: "smooth" });
  };

  return (
    <section className="relative group/row">
      <div className="flex items-baseline justify-between mb-4 px-4 md:px-10 gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F59E0B]">
            Because You {seed.verb}
          </p>
          <h2 className="font-display text-xl md:text-2xl font-extrabold tracking-tight text-[#F8FAFC] truncate">
            {seed.title}
          </h2>
        </div>
      </div>

      <div className="relative">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Scroll recommendations left"
          className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-[#08090C]/85 opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white"
          onClick={() => scroll("left")}
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Scroll recommendations right"
          className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-[#08090C]/85 opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white"
          onClick={() => scroll("right")}
        >
          <ChevronRight className="w-5 h-5" />
        </Button>

        <div
          ref={scrollRef}
          className="flex gap-3.5 md:gap-4 overflow-x-auto scrollbar-hide px-4 md:px-10 pb-3"
        >
          {isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex-shrink-0 w-[136px] sm:w-[156px] md:w-[180px] space-y-2">
                <Skeleton className="aspect-[2/3] w-full rounded-xl bg-[#111318]" />
                <Skeleton className="h-4 w-3/4 bg-[#111318]" />
              </div>
            ))}

          {results.slice(0, 14).map((item: any, i: number) => {
            const media = normalizeMedia(item, seed.mediaType);
            return <MovieCard key={`${media.id}-${i}`} media={media} />;
          })}
        </div>
      </div>
    </section>
  );
};

export default PersonalizedRow;
