# Registro de QA visual independiente

Quién revisa: Zapia (asistente con navegador real). Quién corrige: el agente en
`arena/a4a9835b-aa`. Este archivo es el acta: qué se verificó, con qué build, en qué tamaño y
con qué evidencia. **Un caso solo pasa a PASS cuando hay evidencia visual o de red real**; si no
se pudo medir, queda ABIERTO aunque el código parezca correcto.

Estados: `PASS` · `FAIL` · `PARCIAL` (se vio parte, falta evidencia) · `ABIERTO` (sin verificar).

---

## Ronda 17 — horarios con zona y momentos dentro del junte

Se implementó la decisión ya tomada: hora de inicio propuesta al crear, ajustable al confirmar, fin
opcional que puede cruzar medianoche, y una zona IANA elegida por ciudad del junte (editable a
mano). Los «momentos» son contenido del evento (título + hora + nota), no franjas de voto. **No se
tocó ningún junte real**: la verificación fue de catálogo (solo lectura) y de pruebas automáticas.

**1. Base de datos (migraciones 016, 017 y 018 aplicadas)**

- `juntes` gana cuatro columnas nullable: `starts_at`, `ends_at`, `place_timezone`, `place_label`.
  Las viejas `time_hint` y `confirmed_time` siguen intactas y se usan como respaldo.
- `junte_moments`: título 1–80, hora obligatoria, nota ≤200, máximo 30 por junte. **Una sola
  política (SELECT para integrantes)**; las escrituras pasan por RPC (`upsert_junte_moment`,
  `delete_junte_moment`), con creador o organizador como únicos autorizados.
- `set_junte_schedule` es solo del organizador y rechaza inicio igual al fin.
- `create_junte_with_schedule` envuelve `create_junte` + `set_junte_schedule` en una sola llamada,
  para que un junte nunca quede creado sin el horario que se pidió.
- `get_junte_public_schedule` (visitante con invitación válida) devuelve **solo** horas, zona,
  etiqueta y momentos; no expone dueño, dirección ni enlaces privados.
- 018 cierra un hueco de permisos: los RPC que exigen cuenta tenían `EXECUTE` para `anon` (que los
  rechazaba dentro del cuerpo). Ahora la negativa ocurre antes de ejecutar, igual que `create_junte`.

**2. Interfaz**

- Al crear: campos Inicio / Fin («si el fin es antes del inicio, termina al día siguiente») y
  Ciudad del junte con «Buscar zona». La consulta a Open-Meteo es **opt-in** (solo al tocar el
  botón) y el aviso lo dice. La zona queda editable a mano.
- Si no hay zona, el junte se puede crear igual, con aviso: no se muestran equivalencias.
- Al confirmar: se ajustan inicio, fin y zona en el mismo modal; la fecha se guarda primero y, si
  el horario falla, el aviso dice exactamente eso (no hay éxito falso).
- Detalle: la cabecera muestra el rango («22:00 – 02:00 (día siguiente)») y la equivalencia local
  **solo si difiere** de la hora del lugar. Sin zona, se ve la hora tal cual.
- Pestaña Plan: «Momentos» lista, agrega, edita y borra. Cada integrante edita los suyos; quien
  organiza edita todos. Se aclara que no son franjas de voto.
- Ajustes del organizador: bloque independiente «Horario con zona» para corregir después (es el
  destino que promete el aviso del modal de confirmación).
- Portada de invitación: horario con equivalencia y lista de momentos.
- Compartir: el texto de WhatsApp y el resumen llevan rango, etiqueta del lugar y momentos. El
  `.ics` pasa a evento con hora y zona (o inicio sin fin, sin inventar duración) y vuelve a día
  completo cuando no hay zona. El enlace de Google Calendar solo lleva hora si hay inicio, fin y
  zona.

**3. Verificación**

- `npx tsc -b` limpio; `npx vitest run` → **39 archivos, 355 pruebas, todas en verde** (nuevas:
  `timeZone` 8, `scheduleExport` 8, `scheduleAndMoments` 14, `inviteMoments` 9, `inviteCardLayout` 12).
- `npm run build` correcto (10 páginas + invite + sitemap).
- Catálogo (solo lectura): los cinco RPC nuevos existen, `create_junte_with_schedule` tiene sus 25
  argumentos y `get_junte_public_schedule` sigue accesible para `anon`; los otros cuatro ya no.

**4. Tarjeta PNG con momentos (R17-P07, cerrado por decisión de Sho)**

- La tarjeta incluye hasta **3 momentos** en orden de hora, con la hora en terracota, el título en
  hasta dos líneas y la nota en una línea. Los que no entran se resumen en **«y N más en el junte»**;
  con uno solo, «y 1 más en el junte».
- Los textos se cortan por palabra con elipsis y se mide cada línea con la tipografía real antes de
  dibujar, así que nada se sale del ancho ni pisa el pie de la tarjeta.
- Si el contenido completo supera el alto máximo (1600 px), se quitan momentos de a uno hasta que
  entre; el aviso «y N más» se recalcula solo.
- El recorte es **solo visual**: el detalle, el resumen de WhatsApp, el `.ics` y Google Calendar
  siguen llevando **todos** los momentos (hay prueba que lo fija).
- La línea de horario de la tarjeta ahora usa el rango real (`20:00 – 23:30 · Santa Cruz`), con
  respaldo en el texto viejo.

**4 bis. Corrección del solape con el pie (fallo visto en la prueba visual)**

- El alto se calculaba con una suma aproximada y el pie se reservaba con un margen fijo; con 4 o 6
  momentos la línea «y N más en el junte» —y a veces la nota final— terminaba **encima del
  separador del pie**. El conteo era correcto; el problema era el espacio vertical.
- Ahora la tarjeta usa un **modelo de cursor**: se recorre el mismo avance que hace el dibujo
  (pill, título, caja, descripción, momentos, lista, nota) y se reserva el pie completo
  (separador en `alto − 122` más 28 px de aire). El alto es ese total, no una estimación.
- El bloque de momentos tiene alto exacto (encabezado + filas + «y N más» + aire) y el alto máximo
  subió a 1800 px para el peor caso realista; si hiciera falta, se quitan momentos antes de tocar
  el pie.
- Prueba de regresión con lienzo falso: reproduce `renderConfirmedInviteCanvas` y verifica posición
  real de cada texto contra el separador y el pie, con 0, 2, 4 y 6 momentos, textos largos, un junte
  viejo sin horario y el peor caso de contenido.
- **Segunda pasada tras la prueba visual**: la primera corrección dejaba solo 28 px entre el último
  texto y el separador, que a tamaño de tarjeta se sigue leyendo como invasión del pie (y el código
  anterior a la corrección dejaba apenas **12 px** o solapaba del todo). Ahora el aire es de **48 px**
  (`FOOTER_RESERVE = 170`, separador en `alto − 122`) y el alto **nunca se recorta por debajo del
  contenido**: el límite de 1800 px solo decide cuántos momentos entran, jamás el espacio del pie.
- Tras la revisión del 4/12, el aire de sección subió de 10 a **20 px**: «y N más en el junte» queda
  ahora a **38 px** (líneas base) de «QUÉ LLEVAR», antes 28. Hay prueba que lo fija entre 34 y 44 px.
- Verificación cruzada: el mismo archivo de pruebas, ejecutado contra el commit anterior
  (`966a91d`), falla en 10 de 11 casos —incluidos 4 y 6 momentos— con «solo 12 px entre el contenido
  y el separador». Contra el código actual pasan las 11.

**5. Abierto**

| Caso | Estado | Qué falta |
|---|---|---|
| R17-P01 Crear con ciudad y zona | ABIERTO | Ver en navegador que la zona detectada se escribe y se puede corregir. |
| R17-P02 Crear sin zona | ABIERTO | Ver el aviso y que no aparezcan equivalencias. |
| R17-P03 Equivalencia solo si difiere | ABIERTO | Mirar desde una zona distinta (p. ej. Madrid) y desde la del lugar. |
| R17-P04 Fin que cruza medianoche | ABIERTO | Ver «(día siguiente)» y la hora de fin correcta en el `.ics`. |
| R17-P05 Momentos por integrante y organizador | ABIERTO | Probar con dos cuentas: cada cual edita los suyos, el organizador todos. |
| R17-P06 Portada de invitación | ABIERTO | Comprobar horario y momentos sin iniciar sesión. |
| R17-P07 Tarjeta PNG con momentos | ABIERTO (solo visual) | Repetir la prueba visual con 0, 2, 4 y 6 momentos y textos largos para confirmar en pantalla lo que ya cubren las pruebas de geometría. |

## Ronda 16 — confirmar y compartir el junte completo

