export interface LocalSessionFile {
    url: string;
    title: string;
}

const MAX_LOCAL_FILES = 10;
const registry = new Map<string, LocalSessionFile>();
let counter = 0;

function stripExtension(filename: string): string {
    const stripped = filename.replace(/\.[^/.]+$/, "").trim();
    return stripped || filename || "Local Video";
}

/**
 * Registers a user-picked video File in memory via an object URL so it can be played
 * offline in the Player route without broad Android storage permissions.
 */
export function registerLocalFile(file: File): { key: string; url: string; title: string } {
    if (registry.size >= MAX_LOCAL_FILES) {
        const oldestKey = registry.keys().next().value;
        if (oldestKey !== undefined) {
            const oldest = registry.get(oldestKey);
            if (oldest && typeof URL.revokeObjectURL === "function") {
                URL.revokeObjectURL(oldest.url);
            }
            registry.delete(oldestKey);
        }
    }

    counter += 1;
    const key = `local-${Date.now()}-${counter}`;
    const url = URL.createObjectURL(file);
    const title = stripExtension(file.name);
    registry.set(key, { url, title });
    return { key, url, title };
}

export function getLocalSessionFile(key: string): LocalSessionFile | undefined {
    return registry.get(key);
}

export function clearLocalSessionFiles(): void {
    if (typeof URL.revokeObjectURL === "function") {
        for (const entry of registry.values()) {
            URL.revokeObjectURL(entry.url);
        }
    }
    registry.clear();
}
