import { describe, expect, it, vi, afterEach } from "vitest";
import {
  assessCardListParse,
  assessHomeParse,
  assessLinkListParse,
  assessScheduleParse,
  logParseIssues,
} from "../src/lib/parseHealth.js";
import * as loggerModule from "../src/lib/logger.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseHealth", () => {
  it("reports healthy home data", () => {
    expect(
      assessHomeParse({
        ongoing_anime: [{ title: "A", slug: "a", url: "/a", image_url: null }],
        complete_anime: [{ title: "B", slug: "b", url: "/b", image_url: null }],
      }),
    ).toEqual({ ok: true, issues: [] });
  });

  it("reports empty list parsers", () => {
    expect(assessCardListParse("ongoing", [])).toEqual({ ok: false, issues: ["ongoing empty"] });
    expect(assessLinkListParse("genres", [])).toEqual({ ok: false, issues: ["genres empty"] });
    expect(assessScheduleParse([])).toEqual({ ok: false, issues: ["schedule empty"] });
  });

  it("logs only unhealthy parse results", () => {
    const warn = vi.spyOn(loggerModule.logger, "warn").mockImplementation(() => undefined);

    logParseIssues("home", { ok: true, issues: [] });
    expect(warn).not.toHaveBeenCalled();

    logParseIssues("home", { ok: false, issues: ["ongoing_anime empty"] });
    expect(warn).toHaveBeenCalledWith("parse produced empty or sparse result", {
      parser: "home",
      issues: ["ongoing_anime empty"],
    });
  });
});
