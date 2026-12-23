import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const id = '11111111-2222-3333-4444-555555555555';
const source = readFileSync(new URL('./pingx.js', import.meta.url), 'utf8');
const production = source.replace('__PINGX_UMAMI_WEBSITE_ID__', id);

function open(url, { navigator = {}, cookie = '', code = production } = {}) {
  const scripts = [];
  const document = {
    cookie,
    createElement: () => ({ dataset: {} }),
    head: { append: script => scripts.push(script) },
  };
  const ctx = vm.createContext({ location: new URL(url), document, navigator, window: {} });
  vm.runInContext(code, ctx);
  return { scripts, ctx, beforeSend: ctx.__pingxUmamiBeforeSend };
}

test('all canonical projects feed one Umami website under separate tags', () => {
  const entrances = {
    'https://pingxingxian.space/desk/': 'desk',
    'https://forum.pingxingxian.space/forum': 'forum',
    'https://games.pingxingxian.space/': 'games',
    'https://tools.pingxingxian.space/': 'tools',
    'https://tools.pingxingxian.space/office/excel-formulas': 'tools',
    'https://chat.pingxingxian.space/': 'ai-chat',
    'https://tavern.pingxingxian.space/#/home': 'chatroom',
  };
  for (const [url, tag] of Object.entries(entrances)) {
    const { beforeSend, scripts, ctx } = open(url);
    vm.runInContext(production, ctx);
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].src, 'https://stats.pingxingxian.space/script.js');
    assert.equal(scripts[0].referrerPolicy, 'no-referrer');
    const body = beforeSend('event', {});
    assert.equal(body.website, id);
    assert.equal(body.tag, tag);
  }
});

test('chat entry is manual, single-shot, and rechecks the route after script loading', () => {
  for (const site of ['chat', 'tavern']) {
    const { ctx, scripts, beforeSend } = open('https://' + site + '.pingxingxian.space/');
    const sent = [];
    ctx.umami = { track: payload => sent.push(beforeSend('event', payload)) };
    assert.equal(scripts[0].dataset.autoTrack, 'false');
    scripts[0].onload();
    scripts[0].onload();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].tag, site === 'chat' ? 'ai-chat' : 'chatroom');
    const next = open('https://' + site + '.pingxingxian.space/');
    next.ctx.umami = ctx.umami;
    next.ctx.location.hash = '#/room/private-id';
    next.scripts[0].onload();
    assert.equal(sent.length, 1);
  }
});

test('blocks private rooms, chat links, invites, admin, API and unapproved origins', () => {
  for (const address of [
    'https://tavern.pingxingxian.space/#/room/secret!id',
    'https://tavern.pingxingxian.space/?invite=test-secret',
    'https://chat.pingxingxian.space/c/private-id',
    'https://chat.pingxingxian.space/?code=private-code',
    'https://forum.pingxingxian.space/admin/analytics',
    'https://api.pingxingxian.space/console',
    'https://matrix.pingxingxian.space/_matrix/client/',
    'https://forum.pingxingxian.space.example.org/',
  ]) assert.equal(open(address).scripts.length, 0, address);
  assert.equal(open('https://pingxingxian.space/games').beforeSend('event', {}).tag, 'games');
});

test('never sends real URLs, titles, referrers, identities or custom events', () => {
  const { beforeSend, ctx } = open('https://forum.pingxingxian.space/topics/private-like-slug?secret=1#hash');
  const data = { url: '/secret', title: 'Private title', referrer: 'https://private.example/', id: 'private-user' };
  assert.deepEqual(JSON.parse(JSON.stringify(beforeSend('event', data))), {
    website: id, hostname: 'forum.pingxingxian.space', url: '/forum/topic', title: 'Forum', tag: 'forum',
  });
  assert.equal(beforeSend('event', { name: 'tool_download', data }), false);
  assert.equal(beforeSend('identify', data), false);
  ctx.location = new URL('https://forum.pingxingxian.space/messages');
  assert.equal(beforeSend('event', data), false);
});

test('disabled config and browser privacy signals load nothing', () => {
  const url = 'https://forum.pingxingxian.space/';
  for (const example of [
    { code: source }, { navigator: { globalPrivacyControl: true } },
    { navigator: { doNotTrack: '1' } }, { navigator: { webdriver: true } },
    { cookie: 'px_traffic_exclude=1' },
  ]) assert.equal(open(url, example).scripts.length, 0);
});
