/* POST /api/lead · pública, la llama la landing al terminar el calificador.
   Guarda el lead y, si está calificado, manda Lead por CAPI con el mismo event_id del píxel.
   Si algo falla igual responde 200: la persona sigue al WhatsApp. */
import crypto from 'node:crypto';
import { send, cors, readBody, ipDe, texto } from '../lib/http.js';
import { guardarLead } from '../lib/db.js';
import { enviarEvento } from '../lib/meta.js';

const CAMPOS = ['nombre', 'telefono', 'edad_nino', 'segmento', 'zona', 'barrio','horario_necesario', 'inicio', 'consulta',
  'motivo', 'cta', 'utm_source', 'utm_campaign', 'utm_adset', 'utm_ad', 'fbp', 'fbc'];
const MOTIVOS = ['calificado', 'edad fuera de rango', 'otra zona', 'horario fuera de rango', 'solo averiguando'];

export default async function handler(req, res) {
  const permitido = cors(req, res);
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method !== 'POST') return send(res, 405, { error: 'usar POST' });
  if (!permitido) return send(res, 403, { error: 'origen no permitido' });

  let b;
  try { b = await readBody(req); } catch { return send(res, 400, { error: 'cuerpo inválido' }); }
  if (b.web) return send(res, 200, { ok: true }); // campo trampa para bots

  const lead = {};
  CAMPOS.forEach(c => { lead[c] = texto(b[c], c === 'consulta' ? 1000 : 200); });
  if (!lead.nombre || lead.telefono.replace(/\D/g, '').length < 8) return send(res, 400, { error: 'faltan nombre o teléfono' });
  if (!MOTIVOS.includes(lead.motivo)) lead.motivo = 'calificado';

  const ahora = new Date().toISOString();
  lead.id = crypto.randomUUID();
  lead.event_id = /^[\w-]{8,64}$/.test(String(b.event_id || '')) ? b.event_id : crypto.randomUUID();
  lead.fuente = 'landing';
  lead.status = lead.motivo === 'calificado' ? 'nuevo' : 'filtrado';
  lead.creado = ahora;
  lead.historial = [{ status: lead.status, fecha: ahora }];
  lead.ip = ipDe(req);
  lead.ua = texto(req.headers['user-agent'], 400);
  lead.url = texto(b.url, 500);
  lead.eventos = {};

  let capi = { omitido: true };
  if (lead.motivo === 'calificado') {
    capi = await enviarEvento('Lead', lead, { content_name: lead.cta, segmento: lead.segmento }, 'website');
    if (!capi.omitido) lead.eventos.Lead = capi.ok ? ahora : 'error: ' + capi.error;
  }

  let guardado = true;
  try { await guardarLead(lead); } catch (e) { guardado = false; console.error('[lead] no se guardó', e.message); }

  send(res, 200, { ok: true, guardado, capi: capi.ok ? 'enviado' : (capi.omitido ? 'omitido' : 'error') });
}
