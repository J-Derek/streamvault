import { Link } from "react-router-dom";
import BrandLogo from "@/components/BrandLogo";

const Footer = () => {
    return (
        <footer className="border-t border-white/[0.06] bg-[#08090C] mt-16 pb-24 md:pb-10 pt-10 px-4 md:px-10">
            <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
                <div className="flex items-center gap-3">
                    <BrandLogo size="sm" />
                    <span className="text-white/15">|</span>
                    <span>Catalog metadata provided by TMDB.</span>
                </div>
                <nav className="flex items-center gap-6 font-medium" aria-label="Footer navigation">
                    <Link to="/" className="hover:text-[#F8FAFC] transition-colors">Home</Link>
                    <Link to="/browse" className="hover:text-[#F8FAFC] transition-colors">Browse</Link>
                    <Link to="/watchlist" className="hover:text-[#F8FAFC] transition-colors">Watchlist</Link>
                    <Link to="/preview" className="hover:text-[#F8FAFC] transition-colors">Preview</Link>
                    <Link to="/settings" className="hover:text-[#F8FAFC] transition-colors">Settings</Link>
                </nav>
            </div>
        </footer>
    );
};

export default Footer;
