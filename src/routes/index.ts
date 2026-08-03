import { Router, type Request, type Response } from "express";
import { SEARCH_QUERY_MAX_LENGTH } from "../config.js";
import { fetchHtml, FetchHtmlError } from "../lib/http.js";
import { logger } from "../lib/logger.js";
import {
  assessAnimeDetailParse,
  assessBatchDetailParse,
  assessCardListParse,
  assessCompleteDownloadsParse,
  assessEpisodeDetailParse,
  assessHomeParse,
  assessLinkListParse,
  assessScheduleParse,
  logParseIssues,
  type ParseHealthReport,
} from "../lib/parseHealth.js";
import { pagedPath } from "../lib/url.js";
import { parseAnimeDetail, parseBatchDetail, parseCompleteDownloads, parseEpisodeDetail } from "../scrapers/detail.js";
import { parseHome } from "../scrapers/home.js";
import { parseAnimeList, parseGenres, parseListPage, parsePagedListPage, parseSchedule } from "../scrapers/list.js";
import { parseSearch } from "../scrapers/search.js";

export const router = Router();

const endpoints = [
  "GET /health",
  "GET /health/deep",
  "GET /api/latest",
  "GET /api/search?q=keyword",
  "GET /api/anime/:slug",
  "GET /api/episode/:slug",
  "GET /api/batch/:slug",
  "GET /api/complete-downloads/:slug",
  "GET /api/anime-list",
  "GET /api/schedule",
  "GET /api/ongoing?page=1",
  "GET /api/genres",
  "GET /api/genres/:slug?page=1",
  "GET /api/completed?page=1",
];

router.get("/api", (_request, response) => {
  response.json({
    ok: true,
    data: {
      name: "otakudesu-api",
      description: "Read-only API wrapper for otakudesu.blog",
      endpoints,
    },
  });
});

router.get("/health", (_request, response) => {
  response.json({ ok: true, data: { status: "up" } });
});

router.get("/health/deep", asyncHandler(async (_request, response) => {
  const html = await fetchHtml("/");
  const data = parseHome(html);
  const report = assessHomeParse(data);

  logParseIssues("health.deep", report);

  const status = report.ok ? 200 : 503;

  response.status(status).json({
    ok: report.ok,
    data: {
      status: report.ok ? "up" : "degraded",
      upstream: "reachable",
      parse: report,
      sample: {
        ongoing_count: data.ongoing_anime.length,
        complete_count: data.complete_anime.length,
      },
    },
    ...(report.ok ? {} : { error: "Upstream HTML parse degraded" }),
  });
}));

router.get("/api/latest", asyncHandler(async (_request, response) => {
  const html = await fetchHtml("/");
  const data = parseHome(html);
  logParseIssues("home", assessHomeParse(data));
  response.json({ ok: true, data });
}));

router.get("/api/search", asyncHandler(async (request, response) => {
  const query = searchQueryFromRequest(request, response);

  if (query === null) {
    return;
  }

  const html = await fetchHtml(`/?s=${encodeURIComponent(query)}&post_type=anime`);
  // Empty results are valid for unknown keywords; do not warn.
  response.json({ ok: true, data: parseSearch(html), query });
}));

router.get("/api/anime/:slug", asyncHandler(async (request, response) => {
  const slug = slugFromRequest(request, response);

  if (!slug) {
    return;
  }

  const path = `/anime/${slug}/`;
  const html = await fetchHtml(path);
  const data = parseAnimeDetail(html, path);
  logParseIssues("anime.detail", assessAnimeDetailParse(data));
  response.json({ ok: true, data });
}));

router.get("/api/episode/:slug", asyncHandler(async (request, response) => {
  const slug = slugFromRequest(request, response);

  if (!slug) {
    return;
  }

  const path = `/episode/${slug}/`;
  const html = await fetchHtml(path);
  const data = parseEpisodeDetail(html, path);
  logParseIssues("episode.detail", assessEpisodeDetailParse(data));
  response.json({ ok: true, data });
}));

router.get("/api/batch/:slug", asyncHandler(async (request, response) => {
  const slug = slugFromRequest(request, response);

  if (!slug) {
    return;
  }

  const path = `/batch/${slug}/`;
  const html = await fetchHtml(path);
  const data = parseBatchDetail(html, path);
  logParseIssues("batch.detail", assessBatchDetailParse(data));
  response.json({ ok: true, data });
}));

router.get("/api/complete-downloads/:slug", asyncHandler(async (request, response) => {
  const slug = slugFromRequest(request, response);

  if (!slug) {
    return;
  }

  const path = `/lengkap/${slug}/`;
  const html = await fetchHtml(path);
  const data = parseCompleteDownloads(html, path);
  logParseIssues("complete.downloads", assessCompleteDownloadsParse(data));
  response.json({ ok: true, data });
}));

