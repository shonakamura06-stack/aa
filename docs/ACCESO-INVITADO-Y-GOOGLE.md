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