Sho pidió arreglar de forma integral la confirmación del día y el compartir. No se tocó ningún
horario (la zona del lugar sigue pendiente de decisión) ni datos reales.

**1. Confirmar ya no termina a medias**

- El modal de confirmación decía «Hora final», que se leía como hora de fin; ahora dice «Hora
  definitiva» y explica que al confirmar **se cierra la votación** y **se abre la tarjeta**.
- Al confirmar, la app cierra el modal y **abre directamente «Compartir el junte»**. Antes se
  cerraba y no había ningún paso hacia avisar al grupo.
- El menú «Más» ya no promete solo un PNG: dice «Compartir tarjeta y mensaje».

**2. Compartir: imagen y texto por separado, con la verdad sobre WhatsApp**

- La imagen (canvas) sigue siendo la tarjeta legible con fecha, hora, lugar, lista y host; no se
  cambió su diseño.
- El mensaje se muestra **antes de enviarlo** en un bloque con el texto exacto (incluye ahora
  dirección y enlace de mapa, además de fecha, hora, lugar, lista, nota y enlace del junte).
- Se comparte **solo la imagen** (`navigator.share` con `files`), nunca imagen + texto en la misma
  llamada: WhatsApp y otras apps pueden descartar el texto, así que no se promete que viaje junto.
  Después se copia el mensaje al portapapeles y se avisa («Imagen compartida. El mensaje quedó
  copiado…»), o se indica copiarlo a mano si el portapapeles falla.
- Si el navegador no comparte archivos, se descarga la imagen y se dice tal cual.
- Si el enlace está revocado, se avisa de que el mensaje saldrá **sin enlace** en vez de inventar
  uno.
- Cancelar la hoja de compartir no se trata como error.

**3. Acceso (continuación de la ronda 15)**

Sin cambios de configuración: Google, anónimos, manual linking y captcha siguen apagados. Se
mantienen las correcciones de la ronda 15 (gating honesto, consentimiento en Google, prioridad del
claim).

**Pruebas**: `tsc -b` limpio · **34 archivos / 304 pruebas** · `npm run build` ✓. Nuevo
`tests/shareFlow.test.ts` (10): mensaje con dirección/mapa, sin líneas vacías, vista previa del
texto, aviso de WhatsApp, compartir solo archivo, enlace revocado, apertura automática al confirmar y
etiquetas. Sin QA visual ni prueba en un teléfono real: no hay navegador aquí; el comportamiento de
la hoja de compartir depende del sistema y **no se afirma** que WhatsApp adjunte el texto.

**Límites**

- No se puede verificar la hoja nativa de compartir ni la legibilidad real de la imagen sin un
  dispositivo; la prueba es de markup y de contrato del mensaje.
- La tarjeta no incluye QR ni el enlace dentro de la imagen (el enlace va en el texto, como pidió
  Sho). Un QR requeriría dependencia nueva y decisión aparte.
- Horarios: nada cambiado; falta la respuesta sobre cómo se obtiene la zona del lugar.

> **Despliegue**: commit `d1b39f9b681a7fe22b8149ec9d881acca736c405`, deployment
> `dpl_G2oEzXNZDd75kzvtMWK3vePgvW6f` (`junte-agenda-r16`, READY/PROMOTED en 28 s), alias
> `fechaya.vercel.app` y `junte-agenda.vercel.app`. Smoke `/?v=d1b39f9` → 200. Sin QA visual ni
> prueba en teléfono real.

## Ronda 15 — acceso con Google e invitados: ofrecer solo lo que el backend acepta

Ronda de código, sin encender nada: Google, sesiones anónimas, manual linking y captcha siguen
apagados en Supabase (configuración leída, sin escribir). No se tocaron juntes, votos ni perfiles.

**1. La interfaz dejó de prometer accesos que fallarían**

- Invitados: `IS_GUEST_ACCESS_ENABLED && providers.anonymous` (antes `||`). Hacen falta el
  interruptor de producto y que `/auth/v1/settings` confirme el proveedor.
- Google: solo `providers.google`; la variable de entorno queda informativa para el registro de
  cambios. Si `/settings` falla, no se pinta el botón (falla cerrado).

**2. Consentimiento en el alta con Google**

El registro con correo, enlace mágico e invitado exigía aceptar Términos/Privacidad; Google no.
Ahora la pestaña de registro exige la casilla antes de salir a Google, guarda una marca y, con
sesión a la vuelta, registra `accept_terms` una vez (si el RPC falla, se reintenta al siguiente
arranque; si no se marcó, no se registra nada). En «Ya tengo cuenta» no se exige.

**3. Cuenta recién vinculada deja de quedar bloqueada**

`isGuestSession` sumaba perfil y claim. Al vincular Google el token se refresca antes que el trigger
que apaga `is_guest`, así que la persona podía seguir viendo «Guardar cuenta» aunque el servidor ya
la dejaba crear. Ahora manda el claim (el mismo que mira el trigger de la 014) y el perfil solo
decide si no hay claim.

**4. Backend para invitados: comprobado en solo lectura**

`join_junte_by_code`, `upsert_junte_vote`, `create_junte`, `duplicate_junte` y `leave_junte` son
`SECURITY DEFINER` y ejecutables por `authenticated`; ninguno mira `is_anonymous`. Las políticas RLS
de `juntes`, `junte_members`, `junte_votes` y `junte_profiles` se basan en pertenencia y no excluyen
anónimos. Crear sigue bloqueado por la 014 y limitado a 20/h por la 015.

**5. Horarios: sin cambios**

Sho aclaró que los momentos intermedios son opcionales dentro del evento, no franjas de voto. No se
tocó ningún campo de fecha/hora; las decisiones pendientes quedaron escritas en
`docs/HORARIOS-DECISIONES.md` (tipo de dato y zona, dónde se piden inicio/fin, fin opcional o no,
contenido de los momentos, quién los edita, dónde se ven y qué pasa con el texto heredado).

**6. Clima: estado revisado, sin cambios**

Implementado y desplegado (ver `docs/CLIMA-ESTADO.md`): Sho lo probó con datos reales en escritorio
en la Ronda 7, y el bug de «Ocultar» se corrigió en la Ronda 9. Sigue sin QA visual formal P21 y sin
verificación de red real en producción.

**Pruebas**: `tsc -b` limpio · **33 archivos / 294 pruebas** · `npm run build` ✓ (el bundle nuevo
incluye `identity_already_exists`, `manual_linking_disabled` y el endpoint `open-meteo`). Sin QA
visual: no hay navegador.

> **Despliegue**: commit `94e05c69f69203d77da7bffc0508fdbede6e45c8`, deployment
> `dpl_BxFAesKtbRAMs7Ldjh5F8omYX2ui` (`junte-agenda-r15`, READY/PROMOTED en 26 s), alias
> `fechaya.vercel.app` y `junte-agenda.vercel.app`. Smoke `/?v=94e05c6` → 200; la portada sigue
> diciendo que los invitados necesitan cuenta, que es lo correcto mientras el backend tenga
> apagados anónimos y Google. Sin QA visual.

## Ronda 14 — abuso al crear juntes y puente invitado → Google

Ronda sin datos reales: no se creó ni borró ningún junte, voto o perfil, y no se cambió ningún
ajuste de Auth. Todo lo que sigue está verificado por SQL de solo lectura, por pruebas del
mecanismo dentro de transacciones con `rollback`, o por pruebas automáticas.

**Anti-abuso: límite de creación (aplicado)**

`create_junte` y `duplicate_junte` eran las dos únicas rutas de escritura sin
`private.check_rate_limit`. Migración **015** (aplicada): trigger `BEFORE INSERT` en
`public.juntes` → `private.check_rate_limit('junte-create:' || auth.uid(), 20, 3600)`.

- Cubre las dos rutas porque las dos insertan en `public.juntes`; no toca el guardia de la 014
  (orden alfabético de triggers: `guard_junte_requires_account` corre antes y un invitado nunca
  consume cuota).
- 20 juntes por hora y cuenta: muy por encima del uso real, suficiente para cortar bucles de RPC.
- Mecanismo probado **sin escribir nada**: cuatro llamadas a
  `private.check_rate_limit('qa-probe-limit', 3, 60)` dentro de una transacción con `rollback`;
  las tres primeras pasaron, la cuarta devolvió `RATE_LIMITED: Demasiados intentos…`. La app ya
  traduce ese prefijo.
- Triggers vivos comprobados con `pg_get_triggerdef`: `guard_junte_requires_account`,
  `rate_limit_junte_create`, `trg_clear_invite_expiry`, `trg_enforce_plan_limits`,
  `trg_guard_junte_update`.
