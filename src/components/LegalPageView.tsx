import { getSiteOrigin } from '../lib/security';
import { SupportForm } from './SupportForm';

export type LegalPageKind = 'privacidad' | 'terminos' | 'soporte';

interface LegalPageViewProps {
  kind: LegalPageKind;
  defaultName?: string;
  onBack: () => void;
  onNavigate: (path: string) => void;
}

export function LegalPageView({ kind, defaultName = '', onBack, onNavigate }: LegalPageViewProps) {
  const siteOrigin = getSiteOrigin();

  return (
    <main className="prose-shell">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          ← Volver
        </button>
        <div className="segmented" role="tablist" aria-label="Páginas legales y soporte">
          <button
            type="button"
            className={`segmented-btn ${kind === 'privacidad' ? 'is-active' : ''}`}
            onClick={() => onNavigate('/privacidad')}
          >
            Privacidad
          </button>
          <button
            type="button"
            className={`segmented-btn ${kind === 'terminos' ? 'is-active' : ''}`}
            onClick={() => onNavigate('/terminos')}
          >
            Términos
          </button>
          <button
            type="button"
            className={`segmented-btn ${kind === 'soporte' ? 'is-active' : ''}`}
            onClick={() => onNavigate('/soporte')}
          >
            Soporte
          </button>
        </div>
      </div>

      {kind === 'privacidad' && (
        <article className="prose-card">
          <div>
            <p className="section-kicker">Privacidad y protección de datos</p>
            <h1>Política de privacidad de Junte</h1>
            <p style={{ marginTop: 6 }}>
              Responsable del servicio: <strong>Sho Nakamura</strong> · Sitio: {siteOrigin}
            </p>
          </div>

          <section>
            <h2>1. Qué datos guardamos</h2>
            <p>
              Solo recolectamos lo necesario para coordinar tus reuniones: tu correo electrónico de
              acceso, tu nombre visible, tu color de avatar, los calendarios (juntes) en los que
              participas, tus votos de disponibilidad, motivos opcionales y la lista de cosas por
              llevar.
            </p>
          </section>

          <section>
            <h2>2. Quién puede ver tu información</h2>
            <ul>
              <li>
                Tus calendarios son privados: solo pueden verlos las personas que tienen el enlace
                de invitación y se unen al grupo.
              </li>
              <li>
                No vendemos tus datos, no mostramos publicidad ni compartimos tu información con
                terceros para marketing.
              </li>
              <li>
                Los enlaces de invitación pueden rotarse o restringirse al organizador en cualquier
                momento desde los ajustes del calendario.
              </li>
            </ul>
          </section>

          <section>
            <h2>3. Infraestructura y seguridad</h2>
            <p>
              Los datos se almacenan en Supabase (PostgreSQL con aislamiento por usuario a nivel de
              fila — Row Level Security) y la interfaz se sirve desde Vercel bajo HTTPS estricto.
            </p>
          </section>

          <section>
            <h2>4. Tus derechos (acceso, rectificación y eliminación)</h2>
            <p>
              En cumplimiento del marco normativo de protección de datos vigente en Bolivia (D.S.
              1793 Art. 56 y Ley 453), puedes ejercer tus derechos directamente desde tu cuenta:
            </p>
            <ul>
              <li>
                <strong>Exportar tus datos:</strong> abre tu perfil en la barra superior y descarga
                tu archivo JSON completo.
              </li>
              <li>
                <strong>Editar tu nombre o perfil:</strong> actualizable en cualquier momento.
              </li>
              <li>
                <strong>Eliminar tu cuenta:</strong> desde tu perfil puedes borrar de forma
                permanente tu cuenta, votos y calendarios propios.
              </li>
            </ul>
            <p style={{ marginTop: 8 }}>
              Si necesitas asistencia adicional sobre privacidad o derechos ARCO, escríbenos desde el{' '}
              <button
                type="button"
                className="footer-link-btn text-link"
                onClick={() => onNavigate('/soporte')}
              >
                formulario de soporte
              </button>
              .
            </p>
          </section>
        </article>
      )}

      {kind === 'terminos' && (
        <article className="prose-card">
          <div>
            <p className="section-kicker">Condiciones de uso</p>
            <h1>Términos del servicio</h1>
            <p style={{ marginTop: 6 }}>
              Servicio independiente desarrollado y operado por <strong>Sho Nakamura</strong>.
            </p>
          </div>

          <section>
            <h2>1. Qué es Junte</h2>
            <p>
              Junte es una herramienta web gratuita para coordinar fechas en grupo, registrar
              disponibilidad y organizar qué lleva cada persona a una reunión.
            </p>
          </section>

          <section>
            <h2>2. Uso responsable</h2>
            <ul>
              <li>Comparte los enlaces de invitación únicamente con las personas de tu grupo.</li>
              <li>
                No utilices la plataforma para enviar spam, contenido ilícito ni intentar eludir los
                controles de acceso o límites de uso.
              </li>
              <li>
                Cada organizador es responsable de gestionar a los integrantes y el contenido de los
                calendarios que crea.
              </li>
            </ul>
          </section>

          <section>
            <h2>3. Disponibilidad y cambios</h2>
            <p>
              Trabajamos para mantener Junte estable y rápido, pero el servicio se ofrece tal cual
              está disponible. Podemos mejorar funciones o aplicar mantenimientos sin comprometer la
              privacidad de tus datos.
            </p>
          </section>

          <section>
            <h2>4. Cancelación y contacto</h2>
            <p>
              Puedes dejar de usar Junte y eliminar tu cuenta cuando quieras desde la configuración
              de tu perfil. Para dudas o reportes, utiliza la página de{' '}
              <button
                type="button"
                className="footer-link-btn text-link"
                onClick={() => onNavigate('/soporte')}
              >
                Soporte
              </button>
              .
            </p>
          </section>
        </article>
      )}

      {kind === 'soporte' && (
        <article className="prose-card">
          <div>
            <p className="section-kicker">Soporte directo</p>
            <h1>¿En qué te puedo ayudar?</h1>
            <p style={{ marginTop: 6 }}>
              Usa este formulario para reportar un fallo, enviar una sugerencia o tramitar cualquier
              solicitud de privacidad (ARCO). Tu mensaje llega directo a Sho Nakamura.
            </p>
          </div>

          <SupportForm defaultName={defaultName} />
        </article>
      )}
    </main>
  );
}
