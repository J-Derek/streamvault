interface BrandLogoProps {
    size?: "sm" | "md" | "lg";
    showText?: boolean;
}

const SIZE_MAP = {
    sm: { box: "w-6 h-6 rounded-md", svg: "w-3.5 h-3.5", text: "text-sm" },
    md: { box: "w-8 h-8 rounded-lg", svg: "w-5 h-5", text: "text-xl md:text-2xl" },
    lg: { box: "w-14 h-14 rounded-2xl", svg: "w-8 h-8", text: "text-3xl" },
};

const BrandLogo = ({ size = "md", showText = true }: BrandLogoProps) => {
    const s = SIZE_MAP[size];
    return (
        <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
            <span
                className={`relative ${s.box} flex items-center justify-center bg-gradient-to-br from-[#F59E0B] to-[#B45309] ring-1 ring-white/15 shadow-sm`}
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`${s.svg} text-[#08090C]`}
                    aria-hidden="true"
                >
                    <rect x="3" y="3" width="18" height="18" rx="4" />
                    <circle cx="12" cy="12" r="5" className="opacity-55" />
                    <polygon points="10.6,9.4 14.8,12 10.6,14.6" fill="currentColor" stroke="none" />
                </svg>
            </span>
            {showText && (
                <span className="flex items-center tracking-tight font-display font-extrabold leading-none">
                    <span className={`text-[#F59E0B] ${s.text}`}>STREAM</span>
                    <span className={`text-[#F8FAFC] ${s.text}`}>VAULT</span>
                </span>
            )}
        </span>
    );
};

export default BrandLogo;
