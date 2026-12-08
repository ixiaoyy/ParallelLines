const DEFAULT_TRACK_PATH = "static/music/Christmas_List.m4a";

function resolveTrackUrl(src?: string): string {
  if (src) return src;
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}${DEFAULT_TRACK_PATH}`;
}

/** 播放圣诞树原版背景音乐；仅在用户点播放时加载与启动。 */
export async function playWishMusic(src?: string) {
  const audio = new Audio(resolveTrackUrl(src));
  audio.loop = true;
  audio.preload = "auto";
  audio.volume = 0.25;
  try {
    await audio.play();
  } catch (error) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    throw error;
  }
  return () => {
    audio.pause();
    audio.currentTime = 0;
    audio.removeAttribute("src");
    audio.load();
  };
}
