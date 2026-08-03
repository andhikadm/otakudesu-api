import { describe, expect, it } from "vitest";
import {
  assessAnimeDetailParse,
  assessBatchDetailParse,
  assessCompleteDownloadsParse,
  assessEpisodeDetailParse,
} from "../src/lib/parseHealth.js";
import { parseAnimeDetail, parseBatchDetail, parseCompleteDownloads, parseEpisodeDetail } from "../src/scrapers/detail.js";
import { loadFixture } from "./fixtures/loadFixture.js";

describe("detail parsers", () => {
  it("parses anime detail", () => {
    const data = parseAnimeDetail(loadFixture("anime-detail.html"), "/anime/aho-girl-subtitle-indonesia/");

    expect(data).toMatchObject({
      title: "Aho Girl",
      slug: "aho-girl-subtitle-indonesia",
      score: "7.39",
      status: "Completed",
      total_episodes: "12",
      synopsis: "Sinopsis pertama. Sinopsis kedua.",
    });
    expect(data.genres).toHaveLength(2);
    expect(data.batch?.slug).toBe("ahgr-batch-sub-indo");
    expect(data.complete_download?.slug).toBe("ahgr-sub-indo");
    expect(data.episodes.map((episode) => episode.episode)).toEqual([2, 1]);
    expect(assessAnimeDetailParse(data).ok).toBe(true);
  });

  it("flags sparse anime detail as unhealthy", () => {
    const data = parseAnimeDetail("<html><body><h1></h1></body></html>", "/anime/missing/");

    expect(assessAnimeDetailParse(data)).toEqual({
      ok: false,
      issues: ["title empty", "no episodes, batch, or complete download"],
    });
  });

  it("parses episode detail", () => {
    const data = parseEpisodeDetail(loadFixture("episode-detail.html"), "/episode/ahgr-episode-12-sub-indo/");

    expect(data.title).toBe("Aho Girl Episode 12 (End) Subtitle Indonesia");
    expect(data.episode).toBe(12);
    expect(data.stream_url).toBe("https://desustream.info/embed/abc");
    expect(data.mirrors).toEqual([
      { quality: "360p", providers: [{ name: "solidfiles", data_content: "token360", is_default: false }] },
      { quality: "480p", providers: [{ name: "desudesu", data_content: "token480", is_default: true }] },
    ]);
    expect(data.downloads[0]).toMatchObject({ quality: "360p", size: "30.7 MB" });
    expect(data.downloads[0].links).toHaveLength(2);
    expect(data.previous_episode?.episode).toBe(11);
    expect(data.next_episode).toBeNull();
    expect(assessEpisodeDetailParse(data).ok).toBe(true);
  });

  it("parses batch detail", () => {
    const data = parseBatchDetail(loadFixture("batch-detail.html"), "/batch/ahgr-batch-sub-indo/");

    expect(data.title).toBe("Aho Girl [BATCH] Subtitle Indonesia");
    expect(data.anime?.slug).toBe("aho-girl-subtitle-indonesia");
    expect(data.downloads).toEqual([
      {
        quality: "720p MP4",
        size: "1.02 GB",
        links: [{ provider: "Mega", url: "https://link.desustream.com/?id=batch" }],
      },
    ]);
    expect(assessBatchDetailParse(data).ok).toBe(true);
  });

  it("parses complete downloads", () => {
    const data = parseCompleteDownloads(loadFixture("complete-downloads.html"), "/lengkap/ahgr-sub-indo/");

    expect(data.episodes).toHaveLength(1);
    expect(data.episodes[0]).toMatchObject({ episode: 1, title: "Aho Girl Episode 1 Subtitle Indonesia" });
    expect(data.batch).toEqual([
      {
        quality: "720p MP4",
        size: "1.02 GB",
        links: [{ provider: "Mega", url: "https://link.desustream.com/?id=batch" }],
      },
    ]);
    expect(assessCompleteDownloadsParse(data).ok).toBe(true);
  });
});
