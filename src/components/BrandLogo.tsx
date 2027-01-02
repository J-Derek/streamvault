interface BrandLogoProps {
    size?: "sm" | "md" | "lg";
    showText?: boolean;
}

const SIZE_MAP = {
    sm: { box: "w-6 h-6 rounded-md", text: "text-sm" },
    md: { box: "w-8 h-8 rounded-lg", text: "text-xl md:text-2xl" },
    lg: { box: "w-14 h-14 rounded-2xl", text: "text-3xl" },
};

const BrandLogo = ({ size = "md", showText = true }: BrandLogoProps) => {
    const s = SIZE_MAP[size];
    return (
        <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
            <img
                src="/logo.png"
                alt=""
                aria-hidden="true"
                className={`${s.box} object-cover ring-1 ring-white/10 shadow-sm shrink-0`}
            />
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
