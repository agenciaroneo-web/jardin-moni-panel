import crypto from 'node:crypto';

/* Respuesta JSON sin caché. */
export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  if (data === undefined) { res.end(); return; }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

/* Orígenes que pueden escribir (la landing). LANDING_ORIGIN = "https://usuario.github.io,https://otro.dominio".
   Sin la variable acepta cualquiera (solo para probar). Devuelve false si el origen no está permitido. */
export function cors(req, res) {
  const permitidos = (process.env.LANDING_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  const o = req.headers.origin || '';
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (!permitidos.length) { res.setHeader('Access-Control-Allow-Origin', '*'); return true; }
  res.setHeader('Vary', 'Origin');
  if (o && permitidos.includes(o)) { res.setHeader('Access-Control-Allow-Origin', o); return true; }
  return false;
}

/* Cuerpo como objeto. Acepta JSON enviado como application/json o text/plain (sin preflight). */
export async function readBody(req) {
  let b = req.body;
  if (b === undefined) {
    b = await new Promise((ok, ko) => {
      let s = '';
      req.on('data', c => { s += c; if (s.length > 20000) { ko(new Error('cuerpo demasiado grande')); req.destroy(); } });
      req.on('end', () => ok(s));
      req.on('error', ko);
    });
  }
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') b = b ? JSON.parse(b) : {};
  return b && typeof b === 'object' ? b : {};
}

/* Clave del panel: header x-panel-key contra PANEL_SECRET (nunca escrita en el repo).
   Admite varias claves separadas por coma (una para la agencia, otra para Moni). */
export function claveOk(req) {
  const claves = (process.env.PANEL_SECRET || '').split(',').map(s => s.trim()).filter(Boolean);
  const k = Buffer.from(String(req.headers['x-panel-key'] || ''));
  if (!claves.length || !k.length) return false;
  return claves.some(s => { const a = Buffer.from(s); return a.length === k.length && crypto.timingSafeEqual(a, k); });
}

export function ipDe(req) {
  return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '';
}

/* Fecha del día en Argentina (UTC-3), AAAA-MM-DD. */
export function diaAR(ms) {
  return new Date((ms || Date.now()) - 3 * 3600e3).toISOString().slice(0, 10);
}

export function texto(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max || 200);
}
