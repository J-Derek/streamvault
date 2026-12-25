import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Film, Play, Search, RotateCcw, ExternalLink, Loader2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import {
    getFeaturedPublicDomainFilms,
    searchPublicDomainFilms,
    type ArchiveFilm,
} from "@/lib/providers/internet-archive";

const ArchiveFilmCard = ({ film }: { film: ArchiveFilm }) => {
    const watchUrl = `/watch/archive?ia=${encodeURIComponent(film.identifier)}&title=${encodeURIComponent(film.title)}`;
    return (
        <div className="group flex flex-col bg-[#1C1C1E] border border-[#3A3A3C] hover:border-[#34C759]/50 rounded-xl overflow-hidden transition-colors">
            <Link to={watchUrl} className="relative aspect-[2/3] bg-black/50 overflow-hidden">
                <img
                    src={film.thumbnailUrl}
                    alt={film.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = "/placeholder-poster.svg";
                    }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#34C759] px-3 py-1.5 rounded-md">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Watch Free
                    </span>
                </div>
                <span className="absolute top-2 left-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/70 text-[#34C759] border border-[#34C759]/40">
                    Public Domain
                </span>
            </Link>

            <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div>
                    <h3 className="text-white text-sm font-semibold line-clamp-2 leading-snug" title={film.title}>
                        {film.title}
                    </h3>
                    <p className="text-[#AEAEB2] text-xs mt-1 truncate">
                        {[film.year, film.creator].filter(Boolean).join(" · ") || "Internet Archive"}
                    </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                    <Link
                        to={watchUrl}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#34C759] hover:text-white transition-colors"
                    >
                        <Play className="w-3 h-3 fill-current" />
                        Watch Free
                    </Link>
                    <a
                        href={film.detailsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#636366] hover:text-[#AEAEB2] transition-colors"
                        title="Open on Internet Archive"
                        aria-label={`Open ${film.title} on Internet Archive`}
                    >
                        <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                </div>
            </div>
        </div>
    );
};

const PublicDomainPage = () => {
    const [input, setInput] = useState("");
    const [activeQuery, setActiveQuery] = useState("");

    const { data: films = [], isLoading, isError, refetch } = useQuery<ArchiveFilm[]>({
        queryKey: ["archiveFilms", activeQuery],
        queryFn: () =>
            activeQuery
                ? searchPublicDomainFilms(activeQuery, 24)
                : getFeaturedPublicDomainFilms(24),
        staleTime: 1000 * 60 * 30,
        retry: 1,
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setActiveQuery(input.trim());
    };

    const handleReset = () => {
        setInput("");
        setActiveQuery("");
    };

    return (
        <div className="min-h-screen bg-[#0D0D0D] text-white">
            <Navbar />
            <div className="pt-24 pb-20 px-4 md:px-8 max-w-[1400px] mx-auto">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 pb-6 border-b border-white/5">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-[#34C759]/10 flex items-center justify-center border border-[#34C759]/25">
                            <Film className="w-6 h-6 text-[#34C759]" />
                        </div>
                        <div>
                            <h1 className="text-3xl font-black tracking-tight">Classics</h1>
                            <p className="text-[#AEAEB2] text-sm">
                                Free public-domain films streamed legally from Internet Archive
                            </p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full md:w-auto">
                        <div className="relative flex-1 md:w-72">
                            <Search className="w-4 h-4 text-[#636366] absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder="Search classic films..."
                                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#1C1C1E] border border-[#3A3A3C] text-sm text-white placeholder:text-[#636366] focus:outline-none focus:border-[#34C759]"
                            />
                        </div>
                        <Button type="submit" className="h-10 px-4 bg-[#34C759] hover:bg-[#28a745] text-black font-bold">
                            Search
                        </Button>
                        {activeQuery && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleReset}
                                className="h-10 px-3 bg-transparent border-[#3A3A3C] text-[#AEAEB2] hover:text-white"
                                title="Reset to Featured Classics"
                            >
                                <RotateCcw className="w-4 h-4" />
                            </Button>
                        )}
                    </form>
                </div>

                <div className="mb-5 flex items-center justify-between">
                    <h2 className="text-sm font-black uppercase tracking-widest text-[#AEAEB2]">
                        {activeQuery ? `Results for "${activeQuery}"` : "Featured Classics"}
                    </h2>
                    {!isLoading && !isError && (
                        <span className="text-xs text-[#636366]">{films.length} titles</span>
                    )}
                </div>

                {isLoading ? (
                    <div className="flex items-center justify-center py-28 gap-3 text-[#AEAEB2]">
                        <Loader2 className="w-5 h-5 animate-spin text-[#34C759]" />
                        <span className="text-sm font-medium">Loading Internet Archive catalog...</span>
                    </div>
                ) : isError ? (
                    <div className="text-center py-24 max-w-md mx-auto">
                        <h3 className="text-lg font-bold mb-2">Could not reach Internet Archive</h3>
                        <p className="text-sm text-[#AEAEB2] mb-6">
                            Check your connection and try again.
                        </p>
                        <Button onClick={() => refetch()} className="bg-[#E50914] hover:bg-[#B00610] text-white">
                            Try Again
                        </Button>
                    </div>
                ) : films.length === 0 ? (
                    <div className="text-center py-24 max-w-md mx-auto">
                        <h3 className="text-lg font-bold mb-2">No classic films matched</h3>
                        <p className="text-sm text-[#AEAEB2] mb-6">
                            Try a shorter title or return to Featured Classics.
                        </p>
                        <Button onClick={handleReset} variant="outline" className="border-[#3A3A3C] text-white hover:bg-white/5">
                            Show Featured Classics
                        </Button>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
                        {films.map((film) => (
                            <ArchiveFilmCard key={film.identifier} film={film} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PublicDomainPage;
