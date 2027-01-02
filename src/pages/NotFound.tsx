import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#08090C] text-white px-4">
      <div className="text-center max-w-sm">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#F59E0B] mb-2">Error 404</p>
        <h1 className="font-display text-4xl font-extrabold mb-3">Page Not Found</h1>
        <p className="mb-6 text-sm text-[#94A3B8]">The screen you requested does not exist.</p>
        <Link
          to="/"
          replace
          className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-semibold text-sm transition-colors"
        >
          Return Home
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
