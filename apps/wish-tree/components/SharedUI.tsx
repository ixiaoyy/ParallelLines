import {useEffect,useRef,useState,type ChangeEvent} from 'react';
import UI from './UI';
import {useStore} from '../store';
import {TreeMorphState} from '../types';
import {addItem,removeItem,setAccepting,issue,WriteUnconfirmed,type Draft} from '../utils/sharedTree';
import {sharedPlace} from '../utils/wishBranches';
import {useSharedTree} from '../utils/useSharedTree';
import InviteLink from './InviteLink';
import TreeSessionGate from './TreeSessionGate';
import type {TreeSession} from '../utils/treeSession';
import PhotoPicker from './PhotoPicker';
import {TOUCH_LAYOUT} from '../constants';

const PHOTO_TYPES='image/jpeg,image/png,image/webp';
const PHOTO_LIMIT=12;
const PHOTO_MAX_BYTES=5*1024*1024;
type PhotoDraft={file:File;url:string|null;status:'loading'|'ready'|'unreadable'|'too-large'};

/** 公共页面沿用同一棵三维树；内容以服务端为准，只发送访客明确提交的愿望和照片。 */
export default function SharedUI({shareId}:{shareId:string}){
 return <TreeSessionGate key={shareId}>{session=><SharedPanel shareId={shareId} session={session}/>}</TreeSessionGate>;
}

