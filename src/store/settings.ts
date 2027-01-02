import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { isAndroid } from '@/lib/platform';

export type DefaultQuality = '720p' | '1080p' | '4K';
export type PreferredSource = 'torrent' | 'direct' | 'ask';
export type PreferredExternalPlayer = 'system' | 'vlc' | 'mpv' | 'custom';
export type MaxDownloadSizeGb = 0 | 2 | 4 | 8;

interface SettingsState {
    defaultQuality: DefaultQuality;
    maxDownloadSizeGb: MaxDownloadSizeGb;
    preferredSource: PreferredSource;
    defaultServer: string;
    autoPlayNextEpisode: boolean;
    androidAlwaysExternalPlayer: boolean;
    preferredExternalPlayer: PreferredExternalPlayer;
    customPlayerPath: string;
    setDefaultQuality: (q: DefaultQuality) => void;
    setMaxDownloadSizeGb: (gb: MaxDownloadSizeGb) => void;
    setPreferredSource: (s: PreferredSource) => void;
    setDefaultServer: (serverId: string) => void;
    setAutoPlayNextEpisode: (enabled: boolean) => void;
    setAndroidAlwaysExternalPlayer: (enabled: boolean) => void;
    setPreferredExternalPlayer: (p: PreferredExternalPlayer) => void;
    setCustomPlayerPath: (path: string) => void;
    resetDefaults: () => void;
}

const getDefaults = () => ({
    defaultQuality: '1080p' as DefaultQuality,
    maxDownloadSizeGb: (isAndroid ? 2 : 0) as MaxDownloadSizeGb,
    preferredSource: 'ask' as PreferredSource,
    defaultServer: 'vidlink',
    autoPlayNextEpisode: true,
    androidAlwaysExternalPlayer: false,
    preferredExternalPlayer: 'system' as PreferredExternalPlayer,
    customPlayerPath: '',
});

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            ...getDefaults(),
            setDefaultQuality: (defaultQuality) => set({ defaultQuality }),
            setMaxDownloadSizeGb: (maxDownloadSizeGb) => set({ maxDownloadSizeGb }),
            setPreferredSource: (preferredSource) => set({ preferredSource }),
            setDefaultServer: (defaultServer) => set({ defaultServer }),
            setAutoPlayNextEpisode: (autoPlayNextEpisode) => set({ autoPlayNextEpisode }),
            setAndroidAlwaysExternalPlayer: (androidAlwaysExternalPlayer) => set({ androidAlwaysExternalPlayer }),
            setPreferredExternalPlayer: (preferredExternalPlayer) => set({ preferredExternalPlayer }),
            setCustomPlayerPath: (customPlayerPath) => set({ customPlayerPath }),
            resetDefaults: () => set(getDefaults()),
        }),
        {
            name: 'streamvault-settings',
            storage: createJSONStorage(() => localStorage),
        }
    )
);
