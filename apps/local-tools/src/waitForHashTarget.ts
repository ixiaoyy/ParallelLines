const HASH_SCROLL_RETRY_LIMIT = 40;
const HASH_SCROLL_RETRY_DELAY_MS = 50;

// 等待路由对应的异步内容；hash 为目标片段，最多等待两秒，返回目标元素是否已出现。
export function waitForHashTarget(hash: string): Promise<boolean> {
  if (typeof document === "undefined") {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    let attempts = 0;
    const checkTarget = () => {
      // URL 片段可能不是有效选择器，异常时按目标尚未出现处理。
      try {
        if (document.querySelector(hash)) {
          resolve(true);
          return;
        }
      } catch {
        resolve(false);
        return;
      }
      attempts += 1;
      if (attempts >= HASH_SCROLL_RETRY_LIMIT) {
        resolve(false);
        return;
      }
      window.setTimeout(checkTarget, HASH_SCROLL_RETRY_DELAY_MS);
    };
    checkTarget();
  });
}
