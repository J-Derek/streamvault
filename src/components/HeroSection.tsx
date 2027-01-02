import { useState, useEffect, useRef } from "react";
import { Play, Plus, Check, Info, Star, ChevronLeft, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getTrendingMovies, getPopularTVShows, backdropUrl, getGenres } from "@/lib/tmdb";
import { normalizeMedia } from "@/lib/tmdb-types";
import { useWatchlist } from "@/store/watchlist";
import { useToast } from "@/hooks/use-toast";

interface HeroSectionProps {
  mediaFilter?: "all" | "movie" | "tv";
}

const HeroSection = ({ mediaFilter = "all" }: HeroSectionProps) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [genreMap, setGenreMap] = useState<Record<number, string>>({});
  const { addItem, removeItem, isInWatchlist } = useWatchlist();
  const { toast } = useToast();
  const touchStartX = useRef<number | null>(null);
  const activeMediaType: "movie" | "tv" = mediaFilter === "tv" ? "tv" : "movie";

  const { data: genreData } = useQuery({
    queryKey: ['genres', activeMediaType],
    queryFn: () => getGenres(activeMediaType),
  });

  useEffect(() => {
    setCurrentIndex(0);
  }, [activeMediaType]);

  useEffect(() => {
    if (genreData?.genres) {
      const map: Record<number, string> = {};
      genreData.genres.forEach(g => map[g.id] = g.name);
      setGenreMap(map);
    }
  }, [genreData]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['heroTrending', activeMediaType],
    queryFn: () => (activeMediaType === "tv" ? getPopularTVShows() : getTrendingMovies()),
  });

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pauseAutoAdvance = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };
  useEffect(() => {
    if (data && data.results.length > 0) {
      const maxLen = Math.min(data.results.length, 5);
      intervalRef.current = setInterval(() => {
        setCurrentIndex((prev) => (prev + 1) % maxLen);
      }, 7000);
    }
    return pauseAutoAdvance;
  }, [data, activeMediaType]);

  if (isLoading || isError || !data || data.results.length === 0) {
    return <section className="relative w-full h-[70vh] sm:h-[74vh] md:h-[84vh] bg-[#08090C] animate-pulse" />;
  }

  const topResults = data.results.slice(0, 5);
  const safeIndex = currentIndex % topResults.length;
  const currentItem = topResults[safeIndex];
  const media = normalizeMedia(currentItem, activeMediaType);
  const saved = isInWatchlist(media.id);

  const nextHero = () => {
    pauseAutoAdvance();
    setCurrentIndex((prev) => (prev + 1) % topResults.length);
  };
  const prevHero = () => {
    pauseAutoAdvance();
    setCurrentIndex((prev) => (prev === 0 ? topResults.length - 1 : prev - 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) >= 45) {
      if (dx < 0) nextHero();
      else prevHero();
    }
  };

  return (
    <section
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full h-[70vh] sm:h-[74vh] md:h-[84vh] overflow-hidden group bg-[#08090C]"
    >
      <img
        key={media.id}
        src={backdropUrl(media.backdropPath, typeof window !== 'undefined' && window.innerWidth < 768 ? 'w780' : 'w1280')}
        alt={media.title}
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover animate-fade-in scale-[1.01]"
      />

      {/* Atmospheric layered cinema scrims */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/45 to-[#08090C]/20" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#08090C]/95 via-[#08090C]/45 to-transparent" />

      {/* Subtle arrow controls */}
      <Button
        variant="ghost"
        size="icon"
        onClick={prevHero}
        aria-label="Previous featured title"
        className="absolute left-5 top-1/2 -translate-y-1/2 z-20 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-white/70 hover:text-white hover:bg-black/60 opacity-0 group-hover:opacity-100 transition-all hidden md:flex"
      >
        <ChevronLeft className="w-6 h-6" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={nextHero}
        aria-label="Next featured title"
        className="absolute right-5 top-1/2 -translate-y-1/2 z-20 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-white/70 hover:text-white hover:bg-black/60 opacity-0 group-hover:opacity-100 transition-all hidden md:flex"
      >
        <ChevronRight className="w-6 h-6" />
      </Button>

      {/* Editorial Hero Content */}
      <div className="absolute bottom-0 left-0 right-0 px-5 md:px-12 pb-14 md:pb-24 max-w-[1400px] mx-auto z-10">
        <div key={currentItem.id} className="max-w-2xl space-y-4 animate-fade-up">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.18em] uppercase text-[#F59E0B]">
            <span className="w-5 h-[1px] bg-[#F59E0B]" />
            FEATURED · 0{currentIndex + 1} / 0{topResults.length}
          </div>

          <h1 className="font-display text-4xl md:text-6xl font-extrabold tracking-[-0.03em] text-[#F8FAFC] leading-[1.03] text-balance">
            {media.title}
          </h1>

          {/* Frosted Metadata Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            {media.year && (
              <span className="px-2.5 py-1 rounded-full bg-[#08090C]/75 md:bg-white/[0.08] md:backdrop-blur-md border border-white/[0.1] font-mono text-xs text-[#F8FAFC]">
                {media.year}
              </span>
            )}
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B]/20 md:bg-[#F59E0B]/15 md:backdrop-blur-md border border-[#F59E0B]/30 font-mono text-xs font-medium text-[#FBBF24]">
              <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
              {media.rating ? media.rating.toFixed(1) : "NR"}
            </span>
            {(currentItem as any).genre_ids?.slice(0, 3).map((id: number) => {
              if (!genreMap[id]) return null;
              return (
                <span key={id} className="px-2.5 py-1 rounded-full bg-[#08090C]/75 md:bg-white/[0.06] md:backdrop-blur-md border border-white/[0.1] text-xs text-[#CBD5E1]">
                  {genreMap[id]}
                </span>
              );
            })}
          </div>

          <p className="text-sm md:text-[15px] text-[#94A3B8] leading-relaxed max-w-lg line-clamp-2">
            {currentItem.overview}
          </p>

          <div className="flex items-center gap-3 pt-2 flex-wrap">
            <Button
              asChild
              size="lg"
              className="gap-2 rounded-full bg-[#F59E0B] text-[#08090C] hover:bg-[#FBBF24] font-bold px-7 min-h-[46px] border-none transition-all"
            >
              <Link to={`/watch/${media.id}?type=${media.mediaType}`}>
                <Play className="w-4 h-4 fill-current" />
                Play Now
              </Link>
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                if (saved) {
                  removeItem(media.id);
                  toast({ title: "Removed from watchlist", description: media.title });
                } else {
                  const gNames = ((currentItem as any).genre_ids ?? [])
                    .map((gid: number) => genreMap[gid])
                    .filter(Boolean);
                  addItem({
                    id: media.id,
                    mediaType: media.mediaType,
                    title: media.title,
                    posterPath: media.posterPath ?? null,
                    rating: media.rating ?? 0,
                    year: media.year ?? "",
                    genres: gNames,
                    contentStatus: media.status ?? null,
                  });
                  toast({ title: "Added to watchlist", description: media.title });
                }
              }}
              className={`gap-2 rounded-full md:backdrop-blur-md min-h-[46px] px-6 transition-all ${
                saved
                  ? "bg-[#F59E0B]/20 border-[#F59E0B]/40 text-[#FBBF24] hover:bg-[#F59E0B]/25"
                  : "bg-[#08090C]/75 md:bg-white/[0.08] border-white/[0.18] text-[#F8FAFC] hover:bg-white/[0.14]"
              }`}
            >
              {saved ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {saved ? "In My List" : "My List"}
            </Button>
            <Button
              asChild
              variant="ghost"
              size="lg"
              className="gap-2 rounded-full text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] min-h-[46px] px-5"
            >
              <Link to={`/title/${media.id}?type=${media.mediaType}`}>
                <Info className="w-4 h-4" />
                Details
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Thin horizontal editorial progress indicators */}
      <div className="absolute bottom-5 md:bottom-8 right-6 md:right-12 z-20 flex items-center gap-2">
        {topResults.map((_, i) => (
          <button
            key={i}
            onClick={() => setCurrentIndex(i)}
            className={`h-1 rounded-full transition-all duration-300 ${
              i === currentIndex ? "w-10 bg-[#F59E0B]" : "w-4 bg-white/25 hover:bg-white/50"
            }`}
            aria-label={`Go to slide ${i + 1}`}
          />
        ))}
      </div>
    </section>
  );
};

export default HeroSection;
