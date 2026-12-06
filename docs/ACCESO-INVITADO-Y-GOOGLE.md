# Acceso de invitados y "Continuar con Google"

La app **detecta sola** qué accesos están activos preguntando a Supabase
(`GET /auth/v1/settings`, público) al cargar. Si activas cualquiera de los dos
en el panel, aparece en la interfaz en la siguiente visita, **sin redeploy**.

Código: `src/lib/authProviders.ts` · `src/components/AuthView.tsx`.

## 1. Invitados (votar sin registrarse) — 1 interruptor

1. Supabase → **Authentication** → **Sign In / Providers**.
2. Baja hasta **Anonymous sign-ins** → activar → **Save**.
3. Listo: quien abre un enlace `/j/…` ve la pestaña **Invitado**, escribe su
   nombre y vota. Crear un junte sigue pidiendo cuenta (y aparece el aviso).
4. Opcional, para limitar abuso: **Authentication → Rate limits → Anonymous
   users** en 30/hora (ya viene así).

Sin este interruptor, la interfaz muestra solo correo/contraseña y enlace
mágico: nunca promete algo que el backend vaya a rechazar.

## 2. Google — 4 pasos (gratis)

**a) Google Cloud Console**

1. https://console.cloud.google.com → crea un proyecto (ej. `Fechaya`).
2. **APIs y servicios → Pantalla de consentimiento OAuth**: tipo *Externo*,
   nombre de la app `Fechaya`, correo de soporte, dominio `fechaya.vercel.app`.
   Publica la app (con ámbito `email` + `profile` no requiere revisión).
3. **APIs y servicios → Credenciales → Crear credenciales → ID de cliente OAuth**
   → tipo **Aplicación web**.
4. En **URIs de redirección autorizados** pega exactamente:
   `https://bwlrhifpfmknkpeyjypa.supabase.co/auth/v1/callback`
   En **Orígenes autorizados**: `https://fechaya.vercel.app`
5. Copia **Client ID** y **Client Secret**.

**b) Supabase**

6. **Authentication → Sign In / Providers → Google** → activar.
7. Pega Client ID y Client Secret → **Save**.
8. Verifica en **Authentication → URL Configuration** que
   `https://fechaya.vercel.app/**` esté en *Redirect URLs* (ya está).

En cuanto guardes, el botón **Continuar con Google** aparece en la pantalla de
acceso y devuelve a la persona a la misma ruta (incluido el `junte` que estaba
abriendo).

## 3. Variables de entorno (opcionales)

No son necesarias: la detección es automática. Existen como interruptor de
emergencia si alguna vez quieres forzar el apagado.

```
VITE_GUEST_ACCESS_ENABLED=false
VITE_ENABLE_GOOGLE_AUTH=false
```

## 4. Qué NO se toca

- Las sesiones existentes (`fechaya-auth-session`) siguen válidas.
- Los enlaces `/j/:code` ya compartidos siguen funcionando.
- Un invitado anónimo puede votar, pero **no** crear juntes ni ver datos de
  otras personas.

## Estado comprobado (4 dic 2026, solo lectura)

Consultado contra la base y la configuración reales del proyecto, sin escribir datos ni cambiar Auth:

| Comprobación | Resultado |
| --- | --- |
| «Anonymous sign-ins» | **apagado** (`external_anonymous_users_enabled: false`) |
| Google | **apagado**, sin client ID (`external_google_enabled: false`) |
| Captcha de Supabase | **apagado** (`security_captcha_enabled: false`, sin secreto) |
| Límite de usuarios anónimos | 30/hora (configurado, sin uso mientras esté apagado) |
| Límite de correos | 2/hora · OTP 30/hora · refresh 150/hora |
| Confirmación de correo | automática (`mailer_autoconfirm: true`) |
| Vinculación manual de identidades | **apagada** (`security_manual_linking_enabled: false`) |
| RLS en `juntes` y tablas hijas | habilitado y forzado; lectura solo para integrantes |
| `junte_profiles.is_guest` | lo rellena el trigger `handle_new_junte_user` desde `is_anonymous` |
| Conversión invitado → cuenta | trigger `handle_junte_user_upgrade` pone `is_guest = false` al dejar de ser anónimo |

### Qué funciona hoy en el código

- La pestaña **Invitado** solo se dibuja si hay una invitación pendiente **y** Supabase responde
  `anonymous: true` (o si se fuerza `VITE_GUEST_ACCESS_ENABLED=true`). Con el proveedor apagado no
  se promete nada.
