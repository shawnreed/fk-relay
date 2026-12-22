// FK Relay - Giraffe iframe app.
// Takes SDK calls posted from the Giraffe page it sits in and runs them through the
// iframe SDK (rpc.invoke), the same procedures the removed console loadGiJs() reached.
// Protocol (parent -> app):  { fkRelay: 1, id, op: 'ping' | 'call' | 'run' | 'state', ... }
//                (app -> parent):  { fkRelayReply: 1, id, ok, result | error, ms, logs? }
import { rpc, giraffeState, getProjector } from '@gi-nx/iframe-sdk';

const VERSION = '1.1.0';
const STATE_KEYS = ['projectOrigin', 'mapView', 'selectedProjectApp', 'project', 'projects',
  'selected', 'rawSections', 'bakedSections', 'mapSelectCoord', 'lensSelection'];

const stats = { calls: 0, errors: 0, last: null };
const recent = [];

function allowedOrigin(origin) {
  try {
    const h = new URL(origin).hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === 'giraffe.build' || h.endsWith('.giraffe.build');
  } catch { return false; }
}

function serializeError(e) {
  if (!e) return { message: String(e) };
  if (typeof e !== 'object') return { message: String(e) };
  const out = { name: e.name, message: e.message || String(e) };
  for (const k of ['code', 'data', 'remote', 'cause']) if (e[k] !== undefined) {
    try { out[k] = JSON.parse(JSON.stringify(e[k])); } catch { out[k] = String(e[k]); }
  }
  if (e.stack) out.stack = String(e.stack).split('\n').slice(0, 6).join('\n');
  return out;
}

// Structured clone drops nothing we need, but some SDK results carry functions or cycles.
function cloneable(v) {
  try { structuredClone(v); return v; } catch {
    try { return JSON.parse(JSON.stringify(v)); } catch { return String(v); }
  }
}

// gi inside the app: any gi.foo(...args) becomes rpc.invoke('foo', args).
const gi = new Proxy({}, {
  get(_t, k) {
    if (typeof k !== 'string' || k === 'then' || !/^[a-z][A-Za-z0-9]*$/.test(k)) return undefined;
    if (k === 'state') return (key) => giraffeState.get(key);
    if (k === 'getProjector') return getProjector;
    return (...args) => rpc.invoke(k, args);
  }
});

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

async function handle(msg) {
  switch (msg.op) {
    case 'ping':
      return { app: 'fk-relay', version: VERSION, origin: location.origin,
               projectOrigin: giraffeState.get('projectOrigin') || null, stats };
    case 'state': {
      const keys = msg.keys && msg.keys.length ? msg.keys : STATE_KEYS;
      const out = {};
      for (const k of keys) out[k] = giraffeState.get(k);
      return out;
    }
    case 'call':
      if (typeof msg.method !== 'string' || !msg.method) throw new Error('call needs a method name');
      return await rpc.invoke(msg.method, Array.isArray(msg.args) ? msg.args : []);
    case 'run': {
      // Runs a whole script here, with gi, state and log in scope. The script's return value is the result.
      const logs = [];
      const log = (...a) => logs.push(a.map(x => typeof x === 'string' ? x : safeJson(x)).join(' '));
      const fn = new AsyncFunction('gi', 'state', 'getProjector', 'log', String(msg.code || ''));
      const result = await fn(gi, (k) => giraffeState.get(k), getProjector, log);
      return { result, logs };
    }
    default:
      throw new Error('unknown op ' + msg.op);
  }
}

function safeJson(x) { try { return JSON.stringify(x); } catch { return String(x); } }

window.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object' || msg.fkRelay !== 1) return;
  if (event.source !== window.parent) return;          // only the Giraffe page that hosts this panel
  if (!allowedOrigin(event.origin)) return;
  const t0 = performance.now();
  let reply;
  try {
    const result = await handle(msg);
    reply = { fkRelayReply: 1, id: msg.id, ok: true, result: cloneable(result) };
  } catch (e) {
    stats.errors++;
    reply = { fkRelayReply: 1, id: msg.id, ok: false, error: serializeError(e) };
  }
  reply.ms = Math.round(performance.now() - t0);
  if (msg.op !== 'ping') {
    stats.calls++;
    stats.last = { op: msg.op, method: msg.method || null, ok: reply.ok, ms: reply.ms, at: new Date().toISOString() };
    recent.unshift(stats.last); recent.length = Math.min(recent.length, 12);
    render();
  }
  try { event.source.postMessage(reply, event.origin); }
  catch (e) {
    event.source.postMessage({ fkRelayReply: 1, id: msg.id, ok: false, ms: reply.ms,
      error: { message: 'result could not be sent back: ' + (e && e.message) } }, event.origin);
  }
});

// ---- panel UI ----
function render() {
  const el = document.getElementById('status');
  if (!el) return;
  const origin = giraffeState.get('projectOrigin');
  el.innerHTML = `
    <div class="row"><span class="dot ${origin ? 'on' : ''}"></span>
      <b>FK Relay</b> <span class="muted">v${VERSION}</span></div>
    <div class="muted">${origin ? 'Connected to this project' : 'Waiting for Giraffe'}</div>
    <div class="kv"><span>Calls</span><b>${stats.calls}</b><span>Errors</span><b>${stats.errors}</b></div>
    <ol class="recent">${recent.map(r =>
      `<li class="${r.ok ? '' : 'bad'}">${r.method || r.op}<span>${r.ms} ms</span></li>`).join('')}</ol>
    <p class="note">Leave this panel open while Claude works in this project.</p>`;
}
giraffeState.addListener(['projectOrigin'], render);
document.addEventListener('DOMContentLoaded', render);
render();
