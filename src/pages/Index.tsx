import { Link } from "react-router-dom";
import { Film, HardDrive, Bookmark, Settings, ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import ContentRow from "@/components/ContentRow";
import ResumeWatchingRow from "@/components/ResumeWatchingRow";
import {
  getTrendingMovies,
  getNowPlaying,
  getTopRatedMovies,
  getPopularTVShows,
  getUpcoming,
  hasTmdbToken,
} from "@/lib/tmdb";
import { useSettingsStore } from "@/store/settings";

const Index = () => {
  // Subscribe so saving/clearing a token in Settings updates Home immediately.
  useSettingsStore((s) => s.tmdbReadToken);
  const configured = hasTmdbToken();

  if (!configured) {
    return (
      <div className="min-h-screen bg-[#0D0D0D] text-white">
        <Navbar />
        <main className="pt-28 pb-20 px-4 md:px-8 max-w-[960px] mx-auto">
          <div className="text-center max-w-xl mx-auto mb-10">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-[#E50914]/15 text-[#E50914] border border-[#E50914]/30 mb-4">
              StreamVault
            </span>
            <h1 className="text-3xl md:text-5xl font-black tracking-tight mb-3">
              Ready to Watch
            </h1>
            <p className="text-[#AEAEB2] text-sm md:text-base leading-relaxed">
              Watch free public-domain Classics, play videos stored on your device offline, or manage your Pickd watchlist right now. Add a free TMDB Read Token in Settings anytime to unlock Home, Browse, Discover, Search, and Where to Watch.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link
              to="/archive"
              className="group p-6 rounded-2xl bg-[#1C1C1E] border border-[#3A3A3C] hover:border-[#34C759]/60 transition-colors flex flex-col gap-3"
            >
              <div className="w-11 h-11 rounded-xl bg-[#34C759]/15 flex items-center justify-center text-[#34C759]">
                <Film className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-white flex items-center justify-between">
                  Browse Free Classics
                  <ArrowRight className="w-4 h-4 text-[#636366] group-hover:text-[#34C759] group-hover:translate-x-1 transition-all" />
                </h2>
                <p className="text-xs text-[#AEAEB2] mt-1 leading-relaxed">
                  Stream legal public-domain films directly from Internet Archive. No token required.
                </p>
              </div>
            </Link>

            <Link
              to="/downloads"
              className="group p-6 rounded-2xl bg-[#1C1C1E] border border-[#3A3A3C] hover:border-[#E50914]/60 transition-colors flex flex-col gap-3"
            >
              <div className="w-11 h-11 rounded-xl bg-[#E50914]/15 flex items-center justify-center text-[#E50914]">
                <HardDrive className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-white flex items-center justify-between">
                  Play Local Videos
                  <ArrowRight className="w-4 h-4 text-[#636366] group-hover:text-[#E50914] group-hover:translate-x-1 transition-all" />
                </h2>
                <p className="text-xs text-[#AEAEB2] mt-1 leading-relaxed">
                  Open and watch MP4 or WebM videos saved on your device offline with auto-resume.
                </p>
              </div>
            </Link>

            <Link
              to="/watchlist"
              className="group p-6 rounded-2xl bg-[#1C1C1E] border border-[#3A3A3C] hover:border-white/40 transition-colors flex flex-col gap-3"
            >
              <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center text-white">
                <Bookmark className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-white flex items-center justify-between">
                  Watchlist &amp; Pickd Import
                  <ArrowRight className="w-4 h-4 text-[#636366] group-hover:text-white group-hover:translate-x-1 transition-all" />
                </h2>
                <p className="text-xs text-[#AEAEB2] mt-1 leading-relaxed">
                  Import or export Pickd JSON watchlists and track what you want to watch.
                </p>
              </div>
            </Link>

            <Link
              to="/settings"
              className="group p-6 rounded-2xl bg-[#1C1C1E] border border-[#3A3A3C] hover:border-[#00B4D8]/60 transition-colors flex flex-col gap-3"
            >
              <div className="w-11 h-11 rounded-xl bg-[#00B4D8]/15 flex items-center justify-center text-[#00B4D8]">
                <Settings className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-white flex items-center justify-between">
                  Add TMDB Token
                  <ArrowRight className="w-4 h-4 text-[#636366] group-hover:text-[#00B4D8] group-hover:translate-x-1 transition-all" />
                </h2>
                <p className="text-xs text-[#AEAEB2] mt-1 leading-relaxed">
                  Saved strictly on this device. Unlocks Home, Browse, Discover, Search, and Where to Watch.
                </p>
              </div>
            </Link>
          </div>

          <div className="mt-12">
            <ResumeWatchingRow />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0D0D0D]">
      <Navbar />
      <HeroSection />
      <div className="relative z-10 -mt-16 space-y-12 pb-20">
        <ResumeWatchingRow />
        <ContentRow label="Trending This Week" fetchFn={getTrendingMovies} mediaType="movie" />
        <ContentRow label="New Arrivals" fetchFn={getNowPlaying} mediaType="movie" />
        <ContentRow label="Top Rated" fetchFn={getTopRatedMovies} mediaType="movie" />
        <ContentRow label="Popular TV Shows" fetchFn={getPopularTVShows} mediaType="tv" />
        <ContentRow label="Upcoming" fetchFn={getUpcoming} mediaType="movie" />
      </div>
    </div>
  );
};

export default Index;
