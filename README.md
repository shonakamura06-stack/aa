# Fechaya · Organiza juntes y eventos con tu grupo

Aplicación web colaborativa en tiempo real para organizar juntes con amigos, acordar la mejor fecha en un calendario compartido y registrar motivos o conflictos importantes para el grupo.

## Funcionalidades principales

- **Nuevo junte**: Asunto, descripción del plan, horario y lugar tentativos, rango de fechas y días de la semana habilitados (todos los días, lunes a viernes, fines de semana o personalizado).
- **Invitación privada segura**: Enlace único con código criptográfico de 96 bits (`24 hex`), vista previa segura del evento y botón **Acordar día**.
- **Calendario digital colaborativo en tiempo real** (Supabase Realtime):
  - **Verde progresivo** cuando los amigos marcan *"Este día puedo"*.
  - **Rojo inmediato** cuando alguien marca *"No puedo"* (configurable por el dueño; si se desactiva, pasa a **ámbar** de conflicto parcial).
  - **Doble clic** (o botón *Escribir motivo / aviso* en móvil y teclado) para anotar el por qué (ej. *"Tenemos nuestra graduación"*), visible para todo el grupo.
- **Consenso automático y fecha final**: Ranking en vivo de los mejores días 100% verdes, fijación de fecha definitiva por el dueño, descarga estándar `.ics` para Google/Apple Calendar y mensaje listo para WhatsApp.
- **Ajustes del dueño**: Reglas de rojo automático, obligatoriedad de motivo, cierre de votación, gestión de miembros y rotación/revocación inmediata del enlace privado.

## Arquitectura de seguridad

- **PostgreSQL 17 + Row Level Security (`FORCE ROW LEVEL SECURITY`)** en todas las tablas (`junte_profiles`, `juntes`, `junte_members`, `junte_votes`, `junte_activity`).
- **RPCs `SECURITY DEFINER` con `SET search_path = ''`** y permisos mínimos por rol.
- **Rate limiting server-side** en esquema privado `private.rate_limits` (inaccesible a `anon`/`authenticated`) contra fuerza bruta de invitaciones y spam de votos.
- **Validación en triggers de base de datos**: bloquea fechas pasadas, fechas fuera de rango, días de semana deshabilitados, votos con votación cerrada, manipulación de `owner_id`/`invite_code` y caracteres Unicode BiDi.
- **Defensas en cliente**: CSP estricta, cero `dangerouslySetInnerHTML`, validación estricta de rutas e invitaciones, y escape RFC 5545 en `.ics` contra inyección de propiedades.

## Desarrollo local

```bash
cp .env.example .env
npm install
npm run dev
```

## Pruebas y verificación

```bash
npm run typecheck
npm test
npm run build
```

## Despliegue en Vercel

- `vercel.toml` es el **único** archivo de configuración (no agregar `vercel.json`: Vercel falla con
  `CONFLICTING_CONFIG_FILES`).
- Rutas: cada ruta válida (`/`, `/sobre`, `/privacidad`, `/terminos`, `/soporte`, `/j/:code`,
  `/junte/:id`) se reescribe a `/index.html`; cualquier otra ruta cae en `public/404.html` con
  **HTTP 404 real** (sin soft 404).
- **Importante**: al desplegar por API, `vercel.toml` debe ir en el payload inicial de `files`.
  Si solo viene dentro del tarball que descarga el `installCommand`, Vercel no lo lee y las rutas
  profundas devuelven 404.
- `/.well-known/security.txt` se genera en cada build desde `src/lib/site.ts`
  (`SITE_URL`, `PRIVACY_CONTACT_EMAIL`); no editarlo a mano.

## Variables de entorno

| Variable | Efecto |
| --- | --- |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Conexión a Supabase. |
| `VITE_ENABLE_GOOGLE_AUTH=true` | Muestra “Continuar con Google”. |
| `VITE_GUEST_ACCESS_ENABLED=true` | Habilita el acceso como invitado (nombre, sin correo). Requiere activar **Anonymous sign-ins** en Supabase Auth; con el valor por defecto (`false`) la app pide cuenta gratuita. |
| `VITE_SITE_URL` | Origen canónico usado en enlaces y emails. |
