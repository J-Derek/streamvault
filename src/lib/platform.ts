import { useSettingsStore, type PreferredExternalPlayer } from "@/store/settings";

export const isTauri = !!(
    (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.TAURI_ENV_PLATFORM) ||
    (typeof window !== "undefined" &&
        ("__TAURI_INTERNALS__" in window || "__TAURI__" in window || "isTauri" in window))
);

export const isAndroid =
    typeof navigator !== "undefined" &&
    ((typeof import.meta !== "undefined" &&
        import.meta.env &&
        import.meta.env.TAURI_ENV_PLATFORM === "android") ||
        /android/i.test(navigator.userAgent));

export const isDesktopTauri = isTauri && !isAndroid;

export async function openExternalPlayer(
    id: number,
    filePath?: string | null,
    overridePlayer?: PreferredExternalPlayer,
    overrideCustomPath?: string
): Promise<void> {
    if (!isDesktopTauri) {
        throw new Error("External players are only available in the desktop app.");
    }

    const { preferredExternalPlayer, customPlayerPath } = useSettingsStore.getState();
    const targetPlayer = overridePlayer ?? preferredExternalPlayer;

    let playerPath: string | null = null;
    if (targetPlayer === "vlc") {
        playerPath = "vlc";
    } else if (targetPlayer === "mpv") {
        playerPath = "mpv";
    } else if (targetPlayer === "custom") {
        playerPath = overrideCustomPath || customPlayerPath || null;
    }

    const safeFilePath = filePath && filePath !== "p2p-engine" ? filePath : null;
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("open_in_external_player", {
        id,
        filePath: safeFilePath,
        playerPath,
    });
}
