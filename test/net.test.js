// A real room server: started on this computer, joined as the host and as guests.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createRoomState, PROTOCOL_VERSION } from '../src/shared/room-logic.js';
import { planSheet } from '../src/shared/sheet.js';
import { RoomHost } from '../src/main/host.js';

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name); throw e; }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-net-'));

function mkHost(image, options = {}) {
  const state = createRoomState({ id: 'net', name: 'Net', image: { file: 'x', width: 600, height: 400, mime: 'image/jpeg' }, cols: 3, rows: 2, chaos: 1, style: 'classic', seed: 'net', options: { order: 1, ...options } });
  return new RoomHost({ state, image, mediaDir: path.join(tmp, 'media') });
}
class Peer {
  constructor(url) {
    this.msgs = []; this.bin = { 1: [], 2: [], 3: [] }; this.waits = []; this.closed = null;
    this.ws = new WebSocket(url);
    this.ws.on('message', (d, isBin) => {
      if (isBin) this.bin[d[0]].push(d.subarray(d[0] === 3 ? 9 : 1));
      else this.msgs.push(JSON.parse(d));
      for (const w of [...this.waits]) if (w.test()) { this.waits.splice(this.waits.indexOf(w), 1); w.res(); }
    });
    this.ws.on('close', (code) => { this.closed = code; });
    this.ws.on('error', () => {});
  }
  until(test, ms = 8000) {
    return new Promise((res, rej) => {
      if (test()) { res(); return; }
      const t = setTimeout(() => rej(new Error('timed out: ' + test)), ms);
      this.waits.push({ test, res: () => { clearTimeout(t); res(); } });
    });
  }
  async open() { if (this.ws.readyState !== 1) await new Promise((r, j) => { this.ws.once('open', r); this.ws.once('close', (c) => j(new Error('closed ' + c))); }); return this; }
  send(m) { this.ws.send(JSON.stringify(m)); }
  async hello(name, proto = PROTOCOL_VERSION) { await this.open(); this.send({ t: 'hello', proto, name, color: '#112233' }); return this; }
  got(t) { return this.msgs.filter((m) => m.t === t); }
  size(k) { return this.bin[k].reduce((n, b) => n + b.length, 0); }
}
const hostUrl = async (h) => `ws://127.0.0.1:${await h.startLocal()}/?k=${h.localKey}`;
const lanUrl = async (h) => `ws://127.0.0.1:${(await h.startLan(0)).port}/`;

console.log('Room server');

await test('the picture and the back side arrive intact, with chat in between', async () => {
  const data = crypto.randomBytes(3e6 + 7), back = crypto.randomBytes(1e5);
  const h = mkHost({ mime: 'image/png', data, back });
  try {
    const me = await new Peer(await hostUrl(h)).hello('Host');
    const g = await new Peer(await lanUrl(h)).hello('Guest');
    await g.until(() => g.size(1) === data.length && g.size(2) === back.length);
    assert.ok(Buffer.concat(g.bin[1]).equals(data) && Buffer.concat(g.bin[2]).equals(back));
    const w = g.got('welcome')[0], im = g.got('image')[0];
    assert.deepEqual([w.host, im.mime, im.size, im.backSize], [false, 'image/png', data.length, back.length]);
    assert.ok(!('meta' in w.state), 'the private notes of the host are not sent');
    await me.until(() => me.got('welcome').length === 1 && me.got('welcome')[0].host);
    g.send({ t: 'hello', proto: PROTOCOL_VERSION, name: 'Again' }); // a repeated hello does not send the picture again
    await wait(100);
    assert.equal(g.got('welcome').length, 1);
  } finally { h.close(); }
});

await test('a slow guest is not dropped and does not slow the others down', async () => {
  const data = crypto.randomBytes(45e6);
  const h = mkHost({ mime: 'video/mp4', data, back: null });
  try {
    const me = await new Peer(await hostUrl(h)).hello('Host');
    const slow = await new Peer(await lanUrl(h)).open();
    slow.ws._socket.pause(); // reads nothing
    slow.send({ t: 'hello', proto: PROTOCOL_VERSION, name: 'Slow' });
    await me.until(() => me.got('players').some((m) => m.players.length === 2));
    for (let i = 0; i < 30; i++) { me.send({ t: 'chat', text: 'msg ' + i }); me.send({ t: 'cursor', table: 'main', x: i, y: i }); }
    await me.until(() => me.got('chat').length === 30);
    await wait(200);
    const c = [...h.clients.values()].find((x) => x.name === 'Slow');
    assert.ok(c.bulk <= 60000, `only one chunk is queued, not the whole picture: ${c.bulk}`);
    assert.equal(slow.closed, null);
    slow.ws._socket.resume();
    await slow.until(() => slow.size(1) === data.length, 20000);
    assert.equal(slow.got('chat').length, 30);
  } finally { h.close(); }
});

