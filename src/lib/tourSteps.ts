/**
 * Contenido de la guía rápida.
 *
 * Vive fuera del componente para poder revisarlo en tests sin navegador:
 * orden, anclajes, longitud y qué se promete. Todo lo que dice aquí existe en
 * la app: no hay invitados anónimos, ni inicio de sesión con Google, y la guía
 * nunca vota ni modifica datos por su cuenta.
 */
export type TourDemo = 'cycle' | 'modes' | 'emoji' | 'bring' | 'none';

export interface TourStep {
  id: string;
  /** Elemento que se señala con el puntero y con el foco. */
  selector: string;
  /** Elementos que también hay que iluminar (p. ej. el menú que se abre). */
  alsoSelectors?: string[];
  title: string;
  body: string;
  /** Mini-demostración dentro de la tarjeta; `none` si ya se ve en la app. */
  demo: TourDemo;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'modes',
    selector: '[data-tour="mode-bar"]',
    title: 'Elige cómo tocar los días',
    body: 'Al entrar, «Detalle» ya está elegido: tocar un día no cambia votos. Para marcar disponibilidad elige ✓ Puedo, ~ Tal vez, ✕ No o «Alternar» (que va rotando) y después toca los días.',
    demo: 'modes',
  },
  {
    id: 'calendar',
    selector: '[data-tour="calendar-grid"]',
    title: 'Marca tus días',
    body: 'Con un modo de voto activo, cada toque marca el día: verde ✓ Puedo, amarillo ~ Tal vez, rojo ✕ No. Arrastrar sobre varios días funciona en ✓ Puedo, ~ Tal vez y ✕ No; con «Alternar» o «Detalle» se toca de a uno. Vuelve a tocar para cambiar o quitar.',
    demo: 'cycle',
  },
  {
    id: 'detail',
    selector: '[data-tour="mode-detail"]',
    title: 'Detalle: revisa sin votar',
    body: 'Con «Detalle» activo, toca un día y verás quién puede, quién tal vez, quién no puede y las notas del grupo. Ahí no cambias tu voto: para marcar, vuelve a un modo de voto.',
    demo: 'none',
  },
  {
    id: 'shortcuts',
    selector: '[data-tour="bulk-bar"]',
    alsoSelectors: ['[data-tour="shortcuts-menu"]'],
    title: 'Atajos del mes, en el calendario',
    body: 'Este es el botón «Atajos ▾», aquí arriba del calendario. Lo abrimos de muestra: «Todos los sábados del mes», «Todos los fines de semana» y «Limpiar mis votos del mes». Solo cambian tus votos cuando los tocas tú.',
    demo: 'none',
  },
  {
    id: 'best-dates',
    selector: '[data-tour="side-tabs"]',
    title: 'Mejores fechas',
    body: 'En «Mejores fechas» ves el orden de los días por quórum y bloqueos, con su porcentaje de disponibilidad. Solo resume los votos que ya existen: no vota por nadie.',
    demo: 'none',
  },
  {
    id: 'share',
    selector: '[data-tour="share"]',
    title: 'Invitar al grupo',
    body: '«Copiar enlace» y «WhatsApp» comparten el enlace privado del junte. Cada persona entra con su cuenta gratuita y marca sus días; no hay invitados anónimos.',
    demo: 'none',
  },
  {
    id: 'bring',
    selector: '[data-tour="bring-tab"]',
    title: 'Qué llevar: para todos y repartido',
    body: 'En «Llevar» organizas qué trae cada uno: izquierda «Para todos», derecha «¿Quién trae qué?» con cupo y pase a la Vaquita.',
    demo: 'bring',
  },
  {
    id: 'plan',
    selector: '[data-tour="plan-tab"]',
    title: 'Plan y permisos del organizador',
    body: 'En «Plan» están las pestañas «Encuestas», «Vaquita», «Tareas» y «Notas». Si organizas este junte ves además «Confirmar este día…» y la pestaña «Ajustes», para editar título, fechas, horario, lugar, quórum y opciones, y cerrar la votación.',
    demo: 'none',
  },
];
