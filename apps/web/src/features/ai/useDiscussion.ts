import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";

import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { currentUnifiedState, ensureUnifiedForProtectedRoute } from "@/features/auth/unified/session";
import { useTopicPosts } from "@/features/posts/queries";
import { apiGet, apiPost, apiSessionRevision, getAccessToken } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";

type Plan = ApiSchema<"DiscussionPlan">;
type Answer = ApiSchema<"DiscussionAnswer">;
type Point = ApiSchema<"DiscussionPoint">;
type Submission = ApiSchema<"DiscussionRequest">;
type Phase = "closed"|"loading"|"preview"|"sending"|"result"|"held"|"unavailable"|"busy";

/** 只在当前主题与账号下保留本次结果；正文和模型回答不写浏览器存储或查询缓存。 */
export function useDiscussion(topicId:string, owner:string) {
  const path="/topics/"+topicId+"/ai-discussion";
  const key="forum:discussion:v1:"+owner+":"+topicId;
  const posts=useTopicPosts(topicId,"chronological");
  const supported=!!navigator.locks;
  const phase=ref<Phase>("closed");
  const plan=shallowRef<Plan>();
  const part=ref(0), confirmed=ref(false);
  const answer=shallowRef<Answer>();
  const visible=computed(()=>posts.data.value?.some(p=>p.topicId===topicId && p.floor===1 && !p.deleted));
  const ready=computed(()=>!!plan.value?.model && !!plan.value.parts[part.value] && visible.value);
  let life:AbortController|undefined;
  let checkTimer:number|undefined;
  let checking=false;
  let expires=0;
  let session=0;
  let epoch:string|null=null;
  let legacy:string|null=null;

  function current(id:AbortController) {
    if (id!==life || id.signal.aborted || session!==apiSessionRevision.value || !getAccessToken()) return false;
    const state=currentUnifiedState();
    return UNIFIED_AUTH_ENABLED ? state.subject===owner && !!epoch && state.auth_epoch===epoch :
      legacy===getAccessToken();
  }

  /** 页面变化时先清空引用，再中止等待。已经送出的请求保留独立的待核标记。 */
  function clear(next:Phase="closed") {
    life?.abort();
    life=undefined;
    window.clearTimeout(checkTimer);
    checkedAt=0;
    checking=false;
    phase.value=next;
    plan.value=answer.value=undefined;
    confirmed.value=false;
    part.value=0;
  }

  function scope(id:AbortController, preview=false) {
    return apiGet<Plan>(path+(preview?"?preview=true":""),{
      signal:AbortSignal.any([id.signal,AbortSignal.timeout(12000)]),cache:"no-store",redirect:"error",
    });
  }

  /** 预览只查本帖可见范围与模型名称，不申请消费票据。 */
  async function open() {
    clear("loading");
    const id=life=new AbortController();
    session=apiSessionRevision.value;
    epoch=currentUnifiedState().auth_epoch;
    legacy=getAccessToken();
    try {
      if (!supported || !current(id)) return clear("unavailable");
      if (localStorage.getItem(key)) { phase.value="held"; return; }
      const preview=await scope(id,true);
      if (id!==life) return;
      if (!current(id) || preview.reader_id!==owner || preview.topic_id!==topicId) return clear("unavailable");
      plan.value=preview;
      phase.value="preview";
    } catch {
      if (id===life) clear("unavailable");
    }
  }

  function matches(point:Point) {
    return !!point.text?.trim() && !!point.quote?.trim() && Number.isSafeInteger(point.floor) &&
      posts.data.value?.some(post=>post.topicId===topicId && !post.deleted &&
        post.id===point.post_id && post.floor===point.floor);
  }

  // 页面不常驻轮询。展示期间每 20 秒核对一次，最多五分钟；失效即撤下。
  let checkedAt=0;
  function schedule(id:AbortController) {
    window.clearTimeout(checkTimer);
    checkTimer=window.setTimeout(()=>void validate(id),Math.min(20_000,Math.max(0,expires-Date.now())));
  }

  /** 引用跳转前独立核对权限和楼层版本；不使用模型给出的 URL。 */
  async function validate(id:AbortController, point?:Point) {
    if (id!==life || checking || phase.value!=="result") return;
    if (!current(id) || Date.now()>=expires) return clear("unavailable");
    checking=true;
    try {
      const fresh=await scope(id);
      if (id!==life) return;
      if (!current(id) || fresh.reader_id!==owner || fresh.topic_id!==topicId ||
          fresh.revision!==answer.value?.revision || Date.now()>=expires) return clear("unavailable");
      checkedAt=Date.now();
      schedule(id);
      if (point) {
        const target=document.getElementById("post-"+point.floor);
        if (!target || !matches(point)) return clear("unavailable");
        if (window.location.hash!=="#"+target.id) window.location.hash=target.id;
        target.scrollIntoView({block:"start"});
      }
    } catch {
      if (id===life) clear("unavailable");
    } finally {
      if (id===life) checking=false;
    }
  }

  /** 再确认身份，先落待核标记，随后只提交范围与请求号，不从浏览器上传帖子正文。 */
  async function send() {
    const id=life, target=plan.value, selected=part.value;
    if (!id || phase.value!=="preview" || !confirmed.value || !ready.value || !target?.model) return;
    const model=target.model;
    phase.value="sending";
    confirmed.value=false;
    let marked=false;
    try {
      await navigator.locks.request(key,{ifAvailable:true},async lock=>{
        if (life!==id) return;
        if (!lock) { phase.value="busy"; return; }
        if (localStorage.getItem(key)) { phase.value="held"; return; }
        // 圈子使用子站登录协议。旧登录在预览时已由服务端绑定本人，换号后不可继续。
        if (UNIFIED_AUTH_ENABLED && !await ensureUnifiedForProtectedRoute()) throw new Error("no_session");
        if (!current(id) || !ready.value) throw new Error("stale");
        const requestId=crypto.randomUUID().replaceAll("-","");
        localStorage.setItem(key,requestId);
        marked=true;
        const result=await apiPost<Answer,Submission>(path,{
          part:selected,revision:target.revision,model,request_id:requestId,confirmed:true,
        },{signal:AbortSignal.any([id.signal,AbortSignal.timeout(55000)]),cache:"no-store",redirect:"error"});
        if (!current(id) || result.topic_id!==topicId || result.revision!==target.revision ||
            result.part!==selected || !matches(result.summary) || !result.views.every(matches) ||
            localStorage.getItem(key)!==requestId) throw new Error("mismatch");
        localStorage.removeItem(key);
        answer.value=result;
        phase.value="result";
        checkedAt=Date.now();
        expires=checkedAt+300_000;
        schedule(id);
      });
    } catch {
      if (id===life) phase.value=marked?"held":"unavailable";
    }
  }

  /** 用户手动对账后只解除本机阻塞；不能抢占另一窗口仍在等待的请求。 */
  async function reconcile() {
    const id=life;
    if (!id || phase.value!=="held" || !confirmed.value) return;
    confirmed.value=false;
    try {
      await navigator.locks.request(key,{ifAvailable:true},lock=>{
        if (!current(id)) return;
        if (!lock) { phase.value="busy"; return; }
        localStorage.removeItem(key);
        clear();
      });
    } catch {
      if (id===life) clear("unavailable");
    }
  }

  function jump(point:Point) { if (life) void validate(life,point); }
  function focus() { if (life && answer.value && Date.now()-checkedAt>1000) void validate(life); }
  function storage(event:StorageEvent) {
    if (!event.key || event.key==="parallellines.access_token" || event.key==="access_token") clear();
    else if (event.key===key && phase.value!=="sending") clear();
  }
  function leave() { clear(); }
  function background() { if (document.hidden && phase.value==="result") clear(); }
  watch(part,()=>{confirmed.value=false;});
  watch([apiSessionRevision,posts.data,posts.isError],leave,{flush:"sync"});
  onMounted(()=>{
    window.addEventListener("storage",storage);
    window.addEventListener("pagehide",leave);
    window.addEventListener("focus",focus);
    document.addEventListener("visibilitychange",background);
  });
  onUnmounted(()=>{
    leave();
    window.removeEventListener("storage",storage);
    window.removeEventListener("pagehide",leave);
    window.removeEventListener("focus",focus);
    document.removeEventListener("visibilitychange",background);
  });
  return {phase,plan,visible,part,ready,confirmed,answer,open,send,reconcile,jump,leave};
}
