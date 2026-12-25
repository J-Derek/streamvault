import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { StreamVaultMedia } from '@/lib/tmdb-types';
import { saveToDisk, loadFromDisk } from '@/lib/persistence';
import { isTauri } from '@/lib/platform';

export type DownloadStatus = 'queued' | 'downloading' | 'paused' | 'error' | 'completed';

export interface DownloadTask {
    media: StreamVaultMedia;
    progress: number;
    status: DownloadStatus;
    error?: string;
    size?: number; // total size in bytes
    downloadedBytes?: number;
    speed?: string; // e.g. "2.4 MB/s"
    filePath?: string; // For Tauri (local path to video file)
    blobId?: string; // For Web (optional blob/URL)
    createdAt?: number;
    streamUrl?: string;
}

interface DownloadState {
    tasks: Record<string, DownloadTask>;
    offlineLibrary: Record<number, DownloadTask>; // Completed movies
    episodeLibrary: Record<string, DownloadTask>; // Completed episodes, key: "{showId}:s{season}e{episode}"

    // Actions
    addTask: (media: StreamVaultMedia, streamUrl?: string, customTaskKey?: string) => string;
    removeTask: (taskKey: string) => Promise<void>;
    updateProgress: (taskKey: string, progress: number, downloadedBytes?: number, totalSize?: number, speed?: string) => void;
    setStatus: (taskKey: string, status: DownloadStatus, error?: string) => void;
    completeDownload: (taskKey: string, pathOrBlob: string, size: number, directMedia?: StreamVaultMedia) => Promise<void>;
    completeEpisodeDownload: (episodeKey: string, taskKey: string, pathOrBlob: string, size: number) => Promise<void>;
    removeEpisodeDownload: (episodeKey: string) => Promise<void>;
    deleteOfflineItem: (id: number, deleteFromDisk?: boolean) => Promise<void>;
    clearTasks: () => Promise<void>;
    syncWithDisk: () => Promise<void>;
}

