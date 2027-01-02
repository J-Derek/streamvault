import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Shuffle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import ContentRow from "@/components/ContentRow";
import TopTenRow from "@/components/TopTenRow";
import PersonalizedRow from "@/components/PersonalizedRow";
import ResumeWatchingRow from "@/components/ResumeWatchingRow";
import Footer from "@/components/Footer";
import {
  getTrendingMovies,
  getNowPlaying,
  getTopRatedMovies,
  getPopularTVShows,
  getUpcoming,
  discoverContent,
} from "@/lib/tmdb";

type FilterKey =
  | "all"
  | "movie"
  | "tv"
  | "action"
  | "scifi"
  | "thriller"
  | "comedy"
  | "animation"
  | "drama";

const QUICK_FILTERS: { id: FilterKey; label: string; genreId?: number }[] = [
  { id: "all", label: "All" },
  { id: "movie", label: "Movies" },
  { id: "tv", label: "TV Shows" },
  { id: "action", label: "Action", genreId: 28 },
  { id: "scifi", label: "Sci-Fi", genreId: 878 },
  { id: "thriller", label: "Thriller", genreId: 53 },
  { id: "comedy", label: "Comedy", genreId: 35 },
  { id: "animation", label: "Animation", genreId: 16 },
  { id: "drama", label: "Drama", genreId: 18 },
];

