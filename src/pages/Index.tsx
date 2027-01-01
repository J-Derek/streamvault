import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import ContentRow from "@/components/ContentRow";
import ResumeWatchingRow from "@/components/ResumeWatchingRow";
import Footer from "@/components/Footer";
import {
  getTrendingMovies,
  getNowPlaying,
  getTopRatedMovies,
  getPopularTVShows,
  getUpcoming
} from "@/lib/tmdb";

const Index = () => {
  return (
    <div className="min-h-screen bg-[#08090C]">
      <Navbar />
      <HeroSection />
      <div className="relative z-10 pt-6 md:pt-0 md:-mt-16 space-y-12 pb-12">
        <ResumeWatchingRow />
        <ContentRow label="Trending This Week" fetchFn={getTrendingMovies} mediaType="movie" seeAllHref="/browse?sort=popularity.desc" />
        <ContentRow label="New Arrivals" fetchFn={getNowPlaying} mediaType="movie" seeAllHref="/browse?sort=primary_release_date.desc" />
        <ContentRow label="Top Rated" fetchFn={getTopRatedMovies} mediaType="movie" seeAllHref="/browse?sort=vote_average.desc" />
        <ContentRow label="Popular TV Shows" fetchFn={getPopularTVShows} mediaType="tv" seeAllHref="/browse?type=tv" />
        <ContentRow label="Upcoming" fetchFn={getUpcoming} mediaType="movie" seeAllHref="/browse?sort=primary_release_date.desc" />
      </div>
      <Footer />
    </div>
  );
};

export default Index;
