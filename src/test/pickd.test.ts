import { describe, it, expect } from "vitest";
import { exportWatchlistToPickdJson, parsePickdWatchlist } from "@/lib/pickd";
import type { WatchlistItem } from "@/store/watchlist";

describe("parsePickdWatchlist", () => {
  it("accepts top-level arrays and wrapped watchlist/items/movies/titles keys", () => {
    const sample = [{ tmdbId: 550, mediaType: "movie", title: "Fight Club" }];
    expect(parsePickdWatchlist(JSON.stringify(sample)).entries).toHaveLength(1);
    expect(parsePickdWatchlist(JSON.stringify({ watchlist: sample })).entries).toHaveLength(1);
    expect(parsePickdWatchlist(JSON.stringify({ items: sample })).entries).toHaveLength(1);
    expect(parsePickdWatchlist(JSON.stringify({ movies: sample })).entries).toHaveLength(1);
    expect(parsePickdWatchlist(JSON.stringify({ titles: sample })).entries).toHaveLength(1);
  });

  it("normalizes snake_case fields, media types, and watch statuses", () => {
    const raw = JSON.stringify({
      items: [
        {
          tmdb_id: "1396",
          media_type: "show",
          name: "Breaking Bad",
          release_date: "2008-01-20",
          poster_path: "/bb.jpg",
          vote_average: 8.9,
          watch_status: "watched",
          genres: ["Drama", "Crime"],
        },
        {
          id: 603,
          type: "movie",
          title: "The Matrix",
          release_year: 1999,
          status: "to_watch",
        },
        {
          tmdbId: 27205,
          title: "Inception",
          status: "unknown_status",
        },
      ],
    });

    const result = parsePickdWatchlist(raw);
    expect(result.skippedCount).toBe(0);
    expect(result.entries).toEqual([
      {
        tmdbId: 1396,
        mediaType: "tv",
        title: "Breaking Bad",
        year: "2008",
        posterPath: "/bb.jpg",
        rating: 8.9,
        genres: ["Drama", "Crime"],
        status: "done",
      },
      {
        tmdbId: 603,
        mediaType: "movie",
        title: "The Matrix",
        year: "1999",
        posterPath: null,
        rating: undefined,
        genres: undefined,
        status: "want",
      },
      {
        tmdbId: 27205,
        mediaType: "movie",
        title: "Inception",
        year: undefined,
        posterPath: null,
        rating: undefined,
        genres: undefined,
        status: "want",
      },
    ]);
  });

  it("deduplicates by mediaType:tmdbId and counts invalid/duplicate rows as skipped", () => {
    const raw = JSON.stringify([
      { tmdbId: 550, mediaType: "movie", title: "Fight Club" },
      { tmdbId: 550, mediaType: "movie", title: "Fight Club Duplicate" },
      { tmdbId: 550, mediaType: "tv", title: "Different Media Type Allowed" },
      { tmdbId: "not-a-number", title: "Invalid ID" },
      { tmdbId: -5, title: "Negative ID" },
      null,
    ]);

    const result = parsePickdWatchlist(raw);
    expect(result.entries).toHaveLength(2);
    expect(result.skippedCount).toBe(4);
  });

  it("throws clear errors on malformed JSON or unsupported root shape", () => {
    expect(() => parsePickdWatchlist("{not json")).toThrow(/Invalid JSON/i);
    expect(() => parsePickdWatchlist(JSON.stringify({ hello: "world" }))).toThrow(
      /Expected a JSON array/i
    );
  });
});

describe("exportWatchlistToPickdJson", () => {
  it("round-trips exported watchlist entries back through parsePickdWatchlist", () => {
    const items: WatchlistItem[] = [
      {
        id: 603,
        mediaType: "movie",
        title: "The Matrix",
        posterPath: "/matrix.jpg",
        rating: 8.7,
        year: "1999",
        genres: ["Sci-Fi", "Action"],
        status: "done",
        contentStatus: "completed",
        addedAt: "2026-12-01T12:00:00.000Z",
      },
      {
        id: 1396,
        mediaType: "tv",
        title: "Breaking Bad",
        posterPath: null,
        rating: 8.9,
        year: "2008",
        genres: ["Drama"],
        status: "watching",
        contentStatus: "completed",
        addedAt: "2026-12-02T12:00:00.000Z",
      },
    ];

    const exported = exportWatchlistToPickdJson(items);
    const parsed = parsePickdWatchlist(exported);
    expect(parsed.skippedCount).toBe(0);
    expect(parsed.entries).toEqual([
      {
        tmdbId: 603,
        mediaType: "movie",
        title: "The Matrix",
        year: "1999",
        posterPath: "/matrix.jpg",
        rating: 8.7,
        genres: ["Sci-Fi", "Action"],
        status: "done",
      },
      {
        tmdbId: 1396,
        mediaType: "tv",
        title: "Breaking Bad",
        year: "2008",
        posterPath: null,
        rating: 8.9,
        genres: ["Drama"],
        status: "watching",
      },
    ]);
  });
});
