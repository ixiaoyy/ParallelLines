import {useCallback,useEffect,useRef,useState} from 'react';
import {useStore} from '../store';
import {addItem,AuthRequiredError,clearMainAuthCache,createMyTree,fetchMyTree,issue,snapshot,type Draft} from '../utils/sharedTree';
import {invitationUrl,treeVisitor} from '../utils/inviteIdentity';
import {sharedPlace} from '../utils/wishBranches';
import InviteLink from './InviteLink';

type AuthState='loading'|'unauthenticated'|'ready'|'error';

/** 每个主站账号对应唯一一棵共建树；私有内容默认都不选，创建和上传均可重试。 */
export default function InviteDialog({close}:{close:()=>void}){
 const {language,wishCards,uploadedPhotoUrls,uploadedPhotoNames}=useStore();
 const zh=language==='zh',dialog=useRef<HTMLDialogElement>(null);
 const [authState,setAuthState]=useState<AuthState>('loading');
 const [id,setId]=useState<string|null>(null);
 const [title,setTitle]=useState(zh?'我们的圣诞树':'Our Christmas tree');
 const [picked,setPicked]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const inflight=useRef(false);
 const loadMine=useCallback(async(forceRefresh=false,signal?:AbortSignal)=>{
   setAuthState('loading');setError('');
   if(forceRefresh)clearMainAuthCache();
   try{
     const mine=await fetchMyTree(signal);
     if(signal?.aborted)return;
     setId(mine?.share_id??null);
     if(mine?.title)setTitle(mine.title);
     setAuthState('ready');
   }catch(e){
     if(signal?.aborted)return;
     if(e instanceof AuthRequiredError){setId(null);setAuthState('unauthenticated');return;}
     setError(issue(e));setAuthState('error');
   }
 },[]);
 useEffect(()=>{
   dialog.current?.showModal();
   const controller=new AbortController();
   void loadMine(false,controller.signal);
   return ()=>controller.abort();
 },[loadMine]);
 const options=[...wishCards.map(w=>({key:'wish:'+w.id,text:w.text,photo:'',branch:w.branch})),
 ...uploadedPhotoUrls.map((url,i)=>({key:url,text:uploadedPhotoNames[url]||`Photo ${i+1}`,photo:url,branch:undefined}))];
 const loginUrl='/auth?redirect='+encodeURIComponent(location.pathname+location.search+location.hash);
 function toggle(key:string){setPicked(old=>old.includes(key)?old.filter(k=>k!==key):[...old,key]);}
 async function publish(){
   if(inflight.current)return;inflight.current=true;setBusy(true);setError('');
   try{
     let shareId=id;
     if(!shareId){
       const created=await createMyTree(title.trim()||(zh?'我们的圣诞树':'Our Christmas tree'));
       shareId=created.share_id;
       setId(created.share_id);
       setTitle(created.title);
     }
     const access={share:shareId,visitor:treeVisitor(shareId).id};
     const tag=(key:string)=>shareId+':'+key;
     const selected=options.filter(o=>picked.includes(o.key)&&!published.has(tag(o.key)));
     if(!selected.length)return;
     const tree=await snapshot(access);
     if(!tree.accepting)throw new Error(zh?'树主已暂停添加。':'This tree is paused.');
     const unattempted=selected.filter(o=>!drafts.has(tag(o.key)));
     if(tree.items.length+unattempted.length>120||tree.items.filter(i=>i.has_photo).length+unattempted.filter(i=>i.photo).length>12)
       throw new Error(zh?'共建树最多 120 件、12 张照片。请减少勾选。':'Limit: 120 items and 12 photos. Select fewer.');
     for(const o of selected){
       let draft=drafts.get(tag(o.key));
       if(!draft){draft={kind:o.photo?'photo':'card',request_id:crypto.randomUUID(),place:sharedPlace(tree.items,o.branch),...(o.photo?{}:{text:o.text})};drafts.set(tag(o.key),draft);}
       const blob=o.photo?await (await fetch(o.photo,{signal:AbortSignal.timeout(20000)})).blob():undefined;
       const added=await addItem(access,draft,blob);tree.items.push(added);
       published.add(tag(o.key));drafts.delete(tag(o.key));setPicked(old=>old.filter(k=>k!==o.key));
     }
   }catch(e){
     if(e instanceof AuthRequiredError){setId(null);setAuthState('unauthenticated');return;}
     setError(issue(e));
   }finally{inflight.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className="tree-share-dialog" onCancel={e=>{if(busy)e.preventDefault();}} onClose={close} onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===dialog.current&&!busy)dialog.current.close();}}>
 <header><h2>{zh?'邀请朋友共建':'Invite friends'}</h2><button type="button" disabled={busy} onClick={()=>dialog.current?.close()} aria-label={zh?'关闭邀请':'Close invitation'}>×</button></header>
 {authState==='loading'&&<p role="status">{zh?'正在确认主站账号…':'Checking your account…'}</p>}
 {authState==='unauthenticated'&&<>
   <p>{zh?'请先登录平行线主站账号。每个账号对应唯一一棵共建圣诞树，换设备或浏览器分享的都是同一条链接。':'Sign in to your ParallelLines account first. Each account has one unique shared tree across all devices and browsers.'}</p>
   <div className="tree-share-actions">
     <a className="tree-share-primary" href={loginUrl} target="_top">{zh?'去登录主站':'Sign in'}</a>
     <button type="button" onClick={()=>void loadMine(true)}>{zh?'已登录，刷新状态':'Refresh status'}</button>
   </div>
 </>}
 {authState==='error'&&<>
   <p role="alert">{error}</p>
   <div className="tree-share-actions">
     <button type="button" onClick={()=>void loadMine(true)}>{zh?'重试':'Retry'}</button>
   </div>
 </>}
 {authState==='ready'&&<>
   <p>{id?(zh?'这是你主站账号唯一的共建树，拿到链接的朋友免登录就能来看、添加照片和愿望。':'This is your account’s unique shared tree. Friends with the link can visit and add photos or wishes without signing in.'):(zh?'创建后将与当前主站账号唯一绑定；拿到链接的朋友无需登录即可参与。':'Once created, this tree is uniquely bound to your account. Friends with the link can join without signing in.')}</p>
   {!id&&<label>{zh?'树的名字':'Tree name'}<input value={title} maxLength={60} onChange={e=>setTitle(e.target.value)} disabled={busy}/></label>}
   {!!options.length&&<fieldset disabled={busy}><legend>{zh?'带到共建树的内容（可不选）':'Include from this page (optional)'}</legend>
   {options.map(o=><label key={o.key} className="tree-share-option"><input type="checkbox" checked={Boolean(id)&&published.has(id+':'+o.key)||picked.includes(o.key)}
   disabled={Boolean(id)&&published.has(id+':'+o.key)} onChange={()=>toggle(o.key)}/>{o.photo&&<img src={o.photo} alt=""/>}<span>{o.text}</span></label>)}</fieldset>}
   {(!id||picked.length>0)&&<button className="tree-share-primary" type="button" disabled={busy} onClick={publish}>{busy?(zh?'正在保存…':'Saving…'):id?(zh?'共享勾选的内容':'Share selected items'):(zh?'创建我的邀请链接':'Create my invitation link')}</button>}
   {error&&<p role="alert">{error}</p>}
   {id&&<><InviteLink id={id} zh={zh}/><div className="tree-share-actions"><a href={invitationUrl(id)} target="_blank" rel="noopener noreferrer">{zh?'打开共建树 ↗':'Open shared tree ↗'}</a></div></>}
 </>}
 </dialog>;
}
// 只在当前页面跟踪私有条目的发布，不持久化原文、照片或请求草稿。
const drafts=new Map<string,Draft>(),published=new Set<string>();
