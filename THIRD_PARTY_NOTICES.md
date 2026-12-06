# Avisos de terceros

Fechaya usa software y servicios de terceros. Este archivo resume licencias y atribuciones.

## Bibliotecas (código)

| Componente | Licencia | Uso |
| --- | --- | --- |
| React y React DOM | MIT | Interfaz |
| Vite | MIT | Build y desarrollo |
| TypeScript | Apache-2.0 | Tipado |
| @supabase/supabase-js | MIT | Cliente de autenticación y datos |
| Vitest | MIT | Pruebas unitarias |
| @fontsource-variable/inter, @fontsource-variable/fraunces | MIT (paquetes) | Distribución de las tipografías |

## Tipografías

| Tipografía | Licencia | Autor |
| --- | --- | --- |
| Inter | SIL Open Font License 1.1 | Rasmus Andersson |
| Fraunces | SIL Open Font License 1.1 | Undercase Type (Phaedra Charles, Flavia Zimbardi) |

Los archivos `.woff2` se sirven desde `/fonts` en el mismo dominio. La OFL permite
usarlas y redistribuirlas siempre que no se vendan por separado ni se renombren
como propias.

## Datos y servicios

| Servicio | Uso | Condiciones |
| --- | --- | --- |
| Open-Meteo (geocoding + forecast) | Capa de clima opcional: se envía **solo** la ciudad escrita por la persona y luego sus coordenadas + IP. Nunca el nombre, título, dirección completa, notas, votos ni ID del junte. Sin geolocalización del dispositivo. | Datos CC BY 4.0 · API gratuita solo para uso no comercial (revisar licencia y plan si Fechaya se monetiza) |
| Supabase | Autenticación, base de datos Postgres, tiempo real | Encargado de tratamiento |
| Vercel | Alojamiento, CDN, cabeceras | Encargado de tratamiento |
| Cloudflare Turnstile | Verificación anti-bots (opcional) | Sin cookies de seguimiento publicitario |

## Marcas

"Fechaya" y su logotipo son marcas del proyecto. Este documento no concede licencia
sobre ellas; la licencia MIT del repositorio cubre el código, no la identidad visual.
