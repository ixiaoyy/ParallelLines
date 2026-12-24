import { rememberCreatedTree } from './inviteIdentity';
import type { TreeSession } from './treeSession';

export type Place=[number,number,number];
export interface Item {id:string;kind:'card'|'letter'|'star'|'photo';text?:string;place:Place;created_on:string;opens_on?:string;has_photo:boolean;sealed:boolean;can_remove:boolean;}
export interface Snapshot {title:string;accepting:boolean;can_manage:boolean;items:Item[];}
export interface AccountTree {title:string;share_id:string;}
export interface Access {share:string;visitor:string}
export interface Draft {request_id:string;kind:'card'|'photo';place:Place;text?:string}

const base='/api/v1/wish-trees';

/** 写请求已经发出但没有确定回执，调用方只能回读，不能自动重新投稿。 */
export class WriteUnconfirmed extends Error {
  constructor(){super('保存结果未确认，请先核对树上的内容。未自动重发。');}
}

/** 快照和账号读取可以在同一身份下重试一次。写请求不重放，照片只用分享凭据。 */
async function request<T>(
  session:TreeSession|null,path:string,options:RequestInit,access?:Access,blob=false
):Promise<T>{
  const write=(options.method??'GET')!=='GET';
  const signals=[options.signal,session?.signal].filter((s):s is AbortSignal=>!!s);
  const signal=AbortSignal.any(signals);
  const send=(token:string|null)=>{
    signal.throwIfAborted();
    const headers=new Headers(options.headers);
    if(access){headers.set('X-Wish-Share',access.share);headers.set('X-Wish-Visitor',access.visitor);}
    if(token)headers.set('Authorization','Bearer '+token);
    return fetch(base+path,{...options,headers,cache:'no-store',credentials:'same-origin',
      redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])})
      .catch(error=>{
        if(write&&!signal.aborted)throw new WriteUnconfirmed();
        throw error;
      });
  };
  let token=session?await session.access(write):null;
  let response=await send(token);
  if(response.status===401&&session&&token){
    session.reject(token);
    if(write){
      // 已发出的写请求即使被拒也不借其他账号或访客身份再发一次。
      await session.check();
      throw new Error('本次提交被拒，请核对登录状态后重新操作。');
    }
    token=await session.access(true);
    response=await send(token);
    if(response.status===401&&token)session.reject(token);
  }
  signal.throwIfAborted();
  if(write&&response.status>=500)throw new WriteUnconfirmed();
  if(!response.ok){const body=await response.json().catch(()=>null);
    throw new Error(body?.error?.message??body?.detail?.message??('共享服务暂时不可用 ('+response.status+')'));}
  if(blob){
    // 照片接口只返回 WebP，不能把网关回退页当成有效纹理交给三维场景。
    if(response.headers.get('content-type')?.split(';')[0].trim()!=='image/webp')throw new Error('照片响应无效。');
    return await response.blob() as T;
  }
  if(!response.headers.get('content-type')?.includes('application/json')){
    if(write)throw new WriteUnconfirmed();
    throw new Error('此入口尚未连接共享服务。');
  }
  const body=await response.json().catch(error=>{
    if(write)throw new WriteUnconfirmed();
    throw error;
  });
  signal.throwIfAborted();
  return body.data as T;
}

/** 匿名邀请只查看本浏览器的树，不把认证失败当作游客模式。 */
export function fetchMyTree(session:TreeSession,signal?:AbortSignal){
  return session.guest?Promise.resolve(null):request<AccountTree|null>(session,'/mine',{method:'GET',signal});
}

/** 仅在发起编辑的账号下创建或找回唯一的树。 */
export async function createMyTree(session:TreeSession,title:string){
  if(session.guest)throw new Error('请先登录主站账号。');
  return request<AccountTree>(session,'',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title})});
}

/** 游客主动建树时固定创建凭据，网络中断后重试仍使用同一个意图。 */
export async function createGuest(session:TreeSession,title:string,visitor:string){
  if(!session.guest)throw new Error('当前不是访客身份。');
  const tree=await request<AccountTree>(session,'/guest',{method:'POST',headers:{'Content-Type':'application/json','X-Wish-Visitor':visitor},body:JSON.stringify({title})});
  rememberCreatedTree(tree.share_id,visitor,tree.title);
  return {share:tree.share_id,visitor};
}
export const snapshot=(session:TreeSession,a:Access,signal?:AbortSignal)=>request<Snapshot>(session,'/shared',{signal},a);
export const getPhoto=(a:Access,id:string,signal:AbortSignal)=>request<Blob>(null,'/shared/items/'+encodeURIComponent(id)+'/photo',{signal},a,true);
export const removeItem=(session:TreeSession,a:Access,id:string)=>request(session,'/shared/items/'+encodeURIComponent(id),{method:'DELETE'},a);
export const setAccepting=(session:TreeSession,a:Access,accepting:boolean)=>request<Snapshot>(session,'/shared',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({accepting})},a);
/** 重试要传入同一草稿的 request_id；私有照片只在明确操作后通过 multipart 发送。 */
export function addItem(session:TreeSession,a:Access,draft:Draft,photo?:Blob){
 const form=new FormData();form.set('item',JSON.stringify(draft));if(photo)form.set('photo',photo,'photo');
 return request<Item>(session,'/shared/items',{method:'POST',body:form},a);
}
export const issue=(e:unknown)=>e instanceof Error?e.message:'请求失败，请稍后重试。';
