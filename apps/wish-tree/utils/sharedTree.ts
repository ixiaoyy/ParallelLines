import { creatorVisitor, rememberCreatedTree } from './inviteIdentity';

export type Place=[number,number,number];
export interface Item {id:string;kind:'card'|'letter'|'star'|'photo';text?:string;place:Place;created_on:string;opens_on?:string;has_photo:boolean;sealed:boolean;can_remove:boolean;}
export interface Snapshot {title:string;accepting:boolean;can_manage:boolean;items:Item[];}
export interface AccountTree {title:string;share_id:string;}
export interface Access {share:string;visitor:string}
export interface Draft {request_id:string;kind:'card'|'photo';place:Place;text?:string}

const base='/api/v1/wish-trees';
const authBase='/api/v1/auth/unified';

export class AuthRequiredError extends Error {
  constructor(message='请先登录主站账号。'){super(message);this.name='AuthRequiredError';}
}

let cachedToken:string|null=null;
let tokenExpiresAt=0;
let checkedAnonymousAt=0;
let pendingToken:Promise<string|null>|null=null;

function readLegacyToken():string|null{
  try{
    const token=localStorage.getItem('parallellines.access_token')??localStorage.getItem('access_token');
    return token&&/^[A-Za-z0-9_.-]+$/.test(token)?token:null;
  }catch{return null;}
}

export function clearMainAuthCache(){
  cachedToken=null;tokenExpiresAt=0;checkedAnonymousAt=0;
}

/** 复用同源主站统一登录会话换取短期访问令牌；未登录返回 null。 */
async function resolveMainAccessToken(forceRefresh=false):Promise<string|null>{
  const now=Date.now();
  if(!forceRefresh){
    if(cachedToken&&now<tokenExpiresAt-10_000)return cachedToken;
    if(!cachedToken&&checkedAnonymousAt&&now-checkedAnonymousAt<30_000)return null;
  }
  if(pendingToken)return pendingToken;
  pendingToken=(async()=>{
    try{
      const stateRes=await fetch(authBase+'/state',{
        method:'GET',credentials:'same-origin',cache:'no-store',
        headers:{Accept:'application/json'},signal:AbortSignal.timeout(10_000),
      });
      if(stateRes.ok){
        const stateBody=await stateRes.json().catch(()=>null);
        if(stateBody?.data?.authenticated===true){
          const bootRes=await fetch(authBase+'/bootstrap',{
            method:'POST',credentials:'same-origin',cache:'no-store',
            headers:{Accept:'application/json','Content-Type':'application/json'},
            body:JSON.stringify({replace:false}),signal:AbortSignal.timeout(10_000),
          });
          if(bootRes.ok){
            const bootBody=await bootRes.json().catch(()=>null);
            const token=bootBody?.data?.access_token;
            const expiresIn=typeof bootBody?.data?.expires_in==='number'?bootBody.data.expires_in:60;
            if(typeof token==='string'&&token){
              cachedToken=token;tokenExpiresAt=Date.now()+expiresIn*1000;checkedAnonymousAt=0;
              return token;
            }
          }
          cachedToken=null;tokenExpiresAt=0;checkedAnonymousAt=Date.now();
          return null;
        }
        if(stateBody?.data?.authenticated===false){
          cachedToken=null;tokenExpiresAt=0;checkedAnonymousAt=Date.now();
          return null;
        }
      }
      // 仅在非统一登录环境（如独立本地开发代理）回退读取本机令牌。
      const fallback=readLegacyToken();
      if(fallback){cachedToken=fallback;tokenExpiresAt=Date.now()+30_000;checkedAnonymousAt=0;return fallback;}
      cachedToken=null;tokenExpiresAt=0;checkedAnonymousAt=Date.now();
      return null;
    }catch{
      const fallback=readLegacyToken();
      if(fallback){cachedToken=fallback;tokenExpiresAt=Date.now()+30_000;checkedAnonymousAt=0;return fallback;}
      return null;
    }finally{pendingToken=null;}
  })();
  return pendingToken;
}

type AuthMode='none'|'optional'|'required';

/** 请求限时、同源且不缓存；按需携带主站 Bearer 令牌，不在 URL 中传凭据。 */
async function request<T>(path:string,options:RequestInit,access?:Access,blob=false,auth:AuthMode='none'):Promise<T>{
  const send=async(token:string|null)=>{
    const headers=new Headers(options.headers);
    if(access){headers.set('X-Wish-Share',access.share);headers.set('X-Wish-Visitor',access.visitor);}
    if(token)headers.set('Authorization','Bearer '+token);
    const timeout=AbortSignal.timeout(20000);
    return fetch(base+path,{...options,headers,cache:'no-store',credentials:'same-origin',referrerPolicy:'no-referrer',
      signal:options.signal?AbortSignal.any([timeout,options.signal]):timeout});
  };
  let token=auth==='none'?null:await resolveMainAccessToken();
  if(auth==='required'&&!token)throw new AuthRequiredError();
  let response=await send(token);
  if(response.status===401&&auth!=='none'){
    clearMainAuthCache();
    const refreshed=await resolveMainAccessToken(true);
    if(refreshed){
      token=refreshed;
      response=await send(token);
    }else if(auth==='optional'&&token){
      // 匿名访客不因过期令牌被阻断浏览或挂件。
      response=await send(null);
    }else if(auth==='required'){
      throw new AuthRequiredError();
    }
  }
  if(response.status===401&&auth==='required')throw new AuthRequiredError();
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

export const fetchMyTree=(signal?:AbortSignal)=>request<AccountTree|null>('/mine',{method:'GET',signal},undefined,false,'required');
export const createMyTree=(title:string)=>request<AccountTree>('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title})},undefined,false,'required');
export async function createGuest(title:string,visitor=creatorVisitor()){
  const tree=await request<AccountTree>('/guest',{method:'POST',headers:{'Content-Type':'application/json','X-Wish-Visitor':visitor},body:JSON.stringify({title})},undefined,false,'none');
  rememberCreatedTree(tree.share_id,visitor,tree.title);
  return {share:tree.share_id,visitor};
}
export const snapshot=(a:Access,signal?:AbortSignal)=>request<Snapshot>('/shared',{signal},a,false,'optional');
export const getPhoto=(a:Access,id:string,signal:AbortSignal)=>request<Blob>('/shared/items/'+encodeURIComponent(id)+'/photo',{signal},a,true,'none');
export const removeItem=(a:Access,id:string)=>request('/shared/items/'+encodeURIComponent(id),{method:'DELETE'},a,false,'optional');
export const setAccepting=(a:Access,accepting:boolean)=>request<Snapshot>('/shared',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({accepting})},a,false,'optional');
/** 重试要传入同一草稿的 request_id；私有照片只在明确操作后通过 multipart 发送。 */
export function addItem(a:Access,draft:Draft,photo?:Blob){
 const form=new FormData();form.set('item',JSON.stringify(draft));if(photo)form.set('photo',photo,'photo');
 return request<Item>('/shared/items',{method:'POST',body:form},a,false,'optional');
}
export const issue=(e:unknown)=>e instanceof Error?e.message:'请求失败，请稍后重试。';
