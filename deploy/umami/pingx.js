/* PingX's small privacy adapter. Umami owns collection, sessions and reports. */
(() => {
  const website = '__PINGX_UMAMI_WEBSITE_ID__';
  const origin = 'https://stats.pingxingxian.space';
  const app = document.currentScript?.dataset?.pingxEntry;
  if (globalThis.__pingxUmamiBeforeSend || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(website)) return;

  function excluded() {
    try {
      return navigator.webdriver || navigator.globalPrivacyControl === true ||
        navigator.doNotTrack === '1' || navigator.msDoNotTrack === '1' || window.doNotTrack === '1' ||
        /(?:^|;\s*)px_traffic_exclude=1(?:;|$)/.test(document.cookie);
    } catch {
      return true;
    }
  }

  function route() {
    const { hostname: host, pathname: path, search, hash, protocol } = location;
    if (protocol !== 'https:' || location.port) return null;
    if (host === 'chat.pingxingxian.space')
      return path === '/' && !search && !hash ? ['ai-chat', '/ai-chat', 'AI Chat'] : null;
    if (host === 'tavern.pingxingxian.space')
      return path === '/' && !search && (!hash || hash === '#/home')
        ? ['chatroom', '/chatroom', '多人聊天室'] : null;
    if (/^\/(?:admin|account|auth|oauth|api|login|signin|register|invites?|me|messages|moderation|workspace|new-topic)(?:\/|$)/i.test(path)) return null;
    const main = host === 'pingxingxian.space';
    if (main && path === '/' && app === 'games') return ['games', '/games', '游戏'];
    if (main && (path === '/' || /^\/desk\/?$/.test(path))) return ['desk', '/desk', '工作台'];
    if (host === 'forum.pingxingxian.space' &&
        (path === '/' || /^\/(?:forum|boards|b|topics)(?:\/|$)/.test(path))) {
      const section = /^\/topics\//.test(path) ? '/topic' : /^\/(?:b|boards)\//.test(path) ? '/board' : '';
      return ['forum', '/forum' + section, 'Forum'];
    }
    if (((main || host === 'games.pingxingxian.space') && /^\/(?:games|play)(?:\/|$)/.test(path)) ||
        (host === 'games.pingxingxian.space' && path === '/')) return ['games', '/games', '游戏'];
    if (host === 'tools.pingxingxian.space' && (path === '/' || !search && !hash && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\/?$/i.test(path)))
      return ['tools', '/tools', '工具箱'];
    return null;
  }

  // 聊天只允许一次入口访问。禁止官方脚本监听路由、点击或采集对话标题。
  const entrance = route();
  if (excluded() || !entrance) return;
  const entryOnly = ['ai-chat', 'chatroom'].includes(entrance[0]);
  let sent = false;
  globalThis.__pingxUmamiBeforeSend = (type, data) => {
    const current = route();
    if (type !== 'event' || !data || data.name || excluded() || !current) return false;
    if (entryOnly && (sent || current[0] !== entrance[0])) return false;
    sent = true;
    const [tag, url, title] = current;
    return { website, hostname: location.hostname, url, title, tag };
  };

  const script = document.createElement('script');
  script.src = origin + '/script.js';
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  Object.assign(script.dataset, {
    websiteId: website, hostUrl: origin, beforeSend: '__pingxUmamiBeforeSend',
    excludeSearch: 'true', excludeHash: 'true', doNotTrack: 'true',
    fetchCredentials: 'omit',
  });
  if (entryOnly) {
    script.dataset.autoTrack = 'false';
    script.onload = () => {
      if (excluded() || !route() || sent) return;
      const [tag, url, title] = entrance;
      globalThis.umami?.track({ website, hostname: location.hostname, url, title, tag });
    };
  }
  document.head.append(script);
})();