- **No probado**: un INSERT real que agote la cuota (habría exigido crear juntes). Queda como
  límite declarado.

**Puente invitado → Google: preparado, apagado y con la verdad por delante**

La documentación oficial de Supabase (4 dic 2026) confirma que vincular Google a una sesión
anónima exige *Manual linking* + `linkIdentity`, y que el token sigue diciendo
`is_anonymous: true` hasta `refreshSession()`. También confirma que un Google que ya pertenece a
otra cuenta **no se fusiona**: el error llega como `identity_already_exists` en la URL de vuelta.

Código nuevo, inerte en producción:

- `src/lib/googleLinking.ts`: disponibilidad (`canOfferGoogleLink`), clasificación de errores y
  copia honesta. El caso «ese Google ya tiene cuenta» dice explícitamente que **no fusionamos
  cuentas** y que los votos de invitado se quedan donde están; entrar con la otra cuenta es una
  decisión aparte.
- `api.linkGoogleToGuest`: `linkIdentity` (nunca `signInWithOAuth`, que crearía otra cuenta) y
  `refreshSession()`; `refreshSessionAfterGoogleLink` refresca al volver de Google usando una
  marca en `sessionStorage`, para que el guardia de la 014 deje de bloquear solo cuando el claim
  cambia de verdad.
- `UpgradeGuestModal`: el botón «Vincular Google» **solo** aparece con la variable
  `VITE_GOOGLE_LINK_ENABLED=true` **y** Google activo en Supabase. Si Google está activo pero
  vincular no, se muestra un aviso de que esa ruta crearía otra cuenta y que no se ofrece.
- `App`: al volver con `error_code` en la URL se muestra el mensaje correspondiente y se limpian
  solo esos parámetros; no se cierra la sesión de invitado ni se copian filas.

**Límites que siguen abiertos (dichos, no maquillados)**

1. `security_manual_linking_enabled: false` y `external_google_enabled: false`: el flujo real no
   se puede probar de punta a punta todavía; por eso no aparece ningún botón en producción.
2. Captcha sigue apagado en el servidor; Turnstile solo se activa pegando la *secret* en Supabase.
3. No hay purga de usuarios anónimos huérfanos.
4. Google y el enlace mágico desde cero siguen creando **otra** cuenta: el modal lo dice y ofrece
   correo + contraseña como camino seguro.

**Pruebas**: `tests/googleLinking.test.ts` (15) + `tests/guestAccess.test.ts` (12). Suite completa
**33 archivos / 290 pruebas**, `tsc -b` limpio, `npm run build` ✓. Sin QA visual: no hay navegador.

> **Despliegue**: commit de código `0807429688ed371d3899502c917a9325a93a220c`, deployment
> `dpl_D9M8GvdrHw8gUcdBbYfzVXAMQo54` (`junte-agenda-r14`, READY/PROMOTED en 28 s), alias
> `fechaya.vercel.app` y `junte-agenda.vercel.app`. Smoke: `/?v=0807429` responde 200 y la
> portada sigue intacta. Sin QA visual: no hay navegador.

---

## Ronda 13 — auditoría del acceso de invitados y del bloqueo de creación

Sho quiere que quien recibe un enlace entre solo con su nombre, vote y participe, pero que crear
juntes exija cuenta; además está montando Google OAuth. Auditoría en solo lectura del backend vivo,
sin tocar juntes, votos ni configuración de Auth.

**Estado real (consultado, no supuesto)**

- Auth: `external_anonymous_users_enabled: false`, `external_google_enabled: false`,
  `security_captcha_enabled: false`, `security_manual_linking_enabled: false`,
  `mailer_autoconfirm: true`, límite de anónimos 30/h, correos 2/h, OTP 30/h, refresh 150/h.
- RLS: `juntes` habilitado y forzado; lectura para propietario o integrante; escritura por RPC.
- `junte_profiles.is_guest` lo pone el trigger `handle_new_junte_user` desde `is_anonymous`;
  `handle_junte_user_upgrade` lo apaga al convertir la cuenta. El uid no cambia, así que votos y
  membresías se conservan.
- Votar exige integrante (`upsert_junte_vote` → `FORBIDDEN` si no) y limita 160/min; unirse limita
  20 cada 5 min; el preview por código limita por IP; la creación **no** tenía límite.

**Hueco encontrado y cerrado**

`create_junte` y `duplicate_junte` solo miraban `auth.uid() is null`. Una sesión anónima tiene uid,
así que con «Anonymous sign-ins» encendido un invitado podía crear juntes llamando al RPC, saltándose
la interfaz. Migración **014** (aplicada): trigger `BEFORE INSERT` en `public.juntes` que bloquea con
`42501 FORBIDDEN` cuando el claim `is_anonymous` es `true` y deja pasar el resto.

Verificación en producción **sin dejar datos**: INSERT con claim anónimo → `42501 FORBIDDEN: Para
organizar un junte necesitas una cuenta…`; INSERT con claim normal → pasó el guardia y llegó a la
violación de clave foránea (comportamiento esperado con un uid inexistente). Ambas sentencias
fallaron y no escribieron nada.

**Código tocado**

- `src/lib/guestAccess.ts`: `isGuestSession`, `canCreateJunte` y el aviso de sesión anónima.
- `App.openCreateJunte`: bloquea por `profile.is_guest` **y** `session.user.is_anonymous` (cubre el
  instante en que el perfil aún no cargó); sigue abriendo «Guardar cuenta».
- `UpgradeGuestModal`: aviso honesto de que un invitado no puede volver a entrar si borra el
  navegador o cierra sesión.
- `supabase/migrations/014_guard_junte_requires_account.sql` + `tests/guestAccess.test.ts` (12).
- `docs/ACCESO-INVITADO-Y-GOOGLE.md`: estado comprobado, riesgos y pendientes.

> **Despliegue**: commit `4b8d2f0eb02f3d402b8a902bf33cd32496e4bd62`, deployment
> `dpl_Fb62Yd355BDywY5c7NCU31qLtDK7` (`junte-agenda-r13`), READY/PROMOTED en 30 s, alias
> `fechaya.vercel.app`. Smoke: `GET /?v=4b8d2f0` → 200. La migración 014 sí se aplicó a la base
> (trigger verificado con consultas de solo lectura y con dos INSERT que fallaron sin dejar filas).

**Sin hacer, a propósito**

- No se activó «Anonymous sign-ins», ni Google, ni captcha, ni manual linking.
- No se cambió ninguna política RLS existente ni se añadieron GRANT.
- No se creó, borró ni votó en ningún junte real.

## Ronda 12 — borrar un junte: dónde estaba y cómo se confirma ahora

Sho preguntó dónde está el botón para borrar y si hay una comprobación de «¿estás seguro?».

**Lo que ya existía (y se comprobó antes de tocar nada)**

- El botón estaba al final de **Ajustes → Renovar enlace de invitación → «Eliminar este junte»**
  (`OwnerSettingsPanel`), y Ajustes solo se pinta para quien organiza: la pestaña de escritorio y la
  de la barra móvil están detrás de `isOwner` en `JunteWorkspaceView`, y el panel recibe `isOwner`.
- La confirmación era un recuadro en línea con dos botones («Sí, eliminar» / «Cancelar»), sin
  diálogo, sin nombre del junte, sin foco atrapado y sin escribir nada. Suficiente para no borrar de
  un clic, pero débil: un doble toque en «Sí, eliminar» podía disparar dos envíos.
- El borrado iba directo a la tabla: `delete from public.juntes where id = …`, y el cliente **no**
  filtraba por propietario. `deleteJunte()` tampoco miraba cuántas filas se borraron.

**Seguridad real del servidor (consulta de solo lectura a la base de producción)**

- `public.juntes` tiene **RLS habilitado y forzado**.
- Política `juntes_delete_owner`: `FOR DELETE TO authenticated USING (owner_id = auth.uid())`.
- Política `juntes_select_member`: SELECT solo para el propietario o miembros
  (`owner_id = auth.uid() OR is_junte_member(id)`).
- `anon` no tiene ningún privilegio sobre `public.juntes`; `authenticated` conserva DELETE y SELECT.
- Las **13 tablas hijas** referencian `juntes(id)` con `ON DELETE CASCADE` (`junte_votes`,
  `junte_members`, `junte_activity`, `junte_bring_items`, `junte_bring_checks`, `junte_polls`,
  `junte_poll_options`, `junte_poll_votes`, `junte_expenses`, `junte_expense_settlements`,
  `junte_tasks`, `junte_notes`, `junte_rsvps`).
- Conclusión honesta: **la autorización ya era correcta y server-side**; un integrante no puede
  borrar el junte de otra persona. Lo que faltaba era la experiencia de confirmación y detectar el
  caso «0 filas borradas sin error».

