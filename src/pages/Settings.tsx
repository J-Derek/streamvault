import { ChevronLeft, RotateCcw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useSettingsStore, type DefaultQuality, type PreferredSource, type PreferredExternalPlayer } from "@/store/settings";
import { isDesktopTauri } from "@/lib/platform";

const QUALITY_OPTIONS: { value: DefaultQuality; label: string }[] = [
    { value: "720p", label: "720p — Faster downloads" },
    { value: "1080p", label: "1080p — Recommended HD" },
    { value: "4K", label: "4K — Highest quality" },
];

const SOURCE_OPTIONS: { value: PreferredSource; label: string; desc: string }[] = [
    { value: "ask", label: "Ask me each time", desc: "Show a popup to choose Torrent or Direct" },
    { value: "torrent", label: "Torrent (P2P)", desc: "Auto-download best torrent stream" },
    { value: "direct", label: "Direct Download", desc: "Auto-download best direct link" },
];

const PLAYBACK_OPTIONS: { value: PreferredExternalPlayer; label: string; desc: string }[] = [
    { value: "system", label: "System Default", desc: "Open files using your OS default media player" },
    { value: "vlc", label: "VLC Player", desc: "Recommended — best codec and subtitle support" },
    { value: "mpv", label: "MPV Player", desc: "Lightweight media player" },
    ...(isDesktopTauri ? [{ value: "custom" as PreferredExternalPlayer, label: "Custom Executable Path", desc: "Select a custom media player executable" }] : []),
];

