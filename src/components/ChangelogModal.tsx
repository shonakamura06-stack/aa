import { IS_GUEST_ACCESS_ENABLED } from '../lib/features';
import { useAccessibleModal } from '../hooks/useAccessibleModal';

interface ChangelogModalProps {
  onClose: () => void;
}

const RELEASES = [
  {
    version: 'v2.5',
    date: 'Diciembre 2026',
    title: 'Borrar un junte pide confirmación de verdad',
    items: [
      'En Ajustes, al final, está la zona de peligro «Eliminar junte»: solo la ve quien organiza.',
      'El diálogo muestra el nombre del junte y qué se borra (votos, integrantes, qué llevar, encuestas, vaquita, tareas, notas y la fecha confirmada), y avisa de que no hay papelera.',
      'Para habilitar el botón hay que escribir ELIMINAR; Cancelar, ✕, Escape o tocar fuera cierran sin borrar.',
      'Si el servidor no borra nada (por ejemplo, porque no eres quien organiza), ahora lo dice en vez de dar por hecho que se eliminó.',
    ],
  },
  {
    version: 'v2.4',
    date: 'Diciembre 2026',
    title: 'Entras en «Detalle» y la guía explica el orden de verdad',
    items: [
      'Al abrir un junte, la barra de modos arranca en «Detalle»: tocar un día lo inspecciona y nunca cambia tu voto por accidente.',
      '✓ Puedo, ~ Tal vez, ✕ No y «Alternar» siguen a un toque cuando quieres marcar; no se guarda el modo entre visitas.',
      'La guía rápida ahora va en orden: elegir modo, marcar días y qué significa cada estado, revisar sin votar, atajos, mejores fechas, invitar, llevar y plan.',
      'La guía también explica que solo quien organiza ve «Confirmar este día…» y «Ajustes», y no promete invitados anónimos ni cuentas que no existen.',
    ],
  },
  {
    version: 'v2.3',
    date: 'Diciembre 2026',
    title: 'Clima opcional del lugar, con permiso y sin tocar tus votos',
    items: [
      'Botón «Mostrar clima» arriba a la derecha del calendario, apagado por defecto: no se consulta nada hasta que aceptas el aviso de privacidad.',
      'Solo se envía la ciudad que escribes (y luego sus coordenadas) a Open-Meteo; nunca el nombre, la dirección completa, las notas ni el ID del junte.',
      'Un emoji pequeño junto al número del día, sin tapar votos ni notas del evento, y el detalle del día con madrugada, mañana, tarde y noche más el hora por hora completo.',
      'La lluvia se muestra como «máxima probabilidad horaria» del tramo (no del período) y el agua acumulada solo cuando el tramo tiene todas sus horas con dato.',
      'Temperatura, viento y UV cuando hay datos; si falta un dato se dice «sin dato», no se rellena con un cero.',
      'El campo de ciudad siempre empieza vacío: el lugar del junte no se copia ni se sugiere, y el aviso aclara que las dos consultas llevan tu IP.',
      'Pronóstico de hasta 16 días con la hora local del lugar, aviso de que la confianza baja con la distancia, hora de consulta y enlace a Open-Meteo (CC BY 4.0).',
    ],
  },
  {
    version: 'v2.2',
    date: 'Diciembre 2026',
    title: 'Guía que no estorba, mapa en un toque y respuesta más rápida',
    items: [
      'La guía ahora se ancla al espacio libre de la pantalla, señala con una mano animada, deja usar la app mientras la ves y ya no reaparece si la cerraste.',
      'En el paso de atajos, la guía abre el menú real de “Atajos ▾” y resalta el botón y el menú, sin tocar tus votos.',
      'Flechas del teclado para moverte entre días del calendario; Re Pág / Av Pág cambian de mes.',
      'Pie de página ordenado y con aire, también en celular, con un contador público de juntes creados.',
      'Botón directo a Google Maps con el lugar del junte, visible en el encabezado y en la fecha confirmada.',
      'Al tocar no hay zoom ni saltos de pantalla: campos de 16 px, objetivos de 44 px y el panel del día con altura estable.',
      'Flechas del teclado en el calendario, pronóstico solo si lo pides y contraseñas que rechazan las más usadas del mundo.',
      'La portada carga más rápido: el cliente de Supabase ya no se descarga si solo estás mirando la página pública.',
      IS_GUEST_ACCESS_ENABLED
        ? 'Acceso como invitado con un solo nombre para votar al instante; para crear un junte se pide cuenta.'
        : 'Cuando el acceso de invitados esté activo, podrás votar con tu nombre y sin correo.',
    ],
  },
  {
    version: 'v2.1',
    date: 'Diciembre 2026',
    title: 'Pestañas independientes, calendario compacto en PC y nueva identidad cálida',
    items: [
      'Pestañas reales para Calendario, Llevar, Plan, Grupo y Ajustes en PC y celular, sin saltos bruscos.',
      'Calendario autoajustable al alto de cada monitor en PC con menús compactos de Atajos y Más.',
      'Guía rápida centrada en pantalla, confirmación en dos pasos y tarjeta PNG con ajuste dinámico.',
      'Nueva paleta editorial cálida en modo claro y oscuro con contraste WCAG AA verificado.',
    ],
  },
  {
    version: 'v2.0',
    date: 'Diciembre 2026',
    title: 'Calendario avanzado, logística completa y app instalable',
    items: [
      IS_GUEST_ACCESS_ENABLED
        ? 'Acceso como invitado con un solo nombre para votar al instante y convertir tu cuenta después.'
        : 'Acceso con correo en un paso y sesión recordada para volver al calendario cuando quieras.',
      'Estado “Tal vez”, franjas horarias (mañana, tarde, noche), quórum configurable, fecha límite de votación y asistentes imprescindibles.',
      'Acciones masivas en el calendario (todos los fines de semana, entre semana o limpiar mes) y pronóstico del clima a 14 días.',
      'Confirmación con hora exacta, lugar, enlaces directos a Google Maps / Waze, álbum de fotos y barra de asistencia (Voy / Llego tarde / No voy).',
      'Lista “Qué llevar” colaborativa con cantidades, plantillas rápidas en 1 clic y opción para duplicar juntes recurrentes.',
      'Pestaña Plan integrada: encuestas del grupo, vaquita con cálculo automático de transferencias mínimas, tareas y notas fijadas.',
      'Instalable como app en el celular (PWA) con modo claro y oscuro.',
    ],
  },
  {
    version: 'v1.0',
    date: 'Diciembre 2026',
    title: 'Primera versión pública de Fechaya',
    items: [
      'Calendario privado por enlace con votos en tiempo real, motivos por casilla y lista de qué llevar.',
      'Generación de tarjeta PNG, resumen para WhatsApp, archivo .ics y exportación/eliminación de datos personales.',
    ],
  },
];

export function ChangelogModal({ onClose }: ChangelogModalProps) {
  const sheetRef = useAccessibleModal<HTMLDivElement>(true, onClose);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="changelog-title"
        tabIndex={-1}
        className="modal-sheet"
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Novedades</p>
            <h2 id="changelog-title" className="modal-title">
              Actualizaciones de Fechaya
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="modal-body">
          {RELEASES.map((rel) => (
            <section
              key={rel.version}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                paddingBottom: 16,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge badge-brand">{rel.version}</span>
                <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>{rel.date}</span>
              </div>
              <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>{rel.title}</h3>
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-secondary)', fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 5 }}>
                {rel.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