- Entrar como invitado: nombre (2–48) + `signInAnonymously`, con `captchaToken` si hay Turnstile.
  Luego `join_junte_by_code` (límite 20 cada 5 min) y votos con `upsert_junte_vote`, que exige ser
  integrante y limita 160/min. La sesión se guarda en `localStorage` (`persistSession`,
  `autoRefreshToken`, PKCE) y se refresca sola.
- **Guardar cuenta** usa `supabase.auth.updateUser({ email, password })` sobre la **misma** sesión:
  el uid no cambia, así que votos, membresías y notas siguen siendo suyos. No se crea un usuario
  nuevo.
- Un invitado no ve el creador: `openCreateJunte` mira `profile.is_guest` y
  `session.user.is_anonymous` y abre «Guardar cuenta».

### Lo que faltaba y se corrigió: crear en el servidor

`create_junte` y `duplicate_junte` solo comprobaban `auth.uid() is null`. Una sesión anónima **tiene**
uid, así que un invitado podía llamar al RPC por su cuenta y crear juntes. Ahora hay un trigger
`guard_junte_requires_account` (migración `014_guard_junte_requires_account.sql`, **aplicada**):

- Lee `auth.jwt() ->> 'is_anonymous'`; solo bloquea cuando es `true`.
- Cubre `create_junte`, `duplicate_junte` y cualquier ruta futura de INSERT.
- Probado en producción sin dejar datos: un INSERT con claim anónimo devuelve `42501 FORBIDDEN`;
  sin el claim, el guardia deja pasar (la prueba llegó hasta la violación de clave foránea, que es
  lo esperado con un uid inexistente).
- Cuentas con correo u Google no se ven afectadas: su JWT no trae `is_anonymous: true`.

### Riesgos y pendientes (no resueltos aquí)

1. **Google para un invitado**: vincular Google a una sesión anónima requiere activar *Manual
   linking* en Supabase y usar `linkIdentity`; hoy ese botón no existe y el modal solo ofrece
   correo + contraseña. Con el enlace mágico o Google desde cero se crea **otra** cuenta y se
   pierden los votos del invitado.
2. **Sin cuota al crear**: `create_junte` y `duplicate_junte` no llaman a `private.check_rate_limit`
   (votar, unirse, encuestas y notas sí). Con cuentas reales el abuso exige registrarse; si se abre
   el acceso anónimo conviene añadir `PERFORM private.check_rate_limit('junte-create:' || v_uid::text, 20, 3600)`.
   **Actualizado (ronda 15)**: el límite ya está aplicado (migración 015) y el puente a Google está
   implementado pero apagado; ver la sección «Ronda 15» al final.
3. **Captcha apagado**: el código ya manda `captchaToken` y solo carga el script con
   `VITE_TURNSTILE_SITE_KEY`, pero Supabase no valida nada hasta pegar la *secret* en
   Authentication → Attack Protection. No se activó desde aquí.
4. **Sesión anónima irrecuperable** por diseño: si se borra el navegador o se cierra sesión, no hay
   forma de volver. El modal de «Guardar cuenta» ahora lo dice explícitamente.
5. **No abrir «Anonymous sign-ins»** hasta tener captcha y una cuota de creación; con el guardia
   nuevo al menos no se podrán crear juntes, pero sí cuentas anónimas en masa (30/h por IP) y votos.

### Pruebas

`tests/guestAccess.test.ts` (12): detección de invitado por perfil o sesión, botón de crear que abre
«Guardar cuenta», pestaña Invitado condicionada a invitación + proveedor, captcha en el alta,
conversión con `updateUser` (sin `signUp`), persistencia de sesión, guardia de la migración 014,
creación y voto solo por RPC, y ausencia de claves privadas o secretos en `src/`.

---

## Ronda 15: límite al crear y puente a Google (preparado, apagado)

### 1. Crear juntes ya tiene cuota

Migración **015** (aplicada en producción): trigger `rate_limit_junte_create` (`BEFORE INSERT` en
`public.juntes`) que llama a `private.check_rate_limit('junte-create:' || auth.uid(), 20, 3600)`.
Cubre `create_junte` y `duplicate_junte`, porque las dos insertan en `public.juntes`, y no altera el
guardia de la 014: el trigger del guardia se ejecuta antes, así que un invitado recibe `42501` sin
gastar cuota.

