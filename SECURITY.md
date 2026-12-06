# Seguridad en Fechaya

## Cómo reportar una vulnerabilidad

- **Canal:** https://junte-agenda.vercel.app/soporte (o el correo de privacidad publicado en la Política de Privacidad).
- **Qué incluir:** pasos para reproducir, impacto que crees que tiene, URL afectada y, si aplica, captura o petición HTTP.
- **Qué NO hacer:** no publiques el detalle antes de que lo resolvamos, no accedas a datos de otras personas, no ejecutes pruebas de carga o escaneos agresivos contra producción.
- **Compromiso:** acusamos recibo en 72 horas hábiles y damos un plazo estimado de corrección. No iniciamos acciones legales contra quien reporta de buena fe y respeta estos límites.

## Alcance

En alcance: `junte-agenda.vercel.app`, el proyecto Supabase asociado y el código de este repositorio.
Fuera de alcance: ingeniería social, denegación de servicio, spam masivo, ataques físicos o pruebas sobre cuentas de terceros.

## Arquitectura de seguridad (resumen)

| Capa | Medida |
| --- | --- |
| Base de datos | RLS + FORCE RLS en las 16 tablas, funciones `SECURITY DEFINER` con `search_path = ''` y grants mínimos |
| Límites | `private.check_rate_limit()` + triggers de cupo (60 juntes/cuenta, 100 miembros/junte, 80 ítems de lista) |
| Validación | CHECK de longitud en todas las tablas de texto, enlaces solo `https` con dominios de mapas permitidos |
| Autenticación | Supabase Auth (PKCE), Turnstile opcional por variable de entorno, recuperación de contraseña sin revelar si el correo existe |
| Transporte | TLS obligatorio, HSTS con `preload`, CSP aplicada parcial + Report-Only completa |
| Aislamiento | `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY` |
| Secretos | Solo la clave publishable/anon en el cliente; gitleaks en CI; `service_role` nunca en el repo |
| Invitaciones | Códigos de 24 hex aleatorios, rotación, revocación y expiración opcional |

## Runbook de incidentes

1. **Detectar y registrar** (0–15 min): abre un issue privado o nota con hora, síntoma, rutas afectadas y evidencia. No borres nada todavía.
2. **Contener** (15–60 min):
   - Si hay abuso de una cuenta: rotar el código de invitación del junte afectado y expulsar al miembro.
   - Si hay sospecha de filtración de claves: en Supabase → Settings → API, rotar las claves; en Vercel, rotar variables; redeploy.
   - Si hay ataque automatizado: activar *Attack Challenge Mode* en Vercel → Firewall y subir el nivel de captcha en Supabase → Attack Protection.
   - Si hay pérdida de datos: pausar escrituras (modo mantenimiento) antes de restaurar.
3. **Evaluar** (1–4 h): qué datos, de quiénes, durante cuánto tiempo; revisa `auth.audit_log_entries`, logs de Vercel y de Supabase.
4. **Notificar** (≤72 h si hay riesgo para derechos): a las personas afectadas y, en Bolivia, a la autoridad competente (D.S. 1793). Texto mínimo: qué pasó, qué datos, qué hicimos, qué debe hacer la persona.
5. **Corregir y verificar**: migración o parche, pruebas, deploy, verificación en vivo.
6. **Post-mortem** (≤7 días): causa raíz, línea de tiempo, acción concreta con responsable y fecha, y una prueba automatizada que impida la regresión.

## Copias de seguridad

- **Base de datos:** revisa en Supabase → Database → Backups qué retención tiene tu plan. En planes sin backups automáticos, exporta semanalmente:
  ```bash
  pg_dump "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres" \
    --no-owner --no-privileges -f backups/junte-$(date +%F).sql
  ```
  Guarda el archivo fuera de este repositorio (disco cifrado o almacenamiento privado). Nunca lo subas a Git.
- **Código y configuración:** el repositorio y `vercel.toml` son la fuente de verdad; las variables de entorno se recrean desde `.env.example` y el gestor de secretos.
- **Prueba de restauración:** una vez por trimestre restaura el dump en un proyecto de prueba y verifica que las 16 tablas y las políticas RLS estén presentes.
- **Borrado:** al eliminar una cuenta se borran sus datos y su registro en `auth.users`; las copias de seguridad expiran según la retención del plan (máximo 30 días asumido en la Política de Privacidad).

## Contacto

Las solicitudes de seguridad y privacidad se atienden por `/soporte`. No se aceptan reportes por canales públicos con datos de terceros.
