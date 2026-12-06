import { getSiteOrigin } from '../lib/security';
import {
  PRIVACY_CONTACT_EMAIL,
  SITE_SUPPORT_PATH,
  getPrivacyContactEmail,
  getPrivacyContactMailto,
} from '../lib/site';
import { SupportForm } from './SupportForm';

export type LegalPageKind = 'privacidad' | 'terminos' | 'soporte';

interface LegalPageViewProps {
  kind: LegalPageKind;
  defaultName?: string;
  onBack: () => void;
  onNavigate: (path: string) => void;
}

const LAST_UPDATED = '5 de diciembre de 2026';

/**
 * Vía de contacto de privacidad.
 *
 * Se alimenta de `PRIVACY_CONTACT_EMAIL` (src/lib/site.ts). Mientras esa
 * constante esté vacía se usa el formulario de soporte, que es el canal que
 * realmente responde hoy.
 */
function PrivacyContact({ onNavigate }: { onNavigate: (path: string) => void }) {
  const mailto = getPrivacyContactMailto();
  if (mailto) {
    return (
      <a className="text-link" href={mailto}>
        {PRIVACY_CONTACT_EMAIL}
      </a>
    );
  }
  return (
    <button
      type="button"
      className="footer-link-btn text-link"
      onClick={() => onNavigate(SITE_SUPPORT_PATH)}
    >
      formulario de soporte
    </button>
  );
}

