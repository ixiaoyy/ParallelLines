import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { treeVisitor } from './inviteIdentity';
import { getPhoto, issue, snapshot, type Snapshot } from './sharedTree';
import type { TreeSession } from './treeSession';
import { sharedBranches } from './wishBranches';

/** 快照与照片分开同步：单张照片失败不阻挡其他挂件，离开页面时取消在途请求。 */
export function useSharedTree(share: string, session: TreeSession) {
  const access = useMemo(() => {
    const visitor = treeVisitor(share);
    return { share, visitor: visitor.id, persistent: visitor.persistent };
  }, [share]);
  const [tree, setTree] = useState<Snapshot | null>(null);
  const [syncError, setSyncError] = useState('');
  const [photoError, setPhotoError] = useState(false);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const load = useRef<() => Promise<void>>(async () => {});
  const clearFailures = useRef<() => void>(() => {});
  const refresh = useCallback(() => load.current(), []);
  const retry = useCallback(() => { clearFailures.current(); return load.current(); }, []);

  useEffect(() => {
    let stopped = false, failures = 0, timer = 0, serial = 0, signature = '';
    let current: AbortController | undefined;
    let visible: string[] = [], queue: string[] = [];
    let branches = new Map<string, number>();
    const urls = new Map<string, string>(), ids = new Map<string, number>();
    const active = new Map<string, AbortController>(), attempts = new Map<string, number>();

    // 只在成功下载或挂点发生变化时改场景，普通轮询不会重建材质或照片位置。
    function showPhotos() {
      const ordered = visible.filter(id => urls.has(id));
      const list = ordered.map(id => urls.get(id)!);
      const places = Object.fromEntries(ordered.map(id => [urls.get(id)!, branches.get(id)!]));
      const old = useStore.getState();
      if (Object.keys(places).length !== Object.keys(old.sharedPhotoBranches).length ||
          list.some(url => places[url] !== old.sharedPhotoBranches[url])) {
        useStore.setState({ sharedPhotoBranches: places });
      }
      if (list.length !== old.uploadedPhotoUrls.length || list.some((url, i) => url !== old.uploadedPhotoUrls[i])) {
        old.setUploadedPhotoUrls(list);
      }
      setThumbnails(prev => Object.keys(prev).length === urls.size && ordered.every(id => prev[id] === urls.get(id))
        ? prev : Object.fromEntries(urls));
    }

    // 最多三张同时读取；某张失败留到下个快照再试，连续三次后只暂停这一张。
    function pump() {
      while (!stopped && !document.hidden && active.size < 3 && queue.length) {
        const id = queue.shift()!;
        if (active.has(id) || urls.has(id) || !visible.includes(id)) continue;
        const c = new AbortController();
        active.set(id, c);
        void getPhoto(access, id, c.signal).then(async blob => {
          if (stopped || c.signal.aborted || !visible.includes(id)) return;
          // 先验证浏览器能解码再交给纹理加载器，坏文件不会抛进整棵树的渲染边界。
          const url = URL.createObjectURL(blob);
          const image = new Image();
          image.src = url;
          try { await image.decode(); }
          catch (e) { URL.revokeObjectURL(url); throw e; }
          if (stopped || c.signal.aborted || !visible.includes(id)) { URL.revokeObjectURL(url); return; }
          urls.set(id, url);
          attempts.delete(id);
          showPhotos();
        }).catch(() => {
          if (!stopped && !c.signal.aborted) attempts.set(id, (attempts.get(id) ?? 0) + 1);
        }).finally(() => {
          if (active.get(id) === c) active.delete(id);
          if (!stopped) { setPhotoError(attempts.size > 0); pump(); }
        });
      }
    }
    function cancelPhotos() {
      queue = [];
      for (const c of active.values()) c.abort();
      active.clear();
    }
    const run = async () => {
      if (stopped) return;
      window.clearTimeout(timer);
      current?.abort();
      const c = new AbortController();
      current = c;
      try {
        const data = await snapshot(session, access, c.signal);
        if (stopped || c.signal.aborted) return;
        const next = JSON.stringify(data);
        if (next !== signature) {
          signature = next;
          setTree(data);
          branches = sharedBranches(data.items);
          visible = data.items.filter(i => i.has_photo).map(i => i.id);
          for (const id of urls.keys()) if (!visible.includes(id)) urls.delete(id);
          for (const id of attempts.keys()) if (!visible.includes(id)) attempts.delete(id);
          for (const [id, req] of active) if (!visible.includes(id)) { req.abort(); active.delete(id); }
          const cards = data.items.filter(i => i.text && !i.sealed);
          for (const id of ids.keys()) if (!cards.some(i => i.id === id)) ids.delete(id);
          const wishCards = cards.map(i => {
            if (!ids.has(i.id)) ids.set(i.id, ++serial);
            return { id: ids.get(i.id)!, text: i.text!, createdAt: Date.parse(i.created_on+'T12:00:00+08:00'), branch: branches.get(i.id)! };
          });
          const reading = useStore.getState().readingCardId;
          useStore.setState({ showExampleCards: false, wishCards, readingCardId: wishCards.some(w => w.id === reading) ? reading : null });
          showPhotos();
        }
        failures = 0;
        setSyncError('');
        setPhotoError(attempts.size > 0);
        queue = visible.filter(id => !urls.has(id) && !active.has(id) && (attempts.get(id) ?? 0) < 3);
        pump();
      } catch (e) {
        if (!stopped && !c.signal.aborted) { failures++; setSyncError(issue(e)); }
      } finally {
        if (!stopped && current === c && !document.hidden && failures < 3) timer = window.setTimeout(run, 8000);
      }
    };
    const visibility = () => {
      if (document.hidden) { window.clearTimeout(timer); current?.abort(); cancelPhotos(); }
      else void run();
    };
    load.current = run;
    clearFailures.current = () => attempts.clear();
    void run();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      current?.abort();
      cancelPhotos();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [access, session]);
  const zh = useStore(s => s.language === 'zh');
  const error = syncError || (photoError ? (zh ? '部分照片暂未加载，其他内容仍会同步。' : 'Some photos could not load. Other items still sync.') : '');
  return { access, tree, error, refresh, retry, thumbnails };
}
