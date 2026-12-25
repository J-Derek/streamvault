import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type PreferredExternalPlayer = 'system' | 'vlc' | 'mpv' | 'custom';

interface SettingsState {
    preferredExternalPlayer: PreferredExternalPlayer;
    customPlayerPath: string;
    setPreferredExternalPlayer: (p: PreferredExternalPlayer) => void;
    setCustomPlayerPath: (path: string) => void;
}

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            preferredExternalPlayer: 'system',
            customPlayerPath: '',
            setPreferredExternalPlayer: (preferredExternalPlayer) => set({ preferredExternalPlayer }),
            setCustomPlayerPath: (customPlayerPath) => set({ customPlayerPath }),
        }),
        {
            name: 'streamvault-settings',
            storage: createJSONStorage(() => localStorage),
        }
    )
);
