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
  const playing = state === 'playing';
  const label = state === 'error' ? (zh ? '重试音乐' : 'Retry music')
    : playing ? (zh ? '关闭音乐' : 'Stop music') : (zh ? '开启音乐' : 'Play music');
  return <button type="button" aria-label={label} title={label} disabled={state==='starting'} aria-pressed={playing} onClick={toggle}
    className="w-9 h-9 rounded-full border border-[#ffd700]/70 bg-black/50 text-[#ffd700] flex items-center justify-center shadow-[0_0_12px_rgba(255,215,0,0.2)] hover:shadow-[0_0_16px_rgba(255,215,0,0.4)] transition-all duration-300">
    {state === 'error' ? <span aria-hidden="true">!</span> :
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <g opacity={playing ? 1 : 0.45}><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></g>
        {!playing && <path d="M3 3l18 18" />}
      </svg>}
  </button>;
}
