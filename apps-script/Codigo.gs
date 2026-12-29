/* =====================================================================
   Panel de familias · El Jardín de Moni
   Base de datos: esta planilla. Servidor: este Apps Script (Implementar → Aplicación web).

   Propiedades del script (Configuración del proyecto → Propiedades del script):
     CLAVES                 → las genera configurarClaves(). Separadas por coma. NUNCA en GitHub.
     META_PIXEL_ID          → 1245791654440085
     META_TOKEN             → token de la API de Conversiones (opcional: sin él no se avisa a Meta)
     META_TEST_EVENT_CODE   → solo para probar en "Probar eventos"; después borrarlo
   ===================================================================== */

var ZONA = 'America/Argentina/Buenos_Aires';
var HOJA_FAMILIAS = 'Familias';
var HOJA_EMBUDO = 'Embudo';
var HOJA_WEB = 'Web'; // visitas y clics de www.eljardindemoni.com.ar (solo cantidades por día)
var COLUMNAS = ['id', 'creado', 'nombre', 'telefono', 'edad_nino', 'segmento', 'zona', 'barrio', 'horario_necesario', 'inicio',
  'consulta', 'motivo', 'status', 'valor', 'fuente', 'origen_manual', 'cta', 'utm_source', 'utm_campaign', 'utm_adset', 'utm_ad',
  'fbp', 'fbc', 'event_id', 'url', 'ua', 'historial', 'eventos', 'actualizado',
  'fecha_nacimiento', 'edad_exacta']; /* columnas nuevas SIEMPRE al final, para no correr las filas ya guardadas */
var PASOS_EMBUDO = ['visita', 'cal_visto', 'cal_iniciado', 'cal_completo', 'whatsapp'];
var MOTIVOS = ['calificado', 'edad fuera de rango', 'otra zona', 'horario fuera de rango', 'solo averiguando'];
var ESTADOS = ['nuevo', 'contactado', 'info_enviada', 'visita', 'inscripto', 'descartado'];
/* Lo que cuenta la página web. Lista cerrada: lo que no está acá se ignora. */
var WEB_ORIGENES = ['google', 'otro_buscador', 'instagram', 'facebook', 'whatsapp', 'jardin', 'directo', 'otro'];
var WEB_APARATOS = ['celular', 'compu'];
var WEB_ACCIONES = ['cal_visto', 'cal_iniciado', 'cal_completo', 'whatsapp', 'aranceles', 'mapa', 'telefono', 'mail', 'instagram', 'youtube', 'video_recorrido'];
/* Evento que recibe Meta al mover una familia (una sola vez por etapa). */
var EVENTO_DE = { contactado: 'Contactado', info_enviada: 'PresupuestoEnviado', visita: 'Schedule', inscripto: 'Purchase' };

/* ---------------------------------------------------------------- entrada */
function doGet() { return salida({ ok: true, servicio: 'Panel El Jardín de Moni' }); }

function doPost(e) {
  var b;
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return salida({ error: 'cuerpo inválido', codigo: 400 }); }
  try {
    switch (b.accion) {
      case 'lead': return salida(leadDeLanding(b));
      case 'evento': return salida(sumarEvento(b.e));
      case 'web': return salida(sumarWeb(b));
      case 'leads': exigirClave(b); return salida(listar(b.dias));
      case 'manual': exigirClave(b); return salida(agregarManual(b));
      case 'estado': exigirClave(b); return salida(cambiarEstado(b));
      case 'config': exigirClave(b); return salida(guardarConfig(b));
      default: return salida({ error: 'acción desconocida', codigo: 400 });
    }
  } catch (err) {
    return salida({ error: String(err.message || err), codigo: err.codigo || 500 });
  }
}

function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function prop(n) { return PropertiesService.getScriptProperties().getProperty(n) || ''; }
function texto(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 200); }
function hoy() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'); }

