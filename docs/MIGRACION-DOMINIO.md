# Migración de dominio a fechaya.com / fechaya.app

Estado: **dominio no comprado**. Nada de esta lista está hecho todavía; hoy el
sitio vive en `https://junte-agenda.vercel.app` y esa URL es la que se usa en
`canonical`, `og:url`, `sitemap.xml`, `security.txt`, emails de Supabase y
mensajes de WhatsApp.

Todo el cambio depende de **una sola variable**: `VITE_SITE_URL`
(`src/lib/site.ts` → `SITE_URL`). No hay dominios hardcodeados en la UI.

---

## Paso 0 · Antes de comprar

- [ ] Confirmar disponibilidad y comprar el dominio en el registrador (Namecheap,
      Cloudflare Registrar, NIC Bolivia, etc.). Recomendado: comprar **los dos**
      (`fechaya.com` y `fechaya.app`) y dejar uno como redirección permanente.
- [ ] Anotar el registrador y el acceso al panel DNS: es lo único que Vercel no puede hacer por ti.

## Paso 1 · Añadir el dominio en Vercel

1. Vercel → proyecto **junte-agenda** → **Settings → Domains** → *Add*.
2. Escribe `fechaya.com` → *Add*. Repite con `www.fechaya.com` si quieres que también resuelva.
3. Vercel mostrará los registros a crear. Copia los valores exactos.

## Paso 2 · DNS en el registrador

1. Entra al panel DNS del registrador.
2. Crea el registro que indique Vercel:
   - `A` · nombre `@` · valor `76.76.21.21` (o el que muestre Vercel).
   - `CNAME` · nombre `www` · valor `cname.vercel-dns.com`.
   - Si eliges `fechaya.app` como principal: `A` en `@` y `CNAME` en `www`.
3. Espera a que Vercel muestre **Valid Configuration** (de minutos a 24 h).

## Paso 3 · Redirección 301 desde el dominio viejo

En `vercel.toml` añade **al principio** del archivo:

```toml
[[redirects]]
source = "/:path*"
destination = "https://fechaya.com/:path*"
permanent = true
```

Después cambia el dominio de producción del proyecto a `fechaya.com`
(Settings → Domains → *Edit* → *Set as primary*) y redeploya. Verifica:

```bash
curl -sI https://junte-agenda.vercel.app/organizar-juntes | grep -i "^HTTP\|^location"
# HTTP/1.1 308 + location: https://fechaya.com/organizar-juntes
```

> Las rutas `/j/<código>` ya compartidas por WhatsApp siguen funcionando: el
> rewrite a `invite.html` se mantiene y la redirección conserva la ruta.

## Paso 4 · Variable de entorno

1. Vercel → Settings → **Environment Variables** → `VITE_SITE_URL`.
2. Valor: `https://fechaya.com` (sin barra final), en *Production* (y *Preview* si quieres).
3. **Redeploy** sin caché.

Esto actualiza de una vez: `canonical`, `og:url`, `twitter`, JSON-LD, sitemap,
`security.txt`, enlaces de invitación y textos de contacto.

## Paso 5 · Supabase Auth

1. Authentication → **URL Configuration** → *Site URL*: `https://fechaya.com`.
2. *Redirect URLs*: añade `https://fechaya.com/**` y `https://www.fechaya.com/**`;
   deja las de `junte-agenda.vercel.app/**` mientras dure la transición (mínimo 30 días).
3. Authentication → **Email Templates**: revisa que ningún texto diga el dominio viejo.
4. Guarda.

## Paso 6 · Cloudflare Turnstile

1. Turnstile → *Add widget* con dominio `fechaya.com` (y `www` si aplica).
2. Copia el **Site Key** nuevo → Vercel → `VITE_TURNSTILE_SITE_KEY` → redeploy.
3. **Secret Key** nuevo → Supabase → Authentication → Attack Protection → Captcha → Save.
4. Mantén el widget viejo activo 30 días y luego bórralo.

## Paso 7 · SEO

1. **Google Search Console** → *Añadir propiedad* → `fechaya.com` → verificación por
   registro TXT en DNS (o por metaetiqueta).
2. *Sitemaps* → enviar `https://fechaya.com/sitemap.xml`.
3. *Configuración de la propiedad → Cambio de dirección* → mover de la propiedad vieja
   a la nueva (solo cuando la 301 esté activa y verificada).
4. **Bing Webmaster Tools** → *Importar desde GSC*.
5. Revisa `robots.txt` y que `sitemap.xml` liste el dominio nuevo:
   ```bash
   curl -s https://fechaya.com/sitemap.xml | head -8
   ```

## Paso 8 · Verificación final

```bash
# title y canonical nuevos
curl -s https://fechaya.com/organizar-juntes | grep -o '<title>[^<]*</title>\|<link rel="canonical"[^>]*>'
# OG
curl -s https://fechaya.com/ | grep -o '<meta property="og:url"[^>]*>'
# sitemap y 404
curl -sI https://fechaya.com/sitemap.xml | head -1
curl -sI https://fechaya.com/esto-no-existe | head -1
# redirección del dominio viejo
curl -sI https://junte-agenda.vercel.app/ | grep -i location
# HSTS preload (solo dominio raíz, cuando esté estable)
open https://hstspreload.org
```

## Checklist de reversión

- `VITE_SITE_URL` vuelve a `https://junte-agenda.vercel.app` y redeploy.
- Dominio primario del proyecto: volver a `junte-agenda.vercel.app`.
- Supabase: *Site URL* y *Redirect URLs* con el dominio viejo.
- No borrar el widget viejo de Turnstile hasta 30 días después.
