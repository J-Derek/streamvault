import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ChevronDown, X, ChevronLeft, Bookmark, Upload, Download, Loader2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import WatchlistCard from "@/components/watchlist/WatchlistCard";
import { useWatchlist, type WatchStatus } from "@/store/watchlist";
import { exportWatchlistToPickdJson, parsePickdWatchlist } from "@/lib/pickd";
import { getMovieDetails, getTVDetails } from "@/lib/tmdb";
import { mapTMDBStatus } from "@/lib/tmdb-types";
import { useToast } from "@/hooks/use-toast";

type SortOption = "date" | "rating" | "alpha" | "leaving";

const STATUS_TABS: { value: WatchStatus; label: string }[] = [
    { value: "want", label: "Want to Watch" },
    { value: "watching", label: "Watching" },
    { value: "done", label: "Done" },
    { value: "paused", label: "Paused" },
];

const EMPTY_MESSAGES: Record<WatchStatus, { text: string; sub: string }> = {
    want: { text: "No pending titles.", sub: "Add titles from browse or search to plan your next watch!" },
    watching: { text: "No active watches.", sub: "Resume watching titles from where you left off!" },
    done: { text: "No completed titles yet.", sub: "Finish titles in your library to mark them complete." },
    paused: { text: "No paused titles.", sub: "Temporarily pause active titles and they'll show here." },
};