**Cambios**

- `src/components/DeleteJunteDialog.tsx`: diálogo `role="alertdialog"` con `aria-modal`, título
  «Eliminar «{nombre}»» y descripción enlazada; lista de consecuencias reales; aviso de que el enlace
  deja de funcionar y de que **no hay papelera ni copia de seguridad**; campo «Escribe ELIMINAR para
  confirmar»; botón rojo deshabilitado hasta que la palabra coincide (`canConfirmDelete`, sin
  distinguir mayúsculas y recortando espacios); **Cancelar**, ✕ y fondo cierran solo si no hay un
  borrado en curso; `Escape` también se bloquea mientras `busy`; foco atrapado y devuelto al botón de
  origen con `useAccessibleModal`; `aria-busy`, guarda contra doble envío y, si falla, el diálogo se
  queda abierto con el error traducido y **no** llama a `onDeleted`.
- `src/lib/deleteJunte.ts`: palabra, consecuencias, nota de irreversibilidad y `ensureJunteDeleted`.
- `src/lib/api.ts`: `deleteJunte` ahora hace `.delete().eq('id', …).select('id')` y trata **0 filas
  como error** (`FORBIDDEN:` → «No se eliminó el junte…»), en vez de fingir éxito cuando RLS filtra.
- `OwnerSettingsPanel`: sección «Zona de peligro → Eliminar junte» con botón «Eliminar este junte…»
  que abre el diálogo; se eliminó el recuadro en línea y el `handleDelete` duplicado.
- `supabase/migrations/013_juntes_delete_owner_policy.sql`: deja por escrito, de forma idempotente, la
  política que **ya está en producción** (ENABLE + FORCE RLS y las dos políticas). No añade GRANT, no
  revoca permisos, no crea funciones y no cambia el flujo del cliente.
- CSS: `.danger-zone`, `.danger-zone-title`, `.danger-zone-copy`, `.danger-zone-list` (botón a ancho
  completo y 44 px en móvil; la lista no se recorta).

**Tests** (`tests/deleteJunte.test.tsx`, 14)

- Palabra exacta: acepta `ELIMINAR`, `eliminar`, con espacios; rechaza vacío, `BORRAR`,
  `ELIMINARLO` y el estado ocupado.
- Consecuencias y cascada: el texto nombra votos, integrantes, qué llevar, encuestas, vaquita,
  tareas, notas y fecha confirmada; el SQL del repo confirma `ON DELETE CASCADE`.
- API: pide la fila borrada, convierte 0 filas/null en error `FORBIDDEN:`, no manda `owner_id`,
  `user_id` ni `p_owner`, y no usa RPC.
- Diálogo renderizado: `alertdialog`, `aria-modal`, título con el nombre, descripción, campo con
  `aria-describedby`, botón de confirmar `disabled` al abrir, «Cancelar» disponible, vacío al cerrarse.
  `Escape`/fondo condicionados a `!busy`, `onDeleted` fuera de la rama de error.
- Autorización de interfaz: la pestaña Ajustes exige `isOwner` (escritorio y móvil) y el panel ya no
  borra en línea.
- Política: exige propietario, no añade `GRANT DELETE`/`GRANT ALL` y no menciona `anon`.

`npx tsc -b` limpio · **31 archivos / 263 tests** · `npm run build` ✓ (10 páginas).

> **Despliegue**: commit `7d631364747698dabfead1c552667a01d6014ede`, deployment
> `dpl_EFwzrMYQ3es1BHhX5ZbKatWCLWiA` (`junte-agenda-r12`), READY/PROMOTED en 30 s, alias
> `fechaya.vercel.app` y `junte-agenda.vercel.app`. Smoke: `GET /?v=7d63136` → 200, portada intacta.
> La migración 013 quedó en el repo sin aplicar: describe la política que ya existe en producción.

**Límites**

- Sin navegador: no probé el diálogo en pantalla, el foco real ni el teclado en un dispositivo. Los
  tests verifican estructura, atributos, textos y lógica, no píxeles.
- **No borré ningún junte**, ni de prueba ni real: la ruta destructiva no se ejercitó en producción.
- La política se consultó en producción en modo lectura; la migración 013 es documental y no se aplicó
  desde aquí (no hacía falta: la política ya existe). Si se aplica en el futuro, es idempotente.
- El caso «integrante intenta borrar» está garantizado por RLS; el cliente ahora además muestra error
  en vez de decir «eliminado» cuando el servidor no borra nada.

## Ronda 11 — entrar en «Detalle» y una guía que explica el orden real

Pedido de Sho: al entrar a un junte, la barra de modos debe quedar en **«Detalle»**, no en
«Alternar», para que tocar fechas no cambie votos por accidente. Y la guía debía explicar, paso a
paso y sin promesas falsas, cómo se marca disponibilidad y qué hay en cada sección.

**1. Modo por defecto**

- `src/lib/voteMode.ts`: `DEFAULT_CLICK_MODE = 'inspect'`, `MARKING_MODES` y `isMarkingMode()`.
  El estado del junte arranca con ese valor (`useState<CalendarClickMode>(DEFAULT_CLICK_MODE)`).
- **Sin persistencia**: el modo no se guarda en `localStorage` ni `sessionStorage`; al volver a
  entrar, o al cambiar de junte, se vuelve a Detalle (efecto sobre `junteId`).
- `src/lib/dayTap.ts`: toda la decisión del toque pasó a `resolveDayTap()`, que devuelve
  `inspect | set | clear | reason`. Con `inspect` o con votación cerrada **nunca** devuelve escritura.
  El componente solo traduce esa decisión a `saveVote`/`clearVote`/`openReasonFor`.
- Móvil y escritorio usan el mismo estado; en móvil, tocar con Detalle abre la hoja del día sin votar.
- Se añadió `aria-pressed` a los cinco botones de modo (Detalle anunciado como activo) y se mantiene
  la barra `role="group"` con su etiqueta.
- **Nada de votos existentes se toca**: no hay migraciones, ni limpiezas, ni escrituras nuevas.

**2. Guía rápida (8 pasos, contenido en `src/lib/tourSteps.ts`)**

1. **Elige cómo tocar los días** (barra de modos): «Detalle» ya viene elegido; para marcar, ✓ Puedo,
   ~ Tal vez, ✕ No o «Alternar» que rota.
2. **Marca tus días** (calendario): qué significa cada color, arrastrar y volver a tocar para cambiar
   o quitar.
3. **Detalle: revisa sin votar** (botón Detalle): quién puede, tal vez, no puede y notas; ahí no se
   cambia el voto.
4. **Atajos del mes** (ya existía): abre el menú real `Atajos ▾` sin ejecutar nada.
5. **Mejores fechas** (pestañas del inspector / sub-pestañas móviles): orden por quórum y bloqueos; no
   vota por nadie.
6. **Invitar al grupo** («Copiar enlace»): enlace privado, cada persona con su cuenta gratuita; se
   dice explícitamente que **no hay invitados anónimos**.
7. **Qué llevar** (pestaña Llevar, ahora también anclada en la barra móvil).
8. **Plan y permisos del organizador**: Encuestas, Vaquita, Tareas y Notas; solo quien organiza ve
   «Confirmar este día…» y la pestaña «Ajustes».

- Se conserva Atrás / Siguiente / Saltar, el cierre con Escape, las flechas ←/→, el progreso
  «Paso X de N» con un punto por paso, el overlay no modal (`aria-modal="false"`) y la devolución del
  menú de atajos a su estado anterior. La guía no llama a ninguna función de votos.
- Anclajes nuevos: `mode-detail`, `side-tabs` (dos: escritorio y móvil), `share`, `plan-tab` (dos) y
  `bring-tab` en la barra móvil, además de los que ya había.
- Changelog en **v2.4** con el cambio de modo y la guía.

**Tests**

- `tests/dayTap.test.ts` (12): Detalle no escribe con ningún voto previo, votación cerrada tampoco,
  Puedo/Tal vez/No marcan y desmarcan, motivo obligatorio abre el formulario, «Alternar» rota en el
  orden real.
- `tests/voteModeUi.test.tsx` (7): estado inicial del junte, reinicio al cambiar de junte, ausencia de
  persistencia, barra renderizada con Detalle `aria-pressed="true"` y los otros cuatro en false, los
  cinco modos presentes y la rama de inspección sin `saveVote`/`clearVote`.
