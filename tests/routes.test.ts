import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import * as http from "../src/lib/http.js";

// Mock logger.warn to prevent expected logging during tests
import { logger } from "../src/lib/logger.js";
vi.spyOn(logger, "warn").mockImplementation(() => undefined);
vi.spyOn(logger, "error").mockImplementation(() => undefined);

async function request(path: string, init?: RequestInit) {
  const app = createApp();
  const server = app.listen(0);

  try {
    const address = server.address();

    if (!address || typeof address === "string") {
      throw new Error("Failed to bind test server");
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, init);
    const body = await response.json();

    return { status: response.status, body, headers: response.headers };
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  http.clearHtmlCache();
});

describe("routes", () => {
  it("returns health status", async () => {
    const result = await request("/health");

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, data: { status: "up" } });
  });

  it("returns deep health status when parsing is healthy", async () => {
    const mockHtml = `<html><body>
      <div class="block"><h2>On-going Anime</h2>
      <div class="venz"><ul><li><a href="/anime/x/"><h2>X</h2></a></li></ul></div></div>
      <div class="block"><h2>Complete Anime</h2>
      <div class="venz"><ul><li><a href="/anime/y/"><h2>Y</h2></a></li></ul></div></div>
    </body></html>`;
    vi.spyOn(http, "fetchHtml").mockResolvedValue(mockHtml);

    const result = await request("/health/deep");

    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(result.body.data.status).toBe("up");
    expect(result.body.data.upstream).toBe("reachable");
    expect(result.body.data.parse.ok).toBe(true);
    expect(result.body.data.sample.ongoing_count).toBeGreaterThanOrEqual(1);
    expect(result.body.data.sample.complete_count).toBeGreaterThanOrEqual(1);
  });

  it("returns 503 deep health status when parsing is degraded", async () => {
    vi.spyOn(http, "fetchHtml").mockResolvedValue("<html>empty</html>");

    const result = await request("/health/deep");

    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      ok: false,
      data: {
        status: "degraded",
        upstream: "reachable",
        parse: {
          ok: false,
          issues: ["ongoing_anime empty", "complete_anime empty"],
        },
        sample: { ongoing_count: 0, complete_count: 0 },
      },
      error: "Upstream HTML parse degraded",
    });
  });

  it("rejects invalid slug", async () => {
    const result = await request("/api/anime/bad slug!");

    expect(result.status).toBe(400);
    expect(result.body).toEqual({ ok: false, error: "Invalid slug" });
  });

  it("maps upstream 404 to resource not found", async () => {
    vi.spyOn(http, "fetchHtml").mockRejectedValue(new http.FetchHtmlError("missing", 404));

    const result = await request("/api/anime/missing-title");

    expect(result.status).toBe(404);
    expect(result.body).toEqual({ ok: false, error: "Resource not found" });
  });

  it("maps upstream failures to generic 502", async () => {
    vi.spyOn(http, "fetchHtml").mockRejectedValue(new http.FetchHtmlError("timeout"));

    const result = await request("/api/latest");

    expect(result.status).toBe(502);
    expect(result.body).toEqual({ ok: false, error: "Upstream unavailable" });
  });

  it("returns security headers", async () => {
    const result = await request("/health");

    expect(result.headers.get("x-content-type-options")).toBe("nosniff");
    expect(result.headers.get("access-control-allow-origin")).toBe("*");
    expect(result.headers.get("x-powered-by")).toBeNull();
  });

  it("rejects missing search query", async () => {
    const result = await request("/api/search");

    expect(result.status).toBe(400);
    expect(result.body).toEqual({ ok: false, error: "Query parameter q is required" });
  });

  it("rejects search query that exceeds max length", async () => {
    const query = "a".repeat(101);
    const result = await request(`/api/search?q=${query}`);

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      ok: false,
      error: "Query parameter q must be at most 100 characters",
    });
  });

  it("rejects invalid page parameter", async () => {
    const result = await request("/api/ongoing?page=abc");

    expect(result.status).toBe(400);
    expect(result.body).toEqual({ ok: false, error: "Invalid page parameter" });
  });

  it("rejects non-positive page parameter", async () => {
    const result = await request("/api/completed?page=0");

    expect(result.status).toBe(400);
    expect(result.body).toEqual({ ok: false, error: "Invalid page parameter" });
  });

  it("returns ongoing anime list with pagination info", async () => {
    const mockHtml = `
      <div class="venz"><ul><li><a href="/anime/ongoing-1/"><h2>Ongoing 1</h2></a></li></ul></div>
      <div class="pagination"><span class="page-numbers current">1</span><a class="next" href="/page/2/">»</a></div>
    `;
    vi.spyOn(http, "fetchHtml").mockResolvedValue(mockHtml);

    const result = await request("/api/ongoing?page=1");

    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(result.body.data).toHaveLength(1);
    expect(result.body.data[0].title).toBe("Ongoing 1");
    expect(result.body.pagination).toEqual({
      current_page: 1,
      has_next: true,
      total_pages: 2,
    });
  });

  it("returns completed anime list with pagination info", async () => {
    const mockHtml = `
      <div class="venz"><ul><li><a href="/anime/completed-1/"><h2>Completed 1</h2></a></li></ul></div>
      <div class="wp-pagenavi"><span class="pages">Page 2 of 5</span><span class="current">2</span><a class="next" href="/page/3/">»</a></div>
    `;
    vi.spyOn(http, "fetchHtml").mockResolvedValue(mockHtml);

    const result = await request("/api/completed?page=2");

    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(result.body.data).toHaveLength(1);
    expect(result.body.pagination).toEqual({
      current_page: 2,
      has_next: true,
      total_pages: 5,
    });
  });

  it("returns anime list by genre with pagination info", async () => {
    const mockHtml = `
      <div class="venz"><ul><li><a href="/anime/genre-1/"><h2>Genre Anime 1</h2></a></li></ul></div>
      <div class="pagination"><span class="page-numbers current">1</span></div>
    `;
    vi.spyOn(http, "fetchHtml").mockResolvedValue(mockHtml);

    const result = await request("/api/genres/action?page=1");

    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(result.body.data).toHaveLength(1);
    expect(result.body.data[0].title).toBe("Genre Anime 1");
    expect(result.body.pagination).toEqual({
      current_page: 1,
      has_next: false,
      total_pages: null,
    });
  });
});
