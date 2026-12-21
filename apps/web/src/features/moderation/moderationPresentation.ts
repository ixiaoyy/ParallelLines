import { uiText } from "@/shared/i18n/locale";
import { topicDetailRoute } from "@/shared/router/topicRoutes";
import type { FlagResponse, ReviewableResponse } from "./model";

interface FrontierPreviewCard {
  source: string;
  imageAlt: string;
  imageUrl: string;
  title: string;
  url: string;
  summary: string;
}

function textField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** 队列与抽屉共用标题。无标题时沿用审核来源摘要。 */
export function reviewableTitle(reviewable: ReviewableResponse) {
  return textField(reviewable.data.title) || reviewable.source_summary || uiText("待审核内容");
}

function reviewableReason(reviewable: ReviewableResponse) {
  if (reviewable.source === "frontier_news") {
    return uiText("小小资讯自动采集并整理；审核通过后会直接发布到热点资讯版块。");
  }

  if (
    reviewable.source === "seed_content" ||
    reviewable.source === "persona_content" ||
    reviewable.data.seed_author === true ||
    reviewable.data.persona_seed === true
  ) {
    return uiText("新用户发帖，发布前需要审核通过。");
  }

  if (reviewable.source === "content_safety") {
    return uiText("命中内容安全规则，需要人工确认。");
  }

  if (String(reviewable.type).startsWith("queued_")) {
    return uiText("内容需要审核通过后才会公开。");
  }

  return reviewable.source_summary || uiText("需要人工审核。");
}

/** 返回当前审核项的只读预览，保留历史资讯卡的解析方式。 */
export function reviewablePreview(reviewable: ReviewableResponse) {
  if (reviewable.source === "frontier_news") {
    const previewCard = frontierPreviewCard(reviewable);
    if (previewCard) {
      return previewCard.summary;
    }

    const rawMarkdown = textField(reviewable.data.raw_md);
    const previewMarkdown = rawMarkdown
      .replace(/(^|\n):::\s*news-card\s*(?=\n|$)/g, "")
      .replace(/(^|\n):::\s*(?=\n|$)/g, "")
      .replace(/(^|\n)\s*一句话[：:].*(?=\n|$)/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return previewMarkdown || reviewableReason(reviewable);
  }

  return (
    textField(reviewable.data.raw_md) ||
    textField(reviewable.data.excerpt) ||
    reviewableReason(reviewable)
  );
}

/**
 * Parses the controlled frontier `news-card` Markdown block for the moderation drawer preview.
 */
export function frontierPreviewCard(reviewable: ReviewableResponse): FrontierPreviewCard | null {
  if (reviewable.source !== "frontier_news") return null;
  const rawMarkdown = textField(reviewable.data.raw_md);
  if (rawMarkdown.includes(":::news-card")) {
    return parseFrontierNewsCard(rawMarkdown) ?? parseLegacyFrontierNewsCard(rawMarkdown, reviewable);
  }
  return parseLegacyFrontierNewsCard(rawMarkdown, reviewable);
}

/**
 * Extracts source, optional image, title link, and summary from generated frontier Markdown.
 */
function parseFrontierNewsCard(rawMarkdown: string): FrontierPreviewCard | null {
  const block = rawMarkdown.match(/:::news-card\s*([\s\S]*?)\n:::/);
  const lines = (block?.[1] ?? rawMarkdown)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return null;

  const card: FrontierPreviewCard = {
    source: "",
    imageAlt: "",
    imageUrl: "",
    title: "",
    url: "",
    summary: "",
  };
  const summaryLines: string[] = [];
  for (const line of lines) {
    const image = line.match(/^!\[([^\]\n]*)]\((https?:\/\/[^)\s]+|\/[^\s)]+)\)$/);
    if (image && !card.imageUrl) {
      card.imageAlt = image[1];
      card.imageUrl = image[2];
      continue;
    }
    const link = line.match(/^\[([^\]\n]+)]\((https?:\/\/[^)\s]+|\/[^\s)]+)\)$/);
    if (link && !card.url) {
      card.title = link[1];
      card.url = link[2];
      continue;
    }
    if (!card.source) {
      card.source = line;
    } else {
      if (/^一句话[：:]/.test(line)) {
        continue;
      }
      const summaryLine = line.trim();
      if (!summaryLine || /^(原文|来源)[：:]/.test(summaryLine)) {
        continue;
      }
      summaryLines.push(summaryLine);
    }
  }
  card.summary = summaryLines.join("\n").trim();
  return card.title && card.url && card.summary ? card : null;
}

/**
 * Converts older frontier plain-text drafts into the same card preview shape.
 */
function parseLegacyFrontierNewsCard(
  rawMarkdown: string,
  reviewable: ReviewableResponse,
): FrontierPreviewCard | null {
  const lines = rawMarkdown
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const original = lines.find((line) => line.startsWith("原文：")) ?? "";
  const source = lines.find((line) => line.startsWith("来源：")) || textField(reviewable.data.source_name);
  const summary = (
    lines.find((line) => line.startsWith("原文摘要："))?.replace(/^原文摘要：/, "") ||
    textField(reviewable.data.excerpt)
  )
    .replace(/^一句话[：:]\s*/, "")
    .trim();
  const link = original.match(/^原文：\[([^\]\n]+)]\((https?:\/\/[^)\s]+|\/[^\s)]+)\)$/);
  const title = link?.[1] || textField(reviewable.data.original_title) || reviewableTitle(reviewable);
  const url = link?.[2] || textField(reviewable.data.source_url);
  return title && url && summary
    ? {
        source,
        imageAlt: "",
        imageUrl: "",
        title,
        url,
        summary,
      }
    : null;
}

/** 举报目标为楼层时保留主题和楼层锚点，由当前站点路由选择归属。 */
export function targetRoute(flag: FlagResponse) {
  const topicId = flag.target.topic_id ?? flag.target.target_id;
  const topicSlug = flag.target.topic_slug ?? flag.target.board_slug;
  return topicDetailRoute({
    id: topicId,
    slug: topicSlug,
    hash: flag.target.post_number ? `post-${flag.target.post_number}` : null,
  });
}

/** 显示举报人补充说明，空值明确标识为未填写。 */
export function flagDetail(flag: FlagResponse) {
  return flag.detail?.trim() || uiText("举报人未填写补充说明。");
}

/** 只取举报目标摘要，缺失时引导查看原帖。 */
export function flagTargetExcerpt(flag: FlagResponse) {
  return flag.target.excerpt?.trim() || uiText("暂无内容摘要，请打开上下文查看原帖。");
}
