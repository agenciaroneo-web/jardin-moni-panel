/* POST /api/estado · con clave. Mueve un lead de columna y manda el evento a Meta la primera vez.
   Cuerpo: { id, status, valor? }  (valor obligatorio para "inscripto": cuota mensual en ARS). */
import { send, readBody, claveOk, texto } from '../lib/http.js';
import { leerLead, actualizarLead } from '../lib/db.js';
import { enviarEvento } from '../lib/meta.js';
import { ESTADOS, EVENTO_DE } from '../lib/estados.js';

export default async function handler(req, res) {
  if (!claveOk(req)) return send(res, 401, { error: 'clave incorrecta' });
  if (req.method !== 'POST') return send(res, 405, { error: 'usar POST' });
  let b;
  try { b = await readBody(req); } catch { return send(res, 400, { error: 'cuerpo inválido' }); }

  const status = texto(b.status, 30);
  if (!ESTADOS.includes(status) || status === 'filtrado') return send(res, 400, { error: 'estado inválido' });
  const valor = Number(String(b.valor || '').replace(/[^\d.]/g, ''));
  if (status === 'inscripto' && !(valor > 0)) return send(res, 400, { error: 'para inscripto falta el valor de la cuota' });

  let lead;
  try { lead = await leerLead(texto(b.id, 64)); } catch (e) { return send(res, 500, { error: e.message }); }
  if (!lead) return send(res, 404, { error: 'no existe ese lead' });

  const ahora = new Date().toISOString();
  lead.status = status;
  lead.historial = (lead.historial || []).concat({ status, fecha: ahora });
  lead.actualizado = ahora;
  if (status === 'inscripto') lead.valor = valor;
  lead.eventos = lead.eventos || {};

  // Evento a Meta: una sola vez por etapa, y no para leads cargados a mano (no vienen de anuncios).
  let capi = { omitido: true };
  const ev = EVENTO_DE[status];
  if (ev && lead.fuente !== 'manual' && !(lead.eventos[ev.nombre] && !String(lead.eventos[ev.nombre]).startsWith('error'))) {
    const custom = { content_name: lead.cta || '', segmento: lead.segmento || '' };
    if (ev.nombre === 'Purchase') { custom.currency = 'ARS'; custom.value = valor; }
    capi = await enviarEvento(ev.nombre, lead, custom, 'system_generated');
    if (!capi.omitido) lead.eventos[ev.nombre] = capi.ok ? ahora : 'error: ' + capi.error;
  }

  try { await actualizarLead(lead); } catch (e) { return send(res, 500, { error: e.message }); }
  delete lead.ip; delete lead.ua;
  send(res, 200, { ok: true, lead, capi: capi.ok ? 'enviado' : (capi.omitido ? 'omitido' : 'error: ' + capi.error) });
}
