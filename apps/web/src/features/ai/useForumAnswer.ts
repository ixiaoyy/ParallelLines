import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";

import { UNIFIED_AUTH_ENABLED } from "@/features/auth/unified/protocol";
import { currentUnifiedState, ensureUnifiedForProtectedRoute } from "@/features/auth/unified/session";
import { apiSessionRevision, getAccessToken } from "@/shared/api/client";

type Phase = "closed"|"loading"|"preview"|"sending"|"result"|"held"|"unavailable"|"busy";
type Scope = { reader_id:string; revision:string; model?:string|null };
type Confirmation = { revision:string; model:string; request_id:string; confirmed:boolean };

interface Exchange<Plan,Answer,Point> {
  key:string;
  clearPrivateInput?():void;
  preview(init:RequestInit):Promise<Plan>;
  ready(plan:Plan):boolean;
  containsText(plan:Plan):boolean;
  check(plan:Plan,init:RequestInit):Promise<boolean>;
  submit(plan:Plan,confirmation:Confirmation,init:RequestInit):Promise<Answer>;
  accepts(plan:Plan,result:Answer):boolean;
  navigate(point:Point):void;
}

/** 单帖归纳与跨帖问答共用本人确认、跨窗口防重与撤权清理。模型结果不进查询缓存。 */
export function useForumAnswer<Plan extends Scope, Answer extends {revision:string}, Point>(
  owner:string, exchange:Exchange<Plan,Answer,Point>,
) {
  const {key}=exchange;
  const supported=!!navigator.locks;
  const phase=ref<Phase>("closed");
  const plan=shallowRef<Plan>();
  const confirmed=ref(false);
  const answer=shallowRef<Answer>();
  const ready=computed(()=>supported && !!plan.value?.model && exchange.ready(plan.value));
  let life:AbortController|undefined;
  let checkTimer:number|undefined;
  let checking=false;
  let expires=0, checkedAt=0;
  let session=0;
  let epoch:string|null=null;
  let legacy:string|null=null;

  function current(id:AbortController) {
    if (id!==life || id.signal.aborted || session!==apiSessionRevision.value || !getAccessToken()) return false;
    const state=currentUnifiedState();
    return UNIFIED_AUTH_ENABLED ? state.subject===owner && !!epoch && state.auth_epoch===epoch :
      legacy===getAccessToken();
  }

  /** 清除来源、引用和在途等待，但绝不释放已经提交的待核请求。 */
  function clear(next:Phase="closed") {
    life?.abort();
    life=undefined;
    window.clearTimeout(checkTimer);
    checkedAt=0;
    checking=false;
    phase.value=next;
    plan.value=undefined;
    answer.value=undefined;
    confirmed.value=false;
  }

  function options(id:AbortController,timeout=12000):RequestInit {
    return {signal:AbortSignal.any([id.signal,AbortSignal.timeout(timeout)]),cache:"no-store",redirect:"error"};
  }

  /** 预览不调用模型；若跨帖预览已含原文，立即开始核对可见性。 */
  async function open() {
    clear("loading");
    const id=life=new AbortController();
    session=apiSessionRevision.value;
    epoch=currentUnifiedState().auth_epoch;
    legacy=getAccessToken();
    try {
      if (!current(id)) return clear("unavailable");
      if (localStorage.getItem(key)) { phase.value="held"; return; }
      const preview=await exchange.preview(options(id));
      if (id!==life) return;
      if (!current(id) || preview.reader_id!==owner) return clear("unavailable");
      plan.value=preview;
      phase.value="preview";
      if (exchange.containsText(preview)) monitor(id);
    } catch {
      if (id===life) clear("unavailable");
    }
  }

  function monitor(id:AbortController) {
    checkedAt=Date.now();
    expires=checkedAt+300_000;
    schedule(id);
  }

  // 展示文本时每 20 秒核对一次，最多五分钟；失效即撤下。
  function schedule(id:AbortController) {
    window.clearTimeout(checkTimer);
    checkTimer=window.setTimeout(()=>void validate(id),Math.min(20_000,Math.max(0,expires-Date.now())));
  }

  /** 引用跳转前独立核对权限和整个证据集，不使用模型给出的 URL。 */
  async function validate(id:AbortController, point?:Point) {
    const source=plan.value;
    const active=()=>id===life && plan.value===source && (phase.value==="result" || phase.value==="preview");
    if (!source || !active()) return;
    if (!current(id) || Date.now()>=expires) return clear("unavailable");
    if (checking && !point) return;
    checking=true;
    try {
      const valid=await exchange.check(source,options(id));
      if (!active()) return;
      if (!current(id) || !valid || Date.now()>=expires) return clear("unavailable");
      checkedAt=Date.now();
      schedule(id);
      if (point) exchange.navigate(point);
    } catch {
      if (active()) clear("unavailable");
    } finally {
      if (id===life) checking=false;
    }
  }

  /** 先复核当前主站身份，在本机落下防重号后只提交一次，不从页面上传楼层正文。 */
  async function send() {
    const id=life, target=plan.value;
    if (!id || phase.value!=="preview" || !confirmed.value || !ready.value || !target?.model) return;
    const model=target.model;
    phase.value="sending";
    window.clearTimeout(checkTimer);
    confirmed.value=false;
    let marked=false;
    try {
      await navigator.locks.request(key,{ifAvailable:true},async lock=>{
        if (life!==id) return;
        if (!lock) { phase.value="busy"; return; }
        if (localStorage.getItem(key)) { phase.value="held"; return; }
        if (UNIFIED_AUTH_ENABLED && !await ensureUnifiedForProtectedRoute()) throw new Error("no_session");
        if (!current(id) || !ready.value) throw new Error("stale");
        const requestId=crypto.randomUUID().replaceAll("-","");
        localStorage.setItem(key,requestId);
        marked=true;
        const result=await exchange.submit(target,{
          revision:target.revision,model,request_id:requestId,confirmed:true,
        },options(id,55000));
        if (!current(id) || result.revision!==target.revision || !exchange.accepts(target,result) ||
            localStorage.getItem(key)!==requestId) throw new Error("mismatch");
        localStorage.removeItem(key);
        if (document.hidden) return clear();
        answer.value=result;
        phase.value="result";
        monitor(id);
      });
    } catch {
      if (id===life) phase.value=marked?"held":"unavailable";
    }
  }

  /** 手动核账只解除本机阻塞；不能抢占另一窗口仍在等待的请求。 */
  async function reconcile() {
    const id=life;
    if (!id || phase.value!=="held" || !confirmed.value || !supported) return;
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
  function focus() { if (life && checkedAt && Date.now()-checkedAt>1000) void validate(life); }
  // 问句与引用均属于本次身份；清理时不能把旧问题重新填入下一位读者的输入框。
  function identityChanged() {
    clear();
    exchange.clearPrivateInput?.();
  }
  function storage(event:StorageEvent) {
    if (!event.key || event.key==="parallellines.access_token" || event.key==="access_token") identityChanged();
    else if (event.key===key && phase.value!=="sending") clear();
  }
  function leave() { clear(); }
  function background() { if (document.hidden && checkedAt && phase.value!=="sending") clear(); }
  watch(apiSessionRevision,identityChanged,{flush:"sync"});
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
  return {phase,plan,ready,confirmed,answer,supported,open,send,reconcile,jump,leave};
}
