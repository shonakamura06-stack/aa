import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import { BrandMark } from './BrandMark';

export type LegalDocKind = 'privacidad' | 'terminos' | 'soporte';

interface LegalPageViewProps {
  doc: LegalDocKind;
  onNavigateDoc: (doc: LegalDocKind) => void;
  onBack: () => void;
}

export function LegalPageView({ doc, onNavigateDoc, onBack }: LegalPageViewProps) {
  return (
    <main className="page-wrap legal-page">
      <div className="legal-topbar">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={15} />
          Volver a Junte
        </button>

        <div className="brand-link" style={{ cursor: 'default' }}>
          <BrandMark size={20} />
          <span>Junte</span>
        </div>
      </div>

      <nav className="legal-tabs" aria-label="Documentos legales y ayuda">
        <button
          type="button"
          className={`legal-tab ${doc === 'privacidad' ? 'is-active' : ''}`}
          onClick={() => onNavigateDoc('privacidad')}
        >
          Política de Privacidad
        </button>
        <button
          type="button"
          className={`legal-tab ${doc === 'terminos' ? 'is-active' : ''}`}
          onClick={() => onNavigateDoc('terminos')}
        >
          Términos y Condiciones
        </button>
        <button
          type="button"
          className={`legal-tab ${doc === 'soporte' ? 'is-active' : ''}`}
          onClick={() => onNavigateDoc('soporte')}
        >
          Soporte y Derechos ARCO
        </button>
      </nav>

      <article className="legal-sheet">
        {doc === 'privacidad' && (
          <>
            <div className="eyebrow">Última actualización: diciembre 2026</div>
            <h1 className="legal-title">Política de Privacidad</h1>
            <p className="legal-lead">
              Esta política describe con transparencia qué datos almacena <strong>Junte</strong>,
              por qué los solicita, dónde se alojan y cómo puedes acceder, corregir o eliminar toda
              tu información en cualquier momento, en concordancia con el artículo 56 del Decreto
              Supremo 1793 (Bolivia) y buenas prácticas internacionales de protección de datos.
            </p>

            <section className="legal-section">
              <h2>1. Datos que recopilamos y finalidad</h2>
              <ul>
                <li>
                  <strong>Cuenta y acceso:</strong> correo electrónico y contraseña cifrada (o enlace
                  mágico de un solo uso) gestionados mediante Supabase Auth exclusivamente para
                  autenticar tu sesión y permitir recuperación de cuenta.
                </li>
                <li>
                  <strong>Perfil visible al grupo:</strong> tu nombre o apodo (<code>display_name</code>)
                  y el color de tu inicial (<code>avatar_tone</code>). Tu correo electrónico{' '}
                  <strong>nunca</strong> se expone a otros participantes de tus juntes.
                </li>
                <li>
                  <strong>Contenido de tus juntes:</strong> título, descripción, horario/lugar
                  referencial, rango de fechas, votos de disponibilidad, motivos anotados, ítems de
                  la lista &ldquo;Qué llevar&rdquo; y registro cronológico de actividad del grupo.
                </li>
                <li>
                  <strong>Protección contra abuso:</strong> huellas criptográficas (hash SHA-256
                  truncado) de dirección IP de forma temporal (máximo 24 horas) únicamente para
                  prevenir fuerza bruta en la vista previa de enlaces de invitación.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2>2. Cookies y seguimiento</h2>
              <p>
                Junte <strong>no utiliza cookies publicitarias, píxeles de seguimiento ni analítica
                de terceros</strong>. Solo guarda el token técnico de sesión en el almacenamiento
                local del navegador (<code>junte-auth-session</code>) para mantener tu sesión activa.
              </p>
            </section>

            <section className="legal-section">
              <h2>3. Proveedores de infraestructura (encargados del tratamiento)</h2>
              <ul>
                <li>
                  <strong>Vercel Inc.:</strong> alojamiento estático del frontend web con cifrado
                  HTTPS (HSTS) y encabezados estrictos de seguridad.
                </li>
                <li>
                  <strong>Supabase Inc. (región sa-east-1, São Paulo):</strong> autenticación,
                  base de datos PostgreSQL 17 con seguridad a nivel de fila forzada (FORCE RLS) y
                  sincronización en tiempo real.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2>4. Derechos de acceso, rectificación, cancelación y eliminación</h2>
              <p>
                Puedes ejercer tus derechos directamente desde la aplicación sin esperas:
              </p>
              <ul>
                <li>
                  <strong>Rectificación:</strong> toca tu nombre en la barra superior para cambiar tu
                  apodo o color de avatar al instante.
                </li>
                <li>
                  <strong>Acceso / Portabilidad:</strong> dentro del mismo panel de perfil puedes
                  descargar una copia completa en JSON de tu perfil, juntes, votos y marcas.
                </li>
                <li>
                  <strong>Cancelación y eliminación:</strong> desde tu perfil puedes eliminar
                  permanentemente tu cuenta, lo que borra de inmediato tu usuario, perfil, juntes
                  propios, votos y marcas en cascada. También puedes salir de cualquier junte en la
                  pestaña <em>Grupo</em>.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2>5. Medidas de seguridad técnica y conservación</h2>
              <p>
                Todas las tablas tienen aislamiento estricto por membresía verificado en el servidor
                (FORCE RLS), las escrituras pasan exclusivamente por funciones validadas con límites
                de frecuencia, las contraseñas se almacenan con hash seguro y las rutas privadas
                (<code>/j/*</code> y <code>/junte/*</code>) bloquean indexación en buscadores. Tus
                datos se conservan únicamente mientras mantengas tu cuenta o el junte activo.
              </p>
            </section>
          </>
        )}

        {doc === 'terminos' && (
          <>
            <div className="eyebrow">Última actualización: diciembre 2026</div>
            <h1 className="legal-title">Términos y Condiciones de Uso</h1>
            <p className="legal-lead">
              Al crear una cuenta o utilizar <strong>Junte</strong> aceptas estas condiciones claras
              sobre cómo funciona la plataforma, qué responsabilidades corresponden a organizadores
              y participantes, y los alcances del servicio (en línea con el derecho a información
              veraz y completa de la Ley 453).
            </p>

            <section className="legal-section">
              <h2>1. Qué es Junte</h2>
              <p>
                Junte es una agenda colaborativa gratuita para coordinar fechas de reuniones con
                amigos o grupos pequeños, registrar motivos de disponibilidad, organizar una lista de
                qué llevar y generar una tarjeta visual para compartir la fecha confirmada.
              </p>
            </section>

            <section className="legal-section">
              <h2>2. Roles y administración de grupos</h2>
              <ul>
                <li>
                  <strong>Organizador (creador del junte):</strong> define título, fechas, reglas del
                  calendario, lista &ldquo;Qué llevar&rdquo;, fecha definitiva, puede retirar
                  participantes, revocar el enlace de invitación para nuevos ingresos o eliminar el
                  junte completo.
                </li>
                <li>
                  <strong>Participantes:</strong> ingresan mediante un enlace privado de 24
                  caracteres hexadecimales, votan su disponibilidad, anotan motivos, marcan sus ítems
                  en la checklist y pueden abandonar el junte en cualquier momento.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2>3. Uso permitido y conductas prohibidas</h2>
              <p>
                Te comprometes a usar Junte de forma lícita y respetuosa. Queda prohibido intentar
                acceder a juntes ajenos sin invitación, automatizar solicitudes abusivas (scraping o
                fuerza bruta), suplantar identidades o subir contenido ilegal, difamatorio o malicioso.
              </p>
            </section>

            <section className="legal-section">
              <h2>4. Eliminación de cuenta y disponibilidad</h2>
              <p>
                Puedes eliminar tu cuenta en cualquier momento desde tu perfil; la eliminación es
                irreversible y elimina tus juntes creados, votos y marcas. Junte se ofrece tal como
                está, procurando alta disponibilidad y copias de respaldo mediante su infraestructura,
                sin garantía absoluta frente a interrupciones de terceros o fuerza mayor.
              </p>
            </section>
          </>
        )}

        {doc === 'soporte' && (
          <>
            <div className="eyebrow">Ayuda, seguridad y privacidad</div>
            <h1 className="legal-title">Soporte y Derechos ARCO</h1>
            <p className="legal-lead">
              Si necesitas reportar un problema técnico, una vulnerabilidad de seguridad, realizar un
              reclamo o ejercer derechos sobre tus datos personales, aquí tienes las vías directas.
            </p>

            <div className="legal-callout">
              <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Autogestión inmediata en tu cuenta</strong>
                <p style={{ marginTop: 4, fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>
                  Una vez iniciada sesión, toca tu nombre en la esquina superior derecha para editar
                  tu perfil, descargar una copia completa de tus datos en JSON o eliminar tu cuenta y
                  todos tus registros al instante.
                </p>
              </div>
            </div>

            <section className="legal-section">
              <h2>Canal de contacto y reporte de incidentes</h2>
              <p>
                Para consultas sobre privacidad, reclamos o reporte responsable de fallos de
                seguridad, escríbenos indicando el asunto y (si aplica) la fecha aproximada del
                incidente:
              </p>
              <p style={{ marginTop: 10 }}>
                <a
                  href="mailto:soporte@junte.app?subject=Consulta%20Junte"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                >
                  <Mail size={14} />
                  soporte@junte.app
                </a>
              </p>
            </section>

            <section className="legal-section">
              <h2>Operación responsable</h2>
              <p>
                Servicio operado desde Santa Cruz de la Sierra, Bolivia. Ante cualquier incidente de
                seguridad confirmado que afecte datos personales, se revocarán sesiones afectadas, se
                corregirá la vulnerabilidad y se notificará a los usuarios involucrados.
              </p>
            </section>
          </>
        )}
      </article>
    </main>
  );
}
