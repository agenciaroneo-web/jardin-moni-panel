/* POST /api/evento · pública. Suma 1 al contador del día para armar el embudo del panel.
   Solo acepta estos nombres; no guarda datos personales. */
import { send, cors, readBody, diaAR } from '../lib/http.js';
import { sumarEvento } from '../lib/db.js';

const VALIDOS = ['visita', 'cal_visto', 'cal_iniciado', 'cal_completo', 'whatsapp'];

export default async function handler(req, res) {
  const permitido = cors(req, res);
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method !== 'POST') return send(res, 405, { error: 'usar POST' });
  if (!permitido) return send(res, 403, { error: 'origen no permitido' });
  let b;
  try { b = await readBody(req); } catch { return send(res, 400, { error: 'cuerpo inválido' }); }
  if (!VALIDOS.includes(b.e)) return send(res, 400, { error: 'evento desconocido' });
  try { await sumarEvento(diaAR(), b.e); } catch (e) { console.error('[evento]', e.message); }
  send(res, 200, { ok: true });
}