- `tests/tourContent.test.ts` (17): orden de los 8 pasos, contenido de cada uno, afirmaciones
  verificadas contra el código (Encuestas/Vaquita/Tareas/Notas, «Confirmar este día…», «Ajustes»,
  «Mejores fechas», «Copiar enlace», WhatsApp, «Atajos»), prohibición de Google / «sin cuenta» /
  «invitado anónimo» / «itinerario» (que no existe), longitud de textos, existencia real de cada
  ancla y progreso/navegación/teclado/no bloqueo en el componente.
- `npx tsc -b` limpio · `npx vitest run` → **29 archivos / 241 tests** · `npm run build` ✓.

> **Despliegue**: commit `c84fcb0aeb8e5bc2dadaf68220473f2380aa582a`, deployment
> `dpl_6C7iGfmECYfu5k34pnhHo1hKLhwd` (`junte-agenda-r11b`), estado READY/PROMOTED en 28 s,
> alias `fechaya.vercel.app`, `junte-agenda.vercel.app`.
> El primer intento (`dpl_2TftFqUvhrKRK5wYV54xbVyNpu8S`) falló con `BUILD_UTILS_SPAWN_254`: el
> comando de instalación extraía el tarball en `/tmp` y el build se ejecutaba en `/vercel/path0` sin
> `package.json`. Se corrigió el `installCommand` para extraer en el directorio de trabajo y se
> redesplegó. Smoke: `GET /` responde 200 con la portada intacta.

### Corrección de la guía (4 dic 2026, misma ronda 11)

Sho probó producción: los 8 pasos abren y el predeterminado es Detalle sin alterar el voto. Encontró
una frase falsa y pidió revisar el arrastre y el encargo de QA visual.

- **Paso 8 (Plan)**: se eliminó «el resto solo vota y comenta». El grupo también participa en Llevar
  y Plan, así que ahora solo se describen las acciones reales del organizador: «Confirmar este día…»
  y la pestaña «Ajustes», donde se editan título, fechas, horario, lugar, quórum y opciones, y se
  puede cerrar la votación. **No se afirma nada sobre los permisos de los demás.**
- **Paso 2 (Marca tus días)**: el arrastre **no** existe en todos los modos. `canDragPaint` de
  `CalendarGrid` solo lo habilita en `available`, `maybe` y `unavailable` **sin** motivo obligatorio
  (`!requireReasonOnUnavailable`). Texto final: «Puedes arrastrar con Puedo o Tal vez; con No, solo
  si no se pide motivo. Con «Alternar» se marca día por día y «Detalle» no vota.»
- **`docs/QA-VISUAL-ZAPIA.md`**: de 5 a **8 etapas** en P04; los atajos pasan a ser el **paso 4**
  (P20 y el fragmento G); nueva política de clima explicada sin contradicción (ocultar retira emojis
  y textos y cancela consultas, pero conserva permiso y ciudad en la pestaña; revocar es aparte y
  explícito); casos nuevos **P22** (modo de inicio), **P23** (guía de 8 pasos) y **P24** (inspector),
  que antes estaban pegados dentro de P21; versión de prueba ya no apunta a `acdb574`.

**Tests nuevos**: `tests/qaDocConsistency.test.ts` (6) vigila que el encargo no vuelva a decir «5
pasos», «avanza dos veces», «se pide permiso otra vez» ni `acdb574`; en `tourContent` se prohíben
«el resto solo vota», «solo vota y comenta», «los demás solo votan» y se comprueba contra el código
que el arrastre solo existe en Puedo/Tal vez/No y que «Ajustes» tiene «Quórum» y «Cerrar votación».

> **Despliegue de la corrección**: commit `371837e93d5dac8caba052dc8235b46ca0af8d2a`, deployment
> `dpl_2BC3KfyLgRRk45SK7T5SM7Ztz34Q` (`junte-agenda-r11c`), READY/PROMOTED en 27 s, alias
> `fechaya.vercel.app`. Smoke: `GET /?v=371837e` → 200, portada intacta.
>
> **Ajuste del matiz de arrastre**: commit `cea7121a717d7d0ba21d88f17e0fb86bcd53ac4a`, deployment
> `dpl_79R5dRsvQ3LmbJZhJDpqcxtDfQGz` (`junte-agenda-r11d`), READY/PROMOTED en 27 s, alias
> `fechaya.vercel.app`. Smoke: `GET /?v=cea7121` → 200, portada intacta. El test compara el texto con
> `canDragPaint` (`unavailable && !requireReasonOnUnavailable`) y P23 de `QA-VISUAL-ZAPIA.md` pide
> probar el arrastre con motivo obligatorio: no debe pintar varios días.

**Límites**

- Sigue sin haber navegador en esta herramienta: no comprobé el recorrido de la guía en pantalla, ni
  dónde cae cada tarjeta, ni el foco real. Los tests verifican contenido, anclajes, orden y lógica,
  no píxeles.
- No abrí un junte real: el modo por defecto se comprueba por estado inicial + markup renderizado, no
  por clic en producción.

## Ronda 10 — inspector: la barra de pestañas se aplastaba en «Mejores fechas»

Reportado por Sho con dos capturas de producción: «Detalle del día» se ve bien, pero al cambiar a
«Mejores fechas» el selector «Detalle del día / Mejores fechas» queda reducido a una franja y el
contenido aparece cortado arriba.

**Causa real (no era scroll del usuario)**

- El inspector es `.side-panel`: `display: flex; flex-direction: column`, y en escritorio con el
  calendario ajustado a la ventana (`.ws-layout.is-pc-fit`) tiene `height: 100%` y
  `overflow-y: auto`, es decir, era **el panel entero** el que scrolleaba.
- `.desktop-side-tabs` declara `overflow-x: auto`. Con `overflow` distinto de `visible`, la **altura
  mínima automática del ítem flex vale 0**, así que al crecer el contenido de «Mejores fechas» el
  flexbox repartía la falta de espacio comprimiendo la barra de pestañas hasta dejarla en unos pocos
  píxeles. El resto del contenido no encogía porque tiene `overflow: visible` (mínimo = contenido) y
  se desbordaba dentro del panel que scrolleaba.
- Por eso el bug solo aparecía con la pestaña de contenido largo, y se veía como "recortado arriba".

**Arreglo (mínimo, sin rediseño)**

- `.side-panel`: `min-height: 0`. La barra de pestañas y la tarjeta «Mejor opción» pasan a
  `flex: 0 0 auto`: **nunca se comprimen**.
- El scroll se mueve al contenido: `.side-panel > .inspector-section` es ahora `flex: 1 1 auto;
  min-height: 0; overflow-y: auto; overscroll-behavior: contain; scroll-padding-block: 8px`, con sus
  hijos en `flex: 0 0 auto` (nada se comprime dentro del scroller).
- En `.is-pc-fit` el panel deja de scrollear (`overflow: hidden`) y scrolla solo la sección. Las dos
  pestañas quedan fijas arriba y se pueden usar siempre; cada lista larga se recorre dentro.
- Hoja móvil del día (`.mobile-day-sheet`): `min-height: 0`, `max-height: 82dvh` y sus bloques en
  `flex: 0 0 auto`, para que nunca se aplaste la cabecera con el botón de cerrar.

**Otros componentes con el mismo patrón, revisados**

- `.ws-tabs-bar` y `.mobile-cal-subtabs`: viven fuera de contenedores con altura fija (scrollea la
  página) → sin cambios necesarios.
- `.plan-subtabs`: `flex-wrap` y sin `overflow`, no puede colapsar → sin cambios.
- `.composer-sheet`: `overflow: hidden` + `.composer-body` con `overflow-y: auto` (cabecera y pie con
  `overflow: visible`, protegidos por su mínimo automático) → sin cambios.
- `.modal-sheet`: es de bloque (no flex) con `overflow-y: auto`, así que su cabecera no participa del
  reparto flex → sin cambios.
- `.popover-menu.is-anchored` y `.tour-bubble`: flex con scroll propio, hijos con `overflow: visible`
  → sin cambios; quedan como candidatos a revisión visual si Sho ve algo raro.
- **No afirmo que todos los rincones queden perfectos**: esto es una auditoría de CSS + estructura,
  no una medición de navegador (ver limitaciones).

**Test de regresión**

- `tests/layoutInspector.test.ts` (9 casos): invariantes de CSS que impiden exactamente este bug
  (barra no comprimible, panel sin scroll propio en `.is-pc-fit`, sección como scroller sin
  `max-height`, hijos rígidos, hoja móvil sin doble scroll, modales/composer con su patrón) y
  estructura del `<aside>` (pestañas antes del contenido, lista de `rankedDates` dentro del área que
  scrollea, una sola sección visible por condición y no por recorte).
- Comprobado en rojo: con el CSS anterior **4 de 9 casos fallan**; con el arreglo, 9 de 9 en verde.

**Comprobado**

