# Panel de familias · El Jardín de Moni

| Pieza | Dónde está |
|---|---|
| **Pantalla del panel** (`index.html`) | GitHub Pages: `https://agenciaroneo-web.github.io/jardin-moni-panel/` |
| **Base de familias** | Una Google Sheet, con las hojas `Familias` y `Embudo` |
| **Servidor** | El Apps Script de esa planilla (`apps-script/Codigo.gs`), publicado como aplicación web |

La landing y el panel le hablan a la URL de la aplicación web de Apps Script:
- En `landing/familias/index.html` va en `MEDICION.API`.
- En `panel/index.html` va en `API_URL`.

Esa URL no es secreta. Lo secreto queda en las **Propiedades del script**, nunca en GitHub:

| Propiedad | Qué es |
|---|---|
| `CLAVES` | La clave del panel, compartida por Javi y Moni. La genera `configurarClaves()` |
| `META_PIXEL_ID` | `1245791654440085` |
| `META_TOKEN` | El token de la API de Conversiones. Es opcional: sin él, Meta no recibe los eventos del servidor |
| `META_TEST_EVENT_CODE` | Solo para probar en "Probar eventos". Después hay que borrarlo |

## Instalar (una vez)

1. Crear una Google Sheet nueva: **"Panel · El Jardín de Moni"**.
2. Ir a Extensiones → Apps Script, pegar `apps-script/Codigo.gs` y guardar.
3. Elegir la función `configurarClaves` y tocar **Ejecutar**. La primera vez hay que autorizar con la cuenta de Google.
4. Copiar la clave que aparece en el registro de ejecución.
5. Ir a **Implementar → Nueva implementación**, tipo **Aplicación web**, con estas opciones:
   - Ejecutar como: **Yo**.
   - Quién tiene acceso: **Cualquier persona**.
6. Copiar la URL que termina en `/exec` y cargarla en la landing y en el panel.
7. Si se cambia el código: ir a **Implementar → Administrar implementaciones → Editar → Versión nueva**. Así la URL no cambia.

## Etapas y eventos a Meta

| Columna | Evento |
|---|---|
| Nuevo | `Lead` (lo manda la landing) |
| Contactado | `Contactado` |
| Info enviada | `PresupuestoEnviado` |
| Visita agendada | `Schedule` |
| Inscripto | `Purchase` en ARS, con la cuota |
| Descartado | ninguno |

Las familias cargadas a mano no mandan eventos y no cuentan en el costo por lead.
