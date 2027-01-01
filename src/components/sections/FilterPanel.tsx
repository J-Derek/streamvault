import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { getGenres } from "@/lib/tmdb";

const CURRENT_YEAR = new Date().getFullYear();

const DURATION_OPTIONS = [
    { value: "under90", label: "Under 90 min" },
    { value: "90to150", label: "90 – 150 min" },
    { value: "over150", label: "Over 150 min" },
];

const TYPE_OPTIONS = [
    { value: "", label: "All" },
    { value: "movie", label: "Movies" },
    { value: "tv", label: "TV Shows" },
];

const STATUS_OPTIONS = [
    { value: "completed", label: "Completed" },
    { value: "ongoing", label: "Ongoing" },
    { value: "leaving", label: "Leaving Soon" },
];

const FilterPanel = () => {
    const [params, setParams] = useSearchParams();
    const [showAllGenres, setShowAllGenres] = useState(false);

    const { data: genreData } = useQuery({
        queryKey: ["genres", "movie"],
        queryFn: () => getGenres("movie"),
    });

    // Helpers to read/write params
    const getType = () => params.get("type") ?? "";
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
    const getStatuses = () =>
        params
            .get("status")
            ?.split(",")
            .filter(Boolean) ?? [];

    const setParam = (key: string, value: string) => {
        const next = new URLSearchParams(params);
        if (value) {
            next.set(key, value);
        } else {
            next.delete(key);
        }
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

    const toggleStatus = (value: string) => {
        const current = getStatuses();
        const next = current.includes(value)
            ? current.filter((s) => s !== value)
            : [...current, value];
        setParam("status", next.join(","));
    };

    const clearAll = () => setParams(new URLSearchParams());

    const hasFilters =
        getType() || getGenres_().length > 0 || getRating() > 0 ||
        getDuration() || getYearFrom() > 1970 || getYearTo() < CURRENT_YEAR ||
        getStatuses().length > 0;

    return (
        <aside className="w-full flex flex-col gap-6 text-white">
            {/* Content Type */}
            <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#64748B] mb-3">Content Type</h3>
                <div className="flex flex-col gap-2">
                    {TYPE_OPTIONS.map((opt) => (
                        <button
                            key={opt.value}
                            onClick={() => setParam("type", opt.value)}
                            className={`text-left px-3 py-2 rounded-md text-sm font-medium transition-all ${getType() === opt.value
                                    ? "bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/40"
                                    : "text-[#94A3B8] hover:text-white hover:bg-[#191C24]"
                                }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Genres */}
            <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#64748B] mb-3">Genre</h3>
                <div className="flex flex-wrap gap-2">
                    {(() => {
                        const allGenres = genreData?.genres ?? [];
                        const selectedIds = getGenres_();
                        const visibleGenres = showAllGenres
                            ? allGenres
                            : allGenres.filter((g, idx) => idx < 6 || selectedIds.includes(g.id));
                        return (
                            <>
                                {visibleGenres.map((genre) => {
                                    const selected = selectedIds.includes(genre.id);
                                    return (
                                        <button
                                            key={genre.id}
                                            onClick={() => toggleGenre(genre.id)}
                                            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border min-h-[32px] ${selected
                                                    ? "bg-[#F59E0B] text-[#08090C] border-[#F59E0B]"
                                                    : "bg-[#111318] text-[#94A3B8] border-[#262A36] hover:border-[#64748B] hover:text-white"
                                                }`}
                                        >
                                            {genre.name}
                                        </button>
                                    );
                                })}
                                {allGenres.length > 6 && (
                                    <button
                                        type="button"
                                        onClick={() => setShowAllGenres((prev) => !prev)}
                                        className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#F59E0B] hover:text-white transition-colors min-h-[32px]"
                                    >
                                        {showAllGenres ? "Show less" : `Show all (${allGenres.length})`}
                                    </button>
                                )}
                            </>
                        );
                    })()}
                </div>
            </div>

            {/* Rating */}
            <div>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-[#64748B]">Rating</h3>
                    <span className="text-sm font-medium text-[#F5C518]">
                        ★ {getRating().toFixed(1)} and above
                    </span>
                </div>
                <Slider
                    min={0}
                    max={10}
                    step={0.5}
                    value={[getRating()]}
                    onValueChange={([val]) => setParam("rating", val > 0 ? String(val) : "")}
                    className="[&_[data-orientation=horizontal]]:bg-[#262A36] [&_[role=slider]]:bg-[#F59E0B] [&_.range]:bg-[#F59E0B]"
                />
            </div>

            {/* Duration */}
            <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#64748B] mb-3">Duration</h3>
                <div className="flex flex-col gap-2">
                    {DURATION_OPTIONS.map((opt) => (
                        <button
                            key={opt.value}
                            onClick={() => setParam("duration", getDuration() === opt.value ? "" : opt.value)}
                            className={`text-left px-3 py-2 rounded-md text-sm font-medium transition-all ${getDuration() === opt.value
                                    ? "bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/40"
                                    : "text-[#94A3B8] hover:text-white hover:bg-[#191C24]"
                                }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Status */}
            <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#64748B] mb-3">Status</h3>
                <div className="flex flex-col gap-2">
                    {STATUS_OPTIONS.map((opt) => (
                        <label key={opt.value} className="flex items-center gap-2.5 cursor-pointer group">
                            <Checkbox
                                id={`status-${opt.value}`}
                                checked={getStatuses().includes(opt.value)}
                                onCheckedChange={() => toggleStatus(opt.value)}
                                className="border-[#262A36] data-[state=checked]:bg-[#F59E0B] data-[state=checked]:border-[#F59E0B]"
                            />
                            <span className="text-sm text-[#94A3B8] group-hover:text-white transition-colors">
                                {opt.label}
                            </span>
                        </label>
                    ))}
                </div>
            </div>

            {/* Year Range */}
            <div>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-[#64748B]">Year Range</h3>
                    <span className="text-sm text-[#94A3B8]">
                        {getYearFrom()} — {getYearTo()}
                    </span>
                </div>
                <Slider
                    min={1970}
                    max={CURRENT_YEAR}
                    step={1}
                    value={[getYearFrom(), getYearTo()]}
                    onValueChange={([from, to]) => {
                        const next = new URLSearchParams(params);
                        if (from > 1970) next.set("yearFrom", String(from)); else next.delete("yearFrom");
                        if (to < CURRENT_YEAR) next.set("yearTo", String(to)); else next.delete("yearTo");
                        next.delete("page");
                        setParams(next);
                    }}
                    className="[&_[data-orientation=horizontal]]:bg-[#262A36] [&_[role=slider]]:bg-[#F59E0B] [&_.range]:bg-[#F59E0B]"
                />
            </div>

            {/* Clear All */}
            {hasFilters && (
                <Button
                    variant="ghost"
                    onClick={clearAll}
                    className="w-full text-[#94A3B8] hover:text-[#F59E0B] border border-[#262A36] hover:border-[#F59E0B]/40 transition-all gap-2"
                >
                    <X className="w-4 h-4" />
                    Clear All Filters
                </Button>
            )}
        </aside>
    );
};

export default FilterPanel;