- `npx tsc -b` limpio · `npx vitest run` → **26 archivos / 208 tests** · `npm run build` ✓.

**Despliegue**

- Código **`d004f4d`** → producción **`dpl_BneZpQzrAQzbvPrYpmVbtggd78aK`**, **READY** /
  **PROMOTED**, alias `fechaya.vercel.app`, 24 s de build desde ese SHA fijado en el
  `installCommand`.
- El CSS construido y servido incluye las reglas nuevas (`.side-panel > .inspector-section` como
  scroller y la barra de pestañas rígida).
- Smoke: `/` responde 200 con el mismo contenido y el resto de rutas públicas intactas. Sin cambios en
  datos, votos, calendario ni clima.

**Limitaciones (importante)**

- **No hay navegador ni motor de layout en esta herramienta**: no pude medir alturas reales ni tomar
  capturas a 320/390/768/1440 px ni con altura reducida, ni con zoom. La verificación es de
  invariantes de CSS + estructura, y se comprobó que el test detecta el CSS defectuoso.
- Sin datos reales no pude probar «Mejores fechas» con 16 fechas: la lista larga se cubre por
  estructura (mismo scroller, sin `max-height`), no por medición.
- Queda pendiente para Sho: 1440×900 y 1280×700 en escritorio (ambas pestañas), 320/390/768 en móvil
  (hoja del día con muchos votos y con el clima abierto) y zoom 200 %; comprobar que la barra queda
  entera, que Tab recorre los botones del ranking sin recortes y que Escape/cierre de la hoja siguen
  funcionando.

## Ronda 9 — bug de producción: ocultar no limpiaba el calendario

Reportado por Sho en producción: eligió Santa Cruz, aceptó el clima y pulsó «Ocultar clima» en el
calendario. El botón cambió a «Mostrar clima» y desapareció el detalle del día, **pero los emojis
siguen en las celdas y los textos de clima siguen en `aria-label`/`title`**. Al volver a «Mostrar»,
la ciudad se reutilizó bien.

**Causa**

`CalendarGrid` leía `snapshot.bundle` directamente, sin mirar `snapshot.enabled`. Como «Ocultar»
ahora conserva el pronóstico a propósito (para no repetir el aviso), el calendario seguía pintando
emoji, `title` y la coletilla «Clima: …» del `aria-label`, además de la línea de crédito del pie.

**Arreglo**

- `CalendarGrid`: `weatherBundle` solo existe si `snapshot.enabled`. Con la capa oculta no queda
  emoji, ni texto en `title`, ni nada de clima en `aria-label`, ni línea de crédito. Los `aria-label`
  de votos siguen exactamente igual.
- No se toca la memoria: `bundle`, `consent` y `place` siguen guardados; «Mostrar clima» los reutiliza
  sin red.
- `WeatherProvider` acepta una `session` ya construida **solo para pruebas de interfaz** (renderizar
  el calendario en estados concretos sin navegador); en la app siempre crea la suya.

**Prueba de regresión (red-green, no solo "pasa")**

- Nuevo `tests/weatherCalendarVisibility.test.tsx` con 3 casos sobre el calendario real renderizado:
  1. encendido → hay `day-weather-emoji`, «Clima: Nublado» en el `aria-label` y crédito al pie;
     oculto → ninguna celda (`data-iso`) contiene «clima» ni `☁️`, sin crédito, botón en
     `aria-pressed="false"` y datos aún en memoria; mostrado de nuevo → vuelve todo y
     `loadForecast` sigue en **1 llamada** (caché, sin repetir aviso).
  2. revocación → `clear()` una vez, calendario limpio y aviso de permiso delante otra vez.
  3. votos y etiquetas de día intactos al ocultar.
- Comprobado que el test **falla con el código anterior** (se revirtió la condición a propósito:
  1 test en rojo) y pasa con el arreglo, así que cubre el bug real y no solo el camino feliz.

**Comprobado**

- `npx tsc -b` limpio · `npx vitest run` → **25 archivos / 199 tests** · `npm run build` ✓.

**Despliegue**

- Código **`b14c5cd`** → producción **`dpl_G8MutZ4hG7R2bhb5GSbakxT758UT`**, **READY** /
  **PROMOTED**, alias `fechaya.vercel.app`, 24 s de build, construido desde ese SHA (el
  `installCommand` del despliegue lo fija).
- Smoke: `/` responde 200 con el contenido de siempre y `/privacidad` sigue con el texto de la
  Ronda 8. El calendario con clima no se puede abrir aquí sin cuenta ni navegador, así que la
  verificación de esta ronda es la prueba de interfaz renderizada + el despliegue.
- Sin cambios en juntes, votos, mensajes, encuestas ni gastos: el diff toca `CalendarGrid`,
  `WeatherContext`, un test nuevo y el acta.

## Ronda 8 — el detalle del clima deja de tapar el día; el permiso dura la sesión

Dos cambios pedidos por Sho después de ver la captura del detalle del día en escritorio.

**1. El clima ya no tapa votos, quiénes pueden ni notas**

- El bloque de clima se movió **al final** del detalle del día, tanto en el inspector de escritorio
  como en la hoja móvil: primero fecha, badges, acciones, «Pueden asistir», «Tal vez», «No pueden» y
  «Notas»; después el clima.
- Queda **cerrado por defecto** con un control accesible **«Ver más detalles del clima»**
  (`aria-expanded`, `aria-controls="clima-detalle-<fecha>"`, abrible con teclado, cambia a
  «Ocultar detalles del clima»). Al cambiar de día vuelve a cerrado (`useEffect` sobre `date`).
- Mientras está cerrado solo se ve una línea compacta —emoji + «Nublado · 30° / 20°»— y el botón;
  los emojis del calendario siguen igual. Al abrirlo aparecen todas las secciones (tramos con horas
  exactas, agua, viento, UV, hora por hora, notas de honestidad, consulta y atribución CC BY), sin
  repetir el resumen que ya está en la línea compacta.
- Al lado hay **«Cambiar ciudad o permiso»**, que abre el panel de clima.

**2. Ocultar clima ya no obliga a repetir aviso ni ciudad**

- Nuevo modelo: el **permiso y la ciudad elegida viven en la memoria de la pestaña**. `hide()`
  apaga la capa y cancela lo que esté en vuelo, pero conserva permiso, ciudad y pronóstico; el
  estado expone `hidden` para poder explicarlo.
- `show()` reutiliza el pronóstico **si sigue fresco** (ventana de 30 min, `FORECAST_FRESH_MS`) sin
  tocar la red; si está viejo, consulta de nuevo sin pedir permiso otra vez. Sin ciudad, abre el
  buscador.
- Mientras está oculto no corre nada: `refresh()` y `retry()` no hacen nada, no hay temporizadores y
  cualquier respuesta en vuelo se descarta por token tras `abort()`.
- El panel ahora ofrece **«Actualizar»**, **«Ocultar clima»**, **«Cambiar ciudad»** (campo vacío,
  ciudad anterior intacta hasta elegir otra) y **«Retirar permiso y borrar ciudad»**: cancela,
  limpia la caché (`client.clear()`), olvida ciudad y permiso y deja el aviso delante otra vez.
- Cerrar el panel ya **no** equivale a rechazar: aceptar el aviso es un permiso explícito y solo se
  retira con la acción dedicada. Sin consentimiento no hay geocodificación ni pronóstico.
- La aceptación general de términos no cuenta: el aviso específico de Open-Meteo sigue siendo la
  única puerta, y no hay geolocalización ni inferencia desde el lugar del junte.
- Política y aviso actualizados: permiso y ciudad **solo en memoria**, «Ocultar» no revoca, «Retirar
  permiso» sí, y al recargar o cerrar la pestaña se olvida todo (sin `localStorage`).

**Comprobado**

- `npx vitest run` → **24 archivos / 196 tests** (antes 179). Nuevo `tests/weatherSessionFlow.test.ts`
  (11 casos: sin permiso no hay red, mostrar sin ciudad solo abre el buscador, ocultar/mostrar con
  caché fresca sin red, caché vieja = una sola consulta, oculto sin peticiones ni al actualizar,
  aborto durante carga, retiro de permiso con borrado y bloqueo posterior, cambio de ciudad sin
  mezclar datos, sesión nueva en cero).
- Markup: plegado cerrado (sin «Hora por hora», sin atribución, `aria-expanded="false"`, región
  `hidden`), plegado abierto (`aria-expanded="true"`, todo el detalle y CC BY), orden botón→región,
  reinicio al cambiar de día, y orden en el detalle del día (clima después de «Pueden asistir»,
  «Tal vez» y «Notas» en los dos bloques).

**Despliegue**

