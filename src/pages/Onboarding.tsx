import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Compass, DownloadCloud, PlayCircle, Film } from "lucide-react";
import { useSettingsStore, DefaultQuality, PreferredExternalPlayer } from "@/store/settings";
import BrandLogo from "@/components/BrandLogo";
import { isDesktopTauri } from "@/lib/platform";

interface OnboardingProps {
    onComplete: () => void;
}

const Onboarding = ({ onComplete }: OnboardingProps) => {
    const navigate = useNavigate();
    const [currentSlide, setCurrentSlide] = useState(0);
    const [direction, setDirection] = useState(1);

    const {
        defaultQuality,
        setDefaultQuality,
        preferredExternalPlayer,
        setPreferredExternalPlayer,
    } = useSettingsStore();

    const finishOnboarding = () => {
        localStorage.setItem("sv_onboarded", "true");
        onComplete();
        navigate("/", { replace: true });
    };

    const handleNext = () => {
        if (currentSlide < 2) {
            setDirection(1);
            setCurrentSlide((prev) => prev + 1);
        } else {
            finishOnboarding();
        }
    };

    const handlePrev = () => {
        if (currentSlide > 0) {
            setDirection(-1);
            setCurrentSlide((prev) => prev - 1);
        }
    };

    const slideVariants = {
        enter: (dir: number) => ({
            x: dir > 0 ? 48 : -48,
            opacity: 0,
        }),
        center: {
            x: 0,
            opacity: 1,
            transition: { duration: 0.18, ease: "easeOut" as const },
        },
        exit: (dir: number) => ({
            x: dir < 0 ? 48 : -48,
            opacity: 0,
            transition: { duration: 0.12, ease: "easeIn" as const },
        }),
    };

    return (
        <div className="min-h-screen w-full bg-[#08090C] text-white flex flex-col justify-between overflow-x-hidden relative font-sans">
            {/* Header */}
            <header className="px-6 py-5 flex items-center justify-between border-b border-white/5">
                <BrandLogo size="md" />
                <div className="flex items-center gap-3">
                    <span className="text-xs text-[#94A3B8] font-semibold tracking-wider uppercase">
                        Step {currentSlide + 1} of 3
                    </span>
                    <button
                        onClick={finishOnboarding}
                        className="text-xs font-semibold text-[#64748B] hover:text-white transition-colors px-2 py-1"
                    >
                        Skip
                    </button>
                </div>
            </header>

            {/* Content */}
            <main className="flex-1 flex items-center justify-center px-6 py-10 max-w-4xl mx-auto w-full">
                <AnimatePresence initial={false} custom={direction} mode="wait">
                    <motion.div
                        key={currentSlide}
                        custom={direction}
                        variants={slideVariants}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        className="w-full flex flex-col items-center text-center"
                    >
                        {currentSlide === 0 && (
                            <div className="space-y-6 max-w-xl">
                                <div className="w-16 h-16 rounded-2xl bg-[#F59E0B] mx-auto flex items-center justify-center">
                                    <Film className="w-8 h-8 text-white" />
                                </div>
                                <div className="space-y-3">
                                    <h1 className="text-4xl md:text-5xl font-black tracking-tight text-white">
                                        Welcome to StreamVault
                                    </h1>
                                    <p className="text-base md:text-lg text-[#94A3B8] leading-relaxed max-w-md mx-auto">
                                        Discover movies and TV shows, keep a personal watchlist, stream instantly, and manage offline playback on desktop.
                                    </p>
                                </div>
                            </div>
                        )}

                        {currentSlide === 1 && (
                            <div className="w-full space-y-8">
                                <div className="space-y-2">
                                    <h2 className="text-3xl font-black tracking-tight">What you can do</h2>
                                    <p className="text-[#94A3B8] text-sm">Three simple workflows, zero clutter</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full text-left">
                                    <div className="p-5 rounded-xl bg-[#111318] border border-white/10 space-y-3">
                                        <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 flex items-center justify-center text-[#F59E0B]">
                                            <Compass className="w-5 h-5" />
                                        </div>
                                        <h3 className="text-base font-bold text-white">Browse &amp; Search</h3>
                                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                                            Filter by genre, year, or rating, swipe through picks, or search movies, shows, and cast in one place.
                                        </p>
                                    </div>

                                    <div className="p-5 rounded-xl bg-[#111318] border border-white/10 space-y-3">
                                        <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 flex items-center justify-center text-[#F59E0B]">
                                            <PlayCircle className="w-5 h-5" />
                                        </div>
                                        <h3 className="text-base font-bold text-white">Stream with Fallbacks</h3>
                                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                                            Start playback immediately and switch between multiple embed servers if a source is slow or unavailable.
                                        </p>
                                    </div>

                                    <div className="p-5 rounded-xl bg-[#111318] border border-white/10 space-y-3">
                                        <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 flex items-center justify-center text-[#F59E0B]">
                                            <DownloadCloud className="w-5 h-5" />
                                        </div>
                                        <h3 className="text-base font-bold text-white">Offline Library</h3>
                                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                                            On the desktop app, download movies or episodes and open them directly in VLC, MPV, or your system player.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {currentSlide === 2 && (
                            <div className="w-full max-w-xl space-y-8">
                                <div className="space-y-2">
                                    <h2 className="text-3xl font-black tracking-tight">Set your defaults</h2>
                                    <p className="text-[#94A3B8] text-sm">You can change these anytime in Settings.</p>
                                </div>

                                <div className="space-y-6 text-left">
                                    <div className="space-y-3">
                                        <label className="text-xs font-bold text-[#94A3B8] tracking-wider uppercase">
                                            Default Quality
                                        </label>
                                        <div className="grid grid-cols-3 gap-3">
                                            {(
                                                [
                                                    { id: "720p", desc: "Faster downloads" },
                                                    { id: "1080p", desc: "Recommended HD" },
                                                    { id: "4K", desc: "Highest quality" },
                                                ] as { id: DefaultQuality; desc: string }[]
                                            ).map((q) => (
                                                <button
                                                    key={q.id}
                                                    onClick={() => setDefaultQuality(q.id)}
                                                    className={`py-3.5 px-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                                                        defaultQuality === q.id
                                                            ? "bg-[#F59E0B]/10 border-[#F59E0B] text-white"
                                                            : "bg-[#111318] border-white/10 text-[#94A3B8] hover:bg-[#191C24]"
                                                    }`}
                                                >
                                                    <span className="font-bold text-sm">{q.id}</span>
                                                    <span className="text-[11px] opacity-80">{q.desc}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {isDesktopTauri && (
                                    <div className="space-y-3">
                                        <label className="text-xs font-bold text-[#94A3B8] tracking-wider uppercase">
                                            Offline Playback Fallback
                                        </label>
                                        <div className="grid grid-cols-3 gap-3">
                                            {(
                                                [
                                                    { id: "system", name: "System Default", desc: "OS media player" },
                                                    { id: "vlc", name: "VLC Player", desc: "Best codec support" },
                                                    { id: "mpv", name: "MPV Player", desc: "Lightweight player" },
                                                ] as { id: PreferredExternalPlayer; name: string; desc: string }[]
                                            ).map((player) => (
                                                <button
                                                    key={player.id}
                                                    onClick={() => setPreferredExternalPlayer(player.id)}
                                                    className={`py-3.5 px-3 rounded-xl border flex flex-col items-center justify-center gap-1 text-center transition-colors cursor-pointer ${
                                                        preferredExternalPlayer === player.id
                                                            ? "bg-[#F59E0B]/10 border-[#F59E0B] text-white"
                                                            : "bg-[#111318] border-white/10 text-[#94A3B8] hover:bg-[#191C24]"
                                                    }`}
                                                >
                                                    <span className="font-bold text-xs">{player.name}</span>
                                                    <span className="text-[11px] opacity-80">{player.desc}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </motion.div>
                </AnimatePresence>
            </main>

            {/* Footer controls */}
            <footer className="px-6 py-5 border-t border-white/5 flex items-center justify-between">
                <button
                    onClick={handlePrev}
                    className={`px-4 py-2 rounded-md font-semibold text-sm transition-colors cursor-pointer min-h-[44px] ${
                        currentSlide === 0
                            ? "opacity-0 pointer-events-none"
                            : "text-[#94A3B8] hover:text-white"
                    }`}
                >
                    Previous
                </button>

                <div className="flex gap-2" aria-label="Onboarding progress">
                    {[0, 1, 2].map((idx) => (
                        <div
                            key={idx}
                            className={`h-2 rounded-full transition-all duration-200 ${
                                currentSlide === idx ? "w-6 bg-[#F59E0B]" : "w-2 bg-white/20"
                            }`}
                        />
                    ))}
                </div>

                <button
                    onClick={handleNext}
                    className="px-6 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#08090C] font-bold text-sm rounded-md transition-colors cursor-pointer min-h-[44px]"
                >
                    {currentSlide === 2 ? "Start Watching" : "Next"}
                </button>
            </footer>
        </div>
    );
};

export default Onboarding;