function exigirClave(b) {
  var claves = prop('CLAVES').split(',').map(function (s) { return s.trim(); }).filter(String);
  var k = String(b.clave || '');
  if (!claves.length || !k || claves.indexOf(k) < 0) {
    Utilities.sleep(800); // frena intentos repetidos
    var e = new Error('clave incorrecta'); e.codigo = 401; throw e;
  }
}

/* ---------------------------------------------------------------- hojas */
function hoja(nombre, encabezados) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    h.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold');
    h.setFrozenRows(1);
  } else if (h.getLastColumn() < encabezados.length) {
    h.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold'); // suma columnas nuevas
  }
  return h;
}
function hojaFamilias() { return hoja(HOJA_FAMILIAS, COLUMNAS); }
function hojaEmbudo() { return hoja(HOJA_EMBUDO, ['dia'].concat(PASOS_EMBUDO)); }

function aFila(l) {
  return COLUMNAS.map(function (c) {
    var v = l[c];
    if (c === 'historial' || c === 'eventos') return JSON.stringify(v || (c === 'historial' ? [] : {}));
    if (c === 'fecha_nacimiento' && v) return "'" + v; // como texto: que la planilla no la convierta en fecha con zona horaria
    return v == null ? '' : v;
  });
}
function deFila(f) {
  var l = {};
  COLUMNAS.forEach(function (c, i) {
    var v = f[i];
    if (v instanceof Date) v = c === 'fecha_nacimiento' ? Utilities.formatDate(v, ZONA, 'yyyy-MM-dd') : v.toISOString();
    if (c === 'historial' || c === 'eventos') { try { v = JSON.parse(v || (c === 'historial' ? '[]' : '{}')); } catch (e) { v = c === 'historial' ? [] : {}; } }
    else if (c === 'valor') v = v === '' ? '' : Number(v);
    else v = v === '' || v == null ? '' : String(v);
    l[c] = v;
  });
  return l;
}
function filaDe(id) {
  var h = hojaFamilias();
  var r = h.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
  return r ? r.getRow() : 0;
}

/* ---------------------------------------------------------------- landing */
function leadDeLanding(b) {
  if (b.web) return { ok: true }; // campo trampa para bots
  var campos = ['nombre', 'telefono', 'edad_nino', 'segmento', 'zona', 'barrio', 'horario_necesario', 'inicio', 'consulta', 'motivo',
    'cta', 'utm_source', 'utm_campaign', 'utm_adset', 'utm_ad', 'fbp', 'fbc', 'fecha_nacimiento', 'edad_exacta'];
  var l = {};
  campos.forEach(function (c) { l[c] = texto(b[c], c === 'consulta' ? 1000 : 200); });
  if (!l.nombre || l.telefono.replace(/\D/g, '').length < 8) return { error: 'faltan nombre o teléfono', codigo: 400 };
  if (MOTIVOS.indexOf(l.motivo) < 0) l.motivo = 'calificado';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(l.fecha_nacimiento)) l.fecha_nacimiento = '';
  var ahora = new Date().toISOString();
  l.id = Utilities.getUuid();
  l.event_id = /^[\w-]{8,64}$/.test(String(b.event_id || '')) ? b.event_id : Utilities.getUuid();
  l.creado = ahora;
  l.fuente = b.sitio === 'web' ? 'web' : 'landing';
  l.status = l.motivo === 'calificado' ? 'nuevo' : 'filtrado';
  l.historial = [{ status: l.status, fecha: ahora }];
  l.url = texto(b.url, 500);
  l.ua = texto(b.ua, 400);
  l.eventos = {};

  var capi = { omitido: true };
  if (l.motivo === 'calificado') {
    capi = enviarAMeta('Lead', l, { content_name: l.cta, segmento: l.segmento }, 'website');
    if (!capi.omitido) l.eventos.Lead = capi.ok ? ahora : 'error: ' + capi.error;
  }
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try { hojaFamilias().appendRow(aFila(l)); } finally { lock.releaseLock(); }
  return { ok: true, capi: capi.ok ? 'enviado' : (capi.omitido ? 'omitido' : 'error') };
}

