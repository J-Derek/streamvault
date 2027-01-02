import { useRef, useState } from "react";
import { Sun, Volume2, VolumeX } from "lucide-react";
import {
    getAndroidBrightness,
    setAndroidBrightness,
    getAndroidVolume,
    setAndroidVolume,
    isAndroid,
} from "@/lib/platform";

export type GestureKind = "brightness" | "volume";

interface PlayerGestureState {
    kind: GestureKind;
    value: number; // 0..1
}

interface UsePlayerGesturesOptions {
    videoRef?: React.RefObject<HTMLVideoElement | null>;
}

export function usePlayerGestures({ videoRef }: UsePlayerGesturesOptions = {}) {
    const [hud, setHud] = useState<PlayerGestureState | null>(null);
    const [cssDim, setCssDim] = useState<number>(1);
    const dragRef = useRef<{ kind: GestureKind; startY: number; startVal: number } | null>(null);
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearHudSoon = () => {
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        hideTimerRef.current = setTimeout(() => setHud(null), 650);
    };

    const startGesture = (kind: GestureKind, clientY: number) => {
        let startVal = 0.7;
        if (kind === "brightness") {
            startVal = isAndroid ? (getAndroidBrightness() ?? 0.6) : cssDim;
        } else {
            startVal = isAndroid
                ? (getAndroidVolume() ?? 0.7)
                : (videoRef?.current?.volume ?? 0.7);
        }
        dragRef.current = { kind, startY: clientY, startVal };
    };

    const moveGesture = (clientY: number) => {
        const drag = dragRef.current;
        if (!drag) return;
        const delta = (drag.startY - clientY) / 220;
        if (drag.kind === "brightness") {
            const next = Math.max(0.05, Math.min(1, drag.startVal + delta));
            if (isAndroid) {
                setAndroidBrightness(next);
            } else {
                setCssDim(next);
            }
            setHud({ kind: "brightness", value: next });
        } else {
            const next = Math.max(0, Math.min(1, drag.startVal + delta));
            if (isAndroid) {
                setAndroidVolume(next);
            } else if (videoRef?.current) {
                videoRef.current.volume = next;
                videoRef.current.muted = next === 0;
            }
            setHud({ kind: "volume", value: next });
        }
    };

    const endGesture = () => {
        if (!dragRef.current) return;
        dragRef.current = null;
        clearHudSoon();
    };

    return {
        hud,
        cssDim,
        startGesture,
        moveGesture,
        endGesture,
    };
}

export function PlayerGestureHUD({ hud }: { hud: PlayerGestureState | null }) {
    if (!hud) return null;
    const pct = Math.round(hud.value * 100);
    const Icon =
        hud.kind === "brightness" ? Sun : pct === 0 ? VolumeX : Volume2;

    return (
        <div
            role="status"
            aria-live="polite"
            className={`pointer-events-none fixed top-1/2 -translate-y-1/2 z-[140] ${
                hud.kind === "brightness" ? "left-6" : "right-6"
            } flex flex-col items-center gap-2.5 px-3 py-3.5 rounded-2xl bg-[#08090C]/90 border border-white/15 shadow-2xl backdrop-blur-md`}
        >
            <Icon className="w-4 h-4 text-[#F59E0B]" />
            <div className="w-1.5 h-24 rounded-full bg-white/15 overflow-hidden flex flex-col justify-end">
                <div
                    className="w-full bg-[#F59E0B] rounded-full transition-all duration-75"
                    style={{ height: `${pct}%` }}
                />
            </div>
            <span className="font-mono text-[10px] font-semibold text-white tabular-nums">
                {pct}%
            </span>
        </div>
    );
}
