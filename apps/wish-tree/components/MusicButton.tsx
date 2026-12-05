import { useEffect, useRef, useState } from 'react';
import { playWishMusic } from '../utils/music';

/** 使用主站原有合成旋律；仅在点播放后启动，离开页面时回收声音资源。 */
export default function MusicButton({ zh }: { zh: boolean }) {
  const stop = useRef<(() => void) | null>(null);
  const live = useRef(true);
  const [state, setState] = useState<'idle' | 'starting' | 'playing' | 'error'>('idle');
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; stop.current?.(); stop.current = null; };
  }, []);
  async function toggle() {
    if (stop.current) { stop.current(); stop.current = null; setState('idle'); return; }
    setState('starting');
    try {
      const end = await playWishMusic();
      if (!live.current) { end(); return; }
      stop.current = end; setState('playing');
    } catch { if (live.current) setState('error'); }
  }
  return <button type="button" className="pointer-events-auto text-xs text-[#e6d3a2]" disabled={state==='starting'} aria-pressed={state==='playing'} onClick={toggle}>
    ♫ {state==='playing' ? (zh?'停止音乐':'Stop music') : state==='error' ? (zh?'重试音乐':'Retry music') : (zh?'播放音乐':'Play music')}
  </button>;
}
