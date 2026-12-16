/* Base compartida: Upstash Redis por REST (sin librerías).
   Variables: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
   (o KV_REST_API_URL + KV_REST_API_TOKEN si se conecta desde el Marketplace de Vercel).
   Sin variables y fuera de Vercel usa memoria: solo para probar en la compu. */

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

if (!URL_ && process.env.VERCEL) console.error('[db] Faltan UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN');

const mem = globalThis.__jmMem || (globalThis.__jmMem = { kv: new Map(), z: new Map(), h: new Map() });

function memoria(c) {
  const [op, ...a] = c; const O = op.toUpperCase();
  if (O === 'SET') { mem.kv.set(a[0], String(a[1])); return 'OK'; }
  if (O === 'GET') return mem.kv.has(a[0]) ? mem.kv.get(a[0]) : null;
  if (O === 'MGET') return a.map(k => mem.kv.has(k) ? mem.kv.get(k) : null);
  if (O === 'ZADD') { const z = mem.z.get(a[0]) || new Map(); z.set(a[2], Number(a[1])); mem.z.set(a[0], z); return 1; }
  if (O === 'ZRANGE') { const z = [...(mem.z.get(a[0]) || new Map())].sort((x, y) => x[1] - y[1]).map(x => x[0]); return a.includes('REV') ? z.reverse() : z; }
  if (O === 'HINCRBY') { const h = mem.h.get(a[0]) || {}; h[a[1]] = (h[a[1]] || 0) + Number(a[2]); mem.h.set(a[0], h); return h[a[1]]; }
  if (O === 'HGETALL') { const h = mem.h.get(a[0]) || {}; return Object.entries(h).flatMap(([k, v]) => [k, String(v)]); }
  if (O === 'EXPIRE') return 1;
  throw new Error('comando no soportado en memoria: ' + op);
}

async function pipeline(cmds) {
  if (!URL_) {
    if (process.env.VERCEL) throw new Error('base no configurada');
    return cmds.map(memoria);
  }
  const r = await fetch(URL_.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds.map(c => c.map(String)))
  });
  if (!r.ok) throw new Error('Upstash ' + r.status);
  const out = await r.json();
  return out.map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
const uno = async c => (await pipeline([c]))[0];

/* ---- leads ---- */
export async function guardarLead(l) {
  await pipeline([['SET', 'lead:' + l.id, JSON.stringify(l)], ['ZADD', 'leads', Date.parse(l.creado) || Date.now(), l.id]]);
}
export async function leerLead(id) {
  const v = await uno(['GET', 'lead:' + id]);
  return v ? JSON.parse(v) : null;
}
export async function actualizarLead(l) {
  await uno(['SET', 'lead:' + l.id, JSON.stringify(l)]);
}
export async function listarLeads() {
  const ids = await uno(['ZRANGE', 'leads', '0', '-1', 'REV']);
  if (!ids || !ids.length) return [];
  const vals = await uno(['MGET', ...ids.map(i => 'lead:' + i)]);
  return vals.filter(Boolean).map(v => JSON.parse(v));
}

/* ---- embudo: contadores por día ---- */
export async function sumarEvento(dia, nombre) {
  await pipeline([['HINCRBY', 'embudo:' + dia, nombre, '1'], ['EXPIRE', 'embudo:' + dia, String(400 * 86400)]]);
}
export async function leerEmbudo(dias) {
  const res = await pipeline(dias.map(d => ['HGETALL', 'embudo:' + d]));
  return dias.map((d, i) => {
    const flat = res[i] || [], o = {};
    for (let j = 0; j < flat.length; j += 2) o[flat[j]] = Number(flat[j + 1]);
    return { dia: d, ...o };
  });
}

/* ---- configuración del panel (gasto cargado a mano) ---- */
export async function leerConfig() {
  const v = await uno(['GET', 'config']);
  return v ? JSON.parse(v) : {};
}
export async function guardarConfig(c) {
  await uno(['SET', 'config', JSON.stringify(c)]);
}
