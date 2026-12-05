import {useRef,useState} from 'react';
import {invitationUrl} from '../utils/inviteIdentity';

/** 只分发同一个公共链接；系统分享取消不当成失败，剪贴板不可用时仍可手动复制。 */
export default function InviteLink({id,zh}:{id:string;zh:boolean}){
 const url=invitationUrl(id),input=useRef<HTMLInputElement>(null),[message,setMessage]=useState('');
 async function copy(){try{await navigator.clipboard.writeText(url);setMessage(zh?'已复制邀请链接。':'Invitation copied.');}
 catch{input.current?.focus();input.current?.select();setMessage(zh?'链接已选中，可以手动复制。':'Link selected. Copy it manually.');}}
 return <div className="tree-invite-link">
   <input ref={input} readOnly value={url} aria-label={zh?'共建邀请链接':'Invitation link'} onFocus={e=>e.target.select()}/>
   <div className="tree-share-actions"><button type="button" onClick={copy}>{zh?'复制链接':'Copy link'}</button>
   {typeof navigator.share==='function'&&<button type="button" onClick={async()=>{try{await navigator.share({title:zh?'一起来装扮圣诞树':'Decorate our Christmas tree',url});}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))await copy();}}}>{zh?'系统分享':'Share…'}</button>}
   </div><small role="status">{message}</small>
   {['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&<small className="block">{zh?'本地预览链接只能在这台电脑打开。':'This preview link opens only on this computer.'}</small>}
 </div>;
}
