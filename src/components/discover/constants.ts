import { Compass, Heart, Diamond, Sparkles, Hash, Flame } from "lucide-react";

export type ModeId = "mood" | "swipe" | "hidden-gems" | "for-you" | "keywords" | "trending";

export const MODES = [
    { id: "mood" as ModeId, label: "Mood", icon: Compass, color: "#F59E0B" },
    { id: "swipe" as ModeId, label: "Swipe", icon: Heart, color: "#34C759" },
    { id: "hidden-gems" as ModeId, label: "Hidden Gems", icon: Diamond, color: "#00B4D8" },
    { id: "for-you" as ModeId, label: "For You", icon: Sparkles, color: "#BF5AF2" },
    { id: "keywords" as ModeId, label: "Keywords", icon: Hash, color: "#FF9F0A" },
    { id: "trending" as ModeId, label: "Trending", icon: Flame, color: "#F5C518" },
];

export const MOODS = [
    {
        name: "Dark & Gritty",
        genres: [80, 53],
        sort: "popularity.desc",
        backdrop: "/dq186Kpg83qnJ7hkzfsnM4wPjgg.jpg",
        gradient: "from-red-950/80 via-zinc-900/40 to-[#08090C]",
        glow: "border-red-600 shadow-[0_0_20px_rgba(229,9,20,0.4)]",
    },
    {
        name: "Feel Good",
        genres: [35, 10751],
        sort: "vote_average.desc",
        backdrop: "/3R3uu79g27Uv4r2cRjA545v7P6l.jpg",
        gradient: "from-yellow-700/80 via-orange-800/40 to-[#08090C]",
        glow: "border-yellow-500 shadow-[0_0_20px_rgba(245,197,24,0.4)]",
    },
    {
        name: "Mind Bending",
        genres: [9648, 878],
        sort: "popularity.desc",
        backdrop: "/8s4h9VnIEEAQR6R075t3n2iDZ1L.jpg",
        gradient: "from-indigo-900/80 via-blue-900/40 to-[#08090C]",
        glow: "border-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.4)]",
    },
    {
        name: "Date Night",
        genres: [10749, 35],
        sort: "popularity.desc",
        backdrop: "/oZbyHTz5851532n4nA6TBsVEZUb.jpg",
        gradient: "from-pink-900/80 via-rose-900/40 to-[#08090C]",
        glow: "border-pink-500 shadow-[0_0_20px_rgba(236,72,153,0.4)]",
    },
    {
        name: "Can't Sleep",
        genres: [27, 53],
        sort: "popularity.desc",
        backdrop: "/5kCcBL97W48Q671gPV8U45g96rw.jpg",
        gradient: "from-zinc-900/90 via-slate-950/40 to-[#08090C]",
        glow: "border-zinc-700 shadow-[0_0_20px_rgba(113,113,122,0.4)]",
    },
    {
        name: "Adrenaline Rush",
        genres: [28, 12],
        sort: "popularity.desc",
        backdrop: "/9REGo4jG4mNn6wX8Du495wG3p.jpg",
        gradient: "from-red-950/80 via-orange-950/40 to-[#08090C]",
        glow: "border-[#F59E0B] shadow-[0_0_20px_rgba(229,9,20,0.5)]",
    },
    {
        name: "Laugh Out Loud",
        genres: [35],
        sort: "popularity.desc",
        backdrop: "/39mBAzGq0R6lh17chjSp58wR1v.jpg",
        gradient: "from-emerald-900/80 via-teal-900/40 to-[#08090C]",
        glow: "border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.4)]",
    },
    {
        name: "Tear Jerker",
        genres: [18],
        sort: "vote_average.desc",
        backdrop: "/5YzbUmqd5wXP7J57CrmAzoI2Jgr.jpg",
        gradient: "from-blue-950/80 via-cyan-950/40 to-[#08090C]",
        glow: "border-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.4)]",
    },
    {
        name: "Epic Adventure",
        genres: [12, 14],
        sort: "popularity.desc",
        backdrop: "/7LyPP26NI50rmV2zcg4fsE2e4Zp.jpg",
        gradient: "from-amber-900/80 via-yellow-950/40 to-[#08090C]",
        glow: "border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.4)]",
    },
    {
        name: "Chill Vibes",
        genres: [99, 10402],
        sort: "popularity.desc",
        backdrop: "/e5H4WJq744d0E10b7C0t5s8G5rX.jpg",
        gradient: "from-teal-950/80 via-slate-900/40 to-[#08090C]",
        glow: "border-teal-500 shadow-[0_0_20px_rgba(20,184,166,0.4)]",
    },
];

export const CURATED_KEYWORDS = {
    Plot: [
        { id: "10084", name: "plot-twist" },
        { id: "4379", name: "time-travel" },
        { id: "207399", name: "unreliable-narrator" },
        { id: "18178", name: "non-linear-timeline" },
    ],
    Tone: [
        { id: "155477", name: "slow-burn" },
        { id: "18037", name: "dark-comedy" },
        { id: "9716", name: "surrealism" },
        { id: "9882", name: "space-thriller" },
    ],
    Setting: [
        { id: "4565", name: "dystopia" },
        { id: "2855", name: "post-apocalyptic" },
        { id: "4139", name: "cyberpunk" },
        { id: "161176", name: "space-opera" },
    ],
    Feeling: [
        { id: "268688", name: "feel-good" },
        { id: "178220", name: "tear-jerker" },
        { id: "156327", name: "edge-of-your-seat" },
        { id: "170365", name: "thought-provoking" },
    ],
};

export const REGIONS = [
    { value: "global", label: "Global" },
    { value: "KE", label: "KE · Kenya" },
    { value: "US", label: "US · United States" },
    { value: "GB", label: "GB · United Kingdom" },
    { value: "NG", label: "NG · Nigeria" },
    { value: "IN", label: "IN · India" },
    { value: "ZA", label: "ZA · South Africa" },
    { value: "JP", label: "JP · Japan" },
    { value: "KR", label: "KR · South Korea" },
    { value: "FR", label: "FR · France" },
    { value: "DE", label: "DE · Germany" },
    { value: "BR", label: "BR · Brazil" },
];

export const COUNTRIES = [
    { code: "US", name: "United States" },
    { code: "GB", name: "United Kingdom" },
    { code: "FR", name: "France" },
    { code: "JP", name: "Japan" },
    { code: "KR", name: "South Korea" },
    { code: "IN", name: "India" },
    { code: "NG", name: "Nigeria" },
    { code: "KE", name: "Kenya" },
    { code: "BR", name: "Brazil" },
    { code: "IT", name: "Italy" },
    { code: "DE", name: "Germany" },
];
