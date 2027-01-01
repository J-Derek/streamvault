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