const WatchlistPage = () => {
    const { items, addItem, updateStatus, removeItem } = useWatchlist();
    const { toast } = useToast();
    const navigate = useNavigate();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [sort, setSort] = useState<SortOption>("date");
    const [checked, setChecked] = useState<Set<number>>(new Set());

    const [importOpen, setImportOpen] = useState(false);
    const [importText, setImportText] = useState("");
    const [importing, setImporting] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);

    const toggleCheck = (id: number) => {
        setChecked(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    };

    const getItems = (status: WatchStatus) => {
        let list = items.filter(i => i.status === status);
        // Leaving soon always floats to top
        list = [
            ...list.filter(i => i.leavingSoon),
            ...list.filter(i => !i.leavingSoon),
        ];
        if (sort === "rating") list = [...list].sort((a, b) => b.rating - a.rating);
        if (sort === "alpha") list = [...list].sort((a, b) => a.title.localeCompare(b.title));
        return list;
    };

    const bulkMoveSelected = (target: WatchStatus) => {
        checked.forEach(id => updateStatus(id, target));
        setChecked(new Set());
    };

    const bulkRemoveSelected = () => {
        checked.forEach(id => removeItem(id));
        setChecked(new Set());
    };

    const handleExportJson = () => {
        const json = exportWatchlistToPickdJson(items);
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "streamvault-watchlist.json";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        toast({
            title: "Watchlist exported",
            description: `Saved ${items.length} title${items.length !== 1 ? "s" : ""} to streamvault-watchlist.json.`,
        });
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const content = await file.text();
            setImportText(content);
            setImportError(null);
        } catch {
            setImportError("Could not read that file.");
        } finally {
            e.target.value = "";
        }
    };

    const handleImportSubmit = async () => {
        setImportError(null);
        let parsed;
        try {
            parsed = parsePickdWatchlist(importText);
        } catch (err) {
            setImportError(err instanceof Error ? err.message : String(err));
            return;
        }

        if (parsed.entries.length === 0) {
            setImportError("No valid titles with TMDB IDs were found in that JSON.");
            return;
        }

        setImporting(true);
        const { hasTmdbToken } = await import("@/lib/tmdb");
        const hasToken = hasTmdbToken();
        let importedCount = 0;
        let skippedExisting = 0;

        try {
            const existingIds = new Set(useWatchlist.getState().items.map((i) => i.id));
            for (const entry of parsed.entries) {
                if (existingIds.has(entry.tmdbId)) {
                    skippedExisting += 1;
                    continue;
                }

                let title = entry.title;
                let posterPath = entry.posterPath ?? null;
                let rating = entry.rating ?? 0;
                let year = entry.year ?? "";
                let genres = entry.genres ?? [];
                let contentStatus = null as ReturnType<typeof mapTMDBStatus>;

                if (hasToken && (!title || !posterPath)) {
                    try {
                        const details = entry.mediaType === "movie"
                            ? await getMovieDetails(entry.tmdbId)
                            : await getTVDetails(entry.tmdbId);
                        const d = details as any;
                        title = title || (entry.mediaType === "movie" ? d.title : d.name);
                        posterPath = posterPath ?? d.poster_path ?? null;
                        rating = rating || (d.vote_average ?? 0);
                        year = year || ((entry.mediaType === "movie" ? d.release_date : d.first_air_date) ?? "").slice(0, 4);
                        if (genres.length === 0 && Array.isArray(d.genres)) {
                            genres = d.genres.map((g: any) => g.name).filter(Boolean);
                        }
                        contentStatus = mapTMDBStatus(d.status);
                    } catch {
                        // Fall back to imported fields if TMDB lookup fails
                    }
                }

                addItem({
                    id: entry.tmdbId,
                    mediaType: entry.mediaType,
                    title: title || `TMDB #${entry.tmdbId}`,
                    posterPath,
                    rating,
                    year,
                    genres,
                    contentStatus,
                });

                if (entry.status !== "want") {
                    updateStatus(entry.tmdbId, entry.status);
                }
                existingIds.add(entry.tmdbId);
                importedCount += 1;
            }

            const totalSkipped = parsed.skippedCount + skippedExisting;
            toast({
                title: "Pickd import complete",
                description: `Added ${importedCount} title${importedCount !== 1 ? "s" : ""}${totalSkipped > 0 ? `, skipped ${totalSkipped}` : ""}.`,
            });
            setImportOpen(false);
            setImportText("");
        } finally {
            setImporting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#0D0D0D]">
            <Navbar />
            <div className="pt-24 pb-32 px-4 max-w-[900px] mx-auto">
                <button
                    onClick={() => navigate(-1)}
                    className="flex items-center gap-2 text-[#AEAEB2] hover:text-white mb-4 transition-colors group"
                >
                    <ChevronLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                    <span className="font-semibold text-sm">Back</span>
                </button>

                {/* Header */}
                <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                        <h1 className="text-white text-[28px] font-bold">My Watchlist</h1>
                        <p className="text-[#AEAEB2] mt-1">{items.length} title{items.length !== 1 ? "s" : ""}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                setImportError(null);
                                setImportOpen(true);
                            }}
                            className="h-9 gap-2 bg-[#1C1C1E] border-[#3A3A3C] text-white hover:bg-[#2C2C2E] text-xs font-semibold"
                        >
                            <Upload className="w-3.5 h-3.5" />
                            Import from Pickd
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={handleExportJson}
                            className="h-9 gap-2 bg-transparent border-[#3A3A3C] text-[#AEAEB2] hover:text-white hover:bg-white/5 text-xs font-semibold"
                        >
                            <Download className="w-3.5 h-3.5" />
                            Export JSON
                        </Button>
                    </div>
                </div>

                {items.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center animate-in fade-in max-w-md mx-auto">
                        <div className="w-20 h-20 rounded-full bg-[#1C1C1E] flex items-center justify-center mb-6 border border-[#3A3A3C]/40 shadow-[0_8px_30px_rgb(0,0,0,0.4)]">
                            <Bookmark className="w-10 h-10 text-[#636366]" />
                        </div>
                        <h2 className="text-xl font-bold mb-2 text-white">Your Watchlist is Empty</h2>
                        <p className="text-[#AEAEB2] text-sm max-w-sm mb-8 leading-relaxed">
                            Keep track of movies and TV shows you want to watch, import a Pickd JSON watchlist, or discover something new.
                        </p>
                        <div className="flex flex-wrap justify-center gap-3">
                            <Button asChild className="bg-[#E50914] hover:bg-[#B00610] text-white px-8 h-11 rounded-md text-sm font-semibold transition-all shadow-[0_4px_14px_rgba(229,9,20,0.4)] hover:shadow-[0_6px_20px_rgba(229,9,20,0.6)]">
                                <Link to="/browse">Discover Media</Link>
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setImportError(null);
                                    setImportOpen(true);
                                }}
                                className="border-[#3A3A3C] text-white hover:bg-white/5 px-6 h-11 rounded-md text-sm font-semibold gap-2"
                            >
                                <Upload className="w-4 h-4" />
                                Import from Pickd
                            </Button>
                        </div>
                    </div>
                ) : (
                    <Tabs defaultValue="want">
                        {/* Tab bar */}
                        <TabsList className="w-full justify-start bg-[#1C1C1E] border-b border-[#3A3A3C] rounded-none px-0 h-auto mb-0 overflow-x-auto scrollbar-hide">
                            {STATUS_TABS.map(({ value, label }) => (
                                <TabsTrigger
                                    key={value}
                                    value={value}
                                    className="shrink-0 px-4 py-3 rounded-none data-[state=active]:text-white data-[state=active]:border-b-2 data-[state=active]:border-[#E50914] data-[state=inactive]:text-[#AEAEB2] bg-transparent hover:text-white transition-colors text-sm"
                                >
                                    {label} ({items.filter(i => i.status === value).length})
                                </TabsTrigger>
                            ))}
                        </TabsList>

                        {/* Controls row */}
                        <div className="flex items-center justify-between py-4 border-b border-[#3A3A3C]">
                            <Select value={sort} onValueChange={(v) => setSort(v as SortOption)}>
                                <SelectTrigger className="w-[180px] bg-[#1C1C1E] border-[#3A3A3C] text-white h-9">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-[#1C1C1E] border-[#3A3A3C] text-white">
                                    <SelectItem value="date" className="hover:bg-[#2C2C2E] focus:bg-[#2C2C2E]">Date Added</SelectItem>
                                    <SelectItem value="rating" className="hover:bg-[#2C2C2E] focus:bg-[#2C2C2E]">Rating</SelectItem>
                                    <SelectItem value="alpha" className="hover:bg-[#2C2C2E] focus:bg-[#2C2C2E]">A–Z</SelectItem>
                                    <SelectItem value="leaving" className="hover:bg-[#2C2C2E] focus:bg-[#2C2C2E]">Leaving Soonest</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Tab content */}
                        {STATUS_TABS.map(({ value }) => {
                            const list = getItems(value);
                            const empty = EMPTY_MESSAGES[value];
                            return (
                                <TabsContent key={value} value={value} className="mt-4 space-y-3">
                                    {list.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-20 text-center gap-2">
                                            <p className="text-white text-lg font-medium">{empty.text}</p>
                                            {empty.sub && <p className="text-[#AEAEB2] text-sm max-w-xs leading-relaxed">{empty.sub}</p>}
                                            {value === "want" && (
                                                <Link to="/browse">
                                                    <Button className="bg-[#E50914] hover:bg-[#B00610] text-white mt-4 h-9 px-6 font-semibold">Browse Titles</Button>
                                                </Link>
                                            )}
                                        </div>
                                    ) : (
                                        list.map((item) => (
                                            <WatchlistCard
                                                key={item.id}
                                                id={item.id}
                                                checked={checked.has(item.id)}
                                                onCheck={toggleCheck}
                                            />
                                        ))
                                    )}
                                </TabsContent>
                            );
                        })}
                    </Tabs>
                )}
            </div>

            {/* Import from Pickd Dialog */}
            <Dialog open={importOpen} onOpenChange={setImportOpen}>
                <DialogContent className="bg-[#1C1C1E] border-[#3A3A3C] text-white max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Import from Pickd</DialogTitle>
                        <DialogDescription className="text-[#AEAEB2]">
                            Upload a `.json` watchlist export or paste JSON below. StreamVault accepts arrays or objects with `watchlist`, `items`, `movies`, or `titles`.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".json,application/json"
                                onChange={handleFileUpload}
                                className="hidden"
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => fileInputRef.current?.click()}
                                className="gap-2 bg-[#2C2C2E] border-[#3A3A3C] text-white hover:bg-[#3A3A3C]"
                            >
                                <Upload className="w-3.5 h-3.5" />
                                Choose JSON File
                            </Button>
                            <span className="text-[11px] text-[#636366]">
                                Accepts `tmdbId` / `tmdb_id` / `id`
                            </span>
                        </div>

                        <textarea
                            value={importText}
                            onChange={(e) => {
                                setImportText(e.target.value);
                                setImportError(null);
                            }}
                            rows={7}
                            placeholder={`{\n  "watchlist": [\n    { "tmdbId": 550, "mediaType": "movie", "title": "Fight Club", "status": "want" }\n  ]\n}`}
                            className="w-full rounded-lg bg-[#0D0D0D] border border-[#3A3A3C] p-3 text-xs font-mono text-white placeholder:text-[#636366] focus:outline-none focus:border-[#E50914]"
                        />

                        {importError && (
                            <p className="text-xs text-[#FF453A]">{importError}</p>
                        )}

                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setImportOpen(false)}
                                className="text-[#AEAEB2] hover:text-white"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                onClick={handleImportSubmit}
                                disabled={importing || !importText.trim()}
                                className="bg-[#E50914] hover:bg-[#B00610] text-white gap-2"
                            >
                                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                {importing ? "Importing..." : "Import Titles"}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Bulk action bar */}
            {checked.size > 0 && (
                <div className="fixed bottom-0 left-0 right-0 z-50 bg-[#1C1C1E] border-t border-[#3A3A3C] px-4 py-3 flex items-center justify-between">
                    <span className="text-white font-medium">{checked.size} selected</span>
                    <div className="flex items-center gap-3">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-1 bg-[#2C2C2E] border-[#3A3A3C] text-white hover:bg-[#3A3A3C] text-sm">
                                    Move to <ChevronDown className="w-3 h-3" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent className="bg-[#1C1C1E] border-[#3A3A3C] text-white">
                                {STATUS_TABS.map(({ value, label }) => (
                                    <DropdownMenuItem key={value} onClick={() => bulkMoveSelected(value)} className="hover:bg-[#2C2C2E] cursor-pointer">
                                        {label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button onClick={bulkRemoveSelected} className="gap-1 bg-[#E50914] hover:bg-[#B00610] text-white text-sm">
                            <X className="w-3 h-3" /> Remove
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default WatchlistPage;