function sumarEvento(paso) {
  if (PASOS_EMBUDO.indexOf(paso) < 0) return { error: 'evento desconocido', codigo: 400 };
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var h = hojaEmbudo(), dia = hoy(), col = PASOS_EMBUDO.indexOf(paso) + 2;
    var r = h.getRange('A:A').createTextFinder(dia).matchEntireCell(true).findNext();
    var fila = r ? r.getRow() : 0;
    if (!fila) { h.appendRow([dia, 0, 0, 0, 0, 0]); fila = h.getLastRow(); h.getRange(fila, 1).setNumberFormat('@').setValue(dia); }
    var c = h.getRange(fila, col);
    c.setValue((Number(c.getValue()) || 0) + 1);
  } finally { lock.releaseLock(); }
  return { ok: true };
}

/* ---------------------------------------------------------------- página web */
function hojaWeb() { return hoja(HOJA_WEB, ['dia', 'tipo', 'detalle', 'cantidad']); }
function diaDe(v) { return v instanceof Date ? Utilities.formatDate(v, ZONA, 'yyyy-MM-dd') : String(v); }

function sumarWeb(b) {
  var sumar;
  if (b.tipo === 'visita') {
    sumar = [['visita', 'total'], ['origen', WEB_ORIGENES.indexOf(b.origen) < 0 ? 'otro' : b.origen],
      ['aparato', WEB_APARATOS.indexOf(b.aparato) < 0 ? 'compu' : b.aparato]];
  } else if (b.tipo === 'accion' && WEB_ACCIONES.indexOf(b.que) > -1) sumar = [['accion', b.que]];
  else return { error: 'evento desconocido', codigo: 400 };

  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var h = hojaWeb(), dia = hoy(), ult = h.getLastRow();
    var desde = Math.max(2, ult - 59); // un día usa como mucho 22 filas: alcanza con mirar el final
    var filas = ult > 1 ? h.getRange(desde, 1, ult - desde + 1, 4).getValues() : [];
    sumar.forEach(function (s) {
      for (var i = 0; i < filas.length; i++) {
        if (diaDe(filas[i][0]) === dia && filas[i][1] === s[0] && filas[i][2] === s[1]) {
          filas[i][3] = (Number(filas[i][3]) || 0) + 1;
          h.getRange(desde + i, 4).setValue(filas[i][3]);
          return;
        }
      }
      h.appendRow(["'" + dia, s[0], s[1], 1]);
    });
  } finally { lock.releaseLock(); }
  return { ok: true };
}

/* ---------------------------------------------------------------- panel */
function listar(dias) {
  dias = Math.min(Math.max(parseInt(dias, 10) || 30, 1), 365);
  var h = hojaFamilias(), n = h.getLastRow();
  var leads = n > 1 ? h.getRange(2, 1, n - 1, COLUMNAS.length).getValues().map(deFila) : [];
  leads.forEach(function (l) { delete l.ua; });
  leads.sort(function (a, b) { return a.creado < b.creado ? 1 : -1; });

  var desde = Utilities.formatDate(new Date(Date.now() - (dias - 1) * 864e5), ZONA, 'yyyy-MM-dd');
  var he = hojaEmbudo(), m = he.getLastRow();
  var embudo = m > 1 ? he.getRange(2, 1, m - 1, PASOS_EMBUDO.length + 1).getValues().map(function (f) {
    var d = f[0] instanceof Date ? Utilities.formatDate(f[0], ZONA, 'yyyy-MM-dd') : String(f[0]);
    var o = { dia: d }; PASOS_EMBUDO.forEach(function (p, i) { o[p] = Number(f[i + 1]) || 0; }); return o;
  }).filter(function (o) { return o.dia >= desde; }) : [];

  var hw = hojaWeb(), w = hw.getLastRow();
  var web = w > 1 ? hw.getRange(2, 1, w - 1, 4).getValues().map(function (f) {
    return { dia: diaDe(f[0]), tipo: String(f[1]), detalle: String(f[2]), n: Number(f[3]) || 0 };
  }).filter(function (o) { return o.dia >= desde; }) : [];

  var config = {}; try { config = JSON.parse(prop('CONFIG') || '{}'); } catch (e) {}
  return { leads: leads, embudo: embudo, web: web, config: config, meta: Boolean(prop('META_TOKEN') && prop('META_PIXEL_ID')) };
}

