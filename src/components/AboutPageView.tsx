interface AboutPageViewProps {
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export function AboutPageView({ onBack, onNavigate }: AboutPageViewProps) {
  return (
    <main className="prose-shell">
      <div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          ← Volver
        </button>
      </div>

      <article className="prose-card">
        <div>
          <p className="section-kicker">Sobre el proyecto</p>
          <h1>Por qué hice Fechaya</h1>
          <p style={{ marginTop: 6 }}>
            Desarrollado por <strong>Sho Nakamura</strong>.
          </p>
          <p className="prose-meta" style={{ marginTop: 4 }}>
            Fechaya es el nombre actual del proyecto; antes se conocía como Junte. Los enlaces
            <code> /j/…</code> que ya compartiste siguen funcionando igual.
          </p>
        </div>

        <p>
          Coordinar una reunión en un grupo de WhatsApp suele terminar en lo mismo: mensajes
          cruzados, encuestas que nadie vuelve a leer y la pregunta eterna de quién lleva qué.
        </p>

        <p>
          Hice Fechaya para resolver ese problema de forma directa: un calendario compartido donde
          cada persona marca en segundos qué días puede, deja un motivo si un día no le sirve y
          confirma qué va a llevar, todo en tiempo real.
        </p>

        <section>
          <h2>Principios del producto</h2>
          <ul>
            <li>
              <strong>Claridad ante todo:</strong> ver en un vistazo qué día funciona para todo el
              grupo, sin menús rebuscados ni distracciones.
            </li>
            <li>
              <strong>Privacidad real:</strong> tus calendarios solo existen para tu grupo. Sin
              anuncios, sin rastreadores de terceros y con exportación o borrado de cuenta en un
              clic.
            </li>
            <li>
              <strong>Pensado para el teléfono:</strong> rápido de tocar con una mano, ligero y listo
              para compartir el resumen final por WhatsApp.
            </li>
          </ul>
        </section>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 8 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('/soporte')}
          >
            Enviar feedback o sugerencia
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onNavigate('/privacidad')}
          >
            Leer política de privacidad
          </button>
        </div>
      </article>
    </main>
  );
}
