import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const website = '11111111-2222-3333-4444-555555555555';
const source = readFileSync(new URL('./pingx.js', import.meta.url), 'utf8');
const production = source.replace('__PINGX_UMAMI_WEBSITE_ID__', website);

function open(url, options = {}) {
  const jobs = [];
  const listeners = {};
  const requests = [];
  const ctx = vm.createContext({
    URLSearchParams, AbortSignal,
    location: new URL(url),
    history: {},
    document: { currentScript: { dataset: { pingxEntry: options.entry } }, cookie: options.cookie ?? '' },
    navigator: options.navigator ?? {},
    localStorage: { getItem: () => options.disabled ? '1' : null },
    window: { frameElement: options.frameElement, addEventListener: (name, fn) => { listeners[name] = fn; } },
    setTimeout: fn => jobs.push(fn),
    fetch: async (url, config) => {
      requests.push({ url, config, ...JSON.parse(config.body) });
      if (options.offline) throw new Error('Network unavailable');
      return { ok: true, json: async () => ({ cache: 'synthetic-cache' }) };
    },
  });
  function navigate(path) { ctx.location = new URL(path, ctx.location); }
  ctx.history.pushState = (_state, _unused, path) => { navigate(path); return 1; };
  ctx.history.replaceState = ctx.history.pushState;
  const run = () => vm.runInContext(options.code ?? production, ctx);
  const flush = () => { while (jobs.length) jobs.shift()(); };
  run();
  flush();
  return { ctx, requests, run, flush, navigate, listeners };
}

test('all seven sites and standalone pages are grouped by fixed page category', () => {
  for (const [url, entry, tag, path] of [
    ['https://pingxingxian.space/', 'desk', 'desk', '/desk'],
    ['https://pingxingxian.space/', 'games', 'games', '/games'],
    ['https://pingxingxian.space/feedback.html#api', undefined, 'desk', '/desk/feedback'],
    ['https://forum.pingxingxian.space/topics/123/private-slug', undefined, 'forum', '/forum/topic'],
    ['https://forum.pingxingxian.space/messages?private=1', undefined, 'forum', '/forum/page'],
    ['https://games.pingxingxian.space/games/illusion-prototype/level2.html', undefined, 'games', '/games/play'],
    ['https://tools.pingxingxian.space/office/excel-formulas', undefined, 'tools', '/tools/page'],
    ['https://pingxingxian.space/resume/builder/SECRET-RESUME', undefined, 'tools', '/tools/resume'],
    ['https://chat.pingxingxian.space/c/SECRET-CHAT', undefined, 'ai-chat', '/ai-chat/conversation'],
    ['https://chat.pingxingxian.space/folders/SECRET-FOLDER', undefined, 'ai-chat', '/ai-chat/page'],
    ['https://tavern.pingxingxian.space/#/room/SECRET-ROOM?via=private.domain', undefined, 'chatroom', '/chatroom/room'],
    ['https://api.pingxingxian.space/console/chat/SECRET-CHAT', undefined, 'model-api', '/model-api/console'],
  ]) {
    const { requests, run, flush } = open(url, { entry });
    run();
    flush();
    assert.equal(requests.length, 1, url);
    const [request] = requests;
    assert.equal(request.url, 'https://stats.pingxingxian.space/api/send');
    assert.equal(request.type, 'event');
    assert.deepEqual(Object.keys(request.payload).sort(), ['hostname', 'tag', 'title', 'url', 'website']);
    assert.equal(request.payload.website, website);
    assert.equal(request.payload.tag, tag);
    assert.equal(request.payload.url, path);
    assert.doesNotMatch(request.config.body, /SECRET-|private[.-]|private=|excel-formulas/);
    assert.equal(request.config.referrerPolicy, 'no-referrer');
    assert.equal(request.config.credentials, 'omit');
    assert.equal(request.config.redirect, 'error');
  }
});

test('direct room visits, room switches and back navigation count; anchors and duplicate notices do not', () => {
  const { ctx, requests, flush, navigate, listeners } = open('https://tavern.pingxingxian.space/#/room/room-one');
  assert.equal(ctx.history.replaceState(null, '', '#/room/room-one/event-id'), 1);
  flush();
  assert.equal(requests.length, 1);
  navigate('#/room/room-two');
  listeners.hashchange();
  listeners.popstate();
  flush();
  navigate('#/room/room-one');
  listeners.popstate();
  flush();
  assert.deepEqual(requests.map(request => request.payload.url), Array(3).fill('/chatroom/room'));
  assert.doesNotMatch(JSON.stringify(requests), /room-one|room-two|event-id/);
});

test('query changes do not count as pages; SPA entry into a different chat or tool does', () => {
  for (const [url, first, second] of [
    ['https://chat.pingxingxian.space/auth', '/c/synthetic-chat', '/c/other-chat'],
    ['https://tools.pingxingxian.space/', '/office/excel-formulas', '/image-generic/bead-pattern'],
  ]) {
    const { ctx, requests, flush } = open(url);
    const initial = requests.length;
    ctx.history.pushState({}, '', first);
    flush();
    ctx.history.replaceState({}, '', first + '?filter=secret');
    flush();
    ctx.history.pushState({}, '', second);
    flush();
    assert.equal(requests.length, initial + 2);
    assert.doesNotMatch(JSON.stringify(requests), /synthetic-chat|other-chat|filter=secret/);
  }
});

test('authorization, invitations, backend URLs and privacy opt-outs never report', () => {
  for (const url of [
    'https://tavern.pingxingxian.space/#/tavern-invite/synthetic',
    'https://tavern.pingxingxian.space/#/tavern-invite-return/synthetic',
    'https://tavern.pingxingxian.space/?loginToken=synthetic',
    'https://tavern.pingxingxian.space/#/room/abc?invite=synthetic',
    'https://chat.pingxingxian.space/auth?code=synthetic',
    'https://chat.pingxingxian.space/c/abc?token=synthetic',
    'https://api.pingxingxian.space/tavern-flux/authorize',
    'https://api.pingxingxian.space/v1/chat/completions',
    'https://pingxingxian.space/resume/auth/native-callback',
    'https://pingxingxian.space/resume/api/attachments/SECRET-RESUME',
    'https://matrix.pingxingxian.space/_matrix/client/',
    'https://forum.pingxingxian.space/admin/analytics',
    'https://forum.pingxingxian.space.example.org/',
  ]) assert.equal(open(url).requests.length, 0, url);
  for (const options of [
    { code: source }, { navigator: { globalPrivacyControl: true } }, { navigator: { doNotTrack: '1' } },
    { navigator: { webdriver: true } }, { cookie: 'px_traffic_exclude=1' }, { disabled: true },
  ]) assert.equal(open('https://tavern.pingxingxian.space/#/room/abc', options).requests.length, 0);
  assert.equal(open('https://games.pingxingxian.space/games/melon/index.html', { frameElement: {} }).requests.length, 0);
});

test('network failure does not throw, retry, or change history behavior', async () => {
  const { ctx, requests, flush } = open('https://chat.pingxingxian.space/c/a', { offline: true });
  await Promise.resolve();
  flush();
  assert.equal(requests.length, 1);
  assert.equal(ctx.history.pushState({}, '', '/c/b'), 1);
  flush();
  assert.equal(requests.length, 2);
});
