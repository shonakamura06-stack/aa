# QA visual para Zapia · Fechaya

Este archivo es el encargo que le pasamos a la IA que **sí puede abrir el navegador**.
Yo (el agente de código) verifico build, tipos, tests, chunks y HTTP; lo que no puedo
ver es la pantalla. Esto cubre exactamente eso.

- **Sitio:** https://fechaya.vercel.app
- **Versión a probar:** la última de producción. Añade `?v=<hash>` a las URLs (por ejemplo
  `?v=c84fcb0`) y recarga sin caché (Ctrl/Cmd+Shift+R) para no medir HTML viejo.
- **Idioma de la app:** español. **Moneda:** ninguna (no hay pagos).
- **Cuenta:** usa una cuenta de prueba propia. **No** borres cuentas, **no** uses datos
  personales reales, **no** compartas enlaces fuera del informe.

---

## Bloque para pegar tal cual (copiar desde aquí)

> Actúa como QA visual del sitio **Fechaya** (https://fechaya.vercel.app), una app web en
> español para organizar juntes y eventos con un grupo. Necesito que abras el sitio en un
> navegador real, lo recorras en 4 tamaños de pantalla, captures pantalla de cada caso y me
> devuelvas un informe con PASS/FAIL, evidencia y errores de consola. No inventes resultados:
> si algo no se puede probar, dilo.
>
> **Reglas**
> 1. Siempre añade `?v=<hash>` a la URL (el que te pase el organizador; por ejemplo `c84fcb0`) y
>    recarga con caché desactivada.
> 2. Prueba **modo claro y modo oscuro** (botón sol/luna en la barra superior; el tema se guarda).
> 3. Usa una cuenta de prueba. Puedes crear un junte de prueba con datos ficticios y votar en él;
>    al terminar, elimínalo o déjalo marcado como “prueba QA”.
> 4. No borres cuentas, no cambies contraseñas de otras personas, no compartas enlaces.
> 5. Para cada caso: **una captura** con nombre `Pxx-<ancho>-<claro|oscuro>.png`.
> 6. Si puedes ejecutar JavaScript en consola, corre los 5 fragmentos del final y pega la salida.
>
> **Tamaños**: 360×740 (celular chico), 390×844 (iPhone), 768×1024 (tablet), 1440×900 (escritorio).
>
> ### Casos a verificar
>
> **P01 · Portada sin desbordes (360 y 390)**
> Abre `/`. Desliza de lado en la sección “De «¿cuándo nos vemos?» al plan armado”.
> **PASS:** ningún texto queda cortado en el borde derecho, no aparece scroll horizontal y la
> tarjeta del enlace (`…/j/8f3a…c921`) se ajusta al ancho.
> **FALLA:** palabras cortadas, contenido que se sale, o la página “se mueve” horizontalmente.
>
> **P02 · Modo oscuro legible (390 y 1440)**
> Activa modo oscuro y baja hasta “Preguntas frecuentes” y “Guías para organizar mejor”.
> **PASS:** fondo oscuro y títulos/párrafos claramente legibles (los títulos NO quedan crema sobre crema).
> **FALLA:** cualquier texto casi invisible o fondo claro dentro del modo oscuro.
>
> **P03 · Pie de página (360, 390, 768, 1440)**
> Baja al final de `/` y de `/sobre`.
> **PASS:** hay aire debajo del último enlace (≥24 px), los enlaces están en una o dos filas
> ordenadas, y cada enlace se puede tocar con el dedo sin equivocarse con el de al lado.
> **FALLA:** enlaces pegados al borde inferior, cortados, apilados uno por línea, o una franja
> vacía grande al final.
>
> **P04 · Guía: no tapa lo que explica (390 y 1440)**
> Entra a tu junte de prueba (la guía aparece sola la primera vez; si no, el botón “Guía”).
> Recorre los **8 pasos** en los dos tamaños, en este orden: 1 cómo tocar los días, 2 marcar tus
> días, 3 Detalle sin votar, 4 Atajos, 5 Mejores fechas, 6 invitar, 7 qué llevar, 8 Plan y
> permisos del organizador.
> **PASS:** la tarjeta se coloca al lado del elemento señalado (en escritorio a un costado, en
> celular arriba o abajo), el elemento resaltado queda **visible y sin tapar**, y se ve una mano
> con un pulso que “hace clic” sobre él.
> **FALLA:** la tarjeta cubre el calendario o el botón explicado, la tarjeta se sale de la pantalla,
> o el resaltado cae en un lugar equivocado (por ejemplo la barra inferior).
>
> **P05 · Guía: animaciones y salida**
> En el paso 4 (Atajos del mes), espera 3 segundos y observa la mano; pulsa “Siguiente” y luego
> “Saltar ✕”.
> **PASS:** la mano viaja y hace clic con un pulso; al cambiar de paso hay transición suave (funda
> y aparece, sin “saltos” bruscos); al saltar se cierra de inmediato y **no vuelve a aparecer** al
> recargar.
> **FALLA:** aparece/desaparece de golpe, la mano no se mueve, o la guía vuelve cada vez.
>
> **P06 · Usar la app con la guía abierta**
> Con la guía abierta, intenta tocar una casilla del calendario.
> **PASS:** el toque funciona (la guía no bloquea la pantalla).
>
> **P07 · Sin parpadeo gris al actualizar (390)**
> Con la sesión abierta, marca 3 días seguidos y cambia de día en el panel “Detalle”.
> **PASS:** la pantalla nunca se queda en gris con bloques vacíos; el contenido anterior se
> mantiene y se actualiza en sitio.
> **FALLA:** aparece una pantalla gris de esqueletos cada vez que votas.
>
> **P08 · Comodidad al tocar (360)**
> Toca un campo de texto del formulario de acceso y luego una casilla del calendario.
> **PASS:** al enfocar un campo **no hay zoom** de la página, no hay destello gris al tocar, y el
> contenido no salta de lugar (el panel del día mantiene su altura).
> **FALLA:** la página hace zoom, se desplaza sola, o el panel cambia de alto y empuja todo.
>
> **P09 · Enlace de invitación (390, ventana privada)**
> Abre `/j/<código-de-tu-junte>` en incógnito (sin sesión).
> **PASS:** se ve el nombre del junte y la vista previa; no hay errores visibles en pantalla.
> **FALLA:** error, pantalla en blanco o mensaje técnico.
>
> **P10 · Acceso de invitados (si está activo)**
> En ese mismo enlace, pulsa “Crear calendario gratis” o el botón de crear.
> **PASS:** si el acceso de invitados está activo, aparece la pestaña “Invitado” con nombre y un
> toque; al intentar **crear** un junte se abre “Guardar cuenta” (no el creador).
> **FALLA:** promete votar sin cuenta y falla al enviar, o deja crear un junte sin cuenta.
> Si el acceso de invitados está apagado, anota “no disponible” y sigue.
>
> **P11 · Google (si está activo)**
> En la pantalla de acceso, mira si existe “Continuar con Google”. Si existe, púlsalo.
> **PASS:** abre la pantalla de Google y vuelve al sitio con sesión iniciada.
> **FALLA:** botón que no hace nada o error visible.
> Si no existe, es correcto: anota “no activo”.
>
> **P12 · Botón de Google Maps**
> En tu junte, con fecha o lugar confirmado.
> **PASS:** el botón terracota “Google Maps” (con pin) es visible y abre Google Maps con el lugar.
> **FALLA:** no se ve, o abre una página en blanco.
>
> **P13 · Contador público**
> En el pie de la portada, mira si aparece “N juntes creados en Fechaya”.
> **PASS:** aparece un número con separador de miles y no produce saltos de maquetación.
> **FALLA:** muestra 0, se superpone con otros textos, o aparece/desaparece moviendo el pie.
>
> **P14 · Aviso de Open-Meteo**
> En un junte **con lugar** definido, entra al calendario por primera vez (borra el
> almacenamiento del sitio antes, o usa incógnito).
> **PASS:** antes del pronóstico aparece la franja “¿Quieres ver el pronóstico? Se consulta en
> Open-Meteo usando «…»” con “Ver pronóstico” y “No, gracias”. Con “No”, nunca se consulta.
> **FALLA:** consulta el clima sin avisar, o el botón no responde.
>
> **P15 · Teclado en el calendario (1440)**
> Con el foco en una casilla del calendario, usa ←/→/↑/↓, Inicio, Fin y Re Pág/Av Pág.
> **PASS:** el foco se mueve entre días, se salta los deshabilitados y Re/Av Pág cambia de mes.
> **FALLA:** no pasa nada o el foco se pierde.
>
> **P16 · Contraseñas (390)**
> En “Crear cuenta”, prueba `12345678` y luego `contraseña`.
> **PASS:** rechaza ambas con un mensaje claro, en español, sin recargar la página.
>
> **P17 · Rutas y 404**
> Abre `/sobre`, `/privacidad`, `/terminos`, `/soporte`, `/alternativa-a-doodle` y `/esto-no-existe`.
> **PASS:** las primeras cargan con su título; la última muestra la página 404 de Fechaya (no la de Vercel).
>
> **P21 · Clima opcional (390 y 1440)**
> Calendario → arriba a la derecha, **«Mostrar clima»** (debe estar **apagado** al entrar).
> 1. Tócalo: **no** debe aparecer ningún emoji y **no** debe haber consulta todavía. Lee el aviso:
>    tiene que decir que el buscador recibe la ciudad y el pronóstico las coordenadas + IP, y que no
>    se envían nombre, título, dirección completa, notas ni ID.
> 2. «Acepto y continúo» → escribe `Santa Cruz de la Sierra` → «Buscar ciudad» → deben salir **dos**
>    resultados (Bolivia y España) con provincia/país. Elige la de Bolivia.
> 3. **PASS:** el panel se cierra solo; junto al número de cada día pronosticado aparece un **emoji
>    pequeño**; votos, contadores y chips de notas **siguen igual**; el pie muestra
>    «Clima · Santa Cruz de la Sierra · 6 – 21 dic · consultado …».
> 4. Abre un día → el detalle muestra primero votos («Pueden asistir», «Tal vez», «No pueden») y
>    «Notas», y **al final** una línea compacta de clima con el botón **«Ver más detalles del clima»**
>    plegado. Al abrirlo aparecen los cuatro tramos **Madrugada / Mañana / Tarde / Noche** con horas
>    exactas («06:00–11:59»), **«Máxima probabilidad horaria: X%»**, «Agua acumulada» solo con el
>    tramo completo, «Hora por hora» y la atribución CC BY. Revisa que al cambiar de día vuelva a
>    estar cerrado.
> 5. Con el clima visible, pulsa «Ocultar clima»: desaparecen **todos** los emojis y textos de clima y
>    se cancelan las consultas pendientes, pero **se conservan** el permiso y la ciudad en esta
>    pestaña. Vuelve a «Mostrar clima»: **no** debe pedir permiso ni ciudad otra vez en la misma
>    sesión. Para revocar hace falta lo aparte: «Cambiar ciudad o permiso» → «Retirar permiso y
>    borrar ciudad»; entonces sí reaparece el aviso y el campo queda vacío. Recarga la página: todo
>    se olvida (ni permiso ni ciudad se guardan).
> **FALLA:** cualquier consulta antes de aceptar, cualquier consulta con el clima oculto, que el
> emoji tape votos/notas, que la tarjeta del clima se abra fuera de pantalla, cifras sin «sin dato»,
> o que el clima cambie un voto por sí solo.
>
> **P22 · Modo de inicio «Detalle» (390 y 1440)**
> Entra a un junte con votos ya puestos. Mira la barra de modos sin tocar nada.
> **PASS:** **«Detalle»** está activo (no «Alternar»), y tocar varios días abre el detalle del día
> **sin** cambiar ningún voto ajeno ni propio; los cinco botones (Alternar, ✓ Puedo, ~ Tal vez, ✕ No,
> Detalle) siguen visibles. Elige ✓ Puedo, marca un día, vuelve a Detalle: el voto queda igual.
> Recarga y cambia de junte: vuelve a **Detalle**.
> **FALLA:** entra en «Alternar», un toque modifica un voto, o el modo elegido se recuerda entre
> visitas.
>
> **P23 · Guía de 8 pasos: texto y orden (390 y 1440)**
> Abre la guía y lee cada tarjeta completa, sin saltarte ninguna.
> **PASS:** son **8** pasos y el orden es modos → marcar → Detalle → atajos → mejores fechas →
> invitar → llevar → plan. El paso 1 dice que «Detalle» viene elegido y que tocar no cambia votos.
> El paso 2 aclara que se puede arrastrar con ✓ Puedo o ~ Tal vez, con ✕ No solo si no se pide
> motivo, que «Alternar» marca día por día y que «Detalle» no vota. Pruébalo con un junte que tenga
> «motivo obligatorio» activo: arrastrar con ✕ No **no** debe pintar varios días. El paso 8 nombra «Encuestas», «Vaquita», «Tareas», «Notas»,
> «Confirmar este día…» y «Ajustes», y **no** dice que los demás solo votan y comentan. Ningún paso
> promete Google ni invitados anónimos, ni vota por ti. Progreso «Paso X de 8», ←/→, Escape y
> «Saltar ✕» funcionan.
> **FALLA:** menos de 8 pasos, texto que contradiga la app, o una frase sobre permisos de los demás
> que no exista en el producto.
>
> **P24 · Inspector en escritorio (1440, 1280×700 y zoom 200 %)**
> Alterna «Detalle del día» ↔ «Mejores fechas» varias veces con el junte de más fechas.
> **PASS:** la barra de pestañas queda **siempre entera y pulsable** arriba, sin aplastarse ni
> recortarse, y la lista de fechas scrollea dentro del panel. En móvil, la hoja del día con muchos
> votos conserva el asa y el botón ✕ visibles y scrollea por dentro.
> **FALLA:** pestañas cortadas, barra que se encoge al cambiar de pestaña, o contenido que se sale
> del panel.
>
> **P20 · Guía, paso 4: atajos reales (390 y 1440)**
> Entra al junte de prueba → **Más ▾ → Ver guía rápida** → avanza tres veces hasta “Atajos del mes”.
> No toques nada del menú: solo mira.
> **PASS:** la guía **abre el menú real “Atajos ▾”**; el recuadro iluminado cubre **el botón y el
> menú**; las tres opciones reales (“Todos los sábados del mes”, “Todos los fines de semana”,
> “Limpiar mis votos del mes”) se leen completas y **no** están oscurecidas; la tarjeta de la guía
> **no** tapa ninguna de las dos cosas; al pasar al paso 5 el menú **se cierra solo** y tus votos
> **no cambiaron**.
> **FALLA:** menú oculto o a oscuras, tarjeta encima, texto cortado, o cualquier voto modificado
> sin tocarlo.
>
> **P19 · Menú «Más ▾» en móvil (320, 360 y 390)**
> Entra a tu junte de prueba en vertical y busca el botón **Más ▾** (está en el grupo de acciones
> del encabezado). Tócalo y recorre el menú hasta abajo.
> **PASS:** el botón está **pegado al borde derecho**; el menú se abre **hacia adentro** (hacia la
> izquierda) y se ve **entero** —texto completo, sin cortes—; no aparece scroll horizontal; se
> cierra tocando fuera y vuelve a abrir; en un teléfono con teclado físico, Escape lo cierra y
> devuelve el foco al botón.
> **FALLA:** el botón o el menú salen de la pantalla, el texto se corta, la página se mueve de
> lado, o el menú no cierra al tocar fuera.
> Mismo chequeo para **Atajos ▾** dentro del calendario.
>
> **P25 · Borrar un junte (390 y 1440)**
> Con una cuenta de prueba, crea un junte de prueba y entra en **Ajustes**. Al final debe estar la
> sección **«Zona de peligro → Eliminar junte»** con el botón **«Eliminar este junte…»**. Ábrelo.
> **PASS:** se abre un diálogo centrado (en móvil, hoja desde abajo) que dice **«Eliminar «nombre»»**,
> lista lo que se borra (votos, integrantes, qué llevar, encuestas, vaquita, tareas, notas, fecha
> confirmada), avisa de que el enlace dejará de funcionar y de que no hay papelera. El botón rojo está
> **deshabilitado** hasta escribir `ELIMINAR`; con `eliminar` en minúsculas también se habilita.
> **Cancelar**, ✕, tocar fuera y `Escape` cierran sin borrar; el foco queda dentro del diálogo y vuelve
> al botón al cerrar; `Tab` no se escapa. Con la cuenta de un integrante (no organizador) **no existe**
> la pestaña Ajustes ni esta sección. Solo si decides borrar el junte de prueba: escribe `ELIMINAR`,
> pulsa el botón rojo una sola vez y confirma que vuelves a la lista y que el enlace `/j/…` ya no abre.
> **FALLA:** el botón se habilita sin escribir la palabra, se puede borrar con un solo toque, el
> diálogo se cierra sin cancelar, un doble toque envía dos veces, o aparece «eliminado» cuando el
> junte sigue existiendo.
>
> **P18 · Rendimiento de la portada**
> Con sesión cerrada, abre `/` y mira la pestaña Red (Network).
> **PASS:** **no** se descarga ningún archivo `supabase-*.js` (~232 kB) al ver la portada pública.
> **FALLA:** aparece ese archivo aunque no inicies sesión.
>
> ### Fragmentos de consola (opcionales, dan números exactos)
>
> ```js
> // A) Desborde horizontal (debe dar 0 en P01)
> document.documentElement.scrollWidth - window.innerWidth
>
> // B) Objetivos táctiles < 44 px (P03/P08)
> [...document.querySelectorAll('a,button,input,select,textarea')]
>   .map(el => { const r = el.getBoundingClientRect();
>     return { el: el.className || el.tagName, w: Math.round(r.width), h: Math.round(r.height) }; })
>   .filter(x => x.h > 0 && x.h < 44)
>   .slice(0, 40)
>
> // C) Colores de la sección FAQ (P02)
> (() => { const s = document.querySelector('.landing-faq');
>   const h = document.querySelector('.landing-faq h2');
>   return { fondo: s && getComputedStyle(s).backgroundColor,
>            titulo: h && getComputedStyle(h).color,
>            tema: document.documentElement.dataset.theme }; })()
>
> // D) Posición de la guía y del elemento explicado (P04)
> (() => { const b = document.querySelector('.tour-bubble');
>   const t = document.querySelector('[data-tour="calendar-grid"], [data-tour="mode-bar"], [data-tour="bulk-bar"], [data-tour="bring-tab"]');
>   const rb = b && b.getBoundingClientRect(), rt = t && t.getBoundingClientRect();
>   if (!rb || !rt) return 'guía cerrada o sin objetivo';
>   const seSolapan = !(rb.right < rt.left || rb.left > rt.right || rb.bottom < rt.top || rb.top > rt.bottom);
>   return { tarjeta: { top: Math.round(rb.top), left: Math.round(rb.left), w: Math.round(rb.width), h: Math.round(rb.height) },
>            objetivo: { top: Math.round(rt.top), left: Math.round(rt.left), w: Math.round(rt.width), h: Math.round(rt.height) },
>            seSolapan }; })()
>
> // H) Clima: cero red antes de aceptar y nada guardado en el navegador (P21)
> Object.keys(localStorage).filter((k) => /weather|clima/i.test(k))   // debe ser []
> performance.getEntriesByType('resource')
>   .filter((r) => /open-meteo/.test(r.name))
>   .map((r) => ({ url: r.name, tipo: r.initiatorType }))
> // Antes de pulsar «Acepto y continúo» la lista tiene que estar vacía.
>
> // G) Paso 4 de la guía: el menú real está abierto y por encima del velo (P20)
> (() => { const m = document.querySelector('.popover-menu[data-tour="shortcuts-menu"]');
>   if (!m) return 'NO ABIERTO';
>   const r = m.getBoundingClientRect();
>   return { abierto: true, z: getComputedStyle(m).zIndex,
>            dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
>            items: m.querySelectorAll('[role="menuitem"]').length }; })()
>
> // F) Menú anclado dentro del viewport (P19)
> [...document.querySelectorAll('.popover-menu.is-anchored')].map(el => {
>   const r = el.getBoundingClientRect();
>   return { left: Math.round(r.left), right: Math.round(r.right),
>            ancho: window.innerWidth, dentro: r.left >= 0 && r.right <= window.innerWidth };
> })
>
> // E) ¿Se descargó Supabase en la portada? (P18)
> performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('supabase'))
> ```
>
> ### Formato del informe
>
> Tabla con: `ID | tamaño | claro/oscuro | PASS/FAIL | evidencia (captura) | qué viste | selector del elemento`.
> Después, para cada FALLA: severidad (alta/media/baja), pasos para reproducir y una frase con la
> corrección sugerida. Al final: errores de consola (texto literal), versión del navegador y la salida
> de los fragmentos A–E. Si algo no se pudo probar, indícalo explícitamente en vez de suponerlo.

(Fin del bloque a pegar)

---

## Qué hago yo con esa respuesta

1. Cada **FAIL** llega con selector + tamaño, así que lo corrijo directo en CSS/TSX sin adivinar.
2. Los números de los fragmentos (A, B, C, D, E) son verificables: los comparo contra el build
   local antes de desplegar.
3. Cierro con commit + deploy + verificación HTTP y te devuelvo la tabla hecho/pendiente.

## Notas para vos (no para Zapia)

- Si Zapia puede crear un junte de prueba, pídele el código (`/j/…`) en el informe: así sé en qué
  junte miró el calendario y el aviso de Open-Meteo.
- Borrá el almacenamiento del sitio antes de P04 y P14 para ver la guía y el aviso “por primera vez”.
- Si te devuelve capturas sueltas, pasámelas igual: con el nombre `Pxx-ancho-tema.png` las ubico sola.

---

## Anexo: cómo verificar la guía (P05) y el teclado (P15) sin ver el DOM

Estos dos casos se pueden comprobar con dos líneas en la consola, aunque la herramienta no
exponga `activeElement` ni la pestaña Red.

### P05 — animación del puntero

La guía mueve un puntero real sobre el elemento que explica (`data-tour-hint="<paso>"`). La etapa
cambia sola cada 2,6 s: `hidden → arrive → press → rest`.

```js
// 1) ¿Existe el puntero y en qué etapa está?
document.querySelector('.tour-hint')?.dataset
// → { tourHint: "shortcuts", stage: "press" } (el valor cambia cada ~1 s)

// 2) Historía de etapas durante 6 s: deben aparecer las cuatro
(() => { const out = new Set();
  const id = setInterval(() => out.add(document.querySelector('.tour-hint')?.dataset.stage), 80);
  setTimeout(() => { clearInterval(id); console.log([...out]); }, 6000); })()
// esperado: ["hidden","arrive","press","rest"]

// 3) ¿Se está moviendo de verdad? (transform cambia entre lecturas)
(() => { const el = document.querySelector('.tour-hint');
  const a = getComputedStyle(el).transform;
  setTimeout(() => console.log(a, '→', getComputedStyle(el).transform), 400); })()
```

Si el navegador tiene `prefers-reduced-motion: reduce`, el puntero no viaja: hace solo el pulso.
Se comprueba con `matchMedia('(prefers-reduced-motion: reduce)').matches`. En ese modo el informe
debe decir "pulso sin viaje (movimiento reducido)", no FAIL.

### P05 — atajo para leer el ciclo sin tocar el DOM

Abrí la guía y agregá `?tourdebug=1` a la URL del junte. Con eso la consola escribe una línea por
cambio de etapa, por ejemplo:

```
[guía] paso 4 shortcuts · puntero: hidden
[guía] paso 4 shortcuts · puntero: arrive
[guía] paso 4 shortcuts · puntero: press
[guía] paso 4 shortcuts · puntero: rest
```

En ~6 segundos tienen que salir las cuatro. Copiá esas líneas en el informe: si aparecen y aun así
no se ve la mano, el problema es visual (posición/contraste) y no de lógica.

### P15 — foco real del día

```js
// 1) Tras hacer clic en un día y pulsar ArrowRight / ArrowDown / Home / End:
document.activeElement?.dataset.iso        // p. ej. "2027-08-08"
document.activeElement?.className          // contiene "day-cell"
// 2) El panel de detalle debe seguir al foco (mismo día que arriba)
document.querySelector('.side-panel')?.textContent.slice(0, 60)
// 3) Re Pág / Av Pág: cambia el mes y el foco vuelve al primer día utilizable
document.querySelector('.calendar-month-title')?.textContent
```

El detalle **debe** cambiar de día: desde esta versión, mover el foco con flechas también mueve el
día activo (sin votar). Si el texto del panel no coincide con `activeElement.dataset.iso`, es FAIL.
