import {useEffect,useRef,useState,type ReactNode} from 'react';
import {useStore} from '../store';
import {TreeSession} from '../utils/treeSession';

interface Props{
  children:(session:TreeSession)=>ReactNode;
  close?:()=>void;
}

/** 在显示邀请内容或开放编辑前绑定主站身份。退出和换号会卸载旧表单，不沿用草稿和勾选。 */
export default function TreeSessionGate({children,close}:Props){
  const zh=useStore(s=>s.language==='zh');
  const [session,setSession]=useState<TreeSession|null>(null);
  const [failure,setFailure]=useState<'changed'|'unavailable'|null>(null);
  const [attempt,setAttempt]=useState(0);
  const notice=useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const changed=()=>{
      if(signal.aborted)return;
      controller.abort();
      setSession(null);
      setFailure('changed');
    };
    void TreeSession.open(signal,changed).then(value=>{
      if(!signal.aborted)setSession(value);
    }).catch(()=>{
      if(!signal.aborted)setFailure('unavailable');
    });
    return ()=>controller.abort();
  },[attempt]);

  useEffect(()=>{
    if(!session)return;
    // 主站通知只触发复核，实际身份以同源接口为准。窗口失焦时不清空同账号草稿。
    const recheck=()=>{
      if(document.hidden||session.signal.aborted)return;
      void session.check().catch(()=>{
        // 后台读失败不认定为退出；下次写入仍须独立复核，失败不会发出正文。
      });
    };
    const storage=(e:StorageEvent)=>{
      if(!e.key||e.key==='parallellines.unified-change.v1'||e.key==='parallellines.access_token'||e.key==='access_token')recheck();
    };
    window.addEventListener('storage',storage);
    window.addEventListener('focus',recheck);
    document.addEventListener('visibilitychange',recheck);
    return ()=>{
      window.removeEventListener('storage',storage);
      window.removeEventListener('focus',recheck);
      document.removeEventListener('visibilitychange',recheck);
    };
  },[session]);

  useEffect(()=>{
    if(!session&&!notice.current?.open)notice.current?.showModal();
  },[session,failure]);

  if(session)return children(session);
  return <dialog ref={notice} className="tree-share-dialog" onClose={close}
    onCancel={e=>{if(!close)e.preventDefault();}}>
    {!failure&&<p role="status">{zh?'正在确认主站账号…':'Checking your account…'}</p>}
    {failure==='changed'&&<p role="alert">{zh?'登录状态已变化，已停止后续提交。请刷新页面，核对已保存的内容。':'Sign-in changed. Further submissions stopped. Reload and check what was saved.'}</p>}
    {failure==='unavailable'&&<p role="alert">{zh?'暂时无法确认登录状态，请重试。':'Could not verify sign-in. Please retry.'}</p>}
    <div className="tree-share-actions">
      {close&&<button type="button" onClick={close}>{zh?'关闭':'Close'}</button>}
      {failure==='unavailable'&&<button type="button" onClick={()=>{setFailure(null);setAttempt(n=>n+1);}}>{zh?'重试':'Retry'}</button>}
      {failure==='changed'&&<button type="button" onClick={()=>location.reload()}>{zh?'刷新页面':'Reload'}</button>}
    </div>
  </dialog>;
}
