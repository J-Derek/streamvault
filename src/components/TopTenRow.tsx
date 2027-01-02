import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getTrendingMovies, getPopularTVShows, posterUrl } from "@/lib/tmdb";
import { normalizeMedia } from "@/lib/tmdb-types";

interface TopTenRowProps {
  mediaType?: "movie" | "tv";
}

const TopTenRow = ({ mediaType = "movie" }: TopTenRowProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["topTenToday", mediaType],
    queryFn: () => (mediaType === "tv" ? getPopularTVShows() : getTrendingMovies()),
  });

  const scroll = (dir: "left" | "right") => {
    scrollRef.current?.scrollBy({ left: dir === "left" ? -420 : 420, behavior: "smooth" });
  };

  const items = (data?.results ?? []).slice(0, 10);
  if (!isLoading && items.length === 0) return null;

  return (
    <section className="relative group/row">
      <div className="flex items-center justify-between mb-4 px-4 md:px-10">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-xl md:text-2xl font-extrabold tracking-tight text-[#F8FAFC]">
            Top 10 Today
          </h2>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F59E0B]">
            {mediaType === "tv" ? "Series" : "Films"}
          </span>
        </div>
        <Link
          to={mediaType === "tv" ? "/browse?type=tv&sort=popularity.desc" : "/browse?sort=popularity.desc"}
          className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] hover:text-[#F59E0B] transition-colors"
        >
          See All →
        </Link>
      </div>

      <div className="relative">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => scroll("left")}
          aria-label="Scroll Top 10 left"
          className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-[#08090C]/85 opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white"
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => scroll("right")}
          aria-label="Scroll Top 10 right"
          className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-[#08090C]/85 opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white"
        >
          <ChevronRight className="w-5 h-5" />
        </Button>

        <div
          ref={scrollRef}
          className="flex gap-5 md:gap-6 overflow-x-auto scrollbar-hide px-4 md:px-10 pb-3"
        >
          {isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-end gap-1.5 flex-shrink-0">
                <Skeleton className="w-10 h-20 rounded bg-[#111318]" />
                <Skeleton className="w-[126px] sm:w-[144px] md:w-[164px] aspect-[2/3] rounded-xl bg-[#111318]" />
              </div>
            ))}

          {items.map((raw, idx) => {
            const media = normalizeMedia(raw as any, mediaType);
            const rank = idx + 1;
            const isFirst = rank === 1;
            return (
              <Link
                key={media.id}
                to={`/title/${media.id}?type=${media.mediaType}`}
                className="group flex items-end gap-1.5 flex-shrink-0 cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className="font-display font-black leading-[0.82] select-none pb-6 z-0 transition-transform duration-300 group-hover:-translate-y-1 min-w-[2.1rem] text-right"
                  style={{
                    fontSize: rank >= 10 ? "3.75rem" : "4.8rem",
                    color: "transparent",
                    WebkitTextStroke: isFirst
                      ? "2px rgba(245, 158, 11, 0.9)"
                      : "1.5px rgba(248, 250, 252, 0.35)",
                    letterSpacing: "-0.05em",
                  }}
                >
                  {rank}
                </span>

                <div className="relative z-10 w-[124px] sm:w-[142px] md:w-[162px]">
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#111318] ring-1 ring-white/[0.08] transition-all duration-300 group-hover:-translate-y-1.5 group-hover:ring-[#F59E0B]/50 group-hover:shadow-[0_14px_30px_rgba(0,0,0,0.65)]">
                    {media.posterPath ? (
                      <img
                        src={posterUrl(media.posterPath, "w342")}
                        alt={media.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#191C24]">
                        <Film className="w-7 h-7 text-[#64748B]" />
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#E2E8F0] truncate group-hover:text-[#FBBF24] transition-colors">
                    {media.title}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default TopTenRow;
