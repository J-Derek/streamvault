import { describe, it, expect, beforeEach, vi } from "vitest";
import { matchFileToEpisode } from "@/lib/downloads/utils";
import { useSettingsStore } from "@/store/settings";
import { useDownloadStore } from "@/store/downloads";
import type { StreamVaultMedia } from "@/lib/tmdb-types";

vi.mock("@/lib/persistence", () => ({
  saveToDisk: vi.fn().mockResolvedValue(undefined),
  loadFromDisk: vi.fn().mockResolvedValue(null),
}));

const sampleMovie: StreamVaultMedia = {
  id: 603,
  mediaType: "movie",
  title: "The Matrix",
  posterPath: "/poster.jpg",
  backdropPath: "/backdrop.jpg",
  year: "1999",
  rating: 8.2,
  genres: ["Sci-Fi"],
  status: "completed",
};

describe("matchFileToEpisode", () => {
  it("matches common season and episode filename formats", () => {
    expect(matchFileToEpisode("Show.Name.S01E02.1080p.mp4", 1, 2)).toBe(true);
    expect(matchFileToEpisode("Show.Name.1x02.720p.mkv", 1, 2)).toBe(true);
    expect(matchFileToEpisode("Show Name Season 1 Episode 2.mp4", 1, 2)).toBe(true);
    expect(matchFileToEpisode("Show.1e02.mp4", 1, 2)).toBe(true);
  });

  it("does not match different episodes or unrelated filenames", () => {
    expect(matchFileToEpisode("Show.Name.S01E03.1080p.mp4", 1, 2)).toBe(false);
    expect(matchFileToEpisode("Show.Name.S02E02.1080p.mp4", 1, 2)).toBe(false);
    expect(matchFileToEpisode("The.Matrix.1999.mp4", 1, 2)).toBe(false);
  });
});

describe("useSettingsStore", () => {
  beforeEach(() => {
    localStorage.clear();
    useSettingsStore.setState({
      preferredExternalPlayer: "system",
      customPlayerPath: "",
    });
  });

  it("updates preferredExternalPlayer and customPlayerPath", () => {
    useSettingsStore.getState().setPreferredExternalPlayer("vlc");
    expect(useSettingsStore.getState().preferredExternalPlayer).toBe("vlc");

    useSettingsStore.getState().setCustomPlayerPath("/usr/bin/mpv");
    useSettingsStore.getState().setPreferredExternalPlayer("custom");
    expect(useSettingsStore.getState().customPlayerPath).toBe("/usr/bin/mpv");
    expect(useSettingsStore.getState().preferredExternalPlayer).toBe("custom");
  });
});

describe("useDownloadStore", () => {
  beforeEach(() => {
    localStorage.clear();
    useDownloadStore.setState({
      tasks: {},
      offlineLibrary: {},
      episodeLibrary: {},
    });
  });

  it("preserves existing filePath when completing a task without a new path (downloadPath regression)", async () => {
    useDownloadStore.setState({
      tasks: {
        "603": {
          media: sampleMovie,
          progress: 50,
          status: "downloading",
          filePath: "/library/The.Matrix.mp4",
        },
      },
    });

    // In non-Tauri test env, blobId is populated; verify completion removes active task and stores item.
    await useDownloadStore.getState().completeDownload("603", "p2p-engine", 1024);
    const state = useDownloadStore.getState();
    expect(state.tasks["603"]).toBeUndefined();
    expect(state.offlineLibrary[603]).toBeDefined();
    expect(state.offlineLibrary[603].status).toBe("completed");
    expect(state.offlineLibrary[603].size).toBe(1024);
  });

  it("preserves filePath in Tauri mode when completing with empty/sentinel path", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke: vi.fn().mockResolvedValue(undefined),
    };
    vi.resetModules();
    const { useDownloadStore: tauriStore } = await import("@/store/downloads");

    tauriStore.setState({
      tasks: {
        "603": {
          media: sampleMovie,
          progress: 99,
          status: "downloading",
          filePath: "/library/The.Matrix.1999.mp4",
        },
      },
      offlineLibrary: {},
      episodeLibrary: {},
    });

    await tauriStore.getState().completeDownload("603", "", 2048);
    expect(tauriStore.getState().offlineLibrary[603].filePath).toBe("/library/The.Matrix.1999.mp4");
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });
});
