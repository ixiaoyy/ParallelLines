import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";

import { apiPost } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import { topicDetailPath } from "@/shared/router/topicRoutes";
import { useForumAnswer } from "./useForumAnswer";

type Query = ApiSchema<"ForumQuestion">;
type Evidence = ApiSchema<"ForumEvidence">;
type Answer = ApiSchema<"ForumAnswer">;
type Selection = ApiSchema<"ForumSelection">;
type Submission = ApiSchema<"ForumAsk">;
export type Source = ApiSchema<"ForumSource">;

function topicCount(plan:Evidence) {
  return new Set(plan.sources.map(item=>item.topic_id)).size;
}

/** 模型引用必须能回到本次预览的原文和来源；不接受仅有单帖依据的跨帖结论。 */
function matches(plan:Evidence,result:Answer) {
  const used=new Set<string>();
  for (const claim of result.claims) {
    const topics=new Set<string>();
    if (!claim.text.trim() || !claim.citations.length) return false;
    for (const cite of claim.citations) {
      const item=plan.sources.find(row=>row.post_id===cite.post_id);
      if (!item || !cite.quote.trim() || !item.excerpt.includes(cite.quote)) return false;
      if (claim.kind==="accepted" && !item.accepted) return false;
      topics.add(item.topic_id);
      used.add(item.topic_id);
    }
    if (claim.kind==="disputed" && topics.size<2) return false;
  }
  return !result.claims.length || used.size>=2;
}

/** 复用搜索页筛选条件，提问只存在本次页面内，不改普通关键词和搜索历史。 */
export function useForumQuestion(owner:string, initial:Query) {
  const router=useRouter();
  const question=ref(initial.question);
  const query=computed<Query>(()=>({...initial,question:question.value.trim()}));
  const selection=(plan:Evidence):Selection=>({
    query:query.value,post_ids:plan.sources.map(item=>item.post_id),
  });

  function path(item:Source) {
    return topicDetailPath({id:item.topic_id,slug:item.slug,hash:"post-"+item.floor});
  }
  const flow=useForumAnswer<Evidence,Answer,Source>(owner,{
    key:"forum:answers:v1:"+owner,
    clearPrivateInput() { question.value=""; },
    preview:init=>apiPost<Evidence,Query>("/search/ai-sources",query.value,init),
    ready:plan=>topicCount(plan)>=2,
    containsText:plan=>plan.sources.length>0,
    async check(plan,init) {
      const version=await apiPost<string,Selection>("/search/ai-check",selection(plan),init);
      return version===plan.revision;
    },
    submit:(plan,confirmation,init)=>apiPost<Answer,Submission>("/search/ai-answer",{
      ...confirmation,selection:selection(plan),
    },init),
    accepts:matches,
    navigate(item) { void router.push(path(item)); },
  });

  watch(question,flow.leave,{flush:"sync"});
  const count=computed(()=>flow.plan.value ? topicCount(flow.plan.value) : 0);
  // 只用服务器预览中绑定的标题和楼号，模型不返回任何链接。
  const claims=computed(()=>{
    const sources=flow.plan.value?.sources ?? [];
    return flow.answer.value?.claims.map(claim=>({
      ...claim,citations:claim.citations.map(c=>({
        quote:c.quote,source:sources.find(item=>item.post_id===c.post_id)!,
      })),
    })) ?? [];
  });
  return {...flow,question,count,claims,path};
}