await test('wrong version, wrong key, a silent client and malformed requests', async () => {
  const h = mkHost({ mime: 'image/png', data: Buffer.from('abc'), back: null });
  try {
    const lan = await lanUrl(h);
    const old = await new Peer(lan).hello('Old', PROTOCOL_VERSION - 1);
    await old.until(() => old.got('error').some((m) => m.fatal));
    const url = await hostUrl(h);
    for (const u of [url.replace(/k=.*/, 'k=00'), url.replace(/\?k=.*/, ''), url.replace(/\/\?k=.*/, '//')]) {
      const p = new Peer(u);
      await wait(120);
      assert.equal(p.closed, 1008, u);
    }
    const g = await new Peer(lan).hello('Guest');
    await g.until(() => g.got('welcome').length);
    for (const bad of ['{', '[]', '5', '{"t":5}', '{"t":"constructor"}', '{"t":"place","items":[null,5,{"gid":"__proto__"}]}', '{"t":"batch","tables":[null],"items":"x"}', '{"t":"flip","gids":[{},null]}', '{"t":"options","patch":[]}', '{"t":"tableUpdate"}', '{"t":"mediaGet","mid":"../../x"}']) g.ws.send(bad);
    g.send({ t: 'chat', text: 'still alive' });
    await g.until(() => g.got('chat').length === 1);
    assert.equal(h.clients.size, 1);
  } finally { h.close(); }
});

await test('music: a file reaches the other player, a bad link does not crash the server', async () => {
  const h = mkHost({ mime: 'image/png', data: Buffer.from('abc'), back: null }, { musicPrice: 0 });
  try {
    const me = await new Peer(await hostUrl(h)).hello('Host');
    const g = await new Peer(await lanUrl(h)).hello('Guest');
    await g.until(() => g.got('welcome').length);
    const track = crypto.randomBytes(700000);
    me.send({ t: 'mediaBegin', size: track.length, mime: 'audio/mpeg', title: 'Song', req: 1 });
    await me.until(() => me.got('mediaAck').length);
    const { mid, chunk } = me.got('mediaAck')[0];
    for (let o = 0; o < track.length; o += chunk) me.send({ t: 'mediaChunk', mid, data: track.subarray(o, o + chunk).toString('base64') });
    me.send({ t: 'mediaEnd', mid });
    await g.until(() => g.got('jukebox').some((m) => m.current?.mid === mid));
    g.send({ t: 'mediaGet', mid });
    await g.until(() => g.size(3) === track.length);
    assert.ok(Buffer.concat(g.bin[3]).equals(track));
    for (let i = 0; i < 10; i++) g.send({ t: 'mediaGet', mid });
    await wait(300);
    assert.equal(g.got('mediaData').length, 3, 'one track cannot be downloaded over and over');
    g.send({ t: 'jbAddUrl', url: 'https://x.test/100%.mp3' });
    await g.until(() => g.got('jukebox').some((m) => m.queue.some((q) => q.title === '100%.mp3')));
  } finally { h.close(); }
});