export function LegalPageView({ kind, defaultName = '', onBack, onNavigate }: LegalPageViewProps) {
  const siteOrigin = getSiteOrigin();
  const privacyEmail = getPrivacyContactEmail();

  return (
    <main className="prose-shell">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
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
            <h1>Política de privacidad de Fechaya</h1>
            <p style={{ marginTop: 6 }}>
              Última actualización: <strong>{LAST_UPDATED}</strong> · Responsable:{' '}
              <strong>Sho Nakamura</strong> (Santa Cruz de la Sierra, Bolivia) · Sitio: {siteOrigin}
            </p>
            <p style={{ marginTop: 2 }}>
              Contacto de privacidad: <PrivacyContact onNavigate={onNavigate} />
            </p>
          </div>

          <section>
            <h2>Responsable del tratamiento</h2>
            <ul>
              <li>
                <strong>Responsable:</strong> Sho Nakamura, persona natural, con domicilio en Santa
                Cruz de la Sierra, Bolivia.
              </li>
              <li>
                <strong>Sitio:</strong> {siteOrigin} · <strong>Contacto de privacidad:</strong>{' '}
                <PrivacyContact onNavigate={onNavigate} />
              </li>
              <li>
                <strong>Encargados de tratamiento:</strong> Supabase (base de datos y autenticación)
                y Vercel (alojamiento y entrega del sitio). Ambos actúan por cuenta del responsable,
                con contratos de tratamiento de datos y sin permiso para usar la información para
                fines propios.
              </li>
              <li>
                <strong>Autoridad de control:</strong> en Bolivia, la autoridad competente en
                protección de datos personales en el marco del D.S. 1793 (AGETIC).
              </li>
            </ul>
          </section>

          <section>
            <h2>1. Qué datos recogemos</h2>
            <ul>
              <li>
                <strong>De tu cuenta:</strong> correo electrónico, nombre visible y color de avatar.
              </li>
              <li>
                <strong>De tu uso:</strong> los juntes en los que participas, tus votos de
                disponibilidad, motivos y notas opcionales, la lista de qué llevar, encuestas,
                gastos compartidos y asistencia.
              </li>
              <li>
                <strong>Ubicación y direcciones:</strong> si el organizador agrega un lugar,
                dirección o enlace de mapa, esos datos son visibles únicamente para las personas que
                ingresan a ese junte con el enlace de invitación.
              </li>
              <li>
                <strong>Clima (opcional, apagado por defecto):</strong> nada se consulta hasta que
                pulses «Mostrar clima» y aceptes el aviso. El campo de ciudad <em>siempre empieza
                vacío</em>: el lugar del junte no se usa, ni se copia, ni se sugiere. Cuando
                escribes una ciudad, el buscador de Open-Meteo recibe <em>ese nombre</em> y el
                servicio de pronóstico recibe <em>sus coordenadas</em>; <strong>las dos consultas
                llevan tu dirección IP</strong>. Nunca se envían el nombre, el título, la dirección
                completa, las notas, los votos ni el identificador del junte, y no se usa la
                ubicación del dispositivo. Tu permiso y la ciudad que eliges se guardan
                <strong>solo en la memoria de esta pestaña</strong> mientras la usas: «Ocultar
                clima» cancela las consultas y esconde la capa, pero no borra ese permiso ni la
                ciudad; «Retirar permiso y borrar ciudad» cancela, limpia la caché y la ciudad y
                vuelve a pedirte permiso. Al recargar o cerrar la pestaña se olvida todo: no se
                guarda nada en el dispositivo.
              </li>
              <li>
                <strong>Datos técnicos mínimos:</strong> dirección IP y cabeceras del navegador que
                los proveedores de infraestructura registran por seguridad y estabilidad. No pedimos
                documentos de identidad ni datos de tarjetas de pago.
              </li>
            </ul>
          </section>

          <section>
            <h2>Base legal del tratamiento</h2>
            <ul>
              <li>
                <strong>Ejecución del servicio:</strong> crear tu cuenta, guardar tus juntes, tus
                votos y la lista de qué llevar (Ley 164, principio de finalidad; D.S. 1793).
              </li>
              <li>
                <strong>Consentimiento:</strong> registrar la aceptación de estos documentos con
                fecha y versión. El clima es una capa aparte: se pide permiso antes de consultar y
                se puede revocar en cualquier momento con «Retirar permiso y borrar ciudad»;
                «Ocultar clima» solo esconde la capa y cancela las consultas.
              </li>
              <li>
                <strong>Interés legítimo:</strong> seguridad del servicio, prevención de abuso
                (límites de uso, verificación anti-bots, registro de errores) y mejora de la
                estabilidad.
              </li>
              <li>
                <strong>Obligación legal:</strong> conservar lo estrictamente necesario para atender
                requerimientos de autoridades competentes.
              </li>
            </ul>
          </section>

          <section>
            <h2>2. Proveedores y transferencias internacionales</h2>
            <p>
              No vendemos tus datos, no mostramos publicidad ni compartimos tu información con
              terceros para marketing. Para operar la plataforma utilizamos proveedores técnicos que
              pueden procesar datos en servidores fuera de Bolivia (como Brasil o Estados Unidos):
            </p>
            <ul>
              <li>
                <strong>Supabase:</strong> base de datos PostgreSQL (con aislamiento por usuario a
                nivel de fila — Row Level Security) y autenticación.
              </li>
              <li>
                <strong>Vercel:</strong> alojamiento web bajo HTTPS estricto.
              </li>
              <li>
                <strong>Tipografías:</strong> Fraunces e Inter se sirven desde el propio sitio
                (autoalojadas), sin pedidos a Google Fonts.
              </li>
              <li>
                <strong>Open-Meteo:</strong> geocodificación de la ciudad que escribes y pronóstico
                del clima hasta 16 días, solo si aceptas el aviso. Datos abiertos con licencia
                CC BY 4.0; su API gratuita es para uso no comercial. Si Fechaya empieza a
                monetizarse, habrá que revisar licencia y plan antes de seguir usando el servicio.
              </li>
            </ul>
          </section>

          <section>
            <h2>3. Cookies y almacenamiento local</h2>
            <p>
              Usamos almacenamiento local del navegador (<code>localStorage</code>) estrictamente
              para mantener tu sesión activa, tu preferencia de tema (claro/oscuro) y el estado de
              la guía rápida. El clima <strong>no</strong> se guarda en el navegador ni en el
              dispositivo: los datos, tu permiso y la ciudad elegida viven en la memoria de la
              pestaña, «Ocultar clima» solo esconde la capa y «Retirar permiso y borrar ciudad» los
              borra; al recargar o cerrar la pestaña se olvidan. No utilizamos cookies de
              publicidad ni rastreadores de marketing.
            </p>
          </section>

          <section>
            <h2>4. Conservación y tus derechos</h2>
            <p>
              Conservamos tus datos mientras mantengas tu cuenta activa. En cumplimiento de la
              normativa boliviana vigente en tecnologías de información y protección de datos (Ley
              164 y D.S. 1793 Art. 56) —y respetando los derechos aplicables según tu país— puedes
              ejercer acceso, rectificación, exportación y eliminación en cualquier momento:
            </p>
            <ul>
              <li>
                <strong>Exportar tus datos:</strong> abre tu perfil en la barra superior y descarga
                tu archivo JSON completo.
              </li>
              <li>
                <strong>Editar tu perfil:</strong> actualiza tu nombre o color cuando quieras.
              </li>
              <li>
                <strong>Eliminar tu cuenta:</strong> desde tu perfil puedes borrar permanentemente
                tu cuenta, tus votos y los calendarios que organizaste.
              </li>
            </ul>
            <p style={{ marginTop: 8 }}>
              <strong>Plazos de conservación:</strong> los datos de tu cuenta y de tus juntes se
              conservan mientras la cuenta exista; al eliminarla se borran de inmediato y de las
              copias de seguridad en un máximo de 30 días. Los mensajes de soporte se conservan 24
              meses y los registros técnicos de seguridad (dirección IP, límites de uso) 30 días; los
              datos de clima, el permiso y la ciudad elegida solo viven en la memoria de la pestaña
              mientras está abierta. No
              conservamos datos anonimizados más de lo necesario para esas finalidades.
            </p>
            <p style={{ marginTop: 8 }}>
              <strong>Seguridad y brechas:</strong> aplicamos cifrado en tránsito (TLS), aislamiento
              por filas en la base de datos, límites de uso y verificación anti-bots. Si ocurriera
              una brecha que afecte tus derechos, la comunicaremos sin demora injustificada a la
              autoridad competente y a las personas afectadas, indicando qué pasó y qué hicimos.
            </p>
            <p style={{ marginTop: 8 }}>
              Para consultas o solicitudes de privacidad,{' '}
              {privacyEmail
                ? `escríbenos a ${privacyEmail} o usa el`
                : 'contáctanos desde el'}{' '}
              <PrivacyContact onNavigate={onNavigate} />. Respondemos en un plazo máximo de 15 días
              hábiles.
            </p>
          </section>

          <section>
            <h2>5. Menores de edad y cambios</h2>
            <p>
              Fechaya no está dirigido a menores de 16 años. Si un menor registró datos sin
              autorización, avísanos por soporte para eliminar la cuenta. Cuando actualicemos esta
              política cambiaremos la fecha superior y avisaremos dentro de la aplicación ante
              cambios relevantes.
            </p>
          </section>

          <section>
            <h2>6. Vigencia y versiones</h2>
            <p>
              Versión vigente: <strong>2026-12</strong>, en vigor desde el{' '}
              <strong>{LAST_UPDATED}</strong>. Historial: 2026-10 (primera versión publicada) y
              2026-12 (detalle de responsable, base legal, plazos de conservación, clima y brechas de
              seguridad).
            </p>
            <p>
              Al crear tu cuenta registramos la fecha y la versión de estos documentos que aceptaste,
              y guardamos ese registro junto a tu perfil. Si cambiamos el texto de forma sustantiva
              subiremos la versión y te pediremos una nueva aceptación antes de seguir usando el
              servicio. Puedes consultar el texto vigente siempre en esta página y en{' '}
              <a
                href="/terminos"
                className="text-link"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/terminos');
                }}
              >
                Términos del servicio
              </a>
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
              Última actualización: <strong>{LAST_UPDATED}</strong> · Operado por{' '}
              <strong>Sho Nakamura</strong> (Bolivia).
            </p>
          </div>

          <section>
            <h2>1. Qué es Fechaya y edad mínima</h2>
            <p>
              Fechaya es una herramienta web gratuita para coordinar fechas en grupo, registrar
              disponibilidad y organizar qué lleva cada persona a un encuentro. Al usar Fechaya aceptas
              estos términos y declaras tener al menos 16 años.
            </p>
          </section>

          <section>
            <h2>2. Uso responsable y contenido</h2>
            <ul>
              <li>Comparte los enlaces de invitación únicamente con las personas de tu grupo.</li>
              <li>
                No utilices la plataforma para spam, contenido ilícito, acoso, suplantación ni para
                eludir controles de acceso o límites de uso.
              </li>
              <li>
                Cada persona es responsable del contenido que escribe (nombres, motivos, notas y
                direcciones). Podemos retirar contenido abusivo o suspender cuentas que incumplan
                estas reglas.
              </li>
            </ul>
          </section>

          <section>
            <h2>3. Propiedad intelectual</h2>
            <p>
              La marca Fechaya, su diseño y código pertenecen a Sho Nakamura. Los datos y planes que
              creas con tu grupo siguen siendo de sus participantes.
            </p>
          </section>

          <section>
            <h2>4. Disponibilidad y limitación de responsabilidad</h2>
            <p>
              Trabajamos para mantener Fechaya estable y rápido, pero el servicio se ofrece “tal cual”
              y según disponibilidad. En la medida permitida por la ley, Fechaya no se responsabiliza
              por pérdidas indirectas, planes cancelados, errores de horario o lo que ocurra en los
              encuentros organizados con la herramienta. Revisa siempre los datos antes de confirmar.
            </p>
          </section>

          <section>
            <h2>5. Ley aplicable, cancelación y contacto</h2>
            <p>
              Puedes eliminar tu cuenta cuando quieras desde tu perfil. Estos términos se rigen por
              las leyes del Estado Plurinacional de Bolivia, siendo competentes los tribunales de
              Santa Cruz de la Sierra, salvo disposición imperativa de consumo de tu país. Para dudas
              o reportes, {privacyEmail ? `escribe a ${privacyEmail} o usa el` : 'utiliza el'}{' '}
              <button
                type="button"
                className="footer-link-btn text-link"
                onClick={() => onNavigate(SITE_SUPPORT_PATH)}
              >
                formulario de soporte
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
              solicitud de privacidad y datos personales. Tu mensaje llega directo a Sho Nakamura.
            </p>
          </div>

          <SupportForm defaultName={defaultName} />
        </article>
      )}
    </main>
  );
}
