/* Etapas del tablero y el evento que cada una manda a Meta (una sola vez por lead).
   Proceso del jardín: WhatsApp → info y valores → visita → semana de adaptación → inscripción. */
export const ESTADOS = ['nuevo', 'contactado', 'info_enviada', 'visita', 'inscripto', 'descartado', 'filtrado'];

export const EVENTO_DE = {
  contactado: { nombre: 'Contactado' },          // custom
  info_enviada: { nombre: 'PresupuestoEnviado' }, // custom
  visita: { nombre: 'Schedule' },                 // estándar de Meta: turno o visita agendada
  inscripto: { nombre: 'Purchase' }               // estándar, con currency ARS y value (cuota)
};
