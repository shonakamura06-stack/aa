# Registro de QA visual independiente

Quién revisa: Zapia (asistente con navegador real). Quién corrige: el agente en
`arena/a4a9835b-aa`. Este archivo es el acta: qué se verificó, con qué build, en qué tamaño y
con qué evidencia. **Un caso solo pasa a PASS cuando hay evidencia visual o de red real**; si no
se pudo medir, queda ABIERTO aunque el código parezca correcto.

Estados: `PASS` · `FAIL` · `PARCIAL` (se vio parte, falta evidencia) · `ABIERTO` (sin verificar).

---

## Ronda 3 — deploy `bfd4db8` · bundle `index-eOb1A0ti.js`

Entorno: escritorio **1351×768**; capturas estáticas remotas a 360×740, 390×844 y 768×1024
(no hubo 1440: el servicio respondió 429). Sin acceso a Network ni a `activeElement` desde la
herramienta de Zapia.

| Caso | Estado | Evidencia |
|---|---|---|
| FAQ portada ("¿Los invitados necesitan cuenta?") | **PASS** | El HTML servido contiene "Sí, por ahora…" y ya no "No para votar". Visto también en navegador. |
| P15 teclado del calendario | **PASS** | `→` pasó el detalle de dom 6 a lun 7; `↓` de 6 a 13; `End` a 20; `Home` al primer día habilitado (6); `Re Pág`/`Av Pág` cambiaron ene↔dic; `←` en el borde habilitado se quedó en 6 sin perder foco. |
| P09 invitación sin sesión | **PARCIAL** | Abre sin sesión, muestra el nombre del junte y ninguna pantalla técnica. No hay vía de voto sin cuenta (ver P10), así que no se pudo completar "votar sin registrarse". |
| P10 modo invitado | **PASS (ausente como corresponde)** | El modal solo ofrece Crear / Entrar / Enlace; no aparece "Invitado" porque el acceso anónimo sigue apagado en Supabase. |
| P12 botón Google Maps | **PASS** | Abre la búsqueda correcta usando solo la ubicación ficticia del junte de QA. |
| P14 aviso de Open-Meteo | **PARCIAL** | Aparece, se eligió "No, gracias" y desapareció sin mostrar pronóstico. Sin Network no se puede afirmar que no hubo request. |
| P07 actualización sin esqueleto gris | **PARCIAL** | Días 7–9 se actualizaron in situ en escritorio, sin esqueletos grises. No probado en móvil. |
| P02/P03 modo oscuro | **PARCIAL** | Legibles en escritorio. Falta móvil. |
| Footer (escritorio) | **PASS** | Una fila ordenada, con aire. Falta móvil. |
| P13 contador público | **PASS** | Muestra 3 juntes. |
| **P05 animación de la guía** | **ABIERTO** | Paso 3: el objetivo "Atajos" queda destacado y **el puntero se vio sobre el objetivo**; ~7 s después apareció dentro de la tarjeta (mini-demo). El viaje parece ocurrir; el ciclo `press`/`rest` y `prefers-reduced-motion` no se pudieron confirmar. Capturas: `scratch/fechaya-qa/P05-tour-step3-*.jpg`. |
| P16 validación de contraseña | **ABIERTO (corregido, falta ver)** | No había mensaje al salir del campo con `12345678` ni con otra contraseña. Ya hay validación en vivo bajo el campo; se verifica sin enviar el formulario. |
| P18 Supabase no se descarga en la portada | **ABIERTO** | Solo se comprobó el HTML estático: no referencia `supabase-*.js`. Falta Network/performance real. |
| P01, P08 | **ABIERTO** | Sin verificar. |
| P03/P04 en móvil | **ABIERTO** | Solo capturas estáticas a 360×740, 390×844 y 768×1024; sin interacción móvil. |

### Addendum de la ronda 3 (sin crear cuentas ni juntes)

Solo home público y el junte de prueba existente. Nada de datos de usuarios.

- **Capturas estáticas 360×740 y 390×844**: header y hero caben sin recorte horizontal *en el
  primer viewport*. No mide `scrollWidth` ni el resto de la página, así que no cuenta como prueba
  de móvil. También se capturaron 768×1024 y 1440×900, pero **no se revisaron en detalle**. La guía
  SEO a 390 devolvió 429 del servicio remoto y no se insistió.