Comprobado sin escribir nada: `private.check_rate_limit('qa-probe-limit', 3, 60)` cuatro veces dentro
de una transacción con `rollback` → tres pasan, la cuarta lanza `RATE_LIMITED: Demasiados intentos…`.
El cliente ya traduce ese prefijo. **No probado**: agotar la cuota real creando juntes (no se crean
datos en esta ronda).

### 2. Vincular Google a un invitado: lo que dice Supabase, comprobado

Fuentes oficiales consultadas el 4 dic 2026 (`guides/auth/auth-anonymous`,
`…/auth-anonymous/convert`, `…/auth-identity-linking`, `…/auth/identities`):

- Un usuario anónimo **no tiene identidades**. Convertirlo a Google exige *Manual linking* activado
  (beta) y `supabase.auth.linkIdentity({ provider: 'google' })`.
- `linkIdentity` **redirige** a Google y vuelve a la app. El resultado no siempre está disponible
  como promesa rechazada: si el Google ya pertenece a otra cuenta, Supabase responde
  `identity_already_exists` y el error llega en la URL de retorno (`?error_code=…` o en el hash).
- Tras vincular, el token de la pestaña sigue diciendo `is_anonymous: true` hasta
  `refreshSession()`; mientras tanto, el guardia de la 014 seguiría bloqueando crear juntes.
- **No hay fusión de cuentas**: si el Google ya existe, Supabase se niega y no mueve datos. Cualquier
  «fusión» sería copiar filas entre uids a mano, y eso no se hace aquí.

### 3. Qué se implementó (y por qué no se ve todavía)

- `src/lib/googleLinking.ts`: `canOfferGoogleLink` (interruptor **y** proveedor activo),
  `classifyGoogleLinkError` (`identity_already_exists` propio vs. de otra cuenta,
  `manual_linking_disabled`, `provider_disabled`, cancelación) y copia que nunca promete fusionar.
- `src/lib/api.ts`: `linkGoogleToGuest` usa `linkIdentity` (nunca `signInWithOAuth`, que iniciaría
  sesión en otra cuenta) y refresca; `refreshSessionAfterGoogleLink` refresca al volver de Google
  usando una marca en `sessionStorage`, para que el claim `is_anonymous` cambie de verdad antes de
  reintentar crear.
- `src/components/UpgradeGuestModal.tsx`: «Vincular Google a esta sesión» solo se pinta con
  `VITE_GOOGLE_LINK_ENABLED=true` **y** Google activo. Si Google está activo pero vincular no, se
  avisa de que esa ruta crearía otra cuenta y no se ofrece.
- `src/App.tsx`: al volver con `error_code`, se muestra el mensaje y se limpian solo esos
  parámetros de la URL; la sesión de invitado se queda como está.

**En producción no aparece ningún botón nuevo**: `security_manual_linking_enabled: false`,
`external_google_enabled: false` y la variable sin definir. Es intencional: no se activa nada de
Auth en esta ronda.

### 4. Para activarlo más adelante (cuando toque, no ahora)

1. Supabase → Authentication → Sign In / Providers → Google: activar y pegar client ID/secret
   (nunca en el repositorio).
2. Authentication → Manual linking: activar (beta).
3. Añadir `https://fechaya.vercel.app/**` a los redirects permitidos.
4. Definir `VITE_GOOGLE_LINK_ENABLED=true` en Vercel y desplegar.
5. Probar **con una cuenta de prueba**: vincular un invitado nuevo; vincular un Google que ya tenga
   cuenta y comprobar que se ve el aviso, que la sesión de invitado sigue abierta y que no se movió
   ningún voto.

### 5. Límites que siguen abiertos

1. El flujo de Google **no está probado de punta a punta** porque las dos palancas están apagadas.
2. Captcha sigue desactivado en el servidor (solo se activa pegando la *secret* en Supabase).
3. No hay purga programada de usuarios anónimos huérfanos.
4. El enlace mágico o «entrar con Google» desde cero siguen creando otra cuenta: el modal lo dice y
   propone correo + contraseña.
5. Cualquier miembro puede `duplicate_junte` (comportamiento actual, fuera del alcance de esta ronda).

### 6. Despliegue de la ronda

