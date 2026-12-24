import {useCallback,useEffect,useRef,useState} from 'react';
import {useStore} from '../store';
import {addItem,type Access,createGuest,createMyTree,fetchMyTree,issue,snapshot,WriteUnconfirmed,type Draft} from '../utils/sharedTree';
import {beginAnotherTree,creatorVisitor,invitationUrl,ownedTrees,previousTree,selectOwnedTree,treeVisitor} from '../utils/inviteIdentity';
import {sharedPlace} from '../utils/wishBranches';
import InviteLink from './InviteLink';
import TreeSessionGate from './TreeSessionGate';
import type {TreeSession} from '../utils/treeSession';

type Mode='loading'|'account'|'guest'|'error';

/** 已登录主站账号对应唯一一棵共建树；未登录仍沿用原免登录分享。 */
export default function InviteDialog({close}:{close:()=>void}){
 return <TreeSessionGate close={close}>{session=><Invitation session={session} close={close}/>}</TreeSessionGate>;
}

/** 选树时一并固定访客凭据，发布中途不能从浏览器重读另一棵树的选择。 */
function Invitation({session,close}:{session:TreeSession;close:()=>void}){
 const {language,wishCards,uploadedPhotoUrls,uploadedPhotoNames}=useStore();
 const zh=language==='zh',dialog=useRef<HTMLDialogElement>(null);
 const [mode,setMode]=useState<Mode>('loading');
 const [target,setTarget]=useState<Access|null>(null);
 const id=target?.share;
 const selectTree=useCallback((share:string|null)=>{
   setTarget(share?{share,visitor:treeVisitor(share).id}:null);
 },[]);
 const [title,setTitle]=useState(zh?'我们的圣诞树':'Our Christmas tree');
 const [picked,setPicked]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const inflight=useRef(false);
 const intent=useRef('');
 const checkCreation=useRef(false);
 const loadSession=useCallback(async(signal?:AbortSignal)=>{
   setMode('loading');setError('');
   try{
     const mine=await fetchMyTree(session,signal);
     if(signal?.aborted||session.signal.aborted)return;
     selectTree(session.guest?previousTree():mine?.share_id??null);
     if(mine?.title)setTitle(mine.title);
     setMode(session.guest?'guest':'account');
   }catch(e){
     if(signal?.aborted||session.signal.aborted)return;
     setError(issue(e));setMode('error');
   }
 },[session,selectTree]);
 useEffect(()=>{
   dialog.current?.showModal();
   const controller=new AbortController();
   void loadSession(controller.signal);
   return ()=>controller.abort();
 },[loadSession]);
 const options=[...wishCards.map(w=>({key:'wish:'+w.id,text:w.text,photo:'',branch:w.branch})),
 ...uploadedPhotoUrls.map((url,i)=>({key:url,text:uploadedPhotoNames[url]||`Photo ${i+1}`,photo:url,branch:undefined}))];
 function toggle(key:string){setPicked(old=>old.includes(key)?old.filter(k=>k!==key):[...old,key]);}
 async function publish(){
   if(inflight.current)return;inflight.current=true;setBusy(true);setError('');
   try{
     const fallbackTitle=zh?'我们的圣诞树':'Our Christmas tree';
     // 首次创建只采用本次返回的树；已建树直接使用面板中确认的目标。
     let access=target;
     if(!access){
       if(mode==='account'){
         // 建树回执丢失后，下一次明确操作先找回同账号的树。游客仍沿用原创建凭据。
         if(checkCreation.current)await session.check();
         const existing=checkCreation.current?await fetchMyTree(session):null;
         const created=existing??await createMyTree(session,title.trim()||fallbackTitle);
         checkCreation.current=false;
         access={share:created.share_id,visitor:treeVisitor(created.share_id).id};
         setTitle(created.title);
       }else{
         access=await createGuest(session,title.trim()||fallbackTitle,intent.current||=creatorVisitor());
       }
       setTarget(access);
     }
     const tag=(key:string)=>access.share+':'+key;
     const selected=options.filter(o=>picked.includes(o.key)&&!published.has(tag(o.key)));
     if(!selected.length)return;
     const tree=await snapshot(session,access);
     if(!tree.accepting)throw new Error(zh?'树主已暂停添加。':'This tree is paused.');
     const unattempted=selected.filter(o=>!drafts.has(tag(o.key)));
     if(tree.items.length+unattempted.length>120||tree.items.filter(i=>i.has_photo).length+unattempted.filter(i=>i.photo).length>12)
       throw new Error(zh?'共建树最多 120 件、12 张照片。请减少勾选。':'Limit: 120 items and 12 photos. Select fewer.');
     // 逐件发送，照片准备完成后仍由 addItem 复核身份；中途停止不撤回前面成功的条目。
     for(const o of selected){
       session.signal.throwIfAborted();
       let draft=drafts.get(tag(o.key));
       if(!draft){draft={kind:o.photo?'photo':'card',request_id:crypto.randomUUID(),place:sharedPlace(tree.items,o.branch),...(o.photo?{}:{text:o.text})};drafts.set(tag(o.key),draft);}
       const blob=o.photo?await (await fetch(o.photo,{signal:AbortSignal.any([session.signal,AbortSignal.timeout(20000)])})).blob():undefined;
       const added=await addItem(session,access,draft,blob);tree.items.push(added);
       published.add(tag(o.key));drafts.delete(tag(o.key));setPicked(old=>old.filter(k=>k!==o.key));
     }
   }catch(e){
     if(e instanceof WriteUnconfirmed&&mode==='account'&&!id)checkCreation.current=true;
     if(!session.signal.aborted)setError(issue(e));
   }finally{inflight.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className="tree-share-dialog" onCancel={e=>{if(busy)e.preventDefault();}} onClose={close} onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===dialog.current&&!busy)dialog.current.close();}}>
 <header><h2>{zh?'邀请朋友共建':'Invite friends'}</h2><button type="button" disabled={busy} onClick={()=>dialog.current?.close()} aria-label={zh?'关闭邀请':'Close invitation'}>×</button></header>
 {mode==='loading'&&<p role="status">{zh?'正在确认主站账号…':'Checking your account…'}</p>}
 {mode==='error'&&<>
   <p role="alert">{error}</p>
   <div className="tree-share-actions">
     <button type="button" onClick={()=>void loadSession()}>{zh?'重试':'Retry'}</button>
   </div>
 </>}
 {(mode==='account'||mode==='guest')&&<>
   {mode==='account'
     ?<p>{id?(zh?'这是你主站账号唯一的共建树，拿到链接的朋友免登录就能来看、添加照片和愿望。':'This is your account’s unique shared tree. Friends with the link can visit and add photos or wishes without signing in.'):(zh?'创建后将与当前主站账号唯一绑定；拿到链接的朋友无需登录即可参与。':'Once created, this tree is uniquely bound to your account. Friends with the link can join without signing in.')}</p>
     :<p>{zh?'拿到链接的人都能来看、添加照片和愿望，不用登录。':'Anyone with the link can visit and add photos or wishes. No account needed.'}</p>}
   {mode==='guest'&&id&&<label>{zh?'正在邀请到':'Inviting to'} <select value={id} disabled={busy} onChange={e=>{selectOwnedTree(e.target.value);selectTree(e.target.value);setPicked([]);setError('');}}>
     {ownedTrees().some(t=>t.id===id)?null:<option value={id}>{zh?'我的树':'My tree'}</option>}
     {ownedTrees().map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
   {!id&&<label>{zh?'树的名字':'Tree name'}<input value={title} maxLength={60} onChange={e=>setTitle(e.target.value)} disabled={busy}/></label>}
   {!!options.length&&<fieldset disabled={busy}><legend>{zh?'带到共建树的内容（可不选）':'Include from this page (optional)'}</legend>
   {options.map(o=><label key={o.key} className="tree-share-option"><input type="checkbox" checked={Boolean(id)&&published.has(id+':'+o.key)||picked.includes(o.key)}
   disabled={Boolean(id)&&published.has(id+':'+o.key)} onChange={()=>toggle(o.key)}/>{o.photo&&<img src={o.photo} alt=""/>}<span>{o.text}</span></label>)}</fieldset>}
   {(!id||picked.length>0)&&<button className="tree-share-primary" type="button" disabled={busy} onClick={publish}>{busy?(zh?'正在保存…':'Saving…'):id?(zh?'共享勾选的内容':'Share selected items'):mode==='account'?(zh?'创建我的邀请链接':'Create my invitation link'):(zh?'创建邀请链接':'Create invitation')}</button>}
   {error&&<p role="alert">{error}</p>}
   {id&&<><InviteLink id={id} zh={zh}/><div className="tree-share-actions"><a href={invitationUrl(id)} target="_blank" rel="noopener noreferrer">{zh?'打开共建树 ↗':'Open shared tree ↗'}</a>
   {mode==='guest'&&<button type="button" disabled={busy} onClick={()=>{try{intent.current=beginAnotherTree();setTarget(null);setTitle('');setPicked([]);setError('');}catch(e){setError(issue(e));}}}>{zh?'另建一棵':'Start another tree'}</button>}</div></>}
 </>}
 </dialog>;
}
// 只在当前页面跟踪私有条目的发布，不持久化原文、照片或请求草稿。
const drafts=new Map<string,Draft>(),published=new Set<string>();