router.get("/api/ongoing", asyncHandler(async (request, response) => {
  const page = pageFromQuery(request, response);

  if (page === null) {
    return;
  }

  const html = await fetchHtml(pagedPath("/ongoing-anime/", page));
  const { cards, pagination } = parsePagedListPage(html, page);
  logParseIssues("ongoing", assessCardListParse("ongoing", cards));
  response.json({ ok: true, data: cards, pagination });
}));

router.get("/api/completed", asyncHandler(async (request, response) => {
  const page = pageFromQuery(request, response);

  if (page === null) {
    return;
  }

  const html = await fetchHtml(pagedPath("/complete-anime/", page));
  const { cards, pagination } = parsePagedListPage(html, page);
  logParseIssues("completed", assessCardListParse("completed", cards));
  response.json({ ok: true, data: cards, pagination });
}));

router.get("/api/anime-list", asyncHandler(async (_request, response) => {
  const html = await fetchHtml("/anime-list/");
  const data = parseAnimeList(html);
  logParseIssues("anime-list", assessLinkListParse("anime-list", data));
  response.json({ ok: true, data });
}));

router.get("/api/genres", asyncHandler(async (_request, response) => {
  const html = await fetchHtml("/genre-list/");
  const data = parseGenres(html);
  logParseIssues("genres", assessLinkListParse("genres", data));
  response.json({ ok: true, data });
}));

router.get("/api/genres/:slug", asyncHandler(async (request, response) => {
  const slug = slugFromRequest(request, response);

  if (!slug) {
    return;
  }

  const page = pageFromQuery(request, response);

  if (page === null) {
    return;
  }

  const path = pagedPath(`/genres/${slug}/`, page);
  const html = await fetchHtml(path);
  const { cards, pagination } = parsePagedListPage(html, page);
  logParseIssues(`genres.${slug}`, assessCardListParse(`genres.${slug}`, cards));
  response.json({ ok: true, data: cards, pagination });
}));

router.get("/api/schedule", asyncHandler(async (_request, response) => {
  const html = await fetchHtml("/jadwal-rilis/");
  const data = parseSchedule(html);
  logParseIssues("schedule", assessScheduleParse(data));
  response.json({ ok: true, data });
}));

router.use((_request, response) => {
  response.status(404).json({ ok: false, error: "Endpoint not found" });
});

function asyncHandler(handler: (request: Request, response: Response) => Promise<void>) {
  return (request: Request, response: Response) => {
    handler(request, response).catch((error: unknown) => {
      const mapped = mapError(error);

      logger.error("request failed", {
        method: request.method,
        path: request.originalUrl,
        status: mapped.status,
        error: error instanceof Error ? error.message : "Unknown error",
      });

      response.status(mapped.status).json({ ok: false, error: mapped.message });
    });
  };
}

function mapError(error: unknown): { status: number; message: string } {
  if (error instanceof FetchHtmlError) {
    if (error.status === 404) {
      return { status: 404, message: "Resource not found" };
    }

    if (error.status && error.status >= 400 && error.status < 500) {
      return { status: 502, message: "Upstream request rejected" };
    }

    return { status: 502, message: "Upstream unavailable" };
  }

  return { status: 500, message: "Unexpected server error" };
}

function pageFromQuery(request: Request, response: Response): number | null {
  const raw = request.query.page;

  if (raw === undefined) {
    return 1;
  }

  if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
    response.status(400).json({ ok: false, error: "Invalid page parameter" });
    return null;
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value < 1) {
    response.status(400).json({ ok: false, error: "Invalid page parameter" });
    return null;
  }

  return value;
}

function searchQueryFromRequest(request: Request, response: Response): string | null {
  const value = request.query.q;

  if (typeof value !== "string") {
    response.status(400).json({ ok: false, error: "Query parameter q is required" });
    return null;
  }

  const query = value.trim();

  if (!query) {
    response.status(400).json({ ok: false, error: "Query parameter q is required" });
    return null;
  }

  if (query.length > SEARCH_QUERY_MAX_LENGTH) {
    response.status(400).json({
      ok: false,
      error: `Query parameter q must be at most ${SEARCH_QUERY_MAX_LENGTH} characters`,
    });
    return null;
  }

  return query;
}

function slugFromRequest(request: Request, response: Response): string {
  const slug = request.params.slug;

  if (typeof slug !== "string" || !/^[a-z0-9_-]+$/i.test(slug)) {
    response.status(400).json({ ok: false, error: "Invalid slug" });
    return "";
  }

  return slug;
}
