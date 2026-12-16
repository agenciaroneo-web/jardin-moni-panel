/* POST /api/config · con clave. Guarda el gasto en anuncios cargado a mano para calcular el costo por lead.
   Cuerpo: { gasto, gasto_desde (AAAA-MM-DD), gasto_hasta (AAAA-MM-DD, opcional) } */
import { send, readBody, claveOk } from '../lib/http.js';
import { leerConfig, guardarConfig } from '../lib/db.js';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export default async function handler(req, res) {
  if (!claveOk(req)) return send(res, 401, { error: 'clave incorrecta' });
  if (req.method !== 'POST') return send(res, 405, { error: 'usar POST' });
  let b;
  try { b = await readBody(req); } catch { return send(res, 400, { error: 'cuerpo inválido' }); }
  const c = await leerConfig();
  const gasto = Number(String(b.gasto || '').replace(/[^\d.]/g, ''));
  c.gasto = gasto > 0 ? gasto : 0;
  c.gasto_desde = FECHA.test(b.gasto_desde || '') ? b.gasto_desde : '';
  c.gasto_hasta = FECHA.test(b.gasto_hasta || '') ? b.gasto_hasta : '';
  c.actualizado = new Date().toISOString();
  try { await guardarConfig(c); } catch (e) { return send(res, 500, { error: e.message }); }
  send(res, 200, { ok: true, config: c });
}
