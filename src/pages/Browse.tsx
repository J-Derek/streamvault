import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { LayoutGrid, List, SlidersHorizontal, Star, Film, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MovieCard from "@/components/MovieCard";
import FilterPanel from "@/components/sections/FilterPanel";
import { discoverContent, getGenres, posterUrl } from "@/lib/tmdb";
import { normalizeMedia, type StreamVaultMedia } from "@/lib/tmdb-types";

const SORT_OPTIONS = [
    { value: "popularity.desc", label: "Trending" },
    { value: "vote_average.desc", label: "Top Rated" },
    { value: "primary_release_date.desc", label: "Newest" },
    { value: "title.asc", label: "A–Z" },
];

const MOVIE_QUICK_GENRES = [
    { label: "Action", id: "28" },
    { label: "Sci-Fi", id: "878" },
    { label: "Thriller", id: "53" },
    { label: "Comedy", id: "35" },
    { label: "Drama", id: "18" },
    { label: "Horror", id: "27" },
    { label: "Animation", id: "16" },
];

const TV_QUICK_GENRES = [
    { label: "Action & Adventure", id: "10759" },
    { label: "Sci-Fi & Fantasy", id: "10765" },
    { label: "Crime", id: "80" },
    { label: "Mystery", id: "9648" },
    { label: "Comedy", id: "35" },
    { label: "Drama", id: "18" },
    { label: "Animation", id: "16" },
];

const BrowsePage = () => {
    const [params, setParams] = useSearchParams();
    const [view, setView] = useState<"grid" | "list">("grid");
    const [results, setResults] = useState<StreamVaultMedia[]>([]);
    const [totalResults, setTotalResults] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [currentPage, setCurrentPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState(false);
    const [usedOrFallback, setUsedOrFallback] = useState(false);
    const [genreMap, setGenreMap] = useState<Record<number, string>>({});
    const [showFilters, setShowFilters] = useState(true);
    const [sheetOpen, setSheetOpen] = useState(false);
    const observerTarget = useRef<HTMLDivElement | null>(null);

    const sort = params.get("sort") ?? "popularity.desc";
    const mediaType: "movie" | "tv" = params.get("type") === "tv" ? "tv" : "movie";
    const selectedGenreIds = (params.get("genres") ?? "")
        .split(",")
        .filter(Boolean)
        .map(Number);

    const quickGenres = mediaType === "tv" ? TV_QUICK_GENRES : MOVIE_QUICK_GENRES;

    // Count only non-default filters (do not count default `type=movie`)
    const sheetFilterCount =
        (params.get("rating") && Number(params.get("rating")) > 0 ? 1 : 0) +
        (mediaType === "movie" && params.get("duration") ? 1 : 0) +
        (params.get("yearFrom") || params.get("yearTo") ? 1 : 0);

    const buildDiscoverParams = useCallback(
        (page: number, operator: "and" | "or" = "and") => {
            const genresRaw = params.get("genres");
            const genres = genresRaw ? genresRaw.split(",").filter(Boolean).map(Number) : [];
            const ratingRaw = params.get("rating");
            const minRating = ratingRaw ? Number(ratingRaw) : undefined;
            const yearFrom = params.get("yearFrom") ? Number(params.get("yearFrom")) : undefined;
            const yearTo = params.get("yearTo") ? Number(params.get("yearTo")) : undefined;
            const duration = params.get("duration");
            const minRuntime =
                mediaType === "movie" && duration === "90to150"
                    ? 90
                    : mediaType === "movie" && duration === "over150"
                      ? 150
                      : undefined;
            const maxRuntime =
                mediaType === "movie" && duration === "under90"
                    ? 90
                    : mediaType === "movie" && duration === "90to150"
                      ? 150
                      : undefined;

            return {
                mediaType,
                genres: genres.length ? genres : undefined,
                genreOperator: operator,
                minRating,
                yearFrom,
                yearTo,
                minRuntime,
                maxRuntime,
                sortBy: sort,
                page,
            };
        },
        [params, mediaType, sort]
    );

    // Fetch dynamic genres for current media type
    useEffect(() => {
        let cancelled = false;
        getGenres(mediaType)
            .then((data) => {
                if (cancelled) return;
                const map: Record<number, string> = {};
                data.genres.forEach((g) => (map[g.id] = g.name));
                setGenreMap(map);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [mediaType]);

    // Fetch page 1 on param change (with automatic OR fallback for multi-genre combos)
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(false);
        setCurrentPage(1);
        setUsedOrFallback(false);

        const fetchInitial = async () => {
            try {
                let operator: "and" | "or" = "and";
                let data = await discoverContent(buildDiscoverParams(1, "and"));
                if (
                    selectedGenreIds.length > 1 &&
                    data.total_results < 20
                ) {
                    const orData = await discoverContent(buildDiscoverParams(1, "or"));
                    if (orData.total_results > data.total_results) {
                        data = orData;
                        operator = "or";
                    }
                }
                if (cancelled) return;
                const normalized = data.results.map((item) => normalizeMedia(item as any, mediaType));
                setResults(normalized);
                setTotalResults(data.total_results);
                setTotalPages(Math.min(data.total_pages, 500));
                setUsedOrFallback(operator === "or");
                setLoading(false);
            } catch {
                if (!cancelled) {
                    setError(true);
                    setLoading(false);
                }
            }
        };

        fetchInitial();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params.toString()]);

    const loadMore = useCallback(async () => {
        if (loadingMore || loading || currentPage >= totalPages) return;
        const nextPage = currentPage + 1;
        setLoadingMore(true);
        try {
            const data = await discoverContent(
                buildDiscoverParams(nextPage, usedOrFallback ? "or" : "and")
            );
            const normalized = data.results.map((item) => normalizeMedia(item as any, mediaType));
            setResults((prev) => {
                const seen = new Set(prev.map((r) => r.id));
                return [...prev, ...normalized.filter((n) => !seen.has(n.id))];
            });
            setCurrentPage(nextPage);
        } catch (err) {
            console.error("Failed to load more titles:", err);
        } finally {
            setLoadingMore(false);
        }
    }, [loadingMore, loading, currentPage, totalPages, buildDiscoverParams, usedOrFallback, mediaType]);

    // Infinite scroll observer with complete dependencies
    useEffect(() => {
        const target = observerTarget.current;
        if (!target || loading || loadingMore || currentPage >= totalPages) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) {
                    loadMore();
                }
            },
            { rootMargin: "320px" }
        );

        observer.observe(target);
        return () => observer.disconnect();
    }, [results.length, loading, loadingMore, currentPage, totalPages, loadMore]);

    const switchMediaType = (nextType: "movie" | "tv") => {
        if (nextType === mediaType) return;
        const next = new URLSearchParams(params);
        next.set("type", nextType);
        next.delete("genres");
        if (nextType === "tv") next.delete("duration");
        next.delete("page");
        setParams(next);
    };

    const toggleQuickGenre = (genreId: string) => {
        const next = new URLSearchParams(params);
        next.set("type", mediaType);
        const current = (next.get("genres") ?? "").split(",").filter(Boolean);
        if (current.includes(genreId)) {
            const filtered = current.filter((id) => id !== genreId);
            if (filtered.length) next.set("genres", filtered.join(","));
            else next.delete("genres");
        } else {
            next.set("genres", genreId);
        }
        next.delete("page");
        setParams(next);
    };

    const setSort = (val: string) => {
        const next = new URLSearchParams(params);
        next.set("sort", val);
        next.delete("page");
        setParams(next);
    };

    const clearSheetFilters = () => {
        const next = new URLSearchParams();
        next.set("type", mediaType);
        setParams(next);
    };

    return (
        <div className="min-h-screen bg-[#08090C] flex flex-col">
            <Navbar />

            <div className="flex-1 pt-20 max-w-[1400px] w-full mx-auto px-4 md:px-8 pb-24 md:pb-12">
                {/* Separated Segmented Media Type Toggle + Dynamic Genre Strip */}
                <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-hide py-3 border-b border-white/[0.06]">
                    <div className="flex items-center p-0.5 rounded-full bg-[#111318] border border-white/[0.08] shrink-0">
                        <button
                            type="button"
                            onClick={() => switchMediaType("movie")}
                            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap focus:outline-none ${
                                mediaType === "movie"
                                    ? "bg-[#F59E0B] text-[#08090C]"
                                    : "text-[#94A3B8] hover:text-white"
                            }`}
                        >
                            Movies
                        </button>
                        <button
                            type="button"
                            onClick={() => switchMediaType("tv")}
                            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap focus:outline-none ${
                                mediaType === "tv"
                                    ? "bg-[#F59E0B] text-[#08090C]"
                                    : "text-[#94A3B8] hover:text-white"
                            }`}
                        >
                            TV Shows
                        </button>
                    </div>

                    <div className="h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />

                    {quickGenres.map((genre) => {
                        const active = selectedGenreIds.map(String).includes(genre.id);
                        return (
                            <button
                                key={`${mediaType}-${genre.id}`}
                                type="button"
                                onClick={() => toggleQuickGenre(genre.id)}
                                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors shrink-0 focus:outline-none ${
                                    active
                                        ? "bg-[#F59E0B]/15 border-[#F59E0B] text-[#FBBF24]"
                                        : "bg-[#111318] border-white/[0.08] text-[#94A3B8] hover:text-white hover:border-white/20"
                                }`}
                            >
                                {genre.label}
                            </button>
                        );
                    })}
                </div>

                <div className="flex gap-8 py-5">
                    {/* Desktop Filter Sidebar */}
                    <div
                        className={`hidden md:block shrink-0 transition-all duration-300 ${
                            showFilters ? "w-[250px]" : "w-0 overflow-hidden"
                        }`}
                    >
                        <div className="sticky top-24 max-h-[calc(100vh-116px)] overflow-y-auto pr-3 scrollbar-hide">
                            <h2 className="font-display text-white font-bold text-lg mb-5">Filters</h2>
                            <FilterPanel />
                        </div>
                    </div>

                    {/* Main Content */}
                    <div className="flex-1 min-w-0">
                        {/* Compact Single-Row Toolbar */}
                        <div className="flex items-center justify-between gap-2 mb-4">
                            <div className="flex items-center gap-2 min-w-0">
                                <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                                    <SheetTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="md:hidden h-9 px-3 rounded-xl bg-[#111318] border-white/[0.08] text-white hover:bg-[#191C24] gap-1.5 shrink-0 focus:outline-none"
                                        >
                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                            <span className="text-xs font-semibold">Filters</span>
                                            {sheetFilterCount > 0 && (
                                                <span className="bg-[#F59E0B] text-[#08090C] text-[10px] font-black rounded-full w-4 h-4 flex items-center justify-center">
                                                    {sheetFilterCount}
                                                </span>
                                            )}
                                        </Button>
                                    </SheetTrigger>
                                    <SheetContent
                                        side="bottom"
                                        className="bg-[#0B0D12] border-t border-white/10 text-white rounded-t-2xl max-h-[85vh] overflow-y-auto scrollbar-hide px-5 pb-8"
                                    >
                                        <SheetHeader className="mb-5">
                                            <SheetTitle className="font-display text-white text-left">
                                                Filters
                                            </SheetTitle>
                                        </SheetHeader>
                                        <FilterPanel onClose={() => setSheetOpen(false)} />
                                    </SheetContent>
                                </Sheet>

                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setShowFilters((v) => !v)}
                                    className="hidden md:flex h-9 px-3 rounded-xl bg-[#111318] border border-white/[0.08] text-[#CBD5E1] hover:text-white gap-1.5"
                                >
                                    <SlidersHorizontal className="w-3.5 h-3.5" />
                                    <span className="text-xs font-semibold">
                                        {showFilters ? "Hide Filters" : "Show Filters"}
                                    </span>
                                </Button>

                                {!loading && (
                                    <p className="hidden sm:block text-xs text-[#94A3B8] truncate">
                                        <span className="font-semibold text-white">
                                            {totalResults.toLocaleString()}
                                        </span>{" "}
                                        {mediaType === "tv" ? "shows" : "movies"}
                                    </p>
                                )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                <Select value={sort} onValueChange={setSort}>
                                    <SelectTrigger className="w-[122px] sm:w-[140px] h-9 rounded-xl bg-[#111318] border-white/[0.08] text-white text-xs font-semibold focus:ring-0">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-[#111318] border-[#262A36] text-white">
                                        {SORT_OPTIONS.map((o) => (
                                            <SelectItem
                                                key={o.value}
                                                value={o.value}
                                                className="text-xs hover:bg-[#191C24] focus:bg-[#191C24]"
                                            >
                                                {o.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                <div className="flex items-center p-0.5 rounded-xl bg-[#111318] border border-white/[0.08]">
                                    <button
                                        type="button"
                                        onClick={() => setView("grid")}
                                        aria-label="Grid view"
                                        title="Grid view"
                                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors focus:outline-none ${
                                            view === "grid"
                                                ? "bg-[#F59E0B]/15 text-[#FBBF24]"
                                                : "text-[#64748B] hover:text-white"
                                        }`}
                                    >
                                        <LayoutGrid className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setView("list")}
                                        aria-label="List view"
                                        title="List view"
                                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors focus:outline-none ${
                                            view === "list"
                                                ? "bg-[#F59E0B]/15 text-[#FBBF24]"
                                                : "text-[#64748B] hover:text-white"
                                        }`}
                                    >
                                        <List className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Fallback / Multi-genre indicator */}
                        {(usedOrFallback || sheetFilterCount > 0) && !loading && (
                            <div className="flex items-center justify-between gap-2 mb-4 px-1">
                                <p className="text-[11px] text-[#94A3B8]">
                                    {usedOrFallback
                                        ? "Showing titles matching any selected genre for deeper results."
                                        : `${totalResults.toLocaleString()} matching titles`}
                                </p>
                                {sheetFilterCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={clearSheetFilters}
                                        className="text-[11px] font-semibold text-[#F59E0B] hover:underline focus:outline-none"
                                    >
                                        Reset filters
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Error state */}
                        {error && (
                            <div className="text-center py-20 space-y-3">
                                <p className="text-white font-semibold">Couldn't load catalog</p>
                                <p className="text-sm text-[#94A3B8]">Check your connection and try again.</p>
                            </div>
                        )}

                        {/* Loading Skeleton Grid */}
                        {loading && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                                {Array.from({ length: 12 }).map((_, i) => (
                                    <div key={i} className="space-y-2">
                                        <Skeleton className="aspect-[2/3] w-full rounded-xl bg-[#111318]" />
                                        <Skeleton className="h-3.5 w-3/4 bg-[#111318]" />
                                        <Skeleton className="h-3 w-1/3 bg-[#111318]" />
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Empty state */}
                        {!loading && !error && results.length === 0 && (
                            <div className="text-center py-24 space-y-4">
                                <p className="text-white text-lg font-semibold">No titles match these filters</p>
                                <p className="text-sm text-[#94A3B8]">
                                    Try clearing a genre or lowering the minimum rating.
                                </p>
                                <Button
                                    type="button"
                                    onClick={clearSheetFilters}
                                    className="bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-semibold rounded-xl"
                                >
                                    Reset Filters
                                </Button>
                            </div>
                        )}

                        {/* Fluid Edge-to-Edge Grid View */}
                        {!loading && !error && results.length > 0 && view === "grid" && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                                {results.map((media) => (
                                    <MovieCard key={`${media.mediaType}-${media.id}`} media={media} fluid />
                                ))}
                            </div>
                        )}

                        {/* Polished List View */}
                        {!loading && !error && results.length > 0 && view === "list" && (
                            <div className="space-y-2.5">
                                {results.map((media) => (
                                    <Link
                                        key={`${media.mediaType}-${media.id}`}
                                        to={`/title/${media.id}?type=${media.mediaType}`}
                                        className="flex items-center gap-3.5 p-3 rounded-xl bg-[#111318] border border-white/[0.08] hover:border-[#F59E0B]/40 transition-colors group"
                                    >
                                        <div className="w-14 aspect-[2/3] rounded-lg overflow-hidden bg-[#191C24] shrink-0 ring-1 ring-white/10">
                                            {media.posterPath ? (
                                                <img
                                                    src={posterUrl(media.posterPath, "w154")}
                                                    alt={media.title}
                                                    loading="lazy"
                                                    decoding="async"
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center">
                                                    <Film className="w-5 h-5 text-[#64748B]" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="text-sm font-semibold text-white truncate group-hover:text-[#FBBF24] transition-colors">
                                                {media.title}
                                            </h3>
                                            <div className="flex items-center gap-2 mt-1 text-xs text-[#94A3B8]">
                                                {media.year && <span className="font-mono">{media.year}</span>}
                                                {media.rating > 0 && (
                                                    <span className="inline-flex items-center gap-1 font-mono text-[#FBBF24]">
                                                        <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                                                        {media.rating.toFixed(1)}
                                                    </span>
                                                )}
                                                <span className="uppercase font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-[#94A3B8]">
                                                    {media.mediaType === "tv" ? "Series" : "Film"}
                                                </span>
                                            </div>
                                            {selectedGenreIds.length > 0 && (
                                                <p className="text-[11px] text-[#64748B] mt-1 truncate">
                                                    {selectedGenreIds
                                                        .map((id) => genreMap[id])
                                                        .filter(Boolean)
                                                        .join(" · ")}
                                                </p>
                                            )}
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}

                        {/* Infinite Scroll Trigger + Manual Fallback */}
                        {!loading && !error && currentPage < totalPages && (
                            <div ref={observerTarget} className="flex flex-col items-center justify-center py-8 gap-3">
                                {loadingMore ? (
                                    <div className="inline-flex items-center gap-2 text-xs text-[#94A3B8]">
                                        <Loader2 className="w-4 h-4 animate-spin text-[#F59E0B]" />
                                        Loading more titles...
                                    </div>
                                ) : (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={loadMore}
                                        className="min-h-[40px] px-6 rounded-xl bg-[#111318] border-white/10 text-white hover:bg-[#191C24] text-xs font-semibold"
                                    >
                                        Load More
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <Footer />
        </div>
    );
};

export default BrowsePage;
