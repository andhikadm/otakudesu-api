import { describe, expect, it } from "vitest";
import { assessHomeParse } from "../src/lib/parseHealth.js";
import { parseHome } from "../src/scrapers/home.js";
import { parseAnimeList, parseGenres, parseSchedule, parsePagedListPage } from "../src/scrapers/list.js";
import { parseSearch } from "../src/scrapers/search.js";
import { loadFixture } from "./fixtures/loadFixture.js";

describe("parsers", () => {
  it("parses paged list page with pagination info", () => {
    const listHtml = `
      <div class="venz">
        <ul>
          <li><a href="/anime/foo/"><h2>Foo</h2></a></li>
        </ul>
      </div>
      <div class="pagination">
        <span class="page-numbers current">1</span>
        <a class="page-numbers" href="/page/2/">2</a>
        <a class="next page-numbers" href="/page/2/">»</a>
      </div>
    `;
    const result = parsePagedListPage(listHtml, 1);
    expect(result.cards).toHaveLength(1);
    expect(result.cards[0].title).toBe("Foo");
    expect(result.pagination).toEqual({
      current_page: 1,
      has_next: true,
      total_pages: 2,
    });
  });

  it("parses paged list page with wp-pagenavi text", () => {
    const listHtml = `
      <div class="venz">
        <ul>
          <li><a href="/anime/bar/"><h2>Bar</h2></a></li>
        </ul>
      </div>
      <div class="wp-pagenavi">
        <span class="pages">Page 2 of 10</span>
        <span class="current">2</span>
        <a class="page" href="/page/3/">3</a>
        <a class="next" href="/page/3/">»</a>
      </div>
    `;
    const result = parsePagedListPage(listHtml, 2);
    expect(result.cards).toHaveLength(1);
    expect(result.pagination).toEqual({
      current_page: 2,
      has_next: true,
      total_pages: 10,
    });
  });

  it("parses homepage ongoing and completed sections", () => {
    const data = parseHome(loadFixture("home.html"));

    expect(data.ongoing_anime).toHaveLength(1);
    expect(data.ongoing_anime[0]).toMatchObject({
      title: "Foo Bar",
      slug: "foo-bar",
      episode: "Episode 1",
      release_day: "Jumat",
      release_date: "03 Jul",
    });
    expect(data.complete_anime).toHaveLength(1);
    expect(data.complete_anime[0]).toMatchObject({
      title: "Baz Qux",
      slug: "baz-qux",
      total_episodes: "12 Episode",
      score: "7.11",
      completed_date: "02 Jul",
    });
    expect(assessHomeParse(data).ok).toBe(true);
  });

  it("flags empty homepage parse as unhealthy", () => {
    const data = parseHome(loadFixture("home-empty.html"));

    expect(data.ongoing_anime).toHaveLength(0);
    expect(data.complete_anime).toHaveLength(0);
    expect(assessHomeParse(data)).toEqual({
      ok: false,
      issues: ["ongoing_anime empty", "complete_anime empty"],
    });
  });

  it("parses and deduplicates anime list links", () => {
    expect(parseAnimeList(loadFixture("anime-list.html"))).toEqual([
      { title: "Foo Bar", slug: "foo-bar", url: "https://otakudesu.blog/anime/foo-bar/" },
      { title: "Baz Qux", slug: "baz-qux", url: "https://otakudesu.blog/anime/baz-qux/" },
    ]);
  });

  it("parses genre links", () => {
    expect(parseGenres(loadFixture("genres.html"))).toEqual([
      { title: "Action", slug: "action", url: "https://otakudesu.blog/genres/action/" },
      { title: "Comedy", slug: "comedy", url: "https://otakudesu.blog/genre/comedy/" },
    ]);
  });

  it("parses schedule groups", () => {
    expect(parseSchedule(loadFixture("schedule.html"))).toEqual([
      {
        day: "Senin",
        anime: [{ title: "Foo Bar", slug: "foo-bar", url: "https://otakudesu.blog/anime/foo-bar/" }],
      },
      {
        day: "Jumat",
        anime: [{ title: "Baz Qux", slug: "baz-qux", url: "https://otakudesu.blog/anime/baz-qux/" }],
      },
    ]);
  });

  it("parses anime-only search results", () => {
    expect(parseSearch(loadFixture("search.html"))).toEqual([
      {
        title: "Baz Qux",
        slug: "baz-qux",
        url: "https://otakudesu.blog/anime/baz-qux/",
        type: "anime",
        image_url: "https://otakudesu.blog/baz.jpg",
        genres: [
          { title: "Action", slug: "action", url: "https://otakudesu.blog/genres/action/" },
          { title: "Comedy", slug: "comedy", url: "https://otakudesu.blog/genres/comedy/" },
        ],
        status: "Completed",
        rating: "8.20",
      },
    ]);
  });
});