function agregarManual(b) {
  var ahora = new Date().toISOString();
  var l = {
    id: Utilities.getUuid(), event_id: Utilities.getUuid(), creado: ahora,
    nombre: texto(b.nombre), telefono: texto(b.telefono, 40), edad_nino: texto(b.edad_nino), zona: texto(b.zona), barrio: texto(b.barrio),
    fecha_nacimiento: /^\d{4}-\d{2}-\d{2}$/.test(b.fecha_nacimiento || '') ? b.fecha_nacimiento : '',
    horario_necesario: texto(b.horario_necesario), inicio: texto(b.inicio), consulta: texto(b.consulta, 1000),
    origen_manual: texto(b.origen_manual, 60), motivo: 'calificado', cta: 'manual', fuente: 'manual', status: 'nuevo',
    historial: [{ status: 'nuevo', fecha: ahora }], eventos: {}
  };
  if (!l.nombre) return { error: 'falta el nombre', codigo: 400 };
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try { hojaFamilias().appendRow(aFila(l)); } finally { lock.releaseLock(); }
  return { ok: true, lead: l };
}

function cambiarEstado(b) {
  var status = texto(b.status, 30);
  if (ESTADOS.indexOf(status) < 0) return { error: 'estado inválido', codigo: 400 };
  var valor = Number(String(b.valor || '').replace(/[^\d.]/g, ''));
  if (status === 'inscripto' && !(valor > 0)) return { error: 'para inscripto falta el valor de la cuota', codigo: 400 };

  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var fila = filaDe(texto(b.id, 64));
    if (!fila) return { error: 'no existe esa familia', codigo: 404 };
    var h = hojaFamilias();
    var l = deFila(h.getRange(fila, 1, 1, COLUMNAS.length).getValues()[0]);
    var ahora = new Date().toISOString();
    l.status = status;
    l.historial = (l.historial || []).concat({ status: status, fecha: ahora });
    l.actualizado = ahora;
    if (status === 'inscripto') l.valor = valor;

    var capi = { omitido: true }, ev = EVENTO_DE[status];
    var yaEnviado = ev && l.eventos[ev] && String(l.eventos[ev]).indexOf('error') !== 0;
    if (ev && l.fuente !== 'manual' && !yaEnviado) {
      var custom = { content_name: l.cta || '', segmento: l.segmento || '' };
      if (ev === 'Purchase') { custom.currency = 'ARS'; custom.value = valor; }
      capi = enviarAMeta(ev, l, custom, 'system_generated');
      if (!capi.omitido) l.eventos[ev] = capi.ok ? ahora : 'error: ' + capi.error;
    }
    h.getRange(fila, 1, 1, COLUMNAS.length).setValues([aFila(l)]);
    delete l.ua;
    return { ok: true, lead: l, capi: capi.ok ? 'enviado' : (capi.omitido ? 'omitido' : 'error: ' + capi.error) };
  } finally { lock.releaseLock(); }
}

function guardarConfig(b) {
  var F = /^\d{4}-\d{2}-\d{2}$/;
  var gasto = Number(String(b.gasto || '').replace(/[^\d.]/g, ''));
  var c = { gasto: gasto > 0 ? gasto : 0, gasto_desde: F.test(b.gasto_desde || '') ? b.gasto_desde : '',
    gasto_hasta: F.test(b.gasto_hasta || '') ? b.gasto_hasta : '', actualizado: new Date().toISOString() };
  PropertiesService.getScriptProperties().setProperty('CONFIG', JSON.stringify(c));
  return { ok: true, config: c };
}

