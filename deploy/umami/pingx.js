/* PingX 只在浏览器内识别页面；Umami 负责会话、存储和报表。 */
(() => {
  const website = '__PINGX_UMAMI_WEBSITE_ID__';
  const entry = document.currentScript?.dataset?.pingxEntry;
  const hostname = location.hostname;
  const supported = /^(?:(?:forum|games|tools|chat|tavern|api)\.)?pingxingxian\.space$/;
  if (location.protocol !== 'https:' || location.port || !supported.test(hostname) ||
      globalThis.__pingxUmamiInstalled || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(website)) return;

  function excluded() {
    try {
      return navigator.webdriver || navigator.globalPrivacyControl === true ||
        navigator.doNotTrack === '1' || navigator.msDoNotTrack === '1' || window.doNotTrack === '1' ||
        window.name === 'umami.disabled' || Boolean(localStorage.getItem('umami.disabled')) ||
        /(?:^|;\s*)px_traffic_exclude=1(?:;|$)/.test(document.cookie);
    } catch {
      return true;
    }
  }

  // URL、房间/会话键只用于本地识别和去重；返回给采集层的始终是固定页面类型。
  const authorization = query => [...new URLSearchParams(query).keys()].some(key =>
    /^(?:code|state|error|logintoken|access_token|id_token|token|invite|invite_token|tavern_invite)$/i.test(key));

  function route() {
    const path = location.pathname.replace(/\/+$/, '') || '/';
    if (/^\/(?:api|auth|oauth|login|log-in|signin|signup|register|reset|invites?)(?:\/|$)/i.test(path) ||
        authorization(location.search)) return;
    const subdomain = hostname.split('.').at(-3);
    if (subdomain === 'tavern') {
      if (path !== '/') return;
      const queryAt = location.hash.indexOf('?');
      if (queryAt >= 0 && authorization(location.hash.slice(queryAt + 1))) return;
      const hash = (queryAt < 0 ? location.hash : location.hash.slice(0, queryAt)).replace(/\/+$/, '');
      if (!hash || hash === '#/home') return ['chatroom', '/chatroom', '多人聊天室', '/'];
      const room = /^#\/room\/([^/]+)(?:\/[^/]+)?$/.exec(hash);
      if (room) return ['chatroom', '/chatroom/room', '房间', room[1]];
      if (/^#\/(?:directory|settings|group\/[^/]+|user\/[^/]+)$/.test(hash))
        return ['chatroom', '/chatroom/page', '聊天室页面', hash];
      return;
    }
    if (subdomain === 'chat') {
      if (/^#(?:\/?(?:invite|auth|oauth|login)|access_token=|id_token=)/i.test(location.hash)) return;
      if (path === '/' || path === '/home') return ['ai-chat', '/ai-chat', 'AI Chat', '/'];
      if (/^\/(?:c|s)\/[^/]+$/.test(path)) return ['ai-chat', '/ai-chat/conversation', 'AI 会话', path];
      if (/^\/(?:workspace|admin|notes|channels|automations|calendar|folders|playground|gemini-live|watch)(?:\/|$)/.test(path))
        return ['ai-chat', '/ai-chat/page', 'AI Chat 页面', path];
      return;
    }
    if (subdomain === 'api') {
      if (/^\/(?:console(?:\/[^/]+(?:\/[^/]+)?)?)$/.test(path))
        return ['model-api', '/model-api/console', '模型网关控制台', path];
      if (/^\/(?:|pricing|about|user-agreement|privacy-policy|chat2link)$/.test(path))
        return ['model-api', '/model-api', '模型网关', path];
      return;
    }
    if (/^\/resume(?:\/|$)/.test(path)) {
      // 简历独立应用归工具箱；只统计实际业务路由，不统计授权回调、文件或公开分享令牌。
      if ((!subdomain || subdomain === 'tools') &&
          /^\/resume(?:\/(?:dashboard|builder|agent|resume-templates|ats-checker)(?:\/.*)?)?$/.test(path))
        return ['tools', '/tools/resume', '简历工具', path];
      return;
    }
    if (subdomain === 'tools') {
      if (path === '/') return ['tools', '/tools', '工具箱', path];
      if (/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/i.test(path))
        return ['tools', '/tools/page', '工具箱页面', path];
      return;
    }
    if (subdomain === 'games' || !subdomain) {
      if (path === '/desk' || path === '/' && !subdomain && entry === 'desk')
        return ['desk', '/desk', '工作台', '/desk'];
      if (path === '/' || path === '/games') return ['games', '/games', '游戏', path];
      // 同源 iframe 里的游戏本体由外层游戏页计数，避免打开一次算两次。
      if (path.startsWith('/games/') && window.frameElement) return;
      if (/^\/(?:games|play|dongjing|parallel-life|wish-tree|game-library-transfer)(?:\/|$)/.test(path))
        return ['games', '/games/play', '游戏页面', path];
      if (path === '/feedback.html') return ['desk', '/desk/feedback', '平行线反馈', path];
      if (/^\/tools\/(?:excel-formulas|bead-pattern|list-compare)$/.test(path))
        return ['tools', '/tools/page', '工具箱页面', path];
    }
    if (subdomain === 'forum' || !subdomain) {
      if (path === '/' || path === '/forum') return ['forum', '/forum', '圈子', path];
      if (/^\/(?:topics|t|p)\/[^/]+/.test(path)) return ['forum', '/forum/topic', '圈子主题', path];
      if (path === '/boards' || /^\/b\/[^/]+$/.test(path)) return ['forum', '/forum/board', '圈子版块', path];
      if (/^\/(?:space|members|users|search|events|new-topic|messages|account|moderation|email-preferences)(?:\/|$)/.test(path))
        return ['forum', '/forum/page', '圈子页面', path];
    }
  }

  if (excluded()) return;
  globalThis.__pingxUmamiInstalled = true;
  let lastPage;
  let timer;
  let cache;
  let disabled = false;

  async function report(tag, url, title) {
    // 直接使用 Umami 的页面浏览接口，明确禁止 Referer、凭据和重定向。原始页面数据不进入请求。
    try {
      const response = await fetch('https://stats.pingxingxian.space/api/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-umami-website-id': website,
          'x-umami-hostname': hostname,
          ...(cache ? { 'x-umami-cache': cache } : {}),
        },
        body: JSON.stringify({ type: 'event', payload: { website, hostname, url, title, tag } }),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        keepalive: true,
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return;
      const receipt = await response.json();
      disabled ||= receipt?.disabled === true;
      if (typeof receipt?.cache === 'string') cache = receipt.cache;
    } catch {
      // 统计失败不影响业务，也不重试，避免同一次浏览重复入库。
    }
  }

  function capture() {
    timer = undefined;
    const match = route();
    const page = match && match.join('\n');
    if (!page || disabled || excluded()) {
      lastPage = undefined;
      return;
    }
    if (page === lastPage) return;
    lastPage = page;
    void report(match[0], match[1], match[2]);
  }

  function schedule() {
    // 同一次路由的 history 和 hash 通知合并；查询参数、页面标题和聊天更新不触发浏览。
    if (timer === undefined) timer = setTimeout(capture, 0);
  }

  for (const method of ['pushState', 'replaceState']) {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      schedule();
      return result;
    };
  }
  window.addEventListener('popstate', schedule);
  window.addEventListener('hashchange', schedule);
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      // 浏览器用往返缓存恢复旧文档时没有重新执行脚本，但用户确实回到了该页面。
      lastPage = undefined;
      schedule();
    }
  });
  schedule();
})();
