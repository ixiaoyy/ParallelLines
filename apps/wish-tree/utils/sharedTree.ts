import { creatorVisitor, rememberCreatedTree } from './inviteIdentity';
export type Place=[number,number,number];
export interface Item {id:string;kind:'card'|'letter'|'star'|'photo';text?:string;place:Place;created_on:string;opens_on?:string;has_photo:boolean;sealed:boolean;can_remove:boolean;}
export interface Snapshot {title:string;accepting:boolean;can_manage:boolean;items:Item[];}
export interface Access {share:string;visitor:string}
export interface Draft {request_id:string;kind:'card'|'photo';place:Place;text?:string}
const base='/api/v1/wish-trees';
/** 请求限时、同源且不缓存；只有服务器响应成功才更新界面，不在 URL 中传凭据。 */
async function request<T>(path:string,options:RequestInit,access?:Access,blob=false):Promise<T>{
  const headers=new Headers(options.headers);
  if(access){headers.set('X-Wish-Share',access.share);headers.set('X-Wish-Visitor',access.visitor);}
  const timeout=AbortSignal.timeout(20000);
  const response=await fetch(base+path,{...options,headers,cache:'no-store',credentials:'same-origin',referrerPolicy:'no-referrer',
    signal:options.signal?AbortSignal.any([timeout,options.signal]):timeout});
  if(!response.ok){const body=await response.json().catch(()=>null);
    throw new Error(body?.error?.message??body?.detail?.message??('共享服务暂时不可用 ('+response.status+')'));}
  if(blob){
    // 照片接口只返回 WebP，不能把网关回退页当成有效纹理交给三维场景。
    if(response.headers.get('content-type')?.split(';')[0].trim()!=='image/webp')throw new Error('照片响应无效。');
    return await response.blob() as T;
  }
  if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('此入口尚未连接共享服务。');
  return (await response.json()).data as T;
}
export async function createGuest(title:string,visitor=creatorVisitor()){
  const tree=await request<{share_id:string;title:string}>('/guest',{method:'POST',headers:{'Content-Type':'application/json','X-Wish-Visitor':visitor},body:JSON.stringify({title})});
  rememberCreatedTree(tree.share_id,visitor,tree.title);
  return {share:tree.share_id,visitor};
}
export const snapshot=(a:Access,signal?:AbortSignal)=>request<Snapshot>('/shared',{signal},a);
export const getPhoto=(a:Access,id:string,signal:AbortSignal)=>request<Blob>('/shared/items/'+encodeURIComponent(id)+'/photo',{signal},a,true);
export const removeItem=(a:Access,id:string)=>request('/shared/items/'+encodeURIComponent(id),{method:'DELETE'},a);
export const setAccepting=(a:Access,accepting:boolean)=>request<Snapshot>('/shared',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({accepting})},a);
/** 重试要传入同一草稿的 request_id；私有照片只在明确操作后通过 multipart 发送。 */
export function addItem(a:Access,draft:Draft,photo?:Blob){
 const form=new FormData();form.set('item',JSON.stringify(draft));if(photo)form.set('photo',photo,'photo');
 return request<Item>('/shared/items',{method:'POST',body:form},a);
}
export const issue=(e:unknown)=>e instanceof Error?e.message:'请求失败，请稍后重试。';
