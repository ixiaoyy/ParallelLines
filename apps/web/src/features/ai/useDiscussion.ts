import { computed, ref, watch } from "vue";

import { useTopicPosts } from "@/features/posts/queries";
import { apiGet, apiPost } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import { useForumAnswer } from "./useForumAnswer";

type Plan = ApiSchema<"DiscussionPlan">;
type Answer = ApiSchema<"DiscussionAnswer">;
type Point = ApiSchema<"DiscussionPoint">;
type Submission = ApiSchema<"DiscussionRequest">;

/** 单帖按当前可读楼层及用户所选片段核对，原文跳转只指向本页已展示的楼层。 */
export function useDiscussion(topicId:string, owner:string) {
  const path="/topics/"+topicId+"/ai-discussion";
  const posts=useTopicPosts(topicId,"chronological");
  const part=ref(0);
  const visible=computed(()=>posts.data.value?.some(p=>p.topicId===topicId && p.floor===1 && !p.deleted));

  function matches(point:Point) {
    return !!point.text?.trim() && !!point.quote?.trim() && Number.isSafeInteger(point.floor) &&
      posts.data.value?.some(post=>post.topicId===topicId && !post.deleted &&
        post.id===point.post_id && post.floor===point.floor);
  }

  const flow=useForumAnswer<Plan,Answer,Point>(owner,{
    key:"forum:discussion:v1:"+owner+":"+topicId,
    async preview(init) {
      if (!navigator.locks) throw new Error("unsupported");
      part.value=0;
      const data=await apiGet<Plan>(path+"?preview=true",init);
      if (data.topic_id!==topicId) throw new Error("stale");
      return data;
    },
    ready:plan=>!!plan.parts[part.value] && !!visible.value,
    containsText:()=>false,
    async check(plan,init) {
      const fresh=await apiGet<Plan>(path,init);
      return fresh.reader_id===owner && fresh.topic_id===topicId && fresh.revision===plan.revision;
    },
    submit:(_,confirmation,init)=>apiPost<Answer,Submission>(path,{...confirmation,part:part.value},init),
    accepts:(_,result)=>result.topic_id===topicId && result.part===part.value &&
      !!matches(result.summary) && result.views.every(matches),
    navigate(point) {
      const target=document.getElementById("post-"+point.floor);
      if (!target || !matches(point)) throw new Error("missing_post");
      if (window.location.hash!=="#"+target.id) window.location.hash=target.id;
      target.scrollIntoView({block:"start"});
    },
  });
  watch(part,()=>{flow.confirmed.value=false;});
  watch([posts.data,posts.isError],flow.leave,{flush:"sync"});
  return {...flow,part,visible};
}