/* ---------------------------------------------------------------- Meta (API de Conversiones) */
function sha256(s) {
  if (!s) return undefined;
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function normalizarTelefono(t) {
  var d = String(t || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.indexOf('54') === 0) return d.indexOf('549') === 0 ? d : '549' + d.slice(2);
  if (d.charAt(0) === '0') d = d.slice(1);
  return '549' + d;
}
function normalizarNombre(n) {
  return String(n || '').trim().split(/\s+/)[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function enviarAMeta(nombre, l, custom, accion) {
  var pixel = prop('META_PIXEL_ID'), token = prop('META_TOKEN');
  if (!pixel || !token) return { ok: false, omitido: true };
  var ev = {
    event_name: nombre, event_time: Math.floor(Date.now() / 1000), event_id: l.event_id, action_source: accion,
    user_data: {
      ph: l.telefono ? [sha256(normalizarTelefono(l.telefono))] : undefined,
      fn: l.nombre ? [sha256(normalizarNombre(l.nombre))] : undefined,
      external_id: [sha256(String(l.id))],
      fbp: l.fbp || undefined, fbc: l.fbc || undefined, client_user_agent: l.ua || undefined
    },
    custom_data: custom || {}
  };
  if (accion === 'website') ev.event_source_url = l.url || undefined;
  var cuerpo = { data: [ev] };
  if (prop('META_TEST_EVENT_CODE')) cuerpo.test_event_code = prop('META_TEST_EVENT_CODE');
  try {
    var r = UrlFetchApp.fetch('https://graph.facebook.com/v23.0/' + pixel + '/events?access_token=' + encodeURIComponent(token), {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(cuerpo), muteHttpExceptions: true
    });
    var j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) {}
    if (r.getResponseCode() >= 300) return { ok: false, error: (j.error && j.error.message) || ('HTTP ' + r.getResponseCode()) };
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}

/* ---------------------------------------------------------------- configuración inicial
   Ejecutar UNA vez desde el editor (botón Ejecutar con esta función elegida).
   Crea las hojas, carga el píxel y genera UNA clave compartida (Javi y Moni), fácil de recordar:
   dos palabras al azar + un número, por ejemplo "girasol-tobogan-47" (81.000 combinaciones y cada
   intento fallido espera casi un segundo: suficiente para un panel interno; si se filtra, se cambia). Aparece en el "Registro de ejecución": copiarla y guardarla.
   Volver a ejecutarla genera una clave nueva (sirve para cambiarla si se filtra). */
function configurarClaves() {
  hojaFamilias(); hojaEmbudo();
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('META_PIXEL_ID')) p.setProperty('META_PIXEL_ID', '1245791654440085');
  var A = ['girasol', 'tobogan', 'arcoiris', 'mariposa', 'pelota', 'hamaca', 'crayon', 'burbuja', 'tortuga', 'ballena',
    'estrella', 'jirafa', 'naranja', 'frutilla', 'cometa', 'abeja', 'pinguino', 'tambor', 'caracol', 'manzana',
    'colibri', 'durazno', 'semilla', 'cohete', 'gatito', 'conejo', 'trompo', 'arenero', 'molino', 'paraguas'];
  var B = ['amarillo', 'saltarin', 'dormilon', 'risueno', 'curioso', 'valiente', 'brillante', 'travieso', 'feliz', 'mimoso',
    'rojo', 'verde', 'celeste', 'violeta', 'gigante', 'chiquito', 'veloz', 'tranquilo', 'alegre', 'redondo',
    'dorado', 'esponjoso', 'cantor', 'bailarin', 'goloso', 'sonriente', 'aventurero', 'pintado', 'musical', 'luminoso'];
  function azar(n) { var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid()); return ((b[0] & 0xff) * 256 + (b[1] & 0xff)) % n; }
  var clave = A[azar(A.length)] + '-' + B[azar(B.length)] + '-' + (10 + azar(90));
  p.setProperty('CLAVES', clave);
  Logger.log('Clave del panel (Javi y Moni): ' + clave);
  Logger.log('Guardala en un lugar seguro. Para cambiarla, volvé a ejecutar configurarClaves().');
}
