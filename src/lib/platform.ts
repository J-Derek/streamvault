export type Platform = 'web' | 'desktop' | 'android';

export const isTauri =
    typeof window !== 'undefined' &&
    Boolean(
        (typeof import.meta !== 'undefined' && import.meta.env?.TAURI_ENV_PLATFORM) ||
            '__TAURI_INTERNALS__' in window ||
            '__TAURI__' in window ||
            'isTauri' in window
    );

export const isAndroid =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

export const isDesktopTauri = isTauri && !isAndroid;

export const platform: Platform = !isTauri
    ? 'web'
    : isAndroid
      ? 'android'
      : 'desktop';

export async function safeInvoke<T>(
    cmd: string,
    args?: Record<string, unknown>
): Promise<T | null> {
    if (!isTauri) return null;
    try {
        const { invoke } = await import('@tauri-apps/api/core');
        return await invoke<T>(cmd, args);
    } catch (err) {
        console.error(`safeInvoke(${cmd}) failed:`, err);
        return null;
    }
}

interface AndroidPlayerBridge {
    openExternalVideo: (filePath: string, httpUrl: string, title: string) => boolean;
    enterFullscreen?: () => boolean;
    exitFullscreen?: () => boolean;
    requestAppPermissions?: () => boolean;
    updateDownloadNotification?: (
        id: number,
        title: string,
        progress: number,
        statusText: string,
        isComplete: boolean,
        isError: boolean
    ) => boolean;
    cancelDownloadNotification?: (id: number) => boolean;
    getBrightness?: () => number;
    setBrightness?: (value: number) => boolean;
    getMediaVolume?: () => number;
    setMediaVolume?: (value: number) => boolean;
    exitApp?: () => boolean;
    downloadAndInstallApk?: (apkUrl: string, version: string) => boolean;
}

function getAndroidBridge(): AndroidPlayerBridge | null {
    if (!isAndroid || typeof window === 'undefined') return null;
    return (window as unknown as { StreamVaultAndroid?: AndroidPlayerBridge }).StreamVaultAndroid ?? null;
}

export function getAndroidBrightness(): number | null {
    const bridge = getAndroidBridge();
    if (!bridge || typeof bridge.getBrightness !== 'function') return null;
    try {
        const val = bridge.getBrightness();
        return typeof val === 'number' && !Number.isNaN(val) ? val : null;
    } catch {
        return null;
    }
}

export function setAndroidBrightness(value: number): boolean {
    const bridge = getAndroidBridge();
    if (!bridge || typeof bridge.setBrightness !== 'function') return false;
    try {
        return bridge.setBrightness(Math.max(0.05, Math.min(1, value)));
    } catch {
        return false;
    }
}

export function getAndroidVolume(): number | null {
    const bridge = getAndroidBridge();
    if (!bridge || typeof bridge.getMediaVolume !== 'function') return null;
    try {
        const val = bridge.getMediaVolume();
        return typeof val === 'number' && !Number.isNaN(val) ? val : null;
    } catch {
        return null;
    }
}

export function setAndroidVolume(value: number): boolean {
    const bridge = getAndroidBridge();
    if (!bridge || typeof bridge.setMediaVolume !== 'function') return false;
    try {
        return bridge.setMediaVolume(Math.max(0, Math.min(1, value)));
    } catch {
        return false;
    }
}

export function exitAndroidApp(): boolean {
    const bridge = getAndroidBridge();
    if (!bridge || typeof bridge.exitApp !== 'function') return false;
    try {
        return bridge.exitApp();
    } catch {
        return false;
    }
}

export function downloadAndInstallAndroidApk(apkUrl: string, version: string): boolean {
    const bridge = getAndroidBridge();
    if (!bridge || typeof bridge.downloadAndInstallApk !== 'function') return false;
    try {
        return bridge.downloadAndInstallApk(apkUrl, version);
    } catch {
        return false;
    }
}

export function notifyAndroidDownloadProgress(opts: {
    id: number;
    title: string;
    progress: number;
    statusText: string;
    isComplete?: boolean;
    isError?: boolean;
}): boolean {
    if (!isAndroid || typeof window === 'undefined') return false;
    const bridge = (window as unknown as { StreamVaultAndroid?: AndroidPlayerBridge }).StreamVaultAndroid;
    if (!bridge || typeof bridge.updateDownloadNotification !== 'function') return false;
    try {
        return bridge.updateDownloadNotification(
            opts.id,
            opts.title,
            Math.round(opts.progress),
            opts.statusText,
            Boolean(opts.isComplete),
            Boolean(opts.isError)
        );
    } catch {
        return false;
    }
}

export function cancelAndroidDownloadNotification(id: number): boolean {
    if (!isAndroid || typeof window === 'undefined') return false;
    const bridge = (window as unknown as { StreamVaultAndroid?: AndroidPlayerBridge }).StreamVaultAndroid;
    if (!bridge || typeof bridge.cancelDownloadNotification !== 'function') return false;
    try {
        return bridge.cancelDownloadNotification(id);
    } catch {
        return false;
    }
}

export function requestAndroidPermissions(): boolean {
    if (!isAndroid || typeof window === 'undefined') return false;
    const bridge = (window as unknown as { StreamVaultAndroid?: AndroidPlayerBridge }).StreamVaultAndroid;
    if (!bridge || typeof bridge.requestAppPermissions !== 'function') return false;
    try {
        return bridge.requestAppPermissions();
    } catch {
        return false;
    }
}

export function setAndroidFullscreen(enter: boolean): boolean {
    if (!isAndroid || typeof window === 'undefined') return false;
    const bridge = (window as unknown as { StreamVaultAndroid?: AndroidPlayerBridge }).StreamVaultAndroid;
    if (!bridge) return false;
    try {
        if (enter && typeof bridge.enterFullscreen === 'function') {
            return bridge.enterFullscreen();
        }
        if (!enter && typeof bridge.exitFullscreen === 'function') {
            return bridge.exitFullscreen();
        }
        return false;
    } catch (err) {
        console.error('setAndroidFullscreen failed:', err);
        return false;
    }
}

export function openExternalVideoAndroid(opts: {
    filePath?: string | null;
    httpUrl?: string | null;
    title?: string;
}): boolean {
    if (!isAndroid || typeof window === 'undefined') return false;
    const bridge = (window as unknown as { StreamVaultAndroid?: AndroidPlayerBridge }).StreamVaultAndroid;
    if (!bridge || typeof bridge.openExternalVideo !== 'function') {
        console.warn('StreamVaultAndroid bridge unavailable');
        return false;
    }
    try {
        return bridge.openExternalVideo(
            opts.filePath ?? '',
            opts.httpUrl ?? '',
            opts.title ?? 'Video'
        );
    } catch (err) {
        console.error('openExternalVideoAndroid failed:', err);
        return false;
    }
}
