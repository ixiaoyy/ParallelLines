/** 创建一段本地合成的音乐盒循环；只在用户点播放时调用。 */
export async function playWishMusic() {
  const audio = new AudioContext();
  try {
    await audio.resume();
  } catch (error) {
    await audio.close();
    throw error;
  }
  const line = [64, 67, 71, 74, 72, 67, 64, 67, 62, 66, 69, 72, 71, 67, 66, 62, 60, 64, 67, 71, 69, 64, 62, 67];
  const out = audio.createGain();
  out.gain.value = 0.24;
  out.connect(audio.destination);
  const beat = 0.48;
  let next = audio.currentTime + 0.06;
  let step = 0;
  const plan = () => {
    // 后台定时器被节流时不补播过期音符，避免回到页面瞬间创建大量振荡器。
    if (next < audio.currentTime) next = audio.currentTime + 0.02;
    while (next < audio.currentTime + 0.35) {
      const note = line[step % line.length];
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
      envelope.gain.setValueAtTime(0.001, next);
      envelope.gain.exponentialRampToValueAtTime(0.22, next + 0.025);
      envelope.gain.exponentialRampToValueAtTime(0.001, next + 1.35);
      oscillator.connect(envelope).connect(out);
      oscillator.start(next);
      oscillator.stop(next + 1.4);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
      next += beat * (step % 4 === 3 ? 1.8 : 1);
      step++;
    }
  };
  plan();
  const timer = window.setInterval(plan, 150);
  return () => { window.clearInterval(timer); void audio.close(); };
}
