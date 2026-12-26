import { Link } from "react-router-dom";
import { KeyRound } from "lucide-react";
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

  return (
    <div className="min-h-screen bg-[#0D0D0D]">
      <Navbar />
      {!configured && (
        <div className="fixed top-16 left-0 right-0 z-40 bg-[#1C1C1E]/95 border-b border-[#3A3A3C] px-4 py-2 backdrop-blur-md">
          <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-3 text-xs">
            <span className="text-[#AEAEB2] flex items-center gap-2 truncate">
              <KeyRound className="w-3.5 h-3.5 text-[#E50914] shrink-0" />
              <span className="truncate">Add your TMDB Read Token in Settings to load movies and TV shows.</span>
            </span>
            <Link
              to="/settings"
              className="shrink-0 font-bold text-[#E50914] hover:text-white transition-colors"
            >
              Open Settings →
            </Link>
          </div>
        </div>
      )}
      <HeroSection />
      <div className="relative z-10 -mt-12 md:-mt-16 space-y-10 md:space-y-12 pb-20">
        <ResumeWatchingRow />
        <ContentRow
          label="Trending This Week"
          fetchFn={getTrendingMovies}
          mediaType="movie"
          seeAllHref="/browse?type=movie&sort=popularity.desc"
        />
        <ContentRow
          label="New Arrivals"
          fetchFn={getNowPlaying}
          mediaType="movie"
          seeAllHref="/browse?type=movie&sort=primary_release_date.desc"
        />
        <ContentRow
          label="Top Rated"
          fetchFn={getTopRatedMovies}
          mediaType="movie"
          seeAllHref="/browse?type=movie&sort=vote_average.desc"
        />
        <ContentRow
          label="Popular TV Shows"
          fetchFn={getPopularTVShows}
          mediaType="tv"
          seeAllHref="/browse?type=tv&sort=popularity.desc"
        />
        <ContentRow
          label="Upcoming"
          fetchFn={getUpcoming}
          mediaType="movie"
          seeAllHref="/browse?type=movie&sort=primary_release_date.desc"
        />
      </div>
    </div>
  );
};

export default Index;
