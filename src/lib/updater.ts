import { isAndroid, isDesktopTauri } from "@/lib/platform";

export const APP_VERSION = "0.2.0";
export const GITHUB_REPO = "J-Derek/streamvault";

export interface StructuredReleaseNotes {
    added: string[];
    fixed: string[];
    improved: string[];
    other: string[];
}

export interface UpdateInfo {
    version: string;
    tagName: string;
    publishedAt: string;
    htmlUrl: string;
    assetUrl: string | null;
    assetName: string | null;
    rawNotes: string;
    notes: StructuredReleaseNotes;
}

export const CURRENT_RELEASE_NOTES: StructuredReleaseNotes = {
    added: [
        "Bespoke brushed-gold StreamVault emblem across app, web, Windows, and Android launcher icon",
        "In-player Season/Episode drawer, 1-tap Next Episode, and universal Continue Watching row",
        "Vertical swipe gestures for brightness (left) and media volume (right) with amber HUD",
        "GitHub Releases auto-updater with structured Added / Fixed / Improved release notes",
        "Fresh non-repeating Preview feed with category chips, scrubber, and -10s / +10s seek",
        "1-tap Streaming Servers strip right below Title Detail actions (VidLink promoted to #1)",
    ],
    fixed: [
        "TV vs Movie genre filtering in Browse and Filter Panel using real TMDB TV genre IDs",
        "Browse 2-column mobile grid gutter, infinite scroll pagination, and multi-genre OR fallback",
        "P2P torrent row clipping — Play and Download are always visible without horizontal scrolling",
        "Mobile trailer fullscreen in both Title Detail modal and Preview feed",
        "Android back-stack hygiene (root tabs replace, hardware Back closes dialogs / returns Home)",
        "Removed redundant mobile hamburger menu, Android/mobile footer, and temporary web Downloads tab",
    ],
    improved: [
        "Deduplicated Home tab rows with richer movie/TV categories and clean Top 10 numeral spacing",
        "Instant shimmer skeleton on Title Detail and horizontal swipe navigation between tabs",
        "Flowing amber dots loader replacing the old glowing orbital spinner",
        "Multi-episode TV download cards with clear batch progress and per-episode status",
    ],
    other: [],
};

export function compareSemver(a: string, b: string): number {
    const clean = (v: string) =>
        v
            .replace(/^v/i, "")
            .split("-")[0]
            .split(".")
            .map((n) => parseInt(n, 10) || 0);
    const pa = clean(a);
    const pb = clean(b);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
        const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (diff !== 0) return diff > 0 ? 1 : -1;
    }
    return 0;
}

export function parseReleaseNotes(markdown: string): StructuredReleaseNotes {
    const sections: StructuredReleaseNotes = { added: [], fixed: [], improved: [], other: [] };
    if (!markdown) return sections;
    let bucket: keyof StructuredReleaseNotes = "other";

    for (const rawLine of markdown.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        if (/^#{1,3}\s*added/i.test(line)) {
            bucket = "added";
            continue;
        }
        if (/^#{1,3}\s*fixed/i.test(line)) {
            bucket = "fixed";
            continue;
        }
        if (/^#{1,3}\s*improved|changed/i.test(line)) {
            bucket = "improved";
            continue;
        }
        if (/^#{1,3}\s/.test(line)) {
            bucket = "other";
            continue;
        }
        const bullet = line.replace(/^[-*•]\s+/, "").trim();
        if (bullet && bullet !== line) {
            sections[bucket].push(bullet.replace(/\*\*/g, ""));
        } else if (!/^#/.test(line) && sections[bucket].length < 8) {
            sections[bucket].push(line.replace(/\*\*/g, ""));
        }
    }
    return sections;
}

export async function checkForGitHubUpdate(): Promise<UpdateInfo | null> {
    try {
        const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
            headers: { Accept: "application/vnd.github+json" },
        });
        if (!res.ok) return null;
        const release = await res.json();
        const tagName: string = release?.tag_name ?? "";
        if (!tagName) return null;

        const cleanVersion = tagName.replace(/^v/i, "").split("-")[0];
        if (compareSemver(cleanVersion, APP_VERSION) <= 0) {
            return null;
        }

        const assets: Array<{ name: string; browser_download_url: string }> = release?.assets ?? [];
        let matched: { name: string; browser_download_url: string } | undefined;
        if (isAndroid) {
            matched = assets.find((a) => a.name.toLowerCase().endsWith(".apk"));
        } else if (isDesktopTauri) {
            matched =
                assets.find((a) => a.name.toLowerCase().endsWith(".exe")) ||
                assets.find((a) => a.name.toLowerCase().endsWith(".msi"));
        }

        const rawNotes: string = release?.body ?? "";
        return {
            version: cleanVersion,
            tagName,
            publishedAt: release?.published_at ?? "",
            htmlUrl: release?.html_url ?? `https://github.com/${GITHUB_REPO}/releases/latest`,
            assetUrl: matched?.browser_download_url ?? null,
            assetName: matched?.name ?? null,
            rawNotes,
            notes: parseReleaseNotes(rawNotes),
        };
    } catch (err) {
        console.error("Update check failed:", err);
        return null;
    }
}