Código `0807429688ed371d3899502c917a9325a93a220c`, deployment
`dpl_D9M8GvdrHw8gUcdBbYfzVXAMQo54` (`junte-agenda-r14`, producción, alias
`fechaya.vercel.app`). La migración 015 ya estaba aplicada antes del despliegue.

---

## Ronda 16 (acceso): lo que faltaba en el código, corregido sin activar nada

Sho autorizó completar el acceso con Google y el acceso de invitados por enlace. Esta ronda cierra
**huecos de código**, no enciende proveedores: la configuración de Google Cloud la hace Sho y en
Supabase siguen apagados Google, anónimos y manual linking, y el captcha sigue sin secreto.

### 1. La interfaz ya no promete accesos que el backend rechazaría

Antes: `anonymousAllowed = IS_GUEST_ACCESS_ENABLED || providers.anonymous` y
`googleAllowed = IS_GOOGLE_AUTH_ENABLED || providers.google`. Con una variable puesta y el proveedor
apagado, se pintaba un botón que iba a fallar.

Ahora:

- **Invitados:** `IS_GUEST_ACCESS_ENABLED && providers.anonymous`. Hacen falta el interruptor de
  producto **y** que `/auth/v1/settings` confirme que Supabase acepta sesiones anónimas.
- **Google:** solo `providers.google` (la variable queda solo para el registro de cambios). Si
  Sho activa Google en el panel, el botón aparece sin redeploy; si `/settings` falla, no se muestra
  nada (falla cerrado).

### 2. Consentimiento al crear cuenta con Google

El formulario pedía Términos/Privacidad para correo, enlace mágico e invitado, pero **no** para
Google. Ahora:

- En la pestaña de registro, «Continuar con Google» exige la casilla marcada; en «Ya tengo cuenta»
  no se exige (es una cuenta existente).
- Al marcarla se guarda una marca en `sessionStorage` y, a la vuelta, con sesión, se llama a
  `accept_terms` una vez. Si el RPC falla, la marca se conserva para el siguiente arranque; si no se
  marcó la casilla, no se registra nada.

### 3. Una cuenta recién vinculada ya no se queda bloqueada

`isGuestSession` sumaba perfil y claim (`profileIsGuest || sessionIsAnonymous`). Al vincular Google,
el token se refresca antes de que el trigger `handle_junte_user_upgrade` (migración 006) apague
`is_guest`: durante esa ventana la persona seguía viendo «Guardar cuenta» aunque el servidor ya la
dejaba crear.

Ahora **manda el claim de la sesión** (el mismo que mira el trigger de la 014) y el perfil solo
decide si no hay claim. Un invitado sigue bloqueado; una cuenta vinculada no.

### 4. Lo que el backend ya soporta para invitados (comprobado en solo lectura)

- `join_junte_by_code`, `upsert_junte_vote`, `create_junte`, `duplicate_junte` y `leave_junte` son
  `SECURITY DEFINER` y ejecutables por `authenticated` (el rol que tienen las sesiones anónimas).
  Ninguno menciona `is_anonymous`: un invitado puede unirse y votar si es miembro.
- Las políticas RLS de `juntes`, `junte_members`, `junte_votes` y `junte_profiles` no excluyen
  anónimos; se basan en pertenencia.
- Crear sigue bloqueado en el servidor por el trigger de la 014 y limitado a 20/h por cuenta por el
  de la 015.

### 5. Qué falta para **activarlo** (no lo hago desde aquí)

1. **Captcha real operativo**: site key en `VITE_TURNSTILE_SITE_KEY` y *secret* en Supabase →
   Authentication → Attack Protection. Sin eso no se abre «Anonymous sign-ins».
2. `external_anonymous_users_enabled = true` y `VITE_GUEST_ACCESS_ENABLED=true`.
3. Verificación no destructiva completa con anónimos encendidos: crear una sesión anónima de
   prueba, unirse por enlace, votar y comprobar que crear devuelve `42501`; sin tocar juntes reales
   (hace falta un junte de prueba o un entorno aparte, que hoy no existe).
4. Google: provider activo en Supabase con las credenciales que configure Sho y
   `https://fechaya.vercel.app/**` en redirects (ya está en `uri_allow_list`).
5. Google para invitados (vincular, no entrar): *Manual linking* activado + `VITE_GOOGLE_LINK_ENABLED=true`.
6. Purga programada de usuarios anónimos huérfanos y revisión de límites.

Mientras falte cualquiera de esos pasos, la interfaz **no** ofrece el acceso correspondiente.