- Código **`22badec`** (rama `arena/a4a9835b-aa`) → producción
  **`dpl_GVPQhpN9MyyeyDDyn6vmfPawBhrN`**, **READY** / **PROMOTED**, alias `fechaya.vercel.app`, 25 s
  de build. Antes hubo un despliegue intermedio (`d6dbf4c` → `dpl_grRyw7ZKjVJf2aGCG77ZtVXKY5T7`)
  que quedó listo pero con una frase vieja en «Base legal»; se corrigió y se volvió a desplegar.
- El bundle construido contiene los textos nuevos («Ver más detalles del clima», «Retirar permiso y
  borrar ciudad»), así que el plegado y las acciones del panel viajan en el JS servido.
- Smoke en producción: `/privacidad?v=22badec` ya dice que el permiso y la ciudad se guardan solo en
  la memoria de la pestaña, que «Ocultar clima» solo esconde la capa y que la revocación es
  «Retirar permiso y borrar ciudad»; `/terminos` responde igual que antes.
- Diff sin archivos de juntes, votos, mensajes, encuestas ni gastos: solo clima, textos legales,
  changelog, CSS, tests y actas.

**No verificado**: el aspecto real de la fila compacta y del botón en móvil y escritorio, el foco
visible del control al navegar con Tab y el comportamiento del panel al cambiar de ciudad en un
navegador real. Sin navegador ni Network desde esta herramienta; P05, P18, P19, P20 y P21 siguen
abiertos.

## Ronda 7 — correcciones del usuario tras su prueba en escritorio

Prueba independiente del usuario: abrió «Mostrar clima», aceptó, buscó «Santa Cruz de la Sierra»,
eligió Bolivia y vio emojis y detalle reales sin tocar votos. Cuatro correcciones antes de cerrar.

**1. La cifra de lluvia se podía leer mal**

- Antes: «Lluvia: hasta 5%», que suena a probabilidad de lluvia de todo el tramo.
- Ahora: **«Máxima probabilidad horaria: 5%»** en tramos y en el resumen del día, con nota fija:
  es la probabilidad más alta de **una sola hora**, no la probabilidad del período ni cuánta agua
  caerá.
- **Agua (mm)**: solo se muestra como «Agua acumulada» cuando el tramo tiene **todas** sus horas con
  dato. Si falta alguna: «Agua: sin total (solo 4 de 6 h con dato)» y no se inventa acumulado.
- **00–05**: los tramos ahora cubren el día completo con un cuarto tramo **Madrugada** (00–05), y
  cada tramo declara sus horas exactas («00:00–05:59», «06:00–11:59», «12:00–17:59»,
  «18:00–23:59»), sin el «24:00» anterior. El detalle hora a hora sigue mostrando las 24 h y el
  resumen dice el rango real («de 00:00 a 23:00»).

**2. Fuera toda precarga del lugar del junte (privacidad)**

- Se eliminó la heurística `cityHintFromJunteLocation` y el botón «Usar «…» del junte»: no había
  forma de garantizar que un texto libre no fuera una dirección o un nombre privado.
- El campo de ciudad **siempre arranca vacío**, lo escribe la persona, y el texto explica que el
  lugar del junte no se usa ni se sugiere y que se escriba solo la ciudad, sin dirección.
- `WeatherProvider` ya no recibe `locationHint`; el aviso y la política dicen que **las dos
  consultas de Open-Meteo (geocodificador y pronóstico) llevan la IP**.

**3. Sin lenguaje de certeza**

- «A pocos días, el pronóstico suele ser estable…» → «A pocos días el pronóstico suele acertar más,
  pero puede cambiar igual». La franja lejana dice «sirve como tendencia, no como pronóstico firme
  ni como certeza». Un test prohíbe la palabra «estable» en el detalle renderizado.

**Comprobado**

- `npx vitest run` → **23 archivos / 179 tests** (segments 12, markup 11, geocoding 6, integración 2).
- Tests nuevos: tramo completo vs. parcial para mm, madrugada y horas exactas, etiqueta «máxima
  probabilidad horaria», guardas de privacidad (el contexto no acepta `locationHint`, el panel no
  tiene sugerencias, el campo dice que empieza vacío).
- `npm run build` ✓ (`dist/assets/index-BAx8XvVA.js`, 305 kB / 96.6 kB gzip) y prerender de 10
  páginas.

**Despliegue**

- Código **`71fffcd`** (rama `arena/a4a9835b-aa`) → producción
  **`dpl_4rjY5db7LERCd6RffG7VXgXMFrEC`**, estado **READY** con subestado **PROMOTED**, alias
  `fechaya.vercel.app`, 30 s de build. El primer intento falló porque el `installCommand` tenía el
  SHA corto (codeload exige el SHA completo); se corrigió a 40 caracteres.
- Comprobado en producción con `GET /privacidad?v=71fffcd`: la política publicada ya dice «el campo
  de ciudad siempre empieza vacío… las dos consultas llevan tu dirección IP» y conserva el aviso de
  que la API gratuita de Open-Meteo es solo para uso no comercial. La versión de los documentos
  sigue en **2026-12**.
- Solo cambiaron archivos de clima, textos legales, changelog, CSS y tests/actas: **ningún archivo
  de eventos, votos, mensajes, encuestas o gastos** aparece en el diff del commit.

**No verificado**: el aspecto visual de las cuatro tarjetas de tramo (4 columnas en escritorio, 1 en
móvil) y el rechazo real de direcciones en el buscador; sigue sin acceso a navegador ni a Network
desde esta herramienta. El usuario vuelve a verificar el bundle y la producción por su cuenta.

## Ronda 6 — clima opcional en el calendario (16 días, con consentimiento)

Pedido: capa de clima apagada por defecto, con botón «Mostrar clima / Ocultar clima» arriba a la
derecha del calendario, aviso de privacidad específico, elección de ciudad con homónimas, una
petición de 16 días con zona horaria del lugar, emoji WMO junto al número del día, detalle con
mañana/tarde/noche y hora por hora, y mucha honestidad sobre lo que falta.

**Qué se construyó**

- `src/lib/weather/`: `wmo` (tabla WMO completa; código desconocido → `null`), `geocoding` (valida la
  ciudad y **rechaza direcciones/texto libre antes de la red**), `forecast` (URL, normalización con
  `null` en todo lo ausente, techo de 16 días, textos de fecha/incertidumbre), `segments` (tramos y
  textos; probabilidad = **máximo del tramo**, nunca suma), `client` (caché y deduplicación en
  memoria, `AbortSignal`, `credentials: omit`, `no-referrer`, 429/offline/timeout/JSON roto),
  `session` (máquina de estados sin React), `errors` (mensajes en español y reintentables).
- UI: `WeatherProvider` (una sesión por junte), `WeatherToggle`, `WeatherPanel` (modal en portal con
  foco atrapado y Escape), `DayWeatherDetail` + `DayWeatherSection` (detalle de escritorio y hoja
  móvil), `WeatherAttribution` (Open-Meteo + CC BY 4.0).
- `CalendarGrid`: el botón vive al final de la barra del calendario; el emoji va en `day-top` junto
  al número, con `aria-hidden` y `pointer-events: none`; el clima se añade al `aria-label` del día.
- Se borró el módulo viejo (`src/lib/weather.ts`) y su aviso automático (P14): ya no hay consulta
  automática a partir del lugar del junte.

**Privacidad y límites aplicados**

- Cero red antes de «Acepto y continúo»; cerrar sin aceptar no guarda permiso (probado).
- Solo viaja la ciudad escrita; el geocodificador recibe ese texto, el pronóstico recibe coordenadas
  + IP del navegador. Nunca nombre/título/dirección completa/notas/votos/ID del junte.
- Nada se guarda en `localStorage`: la caché es en memoria y «Ocultar clima» aborta y borra.
- Sin geolocalización del dispositivo; sin mosquitos, sin alertas oficiales, sin rayos. El UV se
  muestra como dato máximo del día y el texto aclara que no reemplaza un índice de rayos.
- La probabilidad se explica como chance del tramo (máximo de sus horas), no como suma ni como
  cantidad de agua; si falta un valor se escribe «sin dato», nunca 0.

**Comprobado**

- `npx vitest run` → **23 archivos / 178 tests** (nuevos: WMO 4, geocoding 10, forecast 17,
  segments 11, client 12, session 14, markup 9, integración calendario 2).
- Contrato con la API viva: se capturó una respuesta **real** de Open-Meteo para el punto genérico
  de Santa Cruz de la Sierra (sin datos de personas) y un test la normaliza y verifica campos,
  unidades y fechas (`tests/weatherFixtures.ts` → `REAL_OPEN_METEO_DAYS`).
