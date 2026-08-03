import type { HomeData } from "../scrapers/home.js";
import type {
  AnimeCard,
  AnimeDetail,
  BatchDetail,
  CompleteDownloadsDetail,
  EpisodeDetail,
  LinkItem,
  ScheduleGroup,
} from "../types.js";
import { logger } from "./logger.js";

export interface ParseHealthReport {
  ok: boolean;
  issues: string[];
}

export function assessHomeParse(data: HomeData): ParseHealthReport {
  const issues: string[] = [];

  if (!data.ongoing_anime.length) {
    issues.push("ongoing_anime empty");
  }

  if (!data.complete_anime.length) {
    issues.push("complete_anime empty");
  }

  return toReport(issues);
}

export function assessCardListParse(label: string, data: AnimeCard[]): ParseHealthReport {
  return toReport(data.length ? [] : [`${label} empty`]);
}

export function assessLinkListParse(label: string, data: LinkItem[]): ParseHealthReport {
  return toReport(data.length ? [] : [`${label} empty`]);
}

export function assessScheduleParse(data: ScheduleGroup[]): ParseHealthReport {
  const issues: string[] = [];

  if (!data.length) {
    issues.push("schedule empty");
  } else if (data.every((group) => !group.anime.length)) {
    issues.push("schedule groups have no anime");
  }

  return toReport(issues);
}

export function assessAnimeDetailParse(data: AnimeDetail): ParseHealthReport {
  const issues: string[] = [];

  if (!data.title) {
    issues.push("title empty");
  }

  if (!data.episodes.length && !data.batch && !data.complete_download) {
    issues.push("no episodes, batch, or complete download");
  }

  return toReport(issues);
}

export function assessEpisodeDetailParse(data: EpisodeDetail): ParseHealthReport {
  const issues: string[] = [];

  if (!data.title) {
    issues.push("title empty");
  }

  if (!data.stream_url && !data.mirrors.length && !data.downloads.length) {
    issues.push("no stream, mirrors, or downloads");
  }

  return toReport(issues);
}

export function assessBatchDetailParse(data: BatchDetail): ParseHealthReport {
  const issues: string[] = [];

  if (!data.title) {
    issues.push("title empty");
  }

  if (!data.downloads.length) {
    issues.push("downloads empty");
  }

  return toReport(issues);
}

export function assessCompleteDownloadsParse(data: CompleteDownloadsDetail): ParseHealthReport {
  const issues: string[] = [];

  if (!data.title) {
    issues.push("title empty");
  }

  if (!data.episodes.length && !data.batch.length) {
    issues.push("no episode or batch downloads");
  }

  return toReport(issues);
}

export function logParseIssues(parser: string, report: ParseHealthReport): void {
  if (report.ok) {
    return;
  }

  logger.warn("parse produced empty or sparse result", {
    parser,
    issues: report.issues,
  });
}

function toReport(issues: string[]): ParseHealthReport {
  return {
    ok: issues.length === 0,
    issues,
  };
}
