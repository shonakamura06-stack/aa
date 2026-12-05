interface ChangelogModalProps {
  onClose: () => void;
}

const RELEASES = [
  {
    version: 'v1.4',
    date: 'Abril 2026',
    title: 'Nuevo diseño claro/oscuro, privacidad de enlaces y soporte directo',
    items: [
      'Modo claro y modo oscuro automáticos con cambio instantáneo en la barra superior.',
      'Tarjetas vivas en el panel principal: progreso de votos, día puntero y copia rápida de enlace.',
      'Selector visual de rango de fechas con atajos (esta semana, 2 semanas, este mes).',
      'Control para que el organizador decida si otros miembros pueden compartir el enlace de invitación.',
      'Barra inferior ergonómica en celular y atajos de teclado en escritorio (presiona ?).',
      'Formulario real de soporte, reporte de fallos y privacidad integrado en la app.',
    ],
  },
  {
    version: 'v1.2',
    date: 'Marzo 2026',
    title: 'Lista de qué llevar, tarjeta PNG y derechos de cuenta',
    items: [
      'Checklist grupal en tiempo real para coordinar qué lleva cada persona.',
      'Generación de tarjeta visual lista para compartir por WhatsApp y archivo .ics para calendario.',
      'Exportación de datos personales en JSON y eliminación permanente de cuenta.',
    ],
  },
];

export function ChangelogModal({ onClose }: ChangelogModalProps) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div className="modal-header">
          <div>
            <p className="section-kicker">Novedades</p>
            <h2 id="changelog-title" className="modal-title">
              Actualizaciones de Junte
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