export const useDownloadStore = create<DownloadState>()(
    persist(
        (set, get) => ({
            tasks: {},
            offlineLibrary: {},
            episodeLibrary: {},

            addTask: (media, streamUrl, customTaskKey) => {
                const taskKey = customTaskKey || String(media.id);

                set((state) => {
                    if (state.tasks[taskKey] || state.offlineLibrary[media.id]) return state;
                    const newTasks = {
                        ...state.tasks,
                        [taskKey]: {
                            media,
                            progress: 0,
                            status: 'queued' as DownloadStatus,
                            createdAt: Date.now(),
                            streamUrl,
                        },
                    };
                    saveToDisk('downloads', {
                        tasks: newTasks,
                        offlineLibrary: state.offlineLibrary,
                        episodeLibrary: state.episodeLibrary,
                    });
                    return { tasks: newTasks };
                });
                return taskKey;
            },

            removeTask: async (taskKey) => {
                set((state) => {
                    const newTasks = { ...state.tasks };
                    delete newTasks[taskKey];
                    saveToDisk('downloads', {
                        tasks: newTasks,
                        offlineLibrary: state.offlineLibrary,
                        episodeLibrary: state.episodeLibrary,
                    });
                    return { tasks: newTasks };
                });
            },

            // Progress updates stay in memory to avoid disk write storms.
            updateProgress: (taskKey, progress, downloadedBytes, totalSize, speed) => {
                set((state) => {
                    const existing = state.tasks[taskKey];
                    if (!existing) return state;
                    return {
                        tasks: {
                            ...state.tasks,
                            [taskKey]: {
                                ...existing,
                                progress,
                                downloadedBytes,
                                speed,
                                size: totalSize ?? existing.size,
                            },
                        },
                    };
                });
            },

            setStatus: (taskKey, status, error) => {
                set((state) => {
                    if (!state.tasks[taskKey]) return state;
                    const newTasks = {
                        ...state.tasks,
                        [taskKey]: {
                            ...state.tasks[taskKey],
                            status,
                            error,
                        },
                    };
                    saveToDisk('downloads', {
                        tasks: newTasks,
                        offlineLibrary: state.offlineLibrary,
                        episodeLibrary: state.episodeLibrary,
                    });
                    return { tasks: newTasks };
                });
            },

            completeDownload: async (taskKey, pathOrBlob, size, directMedia?) => {
                const state = get();
                const task = state.tasks[taskKey];
                const media = directMedia || task?.media;
                if (!media) return;

                const finalPath = pathOrBlob && pathOrBlob !== 'p2p-engine' ? pathOrBlob : task?.filePath || '';
                const completedTask: DownloadTask = {
                    media,
                    status: 'completed',
                    progress: 100,
                    size,
                    filePath: isTauri ? finalPath : undefined,
                    blobId: !isTauri ? pathOrBlob : undefined,
                };

                const newTasks = { ...state.tasks };
                delete newTasks[taskKey];

                const newLibrary = {
                    ...state.offlineLibrary,
                    [media.id]: completedTask,
                };

                saveToDisk('downloads', {
                    tasks: newTasks,
                    offlineLibrary: newLibrary,
                    episodeLibrary: state.episodeLibrary,
                });

                set({ tasks: newTasks, offlineLibrary: newLibrary });

                if (isTauri) {
                    try {
                        const { invoke } = await import('@tauri-apps/api/core');
                        await invoke('db_save_download', {
                            record: {
                                id: media.id,
                                title: media.title || `Movie ${media.id}`,
                                year: media.year ? parseInt(String(media.year), 10) : null,
                                file_path: finalPath,
                                file_size: size || null,
                                info_hash: null,
                                status: 'complete',
                                downloaded_at: new Date().toISOString(),
                            },
                        });
                    } catch (e) {
                        console.error('Failed to save download record:', e);
                    }
                }
            },

            completeEpisodeDownload: async (episodeKey, taskKey, pathOrBlob, size) => {
                set((state) => {
                    const task = state.tasks[taskKey];
                    if (!task) return state;

                    const completedTask: DownloadTask = {
                        ...task,
                        status: 'completed',
                        progress: 100,
                        size,
                        filePath: isTauri ? pathOrBlob : undefined,
                        blobId: !isTauri ? pathOrBlob : undefined,
                    };

                    const newTasks = { ...state.tasks };
                    delete newTasks[taskKey];

                    const newLibrary = {
                        ...state.episodeLibrary,
                        [episodeKey]: completedTask,
                    };

                    saveToDisk('downloads', {
                        tasks: newTasks,
                        offlineLibrary: state.offlineLibrary,
                        episodeLibrary: newLibrary,
                    });
                    return { tasks: newTasks, episodeLibrary: newLibrary };
                });

                if (isTauri) {
                    try {
                        const { invoke } = await import('@tauri-apps/api/core');
                        const completedTask = get().episodeLibrary[episodeKey];
                        if (completedTask && completedTask.media) {
                            const [showIdStr] = episodeKey.split(':s');
                            const showId = parseInt(showIdStr, 10);

                            await invoke('db_save_download', {
                                record: {
                                    id: showId,
                                    title: completedTask.media.title || `TV Show ${showId}`,
                                    year: completedTask.media.year
                                        ? parseInt(String(completedTask.media.year), 10)
                                        : null,
                                    file_path: completedTask.filePath || '',
                                    file_size: completedTask.size || null,
                                    info_hash: null,
                                    status: 'complete',
                                    downloaded_at: new Date().toISOString(),
                                },
                            });
                        }
                    } catch (e) {
                        console.error('Failed to save episode download record:', e);
                    }
                }
            },

            removeEpisodeDownload: async (episodeKey) => {
                const task = get().episodeLibrary[episodeKey];
                if (!task) return;

                if (isTauri) {
                    try {
                        const { invoke } = await import('@tauri-apps/api/core');
                        if (task.filePath) {
                            await invoke('delete_file_by_path', { path: task.filePath });
                        } else if (task.media) {
                            await invoke('delete_media_file', { id: task.media.id });
                        }
                    } catch (e) {
                        console.error('Failed to delete episode media file:', e);
                    }
                }

                set((state) => {
                    const newLibrary = { ...state.episodeLibrary };
                    delete newLibrary[episodeKey];
                    saveToDisk('downloads', {
                        tasks: state.tasks,
                        offlineLibrary: state.offlineLibrary,
                        episodeLibrary: newLibrary,
                    });
                    return { episodeLibrary: newLibrary };
                });
            },

            deleteOfflineItem: async (id, deleteFromDisk = true) => {
                const task = get().offlineLibrary[id];
                if (!task) return;

                if (isTauri && deleteFromDisk) {
                    try {
                        const { invoke } = await import('@tauri-apps/api/core');
                        await invoke('delete_media_file', { id });
                    } catch (e) {
                        console.error('Failed to delete media file:', e);
                    }
                }

                set((state) => {
                    const newLibrary = { ...state.offlineLibrary };
                    delete newLibrary[id];
                    saveToDisk('downloads', {
                        tasks: state.tasks,
                        offlineLibrary: newLibrary,
                        episodeLibrary: state.episodeLibrary,
                    });
                    return { offlineLibrary: newLibrary };
                });
            },

            clearTasks: async () => {
                set((state) => {
                    saveToDisk('downloads', {
                        tasks: {},
                        offlineLibrary: state.offlineLibrary,
                        episodeLibrary: state.episodeLibrary,
                    });
                    return { tasks: {} };
                });
            },

            syncWithDisk: async () => {
                const diskData = await loadFromDisk('downloads');
                if (diskData) {
                    set((current) => ({
                        offlineLibrary: { ...current.offlineLibrary, ...(diskData.offlineLibrary || {}) },
                        episodeLibrary: { ...current.episodeLibrary, ...(diskData.episodeLibrary || {}) },
                    }));
                }
            },
        }),
        {
            name: 'streamvault-downloads',
            storage: createJSONStorage(() => localStorage),
            partialize: (state) => ({
                offlineLibrary: state.offlineLibrary,
                episodeLibrary: state.episodeLibrary,
            }),
        }
    )
);
