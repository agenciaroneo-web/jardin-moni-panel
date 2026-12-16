/* /api/leads · con clave (header x-panel-key).
   GET  → leads + embudo de los últimos días + configuración (gasto).
   POST → agrega un lead a mano (DM, referido, llamada): fuente "manual", no cuenta en el costo por lead. */
import crypto from 'node:crypto';
import { send, readBody, claveOk, diaAR, texto } from '../lib/http.js';
import { listarLeads, guardarLead, leerEmbudo, leerConfig } from '../lib/db.js';
import { metaConfigurado } from '../lib/meta.js';

export default async function handler(req, res) {
  if (!claveOk(req)) return send(res, 401, { error: 'clave incorrecta' });

  if (req.method === 'GET') {
    try {
      const dias = Math.min(Math.max(parseInt(req.query && req.query.dias || new URL(req.url, 'http://x').searchParams.get('dias'), 10) || 30, 1), 365);
      const fechas = [];
      for (let i = dias - 1; i >= 0; i--) fechas.push(diaAR(Date.now() - i * 86400e3));
      const [leads, embudo, config] = await Promise.all([listarLeads(), leerEmbudo(fechas), leerConfig()]);
      // ip y navegador no hacen falta en el panel
      leads.forEach(l => { delete l.ip; delete l.ua; });
      return send(res, 200, { leads, embudo, config, meta: metaConfigurado() });
    } catch (e) {
      console.error('[leads]', e.message);
      return send(res, 500, { error: 'no se pudo leer la base: ' + e.message });
    }
  }

  if (req.method === 'POST') {
    let b;
    try { b = await readBody(req); } catch { return send(res, 400, { error: 'cuerpo inválido' }); }
    const ahora = new Date().toISOString();
    const lead = {
      id: crypto.randomUUID(), event_id: crypto.randomUUID(),
      nombre: texto(b.nombre), telefono: texto(b.telefono, 40), edad_nino: texto(b.edad_nino), zona: texto(b.zona),
      horario_necesario: texto(b.horario_necesario), inicio: texto(b.inicio), consulta: texto(b.consulta, 1000),
      segmento: texto(b.segmento, 20), origen_manual: texto(b.origen_manual, 60),
      motivo: 'calificado', cta: 'manual', fuente: 'manual', status: 'nuevo', creado: ahora,
      historial: [{ status: 'nuevo', fecha: ahora }], eventos: {}
    };
    if (!lead.nombre) return send(res, 400, { error: 'falta el nombre' });
    try { await guardarLead(lead); } catch (e) { return send(res, 500, { error: e.message }); }
    return send(res, 200, { ok: true, lead });
  }

  send(res, 405, { error: 'método no permitido' });
}