/** 草稿、临时照片和移除确认只属于当前身份与当前分享链接。 */
function SharedPanel({shareId,session}:{shareId:string;session:TreeSession}){
 const {tree,access,error,refresh,retry,thumbnails}=useSharedTree(shareId,session), zh=useStore(s=>s.language==='zh');
 const [text,setText]=useState(''),[busy,setBusy]=useState(false),[problem,setProblem]=useState('');
 const [photo,setPhoto]=useState<PhotoDraft|null>(null),[confirm,setConfirm]=useState(''),[panel,setPanel]=useState<'invite'|'items'>('invite');
 const dlg=useRef<HTMLDialogElement>(null),lock=useRef(false);
 const pending=useRef<{source:string|File;draft:Draft}|null>(null);
 const count=tree?.items.length??0,photoCount=tree?.items.filter(i=>i.has_photo).length??0;
 const canPickPhoto=!busy&&tree?.accepting===true&&photoCount<PHOTO_LIMIT&&count<120;
 const previewUrl=photo?.url;
 // 预览仅使用本地对象地址，换图、取消、上传成功或离页时释放旧地址。
 useEffect(()=>()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);},[previewUrl]);
 // 邀请接收者直接看到成形的树和输入框，之后仍可缩放、聚散。
 useEffect(()=>{useStore.setState({treeState:TreeMorphState.TREE_SHAPE,morphProgress:1});},[shareId]);
 useEffect(()=>{if(tree)document.title=tree.title;},[tree]);
 const show=(mode:'invite'|'items')=>{setConfirm('');setPanel(mode);if(!dlg.current?.open)dlg.current?.showModal();};
 const act=async(fn:()=>Promise<void>)=>{
   if(lock.current)return;lock.current=true;setBusy(true);setProblem('');
   try{
     await fn();
     await refresh();
   }catch(e){
     if(session.signal.aborted)return;
     setProblem(issue(e));
     // 断网时服务端可能已经提交；回读真实列表，保留原草稿请求号供用户核对。
     if(e instanceof WriteUnconfirmed)await refresh();
   }finally{lock.current=false;setBusy(false);}
 };
 function post(source:string|File){
   if(!tree?.accepting || count>=120)return;
   void act(async()=>{
     if(typeof source!=='string' && (source.size>PHOTO_MAX_BYTES||photoCount>=PHOTO_LIMIT))throw new Error(zh?'最多 12 张照片，每张不超过 5 MiB。':'Up to 12 photos, 5 MiB each.');
     if(pending.current?.source!==source){
       pending.current={source,draft:{request_id:crypto.randomUUID(),place:sharedPlace(tree.items),
         ...(typeof source==='string'?{kind:'card',text:source}:{kind:'photo'})}};
     }
     await addItem(session,access,pending.current.draft,typeof source==='string'?undefined:source);
     pending.current=null;
     if(typeof source==='string')setText('');else setPhoto(null);
   });
 }
 /** 选图只保留待共享草稿，取消系统选择时保留之前选的照片。 */
 function selectPhoto(event:ChangeEvent<HTMLInputElement>){
   const file=event.currentTarget.files?.[0];
   if(!file)return;
   event.currentTarget.value='';
   setProblem('');
   setPhoto(file.size>PHOTO_MAX_BYTES
     ? {file,url:null,status:'too-large'}
     : {file,url:URL.createObjectURL(file),status:'loading'});
   show('items');
 }
 function markPreview(url:string,status:'ready'|'unreadable'){
   setPhoto(draft=>draft?.url===url?{...draft,status}:draft);
 }
 const tools=<>
   <button className="tree-night-button" type="button" disabled={!tree} onClick={()=>show('invite')}>{zh?'邀请朋友':'Invite friends'}</button>
   <button className="tree-night-button" type="button" onClick={()=>show('items')}>{zh?'共建内容':'Shared items'} · {count}</button>
   <PhotoPicker className="tree-night-button" accept={PHOTO_TYPES} disabled={!canPickPhoto} onChange={selectPhoto}>
    {TOUCH_LAYOUT?(zh?'从相册选照片':'Photo album'):(zh?'添加照片':'Add photo')} · {photoCount}/{PHOTO_LIMIT}
   </PhotoPicker>
   {(error||problem)&&!dlg.current?.open&&<div role="alert" className="tree-night-error">{problem||error} <button onClick={()=>{setProblem('');void retry();}}>{zh?'刷新':'Refresh'}</button></div>}
   <dialog ref={dlg} className="tree-share-dialog" onKeyDown={e=>e.stopPropagation()} onCancel={e=>{if(busy)e.preventDefault();}} onClick={e=>{if(e.target===dlg.current&&!busy)dlg.current.close();}}>
    <header><h2>{panel==='invite'?(zh?'邀请朋友共建':'Invite friends'):tree?.title||(zh?'共建内容':'Shared items')}</h2><button type="button" disabled={busy} aria-label={zh?'关闭':'Close'} onClick={()=>dlg.current?.close()}>×</button></header>
    {panel==='invite'?<><p>{zh?'把这条链接发给朋友，大家会进入同一棵树，无需登录。':'Send this link to visit the same tree. No sign-in needed.'}</p><InviteLink id={shareId} zh={zh}/></>:<>
    {!access.persistent&&<p role="status">{zh?'浏览器未保存访客凭据，刷新后可能无法移除自己的内容。':'Browser storage is unavailable; removal access may be lost on refresh.'}</p>}
    {photo&&<section className="tree-photo-preview">
      {photo.url&&photo.status!=='unreadable'&&<img key={photo.url} src={photo.url}
        alt={zh?'待共享的照片':'Photo to share'}
        onLoad={e=>markPreview(e.currentTarget.src,'ready')} onError={e=>markPreview(e.currentTarget.src,'unreadable')}/>}
      <p>{photo.file.name}</p>
      {photo.status==='loading'&&<p role="status">{zh?'正在预览照片…':'Opening photo preview…'}</p>}
      {photo.status==='too-large'&&<p role="alert">{zh?'照片超过 5 MiB，请换一张。':'This photo is over 5 MiB. Choose another.'}</p>}
      {photo.status==='unreadable'&&<p role="alert">{zh?'无法预览，请另选 JPG、PNG 或 WebP 照片。':'This photo cannot be previewed. Choose a JPG, PNG, or WebP image.'}</p>}
      <div className="tree-share-actions">
        <button type="button" className="tree-share-primary" disabled={!canPickPhoto||photo.status!=='ready'} onClick={()=>post(photo.file)}>
          {zh?'共享这张照片':'Share this photo'}
        </button>
        <PhotoPicker accept={PHOTO_TYPES} disabled={!canPickPhoto} onChange={selectPhoto}>{zh?'换一张':'Choose another'}</PhotoPicker>
        <button type="button" disabled={busy} onClick={()=>{setPhoto(null);setProblem('');}}>{zh?'取消':'Cancel'}</button>
      </div>
    </section>}
    <ul>{tree?.items.map(i=><li key={i.id} className="tree-shared-item">
      {i.has_photo&&thumbnails[i.id]&&<img src={thumbnails[i.id]} alt="" width="44" height="44" className="h-11 w-11 rounded object-cover"/>}
      <span className="min-w-0 flex-1">{i.has_photo?(zh?'照片':'Photo'):i.sealed?(zh?'未到拆信日':'Sealed letter'):i.text||(zh?'装饰':'Ornament')}</span>
      {i.can_remove&&<button disabled={busy} onClick={()=>{if(confirm!==i.id){setConfirm(i.id);return;}void act(async()=>{await removeItem(session,access,i.id);setConfirm('');});}}>
      {confirm===i.id?(zh?'确认移除':'Confirm removal'):(zh?'移除':'Remove')}</button>}</li>)}</ul>
    {tree&&!count&&<p>{zh?'树上还没有共同挂上的内容。':'Nothing shared yet.'}</p>}
    {tree?.can_manage&&<button disabled={busy} onClick={()=>void act(async()=>{await setAccepting(session,access,!tree.accepting);})}>
      {tree.accepting?(zh?'暂停添加':'Pause contributions'):(zh?'恢复添加':'Resume contributions')}</button>}
    </>}
    {(problem||error)&&<p role="alert">{problem||error} <button onClick={()=>void retry()}>{zh?'刷新':'Refresh'}</button></p>}
   </dialog>
 </>;
 const composer=<form className="tree-shared-composer" onSubmit={e=>{e.preventDefault();if(text.trim())post(text);}}>
   <textarea aria-label={zh?'共建树愿望':'Shared wish'} rows={1} value={text} maxLength={200} onChange={e=>setText(e.target.value)}
    placeholder={!tree?(zh?'正在打开这棵树…':'Opening tree…'):!tree.accepting?(zh?'已暂停添加':'Contributions paused'):(zh?'写给这棵树的愿望…':'A wish for this tree…')}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229&&!matchMedia('(pointer: coarse)').matches){e.preventDefault();e.currentTarget.form?.requestSubmit();}}}/>
   <button disabled={busy||!tree?.accepting||!text.trim()||count>=120}>{zh?'挂上树':'Hang wish'}</button>
 </form>;
 return <UI shared={{tools,composer}}/>;
}