const Index = () => {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [shuffling, setShuffling] = useState(false);

  const selectedFilter = QUICK_FILTERS.find((f) => f.id === activeFilter) || QUICK_FILTERS[0];
  const heroMediaFilter = activeFilter === "tv" ? "tv" : activeFilter === "movie" ? "movie" : "all";
  const isGenre = !!selectedFilter.genreId;

  // Read cached Top 10 IDs so subsequent rows avoid repeating the exact same titles
  const { data: topMoviesData } = useQuery({
    queryKey: ["topTenToday", "movie"],
    queryFn: () => getTrendingMovies(),
  });
  const topMovieIds = (topMoviesData?.results ?? []).slice(0, 10).map((m: any) => m.id);

  const { data: topTvData } = useQuery({
    queryKey: ["topTenToday", "tv"],
    queryFn: () => getPopularTVShows(),
  });
  const topTvIds = (topTvData?.results ?? []).slice(0, 10).map((m: any) => m.id);

  const handleSurpriseMe = async () => {
    if (shuffling) return;
    setShuffling(true);
    try {
      const data =
        activeFilter === "tv"
          ? await getPopularTVShows()
          : await getTrendingMovies();
      const pool = (data?.results ?? []).filter((item: any) => (item.vote_average ?? 0) >= 7.0);
      const list = pool.length > 0 ? pool : data?.results ?? [];
      if (list.length > 0) {
        const pick = list[Math.floor(Math.random() * list.length)];
        const type = activeFilter === "tv" ? "tv" : "movie";
        navigate(`/title/${pick.id}?type=${type}`);
      }
    } catch {
      navigate("/browse");
    } finally {
      setShuffling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08090C]">
      <Navbar />
      <HeroSection mediaFilter={heroMediaFilter} />

      <div className="relative z-10 pt-5 md:pt-0 md:-mt-12 space-y-10 pb-24 md:pb-12">
        {/* Quick Category Filter Pills + Surprise Me */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide px-4 md:px-10 pb-1">
          {QUICK_FILTERS.map((filter) => {
            const active = activeFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveFilter(filter.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors shrink-0 focus:outline-none ${
                  active
                    ? "bg-[#F59E0B] border-[#F59E0B] text-[#08090C]"
                    : "bg-[#111318] border-white/[0.08] text-[#CBD5E1] hover:border-white/25 hover:text-white"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleSurpriseMe}
            disabled={shuffling}
            className="min-h-[38px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap border border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24] hover:bg-[#F59E0B]/20 inline-flex items-center gap-1.5 transition-colors shrink-0 focus:outline-none"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Surprise Me
          </button>
        </div>

        <ResumeWatchingRow />

        {isGenre && selectedFilter.genreId ? (
          <>
            <ContentRow
              key={`genre-pop-${selectedFilter.id}`}
              label={`Popular ${selectedFilter.label}`}
              fetchFn={() =>
                discoverContent({
                  mediaType: "movie",
                  genres: [selectedFilter.genreId!],
                  sortBy: "popularity.desc",
                  page: 1,
                })
              }
              mediaType="movie"
              seeAllHref={`/browse?type=movie&genres=${selectedFilter.genreId}&sort=popularity.desc`}
            />
            <ContentRow
              key={`genre-top-${selectedFilter.id}`}
              label={`Top Rated ${selectedFilter.label}`}
              fetchFn={() =>
                discoverContent({
                  mediaType: "movie",
                  genres: [selectedFilter.genreId!],
                  sortBy: "vote_average.desc",
                  minRating: 7.2,
                  voteCountGte: 500,
                })
              }
              mediaType="movie"
              seeAllHref={`/browse?type=movie&genres=${selectedFilter.genreId}&sort=vote_average.desc`}
            />
            <ContentRow
              key={`genre-new-${selectedFilter.id}`}
              label={`Recent ${selectedFilter.label} Releases`}
              fetchFn={() =>
                discoverContent({
                  mediaType: "movie",
                  genres: [selectedFilter.genreId!],
                  sortBy: "primary_release_date.desc",
                  yearFrom: new Date().getFullYear() - 1,
                })
              }
              mediaType="movie"
              seeAllHref={`/browse?type=movie&genres=${selectedFilter.genreId}&sort=primary_release_date.desc`}
            />
          </>
        ) : activeFilter === "tv" ? (
          <>
            <TopTenRow mediaType="tv" />
            <PersonalizedRow />
            <ContentRow
              label="Action & Adventure Series"
              fetchFn={() =>
                discoverContent({
                  mediaType: "tv",
                  genres: [10759],
                  sortBy: "popularity.desc",
                })
              }
              mediaType="tv"
              excludeIds={topTvIds}
              seeAllHref="/browse?type=tv&genres=10759&sort=popularity.desc"
            />
            <ContentRow
              label="Sci-Fi & Fantasy TV"
              fetchFn={() =>
                discoverContent({
                  mediaType: "tv",
                  genres: [10765],
                  sortBy: "popularity.desc",
                })
              }
              mediaType="tv"
              excludeIds={topTvIds}
              seeAllHref="/browse?type=tv&genres=10765&sort=popularity.desc"
            />
            <ContentRow
              label="Crime & Mystery"
              fetchFn={() =>
                discoverContent({
                  mediaType: "tv",
                  genres: [80, 9648],
                  genreOperator: "or",
                  sortBy: "vote_average.desc",
                  minRating: 7.5,
                  voteCountGte: 300,
                })
              }
              mediaType="tv"
              excludeIds={topTvIds}
              seeAllHref="/browse?type=tv&genres=80&sort=vote_average.desc"
            />
            <ContentRow
              label="Top Rated Series"
              fetchFn={() =>
                discoverContent({
                  mediaType: "tv",
                  sortBy: "vote_average.desc",
                  minRating: 8.0,
                  voteCountGte: 500,
                })
              }
              mediaType="tv"
              excludeIds={topTvIds}
              seeAllHref="/browse?type=tv&sort=vote_average.desc"
            />
          </>
        ) : (
          <>
            <TopTenRow mediaType="movie" />
            <PersonalizedRow />
            <ContentRow
              label="Trending Beyond the Top 10"
              fetchFn={() =>
                discoverContent({
                  mediaType: "movie",
                  sortBy: "popularity.desc",
                  page: 2,
                })
              }
              mediaType="movie"
              excludeIds={topMovieIds}
              seeAllHref="/browse?sort=popularity.desc"
            />
            <ContentRow
              label="In Theaters & New Arrivals"
              fetchFn={getNowPlaying}
              mediaType="movie"
              excludeIds={topMovieIds}
              seeAllHref="/browse?sort=primary_release_date.desc"
            />
            <ContentRow
              label="Critically Acclaimed"
              fetchFn={getTopRatedMovies}
              mediaType="movie"
              excludeIds={topMovieIds}
              seeAllHref="/browse?sort=vote_average.desc"
            />
            <ContentRow
              label="Mind-Bending Sci-Fi"
              fetchFn={() =>
                discoverContent({
                  mediaType: "movie",
                  genres: [878],
                  sortBy: "vote_count.desc",
                  voteCountGte: 1000,
                })
              }
              mediaType="movie"
              excludeIds={topMovieIds}
              seeAllHref="/browse?type=movie&genres=878&sort=popularity.desc"
            />
            <ContentRow
              label="Edge-of-Your-Seat Thrillers"
              fetchFn={() =>
                discoverContent({
                  mediaType: "movie",
                  genres: [53],
                  sortBy: "vote_average.desc",
                  minRating: 7.2,
                  voteCountGte: 800,
                })
              }
              mediaType="movie"
              excludeIds={topMovieIds}
              seeAllHref="/browse?type=movie&genres=53&sort=vote_average.desc"
            />
            {activeFilter === "all" && (
              <ContentRow
                label="Binge-Worthy TV Series"
                fetchFn={getPopularTVShows}
                mediaType="tv"
                seeAllHref="/browse?type=tv"
              />
            )}
            <ContentRow
              label="Animated & Family"
              fetchFn={() =>
                discoverContent({
                  mediaType: "movie",
                  genres: [16],
                  sortBy: "popularity.desc",
                  voteCountGte: 300,
                })
              }
              mediaType="movie"
              excludeIds={topMovieIds}
              seeAllHref="/browse?type=movie&genres=16&sort=popularity.desc"
            />
            <ContentRow
              label="Coming Soon"
              fetchFn={getUpcoming}
              mediaType="movie"
              excludeIds={topMovieIds}
              seeAllHref="/browse?sort=primary_release_date.desc"
            />
          </>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default Index;