const SettingsPage = () => {
    const navigate = useNavigate();
    const { 
        defaultQuality, 
        preferredSource, 
        preferredExternalPlayer,
        customPlayerPath,
        setDefaultQuality, 
        setPreferredSource,
        setPreferredExternalPlayer,
        setCustomPlayerPath
    } = useSettingsStore();

    const handleBrowseCustomPath = async () => {
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const result = await invoke<string | null>("browse_custom_player");
            if (result) {
                setCustomPlayerPath(result);
                setPreferredExternalPlayer("custom");
            }
        } catch (err) {
            console.error("Failed to select custom player:", err);
        }
    };

    return (
        <div className="min-h-screen bg-[#08090C] text-white">
            <Navbar />
            <div className="pt-24 pb-20 px-4 md:px-8 max-w-[600px] mx-auto">
                <button
                    onClick={() => navigate(-1)}
                    className="flex items-center gap-2 text-[#94A3B8] hover:text-white mb-6 transition-colors group"
                >
                    <ChevronLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                    <span className="font-semibold text-sm">Back</span>
                </button>

                <h1 className="text-3xl font-black tracking-tight mb-2">Settings</h1>
                <p className="text-[#94A3B8] text-sm mb-10">Customize your download preferences</p>

                {/* Default Quality */}
                <section className="mb-8">
                    <h2 className="text-sm font-black uppercase tracking-widest text-[#94A3B8] mb-3">
                        Default Quality
                    </h2>
                    <p className="text-[#64748B] text-xs mb-4">
                        When downloading, the system will try to find your preferred quality first, then fall back to lower options.
                    </p>
                    <div className="space-y-2">
                        {QUALITY_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                onClick={() => setDefaultQuality(opt.value)}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                                    defaultQuality === opt.value
                                        ? "bg-[#F59E0B]/10 border-[#F59E0B]/50 text-white"
                                        : "bg-[#111318] border-[#262A36] text-[#94A3B8] hover:border-[#64748B]"
                                }`}
                            >
                                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                    defaultQuality === opt.value ? "border-[#F59E0B]" : "border-[#64748B]"
                                }`}>
                                    {defaultQuality === opt.value && (
                                        <div className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                                    )}
                                </div>
                                <span className="text-sm font-medium">{opt.label}</span>
                            </button>
                        ))}
                    </div>
                </section>

                {/* Default Source */}
                <section className="mb-8">
                    <h2 className="text-sm font-black uppercase tracking-widest text-[#94A3B8] mb-3">
                        Preferred Source
                    </h2>
                    <p className="text-[#64748B] text-xs mb-4">
                        Choose whether to always use a specific download method or be asked each time.
                    </p>
                    <div className="space-y-2">
                        {SOURCE_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                onClick={() => setPreferredSource(opt.value)}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                                    preferredSource === opt.value
                                        ? "bg-[#F59E0B]/10 border-[#F59E0B]/50 text-white"
                                        : "bg-[#111318] border-[#262A36] text-[#94A3B8] hover:border-[#64748B]"
                                }`}
                            >
                                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                    preferredSource === opt.value ? "border-[#F59E0B]" : "border-[#64748B]"
                                }`}>
                                    {preferredSource === opt.value && (
                                        <div className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                                    )}
                                </div>
                                <div>
                                    <p className="text-sm font-medium">{opt.label}</p>
                                    <p className="text-[10px] text-[#64748B] mt-0.5">{opt.desc}</p>
                                </div>
                            </button>
                        ))}
                    </div>
                </section>

                {/* Playback Settings */}
                <section className="mb-8">
                    <h2 className="text-sm font-black uppercase tracking-widest text-[#94A3B8] mb-3">
                        Offline Playback Fallback
                    </h2>
                    <p className="text-[#64748B] text-xs mb-4">
                        Choose which external media player to use when the built-in player fails to play offline files, or when launching externally.
                    </p>
                    <div className="space-y-2">
                        {PLAYBACK_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                onClick={() => {
                                    setPreferredExternalPlayer(opt.value);
                                    if (opt.value === 'custom' && !customPlayerPath) {
                                        handleBrowseCustomPath();
                                    }
                                }}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                                    preferredExternalPlayer === opt.value
                                        ? "bg-[#F59E0B]/10 border-[#F59E0B]/50 text-white"
                                        : "bg-[#111318] border-[#262A36] text-[#94A3B8] hover:border-[#64748B]"
                                }`}
                            >
                                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                    preferredExternalPlayer === opt.value ? "border-[#F59E0B]" : "border-[#64748B]"
                                }`}>
                                    {preferredExternalPlayer === opt.value && (
                                        <div className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                                    )}
                                </div>
                                <div>
                                    <p className="text-sm font-medium">{opt.label}</p>
                                    <p className="text-[10px] text-[#64748B] mt-0.5">{opt.desc}</p>
                                </div>
                            </button>
                        ))}
                    </div>

                    {isDesktopTauri && preferredExternalPlayer === 'custom' && (
                        <div className="mt-3 p-3 rounded-xl bg-[#111318] border border-[#262A36] flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wider mb-1">Executable Path</p>
                                <p className="text-xs font-mono text-[#64748B] truncate">
                                    {customPlayerPath || "No path selected yet..."}
                                </p>
                            </div>
                            <button
                                onClick={handleBrowseCustomPath}
                                className="shrink-0 px-3 py-1.5 rounded-md bg-[#191C24] hover:bg-[#262A36] text-xs font-bold text-white transition-colors border border-[#262A36]"
                            >
                                Browse
                            </button>
                        </div>
                    )}
                </section>

                {/* App Actions */}
                <section className="pt-6 border-t border-white/10 flex flex-wrap gap-3">
                    <button
                        onClick={() => navigate("/onboarding")}
                        className="px-4 py-2.5 rounded-lg bg-[#111318] hover:bg-[#191C24] border border-[#262A36] text-sm font-semibold text-white transition-colors min-h-[44px]"
                    >
                        Replay Onboarding
                    </button>
                    <button
                        onClick={() => {
                            setDefaultQuality("1080p");
                            setPreferredSource("ask");
                            setPreferredExternalPlayer("system");
                            setCustomPlayerPath("");
                        }}
                        className="px-4 py-2.5 rounded-lg bg-transparent hover:bg-white/5 border border-[#262A36] text-sm font-semibold text-[#94A3B8] hover:text-white transition-colors flex items-center gap-2 min-h-[44px]"
                    >
                        <RotateCcw className="w-4 h-4" />
                        Reset Defaults
                    </button>
                </section>
            </div>
            <Footer />
        </div>
    );
};

export default SettingsPage;
