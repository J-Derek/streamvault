import { useState } from "react";
import { Star, Check, Film, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import type { StreamVaultMedia } from "@/lib/tmdb-types";
import { posterUrl } from "@/lib/tmdb";
import { useDownloadStore } from "@/store/downloads";
import { useWatchlist } from "@/store/watchlist";

const statusConfig: Record<string, { label: string; className: string }> = {
  completed: { label: "Completed", className: "bg-emerald-500/20 text-emerald-300 border-emerald-400/20" },
  ongoing: { label: "Ongoing", className: "bg-sky-500/20 text-sky-300 border-sky-400/20" },
  cancelled: { label: "Cancelled", className: "bg-slate-500/20 text-slate-300 border-slate-400/20" },
  new: { label: "New", className: "bg-amber-500/20 text-amber-300 border-amber-400/20" },
  leaving: { label: "Leaving Soon", className: "bg-orange-500/20 text-orange-300 border-orange-400/20" },
};

const MovieCard = ({
  media,
  onClick,
  subtitle,
  fluid = false,
}: {
  media: StreamVaultMedia;
  onClick?: () => void;
  subtitle?: string;
  fluid?: boolean;
}) => {
  const [imgError, setImgError] = useState(false);
  const statusData = media.status && (media.mediaType === "tv" || media.status === "leaving")
    ? statusConfig[media.status]
    : null;
  const isDownloaded = useDownloadStore((s) => !!s.offlineLibrary[media.id]);
  const inWatchlist = useWatchlist((s) => s.isInWatchlist(media.id));
  const addItem = useWatchlist((s) => s.addItem);
  const removeItem = useWatchlist((s) => s.removeItem);

  const hasPoster = !!media.posterPath && !imgError;

  const toggleWatchlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (inWatchlist) {
      removeItem(media.id);
    } else {
      addItem({
        id: media.id,
        mediaType: media.mediaType,
        title: media.title,
        posterPath: media.posterPath ?? null,
        rating: media.rating ?? 0,
        year: media.year ?? "",
        genres: media.genres ?? [],
        contentStatus: media.status ?? null,
      });
    }
  };

  const content = (
    <>
      {/* Borderless elevated cinema poster */}
      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#111318] ring-1 ring-white/[0.08] transition-all duration-300 ease-out group-hover:-translate-y-1.5 group-hover:ring-[#F59E0B]/40 group-hover:shadow-[0_16px_36px_rgba(0,0,0,0.65)]">
        {hasPoster ? (
          <img
            src={posterUrl(media.posterPath, 'w342')}
            alt={media.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#191C24] to-[#0D0F14] gap-2">
            <Film className="w-8 h-8 text-[#64748B]" />
            <span className="text-xs font-semibold text-[#94A3B8] line-clamp-3">{media.title}</span>
          </div>
        )}

        {/* Glass rating pill (top-left) */}
        {!subtitle && media.rating > 0 && (
          <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#08090C]/85 md:backdrop-blur-sm border border-white/10">
            <Star className="w-2.5 h-2.5 fill-[#F59E0B] text-[#F59E0B]" />
            <span className="font-mono text-[10px] font-medium text-[#FBBF24] tabular-nums">
              {media.rating.toFixed(1)}
            </span>
          </div>
        )}

        {/* Status badge (bottom-left, TV / Leaving Soon only) */}
        {statusData && !subtitle && (
          <span className={`absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#08090C]/85 md:backdrop-blur-sm border ${statusData.className}`}>
            {statusData.label}
          </span>
        )}

        {/* Downloaded badge */}
        {isDownloaded && !subtitle && (
          <div className="absolute top-2.5 right-2.5 p-1 rounded-full bg-[#F59E0B] shadow-lg" title="Available Offline">
            <Check className="w-3 h-3 text-[#08090C]" strokeWidth={3} />
          </div>
        )}

        {/* Quick watchlist toggle */}
        {!onClick && !subtitle && (
          <button
            type="button"
            onClick={toggleWatchlist}
            title={inWatchlist ? "Remove from watchlist" : "Add to watchlist"}
            aria-label={inWatchlist ? "Remove from watchlist" : "Add to watchlist"}
            className={`absolute bottom-2.5 right-2.5 z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all border md:backdrop-blur-sm ${
              inWatchlist
                ? "bg-[#F59E0B] border-[#F59E0B] text-[#08090C] opacity-100"
                : "bg-[#08090C]/85 border-white/25 text-white opacity-90 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100 hover:bg-[#08090C]"
            }`}
          >
            {inWatchlist ? <Check className="w-4 h-4" strokeWidth={2.5} /> : <Plus className="w-4 h-4" />}
          </button>
        )}

        {/* Subtle bottom hover scrim */}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#08090C]/90 via-[#08090C]/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none" />
      </div>

      {/* Info */}
      <div className="mt-2.5 px-0.5 text-left">
        <h3 className="text-[13.5px] font-semibold text-[#F8FAFC] truncate leading-snug group-hover:text-[#FBBF24] transition-colors">
          {media.title}
        </h3>
        {subtitle ? (
          <p className="font-mono text-[10px] font-medium text-[#64748B] uppercase tracking-wider mt-0.5">{subtitle}</p>
        ) : (
          media.year && (
            <p className="font-mono text-[11px] text-[#64748B] mt-0.5">{media.year}</p>
          )
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button onClick={onClick} className="group relative flex-shrink-0 w-full cursor-pointer block">
        {content}
      </button>
    );
  }

  return (
    <Link
      to={`/title/${media.id}?type=${media.mediaType}`}
      className={`group relative flex-shrink-0 cursor-pointer block ${
        fluid ? "w-full" : "w-[136px] sm:w-[156px] md:w-[180px]"
      }`}
    >
      {content}
    </Link>
  );
};

export default MovieCard;
