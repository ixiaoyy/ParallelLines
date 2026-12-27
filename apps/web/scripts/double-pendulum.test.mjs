import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {aim, DT, INITIAL, SIZE, energy, positions, step} from '../public/games/double-pendulum/physics.js';

test('stable 45-second physics preserves both arm lengths and energy', () => {
  let s=[...INITIAL];
  for(let i=0;i<Math.round(45/DT);i++){s=step(s);assert.ok(s.every(Number.isFinite))}
  const {first,second}=positions(s);
  assert.ok(Math.hypot(second.x-positions(INITIAL).second.x,second.y-positions(INITIAL).second.y)>1);
  assert.ok(Math.abs(Math.hypot(first.x-SIZE.x,first.y-SIZE.y)-SIZE.length)<1e-10);
  assert.ok(Math.abs(Math.hypot(second.x-first.x,second.y-first.y)-SIZE.length)<1e-10);
  assert.ok(Math.abs(energy(s)-energy(INITIAL))<.0001);
});
test('aim establishes a zero-velocity launch; equilibrium remains still', () => {
  const s=[0,0,3,4], a=aim(s,0,SIZE.x+100,SIZE.y);
  assert.ok(Math.abs(a[0]-Math.PI/2)<1e-12);
  assert.deepEqual(a.slice(1),[0,0,0]);
  assert.deepEqual(aim(s,1,SIZE.x,SIZE.y+SIZE.length),[0,0,0,0]);
  assert.deepEqual(step([0,0,0,0]),[0,0,0,0]);
});

test('entry path and formal compressed cover agree with catalog metadata', () => {
  const root = new URL('../../../',import.meta.url);
  const file = (name)=>readFileSync(new URL(name,root));
  const url='/games/double-pendulum/index.html';
  const cover='catalog/2026-11-30-v1/covers/double-pendulum.webp';
  assert.match(file('apps/web/public'+url).toString('utf8'),/<title>双摆：光迹画室/);
  for(const name of ['apps/api/alembic/versions/0118_add_double_pendulum.py','apps/api/app/services/catalog_destination.py']) {
    assert.ok(file(name).toString('utf8').includes(url));
  }
  for(const name of ['apps/api/scripts/upload_static_web_assets.py','apps/web/src/features/catalog/coverManifest.ts','apps/web/src/features/catalog/coverAspectManifest.ts']) {
    assert.ok(file(name).toString('utf8').includes(cover));
  }
  const bytes=file('static/web/'+cover);
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.ok(bytes.length>1000&&bytes.length<150000);
});
