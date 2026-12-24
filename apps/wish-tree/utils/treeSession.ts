const authBase='/api/v1/auth/unified';
const unavailable='暂时无法确认主站登录状态，请稍后重试。';
type Identity =
  | {kind:'guest'}
  | {kind:'account';subject:string;epoch:string}
  | {kind:'legacy';token:string};

/** 只在明确不提供统一登录的环境沿用原本机凭据；网络故障不能视作退出。 */
function legacyIdentity():Identity{
  let token:string|null;
  try{
    token=localStorage.getItem('parallellines.access_token')??localStorage.getItem('access_token');
  }catch{
    // 仅非统一登录环境允许无存储访客临时参与；原有登录会话与此身份不匹配时仍会停止。
    return {kind:'guest'};
  }
  if(!token)return {kind:'guest'};
  if(!/^[A-Za-z0-9_.-]+$/.test(token))throw new Error(unavailable);
  return {kind:'legacy',token};
}

/** 用主站 Cookie 查询当前账号及会话代次；未登录必须有明确的匿名响应。 */
async function readIdentity(signal:AbortSignal):Promise<Identity>{
  const res=await fetch(authBase+'/state',{
    credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{Accept:'application/json'},signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),
  });
  if(res.status===404)return legacyIdentity();
  const body=await res.json();
  if(res.status===403&&body?.error?.code==='unified_auth_unavailable')return legacyIdentity();
  if(!res.ok)throw new Error(unavailable);
  const data=body?.data;
  if(data?.authenticated===false&&data.subject==null&&data.auth_epoch==null)return {kind:'guest'};
  if(data?.authenticated===true&&typeof data.subject==='string'&&data.subject&&
     typeof data.auth_epoch==='string'&&/^[A-Za-z0-9_-]{32,128}$/.test(data.auth_epoch)){
    return {kind:'account',subject:data.subject,epoch:data.auth_epoch};
  }
  throw new Error(unavailable);
}

/** 一次邀请或共建只认初次读取时的身份；不在轮询或接续时把旧草稿改归新用户。 */
export class TreeSession {
  private credential?:{token:string;expires:number};
  private renewing?:Promise<string>;
  private lastCheck=Date.now();

  private constructor(
    private readonly initial:Identity,
    readonly signal:AbortSignal,
    private readonly changed:()=>void
  ){}

  /** 打开编辑入口时固定身份；匿名也必须固定，不能在提交时悄悄改用新账号。 */
  static async open(signal:AbortSignal,changed:()=>void){
    const identity=await readIdentity(signal);
    signal.throwIfAborted();
    return new TreeSession(identity,signal,changed);
  }

  get guest(){return this.initial.kind==='guest';}

  /** 发现换号、退出或同账号重新登录时撤销整个面板，停止尚未发出的批次。 */
  private stop():never{
    this.changed();
    throw new Error('登录状态已变化，请重新打开页面。');
  }

  /** 写入前、回到前台及收到主站通知时复核，不把新身份返回给旧操作。 */
  async check(){
    const next=await readIdentity(this.signal);
    this.signal.throwIfAborted();
    const old=this.initial;
    if(old.kind!==next.kind||
      (old.kind==='account'&&next.kind==='account'&&(old.subject!==next.subject||old.epoch!==next.epoch))||
      (old.kind==='legacy'&&next.kind==='legacy'&&old.token!==next.token)){
      this.stop();
    }
    this.lastCheck=Date.now();
  }

  /** 同账号、同代次才接受续发结果，防止状态查询和换票之间切换账号。 */
  private async renew(identity:Extract<Identity,{kind:'account'}>){
    const started=Date.now();
    const res=await fetch(authBase+'/bootstrap',{
      method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{Accept:'application/json','Content-Type':'application/json'},
      body:JSON.stringify({replace:false}),
      signal:AbortSignal.any([this.signal,AbortSignal.timeout(10000)]),
    });
    if(res.status===401)this.stop();
    if(!res.ok)throw new Error(unavailable);
    const {data}=await res.json();
    this.signal.throwIfAborted();
    if(data?.authenticated!==true||data.subject!==identity.subject||data.auth_epoch!==identity.epoch||
       data.user?.id!==identity.subject)this.stop();
    if(data.token_type!=='bearer'||typeof data.access_token!=='string'||!/^[A-Za-z0-9_.-]{1,8192}$/.test(data.access_token)||
       !Number.isInteger(data.expires_in)||data.expires_in<=0||data.expires_in>300)throw new Error(unavailable);
    this.credential={token:data.access_token,expires:started+data.expires_in*1000};
    return this.credential.token;
  }

  /** 写操作即使持有有效缓存也先查身份；只读轮询沿用短缓存，并发时共用一次换票。 */
  async access(recheck:boolean):Promise<string|null>{
    this.signal.throwIfAborted();
    if(recheck||Date.now()-this.lastCheck>=30000)await this.check();
    if(this.initial.kind==='guest')return null;
    if(this.initial.kind==='legacy')return this.initial.token;
    if(this.credential&&Date.now()<this.credential.expires-10000)return this.credential.token;
    this.renewing??=this.renew(this.initial).finally(()=>{this.renewing=undefined;});
    return this.renewing;
  }

  /** 仅使被拒的那一枚凭据失效；写操作交由用户重新确认。 */
  reject(token:string){
    if(this.credential?.token===token)this.credential=undefined;
  }
}
