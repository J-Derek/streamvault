import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type PreferredExternalPlayer = 'system' | 'vlc' | 'mpv' | 'custom';

export const WATCH_REGIONS = [
    { code: 'KE', label: 'Kenya (KE)' },
    { code: 'US', label: 'United States (US)' },
    { code: 'GB', label: 'United Kingdom (GB)' },
    { code: 'ZA', label: 'South Africa (ZA)' },
    { code: 'NG', label: 'Nigeria (NG)' },
    { code: 'CA', label: 'Canada (CA)' },
    { code: 'AU', label: 'Australia (AU)' },
    { code: 'IN', label: 'India (IN)' },
    { code: 'DE', label: 'Germany (DE)' },
    { code: 'FR', label: 'France (FR)' },
] as const;

export type WatchRegionCode = (typeof WATCH_REGIONS)[number]['code'];

interface SettingsState {
    preferredExternalPlayer: PreferredExternalPlayer;
    customPlayerPath: string;
    watchRegion: WatchRegionCode;
    tmdbReadToken: string;
    setPreferredExternalPlayer: (p: PreferredExternalPlayer) => void;
    setCustomPlayerPath: (path: string) => void;
    setWatchRegion: (region: WatchRegionCode) => void;
    setTmdbReadToken: (token: string) => void;
}

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            preferredExternalPlayer: 'system',
            customPlayerPath: '',
            watchRegion: 'KE',
            tmdbReadToken: '',
            setPreferredExternalPlayer: (preferredExternalPlayer) => set({ preferredExternalPlayer }),
            setCustomPlayerPath: (customPlayerPath) => set({ customPlayerPath }),
            setWatchRegion: (watchRegion) => set({ watchRegion }),
            setTmdbReadToken: (tmdbReadToken) => set({ tmdbReadToken }),
        }),
        {
            name: 'streamvault-settings',
            storage: createJSONStorage(() => localStorage),
        }
    )
);
