/* Conversions API de Meta (CAPI). Sin META_CAPI_TOKEN o sin ID de píxel se omite sin romper nada.
   META_TEST_EVENT_CODE (opcional) manda los eventos a "Probar eventos" del Administrador de eventos. */
import crypto from 'node:crypto';

const PIXEL = process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID || '';
const TOKEN = process.env.META_CAPI_TOKEN || process.env.META_TOKEN || '';
const VERSION = process.env.META_API_VERSION || 'v23.0';

const sha = s => s ? crypto.createHash('sha256').update(s).digest('hex') : undefined;

/* Teléfono argentino a formato internacional sin signos: 549 + área + número. */
export function normalizarTelefono(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54')) d = d.startsWith('549') ? d : '549' + d.slice(2);
  else { if (d.startsWith('0')) d = d.slice(1); d = '549' + d; }
  return d;
}
function normalizarNombre(n) {
  return String(n || '').trim().split(/\s+/)[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function metaConfigurado() { return Boolean(PIXEL && TOKEN); }

/* Manda un evento por CAPI. accion: 'website' (landing) o 'system_generated' (panel / CRM). */
export async function enviarEvento(nombre, lead, custom, accion) {
  if (!PIXEL || !TOKEN) return { ok: false, omitido: true, motivo: 'sin META_CAPI_TOKEN o ID de píxel' };
  const user = {
    ph: lead.telefono ? [sha(normalizarTelefono(lead.telefono))] : undefined,
    fn: lead.nombre ? [sha(normalizarNombre(lead.nombre))] : undefined,
    external_id: [sha(String(lead.id))],
    fbp: lead.fbp || undefined,
    fbc: lead.fbc || undefined,
    client_ip_address: lead.ip || undefined,
    client_user_agent: lead.ua || undefined
  };
  const ev = {
    event_name: nombre,
    event_time: Math.floor(Date.now() / 1000),
    event_id: lead.event_id,
    action_source: accion || 'website',
    user_data: user,
    custom_data: custom || {}
  };
  if (ev.action_source === 'website') ev.event_source_url = lead.url || undefined;
  const body = { data: [ev] };
  if (process.env.META_TEST_EVENT_CODE) body.test_event_code = process.env.META_TEST_EVENT_CODE;
  try {
    const r = await fetch(`https://graph.facebook.com/${VERSION}/${PIXEL}/events?access_token=${encodeURIComponent(TOKEN)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('[CAPI]', nombre, r.status, JSON.stringify(j.error || j)); return { ok: false, error: (j.error && j.error.message) || 'HTTP ' + r.status }; }
    return { ok: true, recibidos: j.events_received };
  } catch (e) {
    console.error('[CAPI]', nombre, e.message);
    return { ok: false, error: e.message };
  }
}