- Geocodificación real con «Santa Cruz de la Sierra»: devuelve la de Bolivia y la de España, que es
  justo el caso de homónimas que la interfaz obliga a elegir con provincia/país.
- `npm run build` ✓ (10 páginas + `invite.html` + sitemap + robots).
- CSP revisada: `connect-src` de la Report-Only ya incluye `https://api.open-meteo.com` y
  `https://geocoding-api.open-meteo.com`; la CSP aplicada no restringe `connect-src`, y no se cargan
  scripts ni imágenes de esos dominios. Comentado en `vercel.toml`.
- Texto legal: la sección de clima se reescribió (opcional, apagada por defecto, qué se envía y qué
  no), se corrigió «Google Fonts» (las tipografías son autoalojadas) y se quitó la frase de una
  «caché de clima de una hora» que ya no existe. `THIRD_PARTY_NOTICES.md` actualizado. No se subió
  `TERMS_VERSION`: se mantiene `2026-12` para que coincida con la versión publicada en la página.

**Inferido, no verificado en navegador**

- Cómo se ve el botón arriba a la derecha en 320/390/1440 px, que el emoji no se solape con votos ni
  chips de notas, y el aspecto del panel y del bloque de clima en el detalle.
- Que el clic en una celda siga votando igual con el emoji presente (lógica: el emoji no captura
  eventos y el `aria-label` conserva el conteo; medido solo en markup).
- Comportamiento real de red/consola: no hay acceso a Network ni a `activeElement` desde esta
  herramienta, así que no se afirma «cero peticiones» en producción, solo en tests con fetch
  simulado.
- Hoja de detalle móvil con clima: renderizada en markup, no vista en teléfono. Se agregó **P21** al
  brief.

## Ronda 5 — bug del usuario: el paso 3 de la guía mostraba atajos que ya no existen

Reporte: el tutorial, en el paso de atajos, enseñaba una interfaz vieja (pastillas "✓ Fines de
semana" dibujadas dentro de la tarjeta) y no iluminaba dónde están ahora los atajos reales, que
quedaban **detrás** del botón actual.

**Causa**

1. El paso 3 tenía `demo: 'shortcuts'`: una **maqueta dibujada** con etiquetas inventadas. Nunca
   señalaba el menú real (`Atajos ▾` → "Todos los sábados del mes", "Todos los fines de semana",
   "Limpiar mis votos del mes").
2. El menú real ni siquiera se abría durante la guía, y como vive en un **portal** estaba por
   debajo del velo de la guía (`z-index` 90 contra el 120 del overlay): aun abriéndolo, se habría
   visto oscurecido y detrás.
3. Resaltado: se medía solo el botón, no el menú, así que el recuadro iluminaba el botón y dejaba
   el contenido a oscuras.

**Cambios**

- Paso 3 reescrito para la interfaz actual: `selector: [data-tour="bulk-bar"]` (el botón real) +
  `alsoSelectors: ['[data-tour="shortcuts-menu"]']`. El resaltado es la **unión** de ambos
  (`src/lib/tourTarget.ts`), así que se iluminan botón y menú juntos y la tarjeta se coloca fuera
  de esa caja. Se eliminó la maqueta vieja; el texto explica las tres opciones reales y aclara que
  los votos no cambian hasta que la persona toca algo.
- `AnchoredMenu` acepta `elevated` (`z-index: 130`, por encima del velo), `autoFocus` (la guía no
  roba el foco), `dismissible` (mientras la guía lo controla, no se cierra al tocar fuera; la guía
  manda) y `dataTour` para poder medirlo.
- `src/lib/tourShortcuts.ts`: pequeño estado que abre el menú en el paso 3 y **devuelve el estado
  anterior** al cambiar de paso o cerrar la guía (si lo tenías abierto, sigue abierto).
- La tarjeta ahora recibe `maxHeight` del aire real que queda arriba/abajo del objetivo, en móvil y
  en escritorio, para no taparlo cuando el objetivo (botón + menú) es alto.
- La guía vuelve a medir cuando el DOM cambia (`MutationObserver` mientras está abierta), porque el
  menú se monta en un portal con animación.

**Comprobado (tests, 99 en total)**

- `tests/tourShortcuts.test.ts` (7): abre en el paso, es idempotente, respeta al que ya lo tenía
  abierto, y **restaura** al cambiar de paso y al cerrar la guía.
- `tests/tourTarget.test.ts` (5): unión de botón + menú (el caso del paso 3), huecos nulos, y
  `isFullyVisible` para detectar lo que se sale de pantalla.
- `tests/menuPlacement.test.ts` (8): el menú elevado sigue entrando en 320–1440 px.

**Inferido, no verificado en navegador**: cómo se ve el resaltado de botón + menú en 390 y 1440 px,
que la tarjeta no tape ninguna de las dos cosas, y el tacto real de las opciones. Se agregó **P20**
al brief con un fragmento de consola que confirma menú abierto, `z-index` y si entra en pantalla.
No se tocaron eventos ni votos: abrir el menú no ejecuta ningún atajo.

## Ronda 4 — bug directo del usuario: menú «Más ▾» en móvil

No viene de la QA con navegador: lo reportó quien usa la app en el celular. El botón "Más" caía en
la **esquina izquierda** y el menú (copiar resumen / tarjeta PNG / guía / duplicar) se abría hacia
la izquierda hasta salir de la pantalla. Además "no mandaba nada".

**Causa (código, no texto)**

1. `.ws-header` es `flex` con `justify-content: space-between` y `flex-wrap: wrap`. Cuando las
   acciones no entran al lado del título, **caen a una línea nueva alineadas a la izquierda**: el
   "Más" terminaba en el borde izquierdo.
2. `.popover-menu` se posicionaba con `position: absolute; right: 0` **dentro del botón**. Con el
   botón a la izquierda, el menú crecía hacia la izquierda y `min-width: 230px` lo empujaba fuera
   del viewport (a 320/360/390 px no hay 230 px hacia la izquierda).
3. No había cierre por clic fuera ni por Escape en esos dos menús, y `window.open` podía quedar
   bloqueado en móvil.

**Cambios**

- `src/lib/menuPlacement.ts`: cálculo puro de la posición. Alinea al borde derecho del botón; si no
  cabe, corre el menú hacia adentro; abre arriba cuando abajo no hay aire; recorta ancho y alto al
  viewport (margen 8 px) y devuelve `maxHeight` para que la lista haga scroll en vez de desbordar.
- `src/components/AnchoredMenu.tsx`: menú en **portal a `document.body`** con `position: fixed`, así
  ningún contenedor con `overflow`/`transform` lo recorta. Cierra con clic/toque fuera, con Escape
  (devolviendo el foco al botón) y con Tab; las flechas, Inicio y Fin recorren las opciones.
- Se aplicó a los **dos** menús flotantes que había: "Más ▾" del junte y "Atajos ▾" del calendario.
- CSS móvil: `.ws-actions` ocupa el ancho, se alinea a la derecha y el "Más" queda en el borde
  derecho; el contador de presencia se recorta con puntos suspensivos en vez de empujar el ancho.
  Las opciones pasan a 44 px de alto y texto con `overflow-wrap: anywhere`.
- Compartir: `src/lib/shareLinks.ts` (`buildWhatsAppShareUrl`, `openExternalLink` con `<a>` en vez
  de `window.open`, que sobrevive a bloqueos de popup). Se usa también en la tarjeta confirmada.
  El aviso ahora dice la verdad: *"WhatsApp abierto con el mensaje listo: elegí el chat y tocá
  enviar"*; **la app no envía nada ni elige destinatario**, y "Copiar" solo copia.

**Comprobado**

- `tests/menuPlacement.test.ts` (8 casos): 320/360/390 px con el botón pegado a la izquierda, al
  centro y al borde derecho; alineación al borde derecho en escritorio; apertura hacia arriba;
  alto nunca negativo; y un barrido de anchos (320→1440) × altos × posiciones donde **el menú nunca
  sale del viewport**.
- `tests/shareLinks.test.ts` (5 casos): `wa.me` sin destinatario, texto que sobrevive a la
  codificación (saltos de línea, `%`, `&`, emoji), URL de invitación absoluta con su código, y el
  mensaje de compartir con título + enlace. Se verifica **construcción** del texto/URL; el acto de
  abrir WhatsApp o escribir el portapapeles no se puede ejecutar sin navegador.

**Inferido, no verificado en navegador móvil**: el aspecto final a 320/360/390 px (posición exacta,
altura del menú, que no haya scroll horizontal) y que el sistema abra WhatsApp con el texto. Queda
pendiente para la próxima ronda con teléfono real.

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
