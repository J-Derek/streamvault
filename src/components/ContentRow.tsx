import { useRef } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import MovieCard from "@/components/MovieCard";
import { normalizeMedia, type TMDBListResponse } from "@/lib/tmdb-types";

type FetchFn = () => Promise<TMDBListResponse<any>>;

interface ContentRowProps {
  label: string;
  fetchFn: FetchFn;
  mediaType: "movie" | "tv";
  seeAllHref?: string;
  queryKeySuffix?: string;
  excludeIds?: number[];
  onLoadedIds?: (ids: number[]) => void;
}

const ContentRow = ({
  label,
  fetchFn,
  mediaType,
  seeAllHref,
  queryKeySuffix,
  excludeIds,
}: ContentRowProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["contentRow", label, mediaType, queryKeySuffix ?? ""],
    queryFn: () => fetchFn(),
  });

  const excludeSet = excludeIds ? new Set(excludeIds) : null;
  const items = (data?.results ?? []).filter((item: any) => {
    if (!item?.id) return false;
    return excludeSet ? !excludeSet.has(item.id) : true;
  });

  // Deduplicate within the row itself
  const uniqueItems: any[] = [];
  const seen = new Set<number>();
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      uniqueItems.push(item);
    }
  }

  const scroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const amount = direction === "left" ? -400 : 400;
    scrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  if (!isLoading && !isError && uniqueItems.length === 0) return null;

  return (
    <section className="relative group/row">
      <div className="flex items-center justify-between mb-5 px-4 md:px-10">
        <h2 className="font-display text-xl md:text-2xl font-extrabold tracking-tight text-[#F8FAFC]">
          {label}
        </h2>
        <Link
          to={seeAllHref || (mediaType === "tv" ? "/browse?type=tv" : "/browse")}
          className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] hover:text-[#F59E0B] transition-colors"
        >
          See All →
        </Link>
      </div>

      <div className="relative">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Scroll ${label} left`}
          className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-[#08090C]/80 backdrop-blur-sm opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white"
          onClick={() => scroll("left")}
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Scroll ${label} right`}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-[#08090C]/80 backdrop-blur-sm opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white"
          onClick={() => scroll("right")}
        >
          <ChevronRight className="w-5 h-5" />
        </Button>

        <div
          ref={scrollRef}
          className="flex gap-4 overflow-x-auto scrollbar-hide px-4 md:px-10 pb-3"
        >
          {isLoading &&
            Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex-shrink-0 w-[136px] sm:w-[156px] md:w-[180px] space-y-2">
                <Skeleton className="aspect-[2/3] w-full rounded-xl bg-[#111318] animate-pulse" />
                <Skeleton className="h-4 w-3/4 bg-[#111318] animate-pulse" />
                <Skeleton className="h-3 w-1/2 bg-[#111318] animate-pulse" />
              </div>
            ))}

          {isError && (
            <div className="py-8 text-sm text-[#F59E0B] px-4">
              Failed to load content. Please check your connection.
            </div>
          )}

          {uniqueItems.map((item: any) => {
            const media = normalizeMedia(item, mediaType);
            return <MovieCard key={`${media.mediaType}-${media.id}`} media={media} />;
          })}
        </div>
      </div>
    </section>
  );
};

export default ContentRow;
