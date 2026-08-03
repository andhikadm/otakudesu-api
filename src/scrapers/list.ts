import * as cheerio from "cheerio";
import type { AnimeCard, LinkItem, ScheduleGroup, Pagination } from "../types.js";
import { cleanText } from "../lib/text.js";
import { absoluteUrl, slugFromUrl } from "../lib/url.js";
import { parseAnimeCards } from "./cards.js";

export function parseListPage(html: string): AnimeCard[] {
  const $ = cheerio.load(html);
  return parseAnimeCards($);
}

export function parsePagedListPage(html: string, currentPage: number): { cards: AnimeCard[]; pagination: Pagination } {
  const $ = cheerio.load(html);
  return {
    cards: parseAnimeCards($),
    pagination: parsePagination($, currentPage),
  };
}

export function parsePagination($: cheerio.CheerioAPI, currentPage: number): Pagination {
  const paginationEl = $(".pagination, .wp-pagenavi, .pagenavi, .page-numbers").first();
  if (!paginationEl.length) {
    return { current_page: currentPage, has_next: false, total_pages: null };
  }

  // 1. Cek next page
  const hasNext = paginationEl.find(".next, a:contains('»'), a:contains('Next')").length > 0
    || paginationEl.find(`a[href*='/page/${currentPage + 1}/']`).length > 0;

  // 2. Cek total pages dari text "Page X of Y"
  let totalPages: number | null = null;
  const pagesText = cleanText(paginationEl.find(".pages").text()); // "Page 1 of 97"
  const match = pagesText.match(/of\s+(\d+)/i);
  if (match?.[1]) {
    totalPages = Number(match[1]);
  } else {
    // 3. Cek total pages dari angka terbesar di a[href] / page-numbers
    let maxPage = currentPage;
    paginationEl.find("a[href], .page-numbers, .page").each((_, el) => {
      const text = cleanText($(el).text());
      const num = Number(text);
      if (!isNaN(num) && num > maxPage) {
        maxPage = num;
      }
      // Cek dari href /page/97/
      const href = $(el).attr("href");
      if (href) {
        const hrefMatch = href.match(/\/page\/(\d+)\/?/);
        if (hrefMatch?.[1]) {
          const hrefNum = Number(hrefMatch[1]);
          if (hrefNum > maxPage) {
            maxPage = hrefNum;
          }
        }
      }
    });
    if (maxPage > currentPage || hasNext) {
      totalPages = maxPage;
    }
  }

  return {
    current_page: currentPage,
    has_next: hasNext,
    total_pages: totalPages,
  };
}

export function parseAnimeList(html: string): LinkItem[] {
  const $ = cheerio.load(html);
  const items: LinkItem[] = [];

  $(".bariskel a[href], .anime-list a[href], .abtext a[href], .penzbar a[href], .episodelist a[href]").each((_, element) => {
    const link = $(element);
    const title = cleanText(link.text());
    const href = link.attr("href");

    if (title && href) {
      items.push({ title, slug: slugFromUrl(href), url: absoluteUrl(href) });
    }
  });

  return dedupeLinks(items);
}

export function parseGenres(html: string): LinkItem[] {
  const $ = cheerio.load(html);
  const items: LinkItem[] = [];

  $("a[href*='/genres/'], a[href*='/genre/']").each((_, element) => {
    const link = $(element);
    const title = cleanText(link.text());
    const href = link.attr("href");

    if (title && href) {
      items.push({ title, slug: slugFromUrl(href), url: absoluteUrl(href) });
    }
  });

  return dedupeLinks(items);
}

export function parseSchedule(html: string): ScheduleGroup[] {
  const $ = cheerio.load(html);
  const groups: ScheduleGroup[] = [];

  $("h2, h3, h4").each((_, heading) => {
    const day = cleanText($(heading).text());

    if (!day || !/senin|selasa|rabu|kamis|jumat|sabtu|minggu|random/i.test(day)) {
      return;
    }

    const anime: LinkItem[] = [];
    $(heading)
      .nextUntil("h2, h3, h4")
      .find("a[href]")
      .each((__, element) => {
        const link = $(element);
        const title = cleanText(link.text());
        const href = link.attr("href");

        if (title && href) {
          anime.push({ title, slug: slugFromUrl(href), url: absoluteUrl(href) });
        }
      });

    if (anime.length) {
      groups.push({ day, anime: dedupeLinks(anime) });
    }
  });

  if (groups.length) {
    return groups;
  }

  const fallbackAnime = parseAnimeList(html);
  return fallbackAnime.length ? [{ day: "unknown", anime: fallbackAnime }] : [];
}

function dedupeLinks<T extends LinkItem>(items: T[]): T[] {
  const seen = new Set<string>();

  return items.filter((item) => {
    const key = item.url || item.slug;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}
