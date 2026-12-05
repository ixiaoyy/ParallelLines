// 分享码只进片段；浏览器管理凭据只进本地存储和同源 API 请求头。
const uuid4=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const validId=/^[a-f0-9]{32}$/;
const creatorKey="parallellines.wish-tree.creator.v1";
const savedTreeKey="parallellines.wish-tree.created.v1";
const shelfKey="parallellines.wish-tree.owned.v1";
const pendingKey="parallellines.wish-tree.new-intent.v1";
export interface OwnedTree {id:string;title:string}

/** 识别新版场景链接；旧版裸片段仍由主站原入口处理。 */
export function sharedIdFromLocation(hash:string) { const id=hash.slice(3);return hash.startsWith('#t/')&&validId.test(id)?id:null; }
export function invitationUrl(id:string) {
  if(!validId.test(id)) throw new Error('Invalid tree id');
  return new URL('/wish-tree/share#t/'+id,location.origin).href;
}
/** 创建前必须能保存凭据，避免产生建树者无法找回的树。 */
export function creatorVisitor() {
  const saved=localStorage.getItem(creatorKey);
  if(saved&&uuid4.test(saved))return saved;
  const key=crypto.randomUUID();localStorage.setItem(creatorKey,key);return key;
}
/** 仅记本浏览器建过的树名和公共链接，切换树不覆盖其他树的管理凭据。 */
export function ownedTrees():OwnedTree[] {
  try {const rows:unknown=JSON.parse(localStorage.getItem(shelfKey)??'[]');
    return Array.isArray(rows)?rows.filter(r=>r&&validId.test(r.id)&&typeof r.title==='string'):[];}
  catch{return [];}
}
export function rememberCreatedTree(id:string,visitor:string,title:string) {
  if(!validId.test(id)||!uuid4.test(visitor))throw new Error('Invalid tree identity');
  localStorage.setItem('parallellines.wish-tree.'+id,visitor);
  localStorage.setItem(savedTreeKey,id);
  localStorage.setItem(shelfKey,JSON.stringify([{id,title},...ownedTrees().filter(t=>t.id!==id)]));
  if(localStorage.getItem(pendingKey)===visitor)localStorage.removeItem(pendingKey);
}
/** 只有明确另建时才换创建凭据；旧链接及其树主权限保留。 */
export function beginAnotherTree(){
  const pending=localStorage.getItem(pendingKey);
  if(pending&&uuid4.test(pending))return pending;
  const key=crypto.randomUUID();localStorage.setItem(pendingKey,key);return key;
}
export function selectOwnedTree(id:string){
  if(ownedTrees().some(t=>t.id===id))localStorage.setItem(savedTreeKey,id);
}
export function previousTree() {
  try {const id=localStorage.getItem(savedTreeKey);return id&&validId.test(id)?id:null;} catch {return null;}
}
/** 与主站原访客键兼容；禁用存储时仍可临时参与，但刷新后无法管理原挂件。 */
export function treeVisitor(id:string) {
  const key='parallellines.wish-tree.'+id, fresh=crypto.randomUUID();
  try {const old=localStorage.getItem(key);if(old&&uuid4.test(old))return {id:old,persistent:true};
    localStorage.setItem(key,fresh);return {id:fresh,persistent:true};
  } catch {return {id:fresh,persistent:false};}
}
