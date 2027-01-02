import React from "react";
import { motion } from "framer-motion";

interface CinematicLoaderProps {
    /** Text to display below the loader */
    text?: string;
    /** Whether to fill the entire screen or just its container */
    fullScreen?: boolean;
}

const CinematicLoader: React.FC<CinematicLoaderProps> = ({
    text = "Loading...",
    fullScreen = true,
}) => {
    return (
        <div
            className={`flex flex-col items-center justify-center bg-[#08090C] ${
                fullScreen ? "min-h-screen w-full fixed inset-0 z-50" : "h-full w-full py-20"
            }`}
        >
            <div className="flex items-center gap-2.5" role="status" aria-label={text}>
                {[0, 1, 2, 3].map((idx) => (
                    <motion.span
                        key={idx}
                        className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]"
                        animate={{
                            y: [0, -8, 0],
                            opacity: [0.3, 1, 0.3],
                            scale: [0.85, 1.15, 0.85],
                        }}
                        transition={{
                            duration: 0.9,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: idx * 0.14,
                        }}
                    />
                ))}
            </div>
            {text && (
                <p className="mt-5 text-xs font-medium tracking-[0.14em] uppercase text-[#94A3B8]">
                    {text}
                </p>
            )}
        </div>
    );
};

export default CinematicLoader;
