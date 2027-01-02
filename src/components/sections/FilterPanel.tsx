import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { getGenres } from "@/lib/tmdb";

const CURRENT_YEAR = new Date().getFullYear();

const DURATION_OPTIONS = [
    { value: "under90", label: "< 90m" },
    { value: "90to150", label: "90–150m" },
    { value: "over150", label: "150m+" },
];

const TYPE_OPTIONS: { value: "movie" | "tv"; label: string }[] = [
    { value: "movie", label: "Movies" },
    { value: "tv", label: "TV Shows" },
];

interface FilterPanelProps {
    onClose?: () => void;
}

const FilterPanel = ({ onClose }: FilterPanelProps) => {
    const [params, setParams] = useSearchParams();
    const [showAllGenres, setShowAllGenres] = useState(false);

    const mediaType: "movie" | "tv" = params.get("type") === "tv" ? "tv" : "movie";

    const { data: genreData } = useQuery({
        queryKey: ["genres", mediaType],
        queryFn: () => getGenres(mediaType),
    });

    const getGenres_ = () =>
        params
            .get("genres")
            ?.split(",")
            .filter(Boolean)
            .map(Number) ?? [];
    const getRating = () => Number(params.get("rating") ?? 0);
    const getDuration = () => params.get("duration") ?? "";
    const getYearFrom = () => Number(params.get("yearFrom") ?? 1970);
    const getYearTo = () => Number(params.get("yearTo") ?? CURRENT_YEAR);

    const setParam = (key: string, value: string) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete("page");
        setParams(next);
    };

    const setMediaType = (nextType: "movie" | "tv") => {
        if (nextType === mediaType) return;
        const next = new URLSearchParams(params);
        next.set("type", nextType);
        // Clear movie/TV incompatible genres and duration
        next.delete("genres");
        if (nextType === "tv") next.delete("duration");
        next.delete("page");
        setParams(next);
    };

    const toggleGenre = (id: number) => {
        const current = getGenres_();
        const next = current.includes(id)
            ? current.filter((g) => g !== id)
            : [...current, id];
        setParam("genres", next.join(","));
    };

    const clearAll = () => {
        const next = new URLSearchParams();
        next.set("type", mediaType);
        setParams(next);
    };

    const hasActiveFilters =
        getGenres_().length > 0 ||
        getRating() > 0 ||
        (mediaType === "movie" && !!getDuration()) ||
        getYearFrom() > 1970 ||
        getYearTo() < CURRENT_YEAR;

    const allGenres = genreData?.genres ?? [];
    const selectedIds = getGenres_();
    const visibleGenres = showAllGenres
        ? allGenres
        : allGenres.filter((g, idx) => idx < 8 || selectedIds.includes(g.id));

    return (
        <aside className="w-full flex flex-col gap-6 text-white">
            {/* Content Type — 2-segment toggle synced strictly with Browse */}
            <div>
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B] mb-2.5">
                    Content Type
                </h3>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#08090C] border border-white/[0.08]">
                    {TYPE_OPTIONS.map((opt) => {
                        const active = mediaType === opt.value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => setMediaType(opt.value)}
                                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors focus:outline-none ${
                                    active
                                        ? "bg-[#F59E0B] text-[#08090C]"
                                        : "text-[#94A3B8] hover:text-white"
                                }`}
                            >
                                {opt.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Dynamic Genres for Movie vs TV */}
            <div>
                <div className="flex items-center justify-between mb-2.5">
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                        {mediaType === "tv" ? "TV Genres" : "Movie Genres"}
                    </h3>
                    {selectedIds.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setParam("genres", "")}
                            className="text-[11px] font-semibold text-[#F59E0B] hover:underline focus:outline-none"
                        >
                            Clear ({selectedIds.length})
                        </button>
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    {visibleGenres.map((genre) => {
                        const selected = selectedIds.includes(genre.id);
                        return (
                            <button
                                key={genre.id}
                                type="button"
                                onClick={() => toggleGenre(genre.id)}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border min-h-[34px] focus:outline-none ${
                                    selected
                                        ? "bg-[#F59E0B] text-[#08090C] border-[#F59E0B] font-semibold"
                                        : "bg-[#111318] text-[#CBD5E1] border-white/[0.08] hover:border-white/25 hover:text-white"
                                }`}
                            >
                                {genre.name}
                            </button>
                        );
                    })}
                    {allGenres.length > 8 && (
                        <button
                            type="button"
                            onClick={() => setShowAllGenres((prev) => !prev)}
                            className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#F59E0B] hover:text-white transition-colors min-h-[34px] focus:outline-none"
                        >
                            {showAllGenres ? "Show less" : `Show all (${allGenres.length})`}
                        </button>
                    )}
                </div>
            </div>

            {/* Rating */}
            <div>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                        Minimum Rating
                    </h3>
                    <span className="font-mono text-xs font-semibold text-[#FBBF24]">
                        {getRating() > 0 ? `${getRating().toFixed(1)}+` : "Any"}
                    </span>
                </div>
                <Slider
                    min={0}
                    max={9}
                    step={0.5}
                    value={[getRating()]}
                    onValueChange={([val]) => setParam("rating", val > 0 ? String(val) : "")}
                    className="[&_[data-orientation=horizontal]]:bg-[#262A36] [&_[role=slider]]:bg-[#F59E0B] [&_.range]:bg-[#F59E0B]"
                />
            </div>

            {/* Duration (Movies only — TMDB TV discover ignores runtime) */}
            {mediaType === "movie" && (
                <div>
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B] mb-2.5">
                        Runtime
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                        {DURATION_OPTIONS.map((opt) => {
                            const active = getDuration() === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setParam("duration", active ? "" : opt.value)}
                                    className={`min-h-[38px] rounded-xl text-xs font-semibold border transition-colors focus:outline-none ${
                                        active
                                            ? "bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]"
                                            : "bg-[#111318] text-[#94A3B8] border-white/[0.08] hover:text-white"
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Year Range */}
            <div>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                        Release Year
                    </h3>
                    <span className="font-mono text-xs text-[#CBD5E1]">
                        {getYearFrom()} – {getYearTo()}
                    </span>
                </div>
                <Slider
                    min={1970}
                    max={CURRENT_YEAR}
                    step={1}
                    value={[getYearFrom(), getYearTo()]}
                    onValueChange={([from, to]) => {
                        const next = new URLSearchParams(params);
                        if (from > 1970) next.set("yearFrom", String(from));
                        else next.delete("yearFrom");
                        if (to < CURRENT_YEAR) next.set("yearTo", String(to));
                        else next.delete("yearTo");
                        next.delete("page");
                        setParams(next);
                    }}
                    className="[&_[data-orientation=horizontal]]:bg-[#262A36] [&_[role=slider]]:bg-[#F59E0B] [&_.range]:bg-[#F59E0B]"
                />
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center gap-2.5 pt-2 border-t border-white/[0.06]">
                {hasActiveFilters && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={clearAll}
                        className="flex-1 min-h-[42px] bg-transparent border-white/15 text-[#CBD5E1] hover:text-white hover:bg-white/5 gap-1.5 rounded-xl"
                    >
                        <X className="w-4 h-4" />
                        Reset
                    </Button>
                )}
                {onClose && (
                    <Button
                        type="button"
                        onClick={onClose}
                        className="flex-1 min-h-[42px] bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-semibold rounded-xl"
                    >
                        Apply
                    </Button>
                )}
            </div>
        </aside>
    );
};

export default FilterPanel;
