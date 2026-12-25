import { describe, it, expect } from "vitest";
import {
  isStrongTitleMatch,
  normalizeTitleForMatch,
  selectBestArchiveVideoFile,
  type ArchiveFileEntry,
} from "@/lib/providers/internet-archive";

describe("selectBestArchiveVideoFile", () => {
  it("prefers full MP4 over WebM and _512kb.mp4 and picks largest size on tie", () => {
    const files: ArchiveFileEntry[] = [
      { name: "film_512kb.mp4", size: "90000000" },
      { name: "film.webm", size: "250000000" },
      { name: "film_small.mp4", size: "300000000" },
      { name: "film_full.mp4", size: "700000000" },
      { name: "film_thumb.mp4", size: "999999999" },
      { name: "film_sample.mp4", size: "999999999" },
      { name: "film_trailer.mp4", size: "999999999" },
    ];

    expect(selectBestArchiveVideoFile(files)?.name).toBe("film_full.mp4");
  });

  it("falls back to WebM when no full MP4 exists, then _512kb.mp4", () => {
    expect(
      selectBestArchiveVideoFile([
        { name: "classic_512kb.mp4", size: "80000000" },
        { name: "classic.webm", size: "150000000" },
      ])?.name
    ).toBe("classic.webm");

    expect(
      selectBestArchiveVideoFile([
        { name: "classic_512kb.mp4", size: "80000000" },
        { name: "classic.ogv", size: "200000000" },
      ])?.name
    ).toBe("classic_512kb.mp4");
  });

  it("returns null when no browser-playable video files exist", () => {
    expect(
      selectBestArchiveVideoFile([
        { name: "classic.avi", size: "500000000" },
        { name: "classic.mkv", size: "500000000" },
        { name: "classic_sample.mp4", size: "10000000" },
      ])
    ).toBeNull();
  });
});

describe("normalizeTitleForMatch & isStrongTitleMatch", () => {
  it("normalizes articles, punctuation, and parentheticals", () => {
    expect(normalizeTitleForMatch("The Cabinet of Dr. Caligari (1920)")).toBe(
      "cabinet of dr caligari"
    );
    expect(normalizeTitleForMatch("His Girl Friday & Co.")).toBe(
      "his girl friday and co"
    );
  });

  it("matches exact normalized titles and parenthetical/year suffixes", () => {
    expect(
      isStrongTitleMatch("Night of the Living Dead", "Night of the Living Dead (1968)", 1968, 1968)
    ).toBe(true);
    expect(
      isStrongTitleMatch("The General", "General", "1926", "1927")
    ).toBe(true);
    expect(
      isStrongTitleMatch("Metropolis", "Metropolis - Restored", "1927", "1927")
    ).toBe(true);
  });

  it("rejects mismatched years (> 1) and unrelated titles", () => {
    expect(
      isStrongTitleMatch("Nosferatu", "Nosferatu (1979)", 1922, 1979)
    ).toBe(false);
    expect(
      isStrongTitleMatch("Charade", "Charade Returns", 1963, 1963)
    ).toBe(false);
    expect(
      isStrongTitleMatch("His Girl Friday", "It Happened One Night", 1940, 1934)
    ).toBe(false);
  });
});
