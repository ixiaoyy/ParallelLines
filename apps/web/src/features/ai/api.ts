import { apiGet, apiPost } from "@/shared/api/client";

import type {
  ModerationAdvice,
  ModerationAdviceRequest,
  SimilarTopic,
  SimilarTopicsRequest,
  TopicAiSummary,
} from "./model";

export function fetchTopicAiSummary(topicId: string): Promise<TopicAiSummary> {
  return apiGet<TopicAiSummary>(`/topics/${topicId}/ai-summary`);
}

export function refreshTopicAiSummary(topicId: string): Promise<TopicAiSummary> {
  return apiPost<TopicAiSummary, Record<string, never>>(
    `/topics/${topicId}/ai-summary/refresh`,
    {},
  );
}

export function fetchSimilarTopics(payload: SimilarTopicsRequest, signal: AbortSignal): Promise<SimilarTopic[]> {
  return apiPost<SimilarTopic[], SimilarTopicsRequest>("/ai/similar-topics", payload, {
    signal, cache: "no-store", redirect: "error",
  });
}

/** 只复核已展示的主题编号，不再次发送未发布的标题和正文。 */
export function checkSimilarTopics(ids:string[], init:RequestInit):Promise<Record<string,string>> {
  return apiPost("/ai/similar-topics/check", ids, init);
}

export function fetchModerationAdvice(
  payload: ModerationAdviceRequest,
): Promise<ModerationAdvice> {
  return apiPost<ModerationAdvice, ModerationAdviceRequest>("/ai/moderation-advice", payload);
}