await test("another player's pocket is closed, the host can undo the moves of a guest and kick them", async () => {
  const h = mkHost({ mime: 'image/png', data: Buffer.from('abc'), back: null });
  try {
    const me = await new Peer(await hostUrl(h)).hello('Host');
    const g = await new Peer(await lanUrl(h)).hello('Guest');
    await g.until(() => g.got('welcome').length);
    me.send({ t: 'tableCreate', table: { name: 'Pocket', pocket: 'Host' }, req: 1 });
    await me.until(() => me.got('tableCreated').length);
    const pocket = me.got('tableCreated')[0].id;
    const [a, b] = Object.values(h.room.s.groups);
    me.send({ t: 'place', items: [{ gid: a.id, table: pocket, x: 0, y: 0, rot: 0 }] });
    await me.until(() => h.room.s.groups[a.id].table === pocket);
    g.send({ t: 'batch', tables: [], items: [{ gid: a.id, table: 'main', x: 5, y: 5, rot: 0 }, { gid: b.id, table: pocket, x: 5, y: 5, rot: 0 }], req: 2 });
    await g.until(() => g.got('batchDone').length);
    assert.equal(h.room.s.groups[a.id].table, pocket);
    assert.equal(h.room.s.groups[b.id].table, 'main');
    const x0 = h.room.s.groups[b.id].x;
    g.send({ t: 'place', items: [{ gid: b.id, table: 'main', x: x0 + 200, y: b.y, rot: 0 }], release: true });
    await g.until(() => Math.abs(h.room.s.groups[b.id].x - x0) > 50);
    const gid = me.got('players').at(-1).players.find((p) => p.name === 'Guest').id;
    g.send({ t: 'kick', id: gid });
    await g.until(() => g.got('denied').length);
    me.send({ t: 'revert', id: gid });
    await me.until(() => Math.abs(h.room.s.groups[b.id].x - x0) < 1);
    me.send({ t: 'kick', id: gid });
    await wait(300);
    assert.ok(g.got('kicked').length === 1 && g.closed !== null);
  } finally { h.close(); }
});

fs.rmSync(tmp, { recursive: true, force: true });
await test('a puzzle of many pictures lets in only versions that can cut it', async () => {
  const plan = planSheet([{ w: 300, h: 200 }, { w: 200, h: 300 }], 24);
  const state = createRoomState({ id: 'net', name: 'Net', image: { file: 'x', width: plan.width, height: plan.height, mime: 'image/jpeg' }, cols: plan.count, rows: 1, parts: plan.parts, chaos: 1, style: 'classic', seed: 'net' });
  const h = new RoomHost({ state, image: { mime: 'image/png', data: crypto.randomBytes(100), back: null }, mediaDir: path.join(tmp, 'media') });
  try {
    const old = await new Peer(await hostUrl(h)).hello('Old');
    await old.until(() => old.got('error').length);
    assert.match(old.got('error')[0].text, /many pictures/);
    const now = await new Peer(await hostUrl(h)).open();
    now.send({ t: 'hello', proto: PROTOCOL_VERSION, sheets: 1, name: 'New', color: '#112233' });
    await now.until(() => now.got('welcome').length);
    assert.equal(now.got('welcome')[0].state.puzzle.parts.length, 2);
  } finally { await (h.stop?.() ?? h.close?.()); }
});

await test('hidden names: nobody gets the real name or card; sticky: each player is told what is in hand', async () => {
  const state = createRoomState({ id: 'anon', name: 'Anon', image: { file: 'x', width: 600, height: 400, mime: 'image/jpeg' }, cols: 6, rows: 4, chaos: 1, style: 'classic', seed: 'anon', options: { anon: true, sticky: true } });
  const h = new RoomHost({ state, image: { mime: 'image/png', data: crypto.randomBytes(100), back: null }, mediaDir: path.join(tmp, 'media') });
  try {
    const url = await hostUrl(h), a = await new Peer(url).hello('Realname'), b = await new Peer(url).hello('Other');
    await b.until(() => b.got('welcome').length);
    b.send({ t: 'profile', name: 'Realname2', color: '#123456' });
    b.send({ t: 'chat', text: 'hi' });
    await a.until(() => a.got('chat').length);
    assert.ok(!/Realname|Other/.test(JSON.stringify([...a.got('players'), ...b.got('players'), ...a.got('system'), ...a.got('chat'), ...b.got('welcome')])));
    a.send({ t: 'grab', gids: ['g0', 'g1', 'g2'], req: 1 });
    await a.until(() => a.got('grabbed').length && a.got('sticky').length);
    assert.deepEqual([a.got('grabbed')[0].denied, a.got('grabbed')[0].why, a.got('sticky')[0].pids], [['g2'], 'sticky', [0, 1]]);
    assert.equal(b.got('sticky').length, 0);
  } finally { await (h.stop?.() ?? h.close?.()); }
});

console.log(`\nAll tests passed: ${passed}`);
process.exit(0);
