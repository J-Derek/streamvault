import React, { useEffect, useState, useRef } from "react";
import { Play, X, ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDownloadStore } from "@/store/downloads";
import { getRecentWatches, removeRecentWatch } from "@/lib/continue-watching";
import { Button } from "@/components/ui/button";
import { AnimatePresence, motion } from "framer-motion";

interface ResumeItem {
  key: string;
  source: "offline" | "online";
  isEpisode: boolean;
  showId?: number;
  season?: number;
  episode?: number;
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string | null;
  filePath?: string;
  resumePosition?: number;
  duration?: number;
  lastWatched: number;
}

const ResumeWatchingRow = () => {
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const offlineLibrary = useDownloadStore((state) => state.offlineLibrary);
  const episodeLibrary = useDownloadStore((state) => state.episodeLibrary);
  const [resumeList, setResumeList] = useState<ResumeItem[]>([]);

  useEffect(() => {
    const itemsMap = new Map<string, ResumeItem>();

    // Offline movies (exact resume position)
    Object.values(offlineLibrary).forEach((task) => {
      if (!task.filePath || !task.media) return;
      const filePath = task.filePath;
      const resumeVal = localStorage.getItem(`resume:${filePath}`);
      const durationVal = localStorage.getItem(`duration:${filePath}`);
      const lastWatchedVal = localStorage.getItem(`lastWatched:${filePath}`);

      if (resumeVal && durationVal) {
        const resumePosition = parseFloat(resumeVal);
        const duration = parseFloat(durationVal);
        if (resumePosition > 30 && resumePosition < duration - 60) {
          const dedupeKey = `movie:${task.media.id}`;
          itemsMap.set(dedupeKey, {
            key: `offline:${dedupeKey}:${filePath}`,
            source: "offline",
            isEpisode: false,
            tmdbId: task.media.id,
            mediaType: "movie",
            title: task.media.title,
            posterPath: task.media.posterPath,
            filePath,
            resumePosition,
            duration,
            lastWatched: lastWatchedVal ? parseInt(lastWatchedVal, 10) : 0,
          });
        }
      }
    });

    // Offline TV episodes (exact resume position)
    Object.entries(episodeLibrary).forEach(([key, task]) => {
      if (!task.filePath || !task.media) return;
      const filePath = task.filePath;
      const resumeVal = localStorage.getItem(`resume:${filePath}`);
      const durationVal = localStorage.getItem(`duration:${filePath}`);
      const lastWatchedVal = localStorage.getItem(`lastWatched:${filePath}`);

      if (resumeVal && durationVal) {
        const resumePosition = parseFloat(resumeVal);
        const duration = parseFloat(durationVal);
        if (resumePosition > 30 && resumePosition < duration - 60) {
          const match = key.match(/^(\d+):s(\d+)e(\d+)$/i);
          if (match) {
            const showId = parseInt(match[1], 10);
            const season = parseInt(match[2], 10);
            const episode = parseInt(match[3], 10);
            const title = task.media.title.replace(/\s+-\s+S\d+:E\d+$/i, "");
            const dedupeKey = `tv:${showId}:${season}:${episode}`;
            itemsMap.set(dedupeKey, {
              key: `offline:${dedupeKey}:${filePath}`,
              source: "offline",
              isEpisode: true,
              showId,
              season,
              episode,
              tmdbId: showId,
              mediaType: "tv",
              title,
              posterPath: task.media.posterPath,
              filePath,
              resumePosition,
              duration,
              lastWatched: lastWatchedVal ? parseInt(lastWatchedVal, 10) : 0,
            });
          }
        }
      }
    });

    // Online recently watched entries (title / season / episode level)
    getRecentWatches().forEach((entry) => {
      const isEp = entry.mediaType === "tv" && entry.season != null && entry.episode != null;
      const dedupeKey = isEp
        ? `tv:${entry.id}:${entry.season}:${entry.episode}`
        : `${entry.mediaType}:${entry.id}`;
      if (!itemsMap.has(dedupeKey)) {
        itemsMap.set(dedupeKey, {
          key: `online:${dedupeKey}`,
          source: "online",
          isEpisode: isEp,
          showId: isEp ? entry.id : undefined,
          season: entry.season,
          episode: entry.episode,
          tmdbId: entry.id,
          mediaType: entry.mediaType,
          title: entry.title,
          posterPath: entry.posterPath ?? null,
          lastWatched: entry.watchedAt ?? 0,
        });
      }
    });

    const sorted = Array.from(itemsMap.values()).sort(
      (a, b) => b.lastWatched - a.lastWatched
    );
    setResumeList(sorted.slice(0, 12));
  }, [offlineLibrary, episodeLibrary]);

  const handleRemove = (e: React.MouseEvent, item: ResumeItem) => {
    e.stopPropagation();
    e.preventDefault();

    if (item.source === "offline" && item.filePath) {
      localStorage.removeItem(`resume:${item.filePath}`);
      localStorage.removeItem(`duration:${item.filePath}`);
      localStorage.removeItem(`lastWatched:${item.filePath}`);
    } else {
      removeRecentWatch(item.tmdbId, item.mediaType);
    }

    setResumeList((prev) => prev.filter((r) => r.key !== item.key));
  };

  const handleCardClick = (item: ResumeItem) => {
    if (item.source === "offline") {
      if (item.isEpisode) {
        navigate(`/watch/${item.showId}?type=tv&offline=true&s=${item.season}&e=${item.episode}`);
      } else {
        navigate(`/watch/${item.tmdbId}?type=movie&offline=true`);
      }
      return;
    }
    if (item.isEpisode) {
      navigate(`/watch/${item.tmdbId}?type=tv&s=${item.season}&e=${item.episode}&title=${encodeURIComponent(item.title)}`);
    } else {
      navigate(`/watch/${item.tmdbId}?type=${item.mediaType}&title=${encodeURIComponent(item.title)}`);
    }
  };

  const scroll = (direction: "left" | "right") => {
    scrollRef.current?.scrollBy({ left: direction === "left" ? -320 : 320, behavior: "smooth" });
  };

  const getPosterUrl = (path: string | null) => {
    if (!path) return "";
    if (path.startsWith("http")) return path;
    return `https://image.tmdb.org/t/p/w300${path.startsWith("/") ? "" : "/"}${path}`;
  };

  if (resumeList.length === 0) return null;

  return (
    <section className="relative group/row px-4 md:px-10 mt-2 mb-4">
      <div className="flex items-center gap-2 mb-4">
        <Play className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
        <h2 className="font-display text-xl md:text-2xl font-extrabold tracking-tight text-white">
          Continue Watching
        </h2>
      </div>

      <div className="relative">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Scroll Continue Watching left"
          className="absolute left-0 top-1/2 -translate-y-1/2 z-30 bg-[#08090C]/85 opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white border border-[#262A36]"
          onClick={() => scroll("left")}
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Scroll Continue Watching right"
          className="absolute right-0 top-1/2 -translate-y-1/2 z-30 bg-[#08090C]/85 opacity-0 group-hover/row:opacity-100 transition-opacity hidden md:flex hover:bg-[#111318] text-white border border-[#262A36]"
          onClick={() => scroll("right")}
        >
          <ChevronRight className="w-5 h-5" />
        </Button>

        <div ref={scrollRef} className="flex gap-3.5 overflow-x-auto scrollbar-hide pb-2 pt-1">
          <AnimatePresence initial={false}>
            {resumeList.map((item) => {
              const progress =
                item.resumePosition && item.duration
                  ? (item.resumePosition / item.duration) * 100
                  : 0;
              const imgUrl = getPosterUrl(item.posterPath);

              return (
                <motion.div
                  key={item.key}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85, width: 0, marginRight: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  onClick={() => handleCardClick(item)}
                  className="group relative w-[132px] sm:w-[148px] md:w-[164px] aspect-[2/3] shrink-0 rounded-xl overflow-hidden bg-[#111318] cursor-pointer ring-1 ring-white/[0.08] hover:ring-[#F59E0B]/45 transition-all flex flex-col justify-end"
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={item.title}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[#191C24]" />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-[#08090C]/95 via-[#08090C]/35 to-transparent pointer-events-none" />

                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <div className="w-10 h-10 rounded-full bg-[#F59E0B] flex items-center justify-center shadow-lg">
                      <Play className="w-4 h-4 text-[#08090C] fill-[#08090C] ml-0.5" />
                    </div>
                  </div>

                  {/* Episode / Stream Badge (top-left) */}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide bg-[#08090C]/85 border border-white/15 text-[#FBBF24] z-10 uppercase">
                    {item.isEpisode ? `S${item.season}E${item.episode}` : item.source === "offline" ? "Offline" : "Resume"}
                  </span>

                  {/* High-contrast remove button (top-right) */}
                  <button
                    type="button"
                    onClick={(e) => handleRemove(e, item)}
                    aria-label={`Remove ${item.title} from Continue Watching`}
                    title="Remove from Continue Watching"
                    className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 hover:bg-[#F59E0B] text-white/90 hover:text-[#08090C] flex items-center justify-center transition-colors border border-white/15 z-20"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>

                  <div className="relative p-2.5 z-10 select-none pointer-events-none">
                    <p className="text-xs font-semibold text-white truncate drop-shadow">
                      {item.title}
                    </p>
                    <p className="font-mono text-[9px] text-[#94A3B8] uppercase mt-0.5 tracking-wider">
                      {item.isEpisode
                        ? `Episode ${item.episode}`
                        : item.source === "offline"
                          ? `${Math.round(progress)}% watched`
                          : "Recently watched"}
                    </p>
                  </div>

                  {item.source === "offline" && progress > 0 && (
                    <div className="absolute bottom-0 left-0 w-full h-1 bg-white/10 z-10 pointer-events-none">
                      <div
                        className="h-full bg-[#F59E0B]"
                        style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                      />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

export default ResumeWatchingRow;