- **Tour (P05)**: el paso 3 resalta "Atajos" y **el puntero se vio sobre ese objetivo**; unos 7 s
  después apareció dentro de la tarjeta de ejemplo. El viaje parece ocurrir, pero no se confirma
  el ciclo completo de pulso ni `prefers-reduced-motion`. **Sigue ABIERTO** (no verificado).
- **P16**: en "Crear cuenta" se escribió `12345678` y luego otra contraseña, se quitó el foco y no
  apareció ningún mensaje inline en ninguno de los dos casos. No se envió el formulario, así que
  no prueba si rechaza al enviar. Es un hallazgo de UX, y ya está corregido (ver abajo).
- Addendum crudo de quien revisa: `scratch/fechaya-qa/ADDENDUM.md` (fuera del repo).

**Corregido a raíz de esto**: el campo de contraseña ahora muestra un mensaje en vivo
(`src/lib/passwordFeedback.ts`): mientras escribís cuenta cuántos caracteres faltan para 8, al salir
del campo pasa a error, y en "Crear cuenta" aplica la política completa (lista negra, secuencias,
nombre/correo) y pone "Contraseña válida." cuando cumple. Al entrar solo se exige el largo, porque
la contraseña ya existe. Con esto **P16 se puede probar sin enviar el formulario**: basta escribir y
mirar el mensaje bajo el campo. Nueve tests cubren el comportamiento.

### Qué cambió a raíz de esta ronda (`bfd4db8` → siguiente)

- **P05**: la animación del puntero ya no depende de `animation` CSS (una regla de
  `prefers-reduced-motion` la apagaba del todo). Ahora la etapa la maneja JS y el movimiento son
  transiciones: entra desde fuera, presiona y vuelve a empezar. Además: puntero de 30–32 px con
  sombra, anillo de clic de 34 px que llega a ×2,3, prensa más larga (610 ms) y el propio objetivo
  se tiñe de terracota al recibir el clic. Opcional `?tourdebug=1` escribe en consola cada cambio
  de etapa (`[guía] paso 3 shortcuts · puntero: press`), así se puede verificar el ciclo sin tocar
  el DOM.
- **P16** sigue abierto: no se tocó la validación, solo se anotó el hallazgo (no hay mensaje inline
  antes de enviar).

### Pendientes que bloquean el cierre

1. **P05** — captura del paso 3 con `?tourdebug=1` y la salida de consola de ~6 s (deben aparecer
   `hidden`, `arrive`, `press`, `rest`). Si la salida está y la mano no se ve, el problema es de
   contraste/posición y se corrige con ese dato.
2. **P18** — lista de recursos de `performance.getEntriesByType('resource')` en la portada; debe
   salir vacía de `supabase`.
3. **Móvil real** (360/390 px, interacción): P03, P04, P07, P02 y footer.
4. **P01, P08** y **P16** (ahora basta escribir en el campo y leer el mensaje, sin enviar).

---

## Ronda 2 — deploy `e8e6097` · bundle `index-CRpcbuiM.js`

| Caso | Estado | Evidencia |
|---|---|---|
| Login desde "Ya tengo cuenta" | **PASS** | El modal cerró y los juntes volvieron a cargar; consola sin errores. |
| P05 persistencia de la guía | **PASS** | "Más → Ver guía rápida", "Saltar", recarga: no reaparece. |
| P05 animación | **FAIL** | Paso 3 sin mano ni pulso sobre el objetivo (ver ronda 3). |
| P15 flechas | **FAIL** | `→` no movía el foco visible y el detalle seguía en el día anterior. |
| FAQ invitados | **FAIL** | "No para votar:" contradiciendo "cada invitado necesita cuenta". |
| P17 rutas | **PASS** | `/sobre`, `/privacidad`, `/terminos`, `/soporte`, `/alternativa-a-doodle` 200; `/esto-no-existe` 404 propio. |

---

## Ronda 1 — deploy `acdb574`

Primera pasada, escritorio 1350×770. Fallaron: guía que reaparecía en cada recarga (clave de
almacenamiento con prefijo viejo), `←`/`→` cambiando de mes, y el modal de login que no se cerraba
(la suscripción de auth solo se creaba dentro del arranque). Corregido en `4f5cec0` y `e8e6097`.
