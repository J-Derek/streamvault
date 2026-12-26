import { describe, it, expect, beforeEach, vi } from "vitest";
import { useSettingsStore } from "@/store/settings";
import { getTmdbReadToken, hasTmdbToken } from "@/lib/tmdb";
import {
  clearLocalSessionFiles,
  getLocalSessionFile,
  registerLocalFile,
} from "@/lib/downloads/local-session";

describe("TMDB token settings helper", () => {
  beforeEach(() => {
    localStorage.clear();
    useSettingsStore.setState({ tmdbReadToken: "" });
  });

  it("reads saved token from settings store and clears cleanly", () => {
    expect(getTmdbReadToken()).toBe("");
    expect(hasTmdbToken()).toBe(false);

    useSettingsStore.getState().setTmdbReadToken("  test-token-123  ");
    expect(getTmdbReadToken()).toBe("test-token-123");
    expect(hasTmdbToken()).toBe(true);

    useSettingsStore.getState().setTmdbReadToken("");
    expect(getTmdbReadToken()).toBe("");
    expect(hasTmdbToken()).toBe(false);
  });
});

describe("local-session video registry", () => {
  beforeEach(() => {
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn((file: File) => `blob:test/${file.name}`),
      revokeObjectURL: vi.fn(),
    });
    clearLocalSessionFiles();
  });

  it("registers a File, strips its extension for title, and retrieves it by key", () => {
    const file = new File(["video-bytes"], "My.Home.Movie.2026.mp4", { type: "video/mp4" });
    const entry = registerLocalFile(file);

    expect(entry.title).toBe("My.Home.Movie.2026");
    expect(entry.url).toBe("blob:test/My.Home.Movie.2026.mp4");
    expect(getLocalSessionFile(entry.key)).toEqual({
      url: entry.url,
      title: entry.title,
    });
  });

  it("revokes oldest entry when exceeding registry limit", () => {
    const keys: string[] = [];
    for (let i = 0; i < 11; i++) {
      const f = new File(["x"], `clip-${i}.mp4`, { type: "video/mp4" });
      keys.push(registerLocalFile(f).key);
    }

    expect(getLocalSessionFile(keys[0])).toBeUndefined();
    expect(getLocalSessionFile(keys[10])).toBeDefined();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test/clip-0.mp4");
  });
});
