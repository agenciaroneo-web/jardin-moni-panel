# Panel de familias · El Jardín de Moni

Este proyecto incluye la base de leads, la API que usa la landing, el envío de eventos a Meta (CAPI) y el panel interno.
Va en **Vercel**, porque GitHub Pages solo sirve archivos y no puede guardar datos.

## Qué hace

| Ruta | Acceso | Qué hace |
|---|---|---|
| `/` | clave | Panel con el embudo, los resultados, de dónde vienen las familias, el tablero y los filtrados |
| `/api/lead` | pública (solo desde la landing) | Guarda la consulta y manda `Lead` a Meta con el mismo `event_id` del píxel |
| `/api/evento` | pública (solo desde la landing) | Suma visitas, aperturas del formulario y clics a WhatsApp para el embudo. No guarda datos personales |
| `/api/leads` | clave | Lista los leads. Con POST agrega uno a mano |
| `/api/estado` | clave | Mueve una familia de columna y avisa a Meta |
| `/api/config` | clave | Guarda el gasto en anuncios para calcular el costo por lead |

**Columnas y eventos que recibe Meta** (cada evento se manda una sola vez por familia):

| Columna | Evento |
|---|---|
| Nuevo | `Lead` (lo manda la landing) |
| Contactado | `Contactado` |
| Info enviada | `PresupuestoEnviado` |
| Visita agendada | `Schedule` |
| Inscripto | `Purchase` en ARS, con la cuota mensual como valor (el panel la pide) |
| Descartado | ninguno |

Las familias cargadas a mano (por DM, recomendación o llamada) no mandan eventos y no cuentan en el costo por lead.

## Publicar

1. Crear un repo nuevo en GitHub, por ejemplo `jardin-moni-panel`, y subir el contenido de esta carpeta a la raíz.
2. En Vercel, ir a Add New → Project, importar el repo y elegir Framework **Other**. Después, Deploy.
3. Crear la base: en el proyecto de Vercel, ir a Storage → Create → **Upstash for Redis** (plan gratis) y conectarla al proyecto.
   Esto carga solas las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
4. En Settings → Environment Variables, cargar:

| Variable | Valor |
|---|---|
| `PANEL_SECRET` | Las claves del panel, separadas por coma: una para la agencia y otra para Moni. Las definimos juntos y **no se escriben en el repo** |
| `META_PIXEL_ID` | ID del píxel del jardín |
| `META_CAPI_TOKEN` | Token de la API de Conversiones (Administrador de eventos → el píxel → Configuración → Generar token de acceso) |
| `LANDING_ORIGIN` | Dominio de la landing, sin barra final. Por ejemplo `https://usuario.github.io`. Si son varios, separados por coma |
| `META_TEST_EVENT_CODE` | Opcional, solo para la prueba: el código que muestra "Probar eventos". Después hay que **borrarlo** |

5. Redeploy para que tome las variables.
6. En la landing (`familias/index.html`, arriba de todo), completar `MEDICION.PIXEL_ID` y `MEDICION.API` con la URL del panel más `/api`.
   Por ejemplo: `https://jardin-moni-panel.vercel.app/api`.

## Prueba de punta a punta

1. Con `META_TEST_EVENT_CODE` cargado, abrir la landing y completar el formulario como una familia que califica.
2. Comprobar que la familia aparece en el panel, en la columna "Nuevo".
3. En el Administrador de eventos, en "Probar eventos", tienen que aparecer `Lead` dos veces (navegador y servidor), marcados como deduplicados.
4. Mover la familia a "Contactado" y comprobar que aparece `Contactado` desde el servidor.
5. Borrar `META_TEST_EVENT_CODE` y hacer Redeploy.

## Probar en la compu

```
node tools/dev-panel.js 4322
```
Usa una base en memoria y muestra en la consola una clave de prueba distinta en cada arranque.
