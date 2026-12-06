# Clima: estado real (comprobado el 4 dic 2026, sin cambios)

Sho ya autorizó el clima opcional y se implementó; esta nota responde «¿en qué quedó?» leyendo el
repositorio, el historial y las actas. **No se tocó ni una línea de clima en esta ronda.**

## Estado: implementado y desplegado

- Código: `src/lib/weather/` (cliente, pronóstico, geocodificación, WMO, segmentos, sesión) y
  `src/components/weather/` (contexto, botón, panel, detalle del día, atribución). El botón
  «Mostrar clima» vive en `CalendarGrid` y **empieza apagado**.
- Proveedor: Open-Meteo (`api.open-meteo.com` para el pronóstico de 16 días y
  `geocoding-api.open-meteo.com` para la ciudad), con atribución CC BY.
- Privacidad: aviso antes de geocodificar, ciudad elegida entre homónimas, permiso y ciudad solo en
  memoria de la pestaña, sin caché de clima en el navegador, y «Retirar permiso y borrar ciudad»
  como revocación real. El clima no escribe en votos, notas, ni en la base de datos.
- Ocultar la capa no borra el pronóstico en memoria, pero **sí** quita emojis, `title`, textos de
  `aria-label` y la línea de crédito (bug de producción corregido en la Ronda 9).
- Historial: commits `1f9272e`, `d947ff6`, `71fffcd`, `d6dbf4c`, `22badec`, `b14c5cd`.
- Despliegue del último arreglo: `b14c5cd` → `dpl_G8MutZ4hG7R2bhb5GSbakxT758UT` (Ronda 9 del acta).
  Los despliegues posteriores (incluido `dpl_D9M8GvdrHw8gUcdBbYfzVXAMQo54`) se construyen desde este
  mismo árbol, así que incluyen el clima.
- Comprobación de esta ronda: `npm run build` deja el endpoint `open-meteo` dentro de
  `dist/assets/JunteWorkspaceView-*.js` y `dist/assets/index-*.js`; 11 archivos de pruebas de clima
  siguen en verde dentro de las **33 archivos / 294 pruebas** actuales.

## Lo que sí se verificó con personas reales

- Ronda 7 del acta: Sho abrió «Mostrar clima», aceptó, buscó «Santa Cruz de la Sierra», eligió
  Bolivia y **vio emojis y detalle reales sin tocar votos**. Eso cubre el camino feliz con datos
  reales en escritorio.
- Ronda 9: bug de «Ocultar clima» reproducido por Sho en producción y corregido con prueba de
  regresión sobre el calendario renderizado (rojo con el código viejo, verde con el arreglo).

## Lo que sigue sin verificar (dicho claro)

- **QA visual formal (P21)** a 390 y 1440 px: aspecto de la fila compacta, foco con Tab, panel al
  cambiar de ciudad, hoja de detalle en móvil. Sin navegador aquí, no se puede afirmar.
- **Peticiones reales de red en producción** (que no haya consultas antes de aceptar y que no se
  guarde nada): está probado con `fetch` simulado en tests, no con Network del navegador.
- Dependencia de un servicio externo: si Open-Meteo cae o cambia su API, la capa muestra error; no
  hay reintentos ni proveedor alternativo.
