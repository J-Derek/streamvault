import { Link } from "react-router-dom";
import { Play, ChevronDown, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { posterUrl } from "@/lib/tmdb";
import { useWatchlist, type WatchStatus } from "@/store/watchlist";

const STATUS_LABELS: Record<WatchStatus, string> = {
    want: "Want to Watch",
    watching: "Watching",
    done: "Done",
    paused: "Paused",
};

interface WatchlistCardProps {
    id: number;
    checked?: boolean;
    onCheck?: (id: number) => void;
}

const WatchlistCard = ({ id, checked = false, onCheck }: WatchlistCardProps) => {
    const { getItem, removeItem, updateStatus } = useWatchlist();
    const item = getItem(id);
    if (!item) return null;

    return (
        <div
            className={`flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl border transition-colors ${
                checked
                    ? "bg-[#111318] border-[#F59E0B]/50"
                    : "bg-[#111318] border-white/[0.08] hover:border-white/20"
            }`}
        >
            {/* Top row: Poster + Full-width Info */}
            <div className="flex items-start gap-3.5 flex-1 min-w-0">
                <Link to={`/title/${item.id}?type=${item.mediaType}`} className="relative shrink-0">
                    <img
                        src={posterUrl(item.posterPath, "w154")}
                        alt={item.title}
                        className="w-[62px] sm:w-[68px] aspect-[2/3] object-cover rounded-lg bg-[#191C24] ring-1 ring-white/10"
                    />
                    <input
                        type="checkbox"
                        checked={checked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => onCheck?.(id)}
                        className="absolute top-1.5 left-1.5 w-4 h-4 rounded accent-[#F59E0B] cursor-pointer opacity-0 sm:hover:opacity-100 focus:opacity-100"
                        style={{ opacity: checked ? 1 : undefined }}
                        aria-label={`Select ${item.title}`}
                    />
                </Link>

                <div className="flex-1 min-w-0 pt-0.5">
                    <Link
                        to={`/title/${item.id}?type=${item.mediaType}`}
                        className="block group"
                    >
                        <h3 className="text-white font-semibold text-[15px] leading-snug line-clamp-2 group-hover:text-[#FBBF24] transition-colors">
                            {item.title}
                        </h3>
                    </Link>

                    <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-[#94A3B8]">
                        {item.year && <span className="font-mono">{item.year}</span>}
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-white/5 text-[#94A3B8]">
                            {item.mediaType === "tv" ? "Series" : "Film"}
                        </span>
                    </div>

                    {item.genres.length > 0 && (
                        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                            {item.genres.slice(0, 3).map((g) => (
                                <span
                                    key={g}
                                    className="text-[10px] px-2 py-0.5 rounded-full bg-[#191C24] text-[#CBD5E1] border border-white/[0.08]"
                                >
                                    {g}
                                </span>
                            ))}
                        </div>
                    )}

                    {item.status === "watching" && item.progress && (
                        <p className="text-[#FBBF24] text-xs mt-1.5 font-medium">{item.progress}</p>
                    )}
                </div>
            </div>

            {/* Bottom row on mobile / right side on desktop: Clean Touch Actions */}
            <div className="flex items-center gap-2 pt-2.5 sm:pt-0 border-t border-white/[0.06] sm:border-t-0 shrink-0">
                <Link
                    to={`/watch/${item.id}?type=${item.mediaType}&title=${encodeURIComponent(item.title)}`}
                    className="flex-1 sm:flex-none"
                >
                    <Button
                        size="sm"
                        className="w-full sm:w-auto min-h-[40px] px-4 gap-1.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-semibold text-xs rounded-xl"
                    >
                        <Play className="w-3.5 h-3.5 fill-current" /> Play
                    </Button>
                </Link>

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 sm:flex-none min-h-[40px] px-3.5 gap-1 bg-[#191C24] border-white/10 text-white hover:bg-[#262A36] text-xs rounded-xl"
                        >
                            Move to <ChevronDown className="w-3.5 h-3.5" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="bg-[#111318] border-[#262A36] text-white">
                        {(Object.entries(STATUS_LABELS) as [WatchStatus, string][])
                            .filter(([s]) => s !== item.status)
                            .map(([s, label]) => (
                                <DropdownMenuItem
                                    key={s}
                                    onClick={() => updateStatus(id, s)}
                                    className="hover:bg-[#191C24] cursor-pointer text-xs"
                                >
                                    {label}
                                </DropdownMenuItem>
                            ))}
                    </DropdownMenuContent>
                </DropdownMenu>

                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${item.title}`}
                            title="Remove"
                            className="text-[#94A3B8] hover:text-red-400 hover:bg-red-500/10 min-h-[40px] min-w-[40px] rounded-xl shrink-0"
                        >
                            <Trash2 className="w-4 h-4" />
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="bg-[#111318] border-[#262A36] text-white">
                        <AlertDialogHeader>
                            <AlertDialogTitle>Remove from watchlist?</AlertDialogTitle>
                            <AlertDialogDescription className="text-[#94A3B8]">
                                "{item.title}" will be removed from your list.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel className="bg-[#191C24] border-[#262A36] text-white hover:bg-[#262A36]">
                                Cancel
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={() => removeItem(id)}
                                className="bg-red-600 hover:bg-red-700 text-white"
                            >
                                Remove
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </div>
    );
};

export default WatchlistCard;
