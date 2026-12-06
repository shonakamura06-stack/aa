# Horarios: qué hay hoy y qué hay que decidir antes de tocar nada

Documento de **solo lectura**: no se ha cambiado ningún campo, formulario, migración ni dato.
Sho confirmó que los «horarios intermedios» son **momentos opcionales dentro del evento**, no
alternativas para votar, y el **4 dic 2026** cerró la mayoría de las decisiones (sección 2 bis).
Queda **una sola abierta**: cómo se elige o detecta la zona del lugar. Sin esa respuesta no se
tocan campos de hora.

## 1. Lo que existe hoy (código + base de datos, comprobado)

| Pieza | Dónde | Qué es realmente |
|---|---|---|
| `juntes.time_hint` | `text NOT NULL`, ≤ 80 caracteres | Texto libre («Desde las 20:00», «Salida por la mañana»). Se escribe con el selector de hora o a mano. Es el *horario tentativo* y, en juntes con fecha fija, también el «Hora del evento». |
| `juntes.confirmed_date` | `date`, nullable | Día confirmado. |
| `juntes.confirmed_time` | `text`, ≤ 80, nullable | Hora confirmada, también texto libre. Se precarga con `confirmed_time || time_hint`. |
| `juntes.time_mode` | `text`: `full_day` \| `slots` | **Granularidad del voto**, no del evento: votar por día completo o por día + Mañana/Tarde/Noche. |
| `junte_votes.time_slot` | enum de texto | `full_day`, `morning`, `afternoon`, `night`. Solo tiene sentido con `time_mode = 'slots'`. |
| Momentos / agenda | **no existe** | No hay tabla ni columnas (comprobado en `information_schema`: nada con `moment`, `agenda` o `schedule`). |
| Hora con zona | **no existe** | No hay columnas `time` ni `timestamptz` para el evento; solo texto sin zona. |

Dónde se ve ese texto:

- Portada de invitación (`InviteLandingView`): «Horario: …».
- Cabecera del junte (`JunteWorkspaceView`): `time_hint` o `confirmed_time`.
- Resumen para WhatsApp (`buildFullEventWhatsAppSummary`) y tarjeta PNG: `confirmed_time || time_hint`.
- `.ics` y Google Calendar: **evento de día completo** (`DTSTART;VALUE=DATE`), aunque el texto diga
  «20:00». La hora solo va en la descripción. Es decir: hoy importar el evento **pierde la hora**.
- `ConfirmDateModal`: al confirmar, la hora es un texto libre precargado; no hay fin.

## 2. Decisiones que faltan (y por qué no las puedo inventar)

1. **Alcance temporal.** ¿Inicio/fin se piden al crear (tentativos, como hoy `time_hint`), solo al
   confirmar la fecha, o en los dos momentos? Cambia el formulario y si hay que migrar
   `time_hint`/`confirmed_time` o añadir columnas nuevas.
2. **Tipo de dato y zona horaria.** Guardar texto (como hoy) es barato pero no permite ordenar,
   validar ni exportar horas. Guardar `time`/`timestamptz` obliga a decidir la zona:
   fija del producto (Santa Cruz, UTC−4), la del navegador de quien organiza, o la del lugar del
   junte (exigiría geocodificar, algo que el clima ya hace solo con consentimiento).
   Sin esta decisión no se puede tocar el `.ics` para que deje de ser de día completo.
3. **Fin: obligatorio u opcional, y cruce de medianoche.** ¿Se permite 22:00 → 02:00? ¿Se valida
   fin > inicio? ¿Qué se muestra si solo hay inicio («20:00»), o solo fin?
4. **Contenido de cada momento intermedio.** ¿Solo título + hora? ¿Título + hora + nota? ¿Con rango
   (inicio y fin propios) o un único instante? ¿Cuántos como máximo?
5. **Quién los edita.** ¿Solo el organizador, o también miembros? Si pueden los miembros, hace falta
   RLS/RPC nuevos y un límite de escritura (como el resto).
6. **Dónde se ven.** Detalle del junte, resumen de WhatsApp, tarjeta PNG, `.ics`/Google Calendar,
   portada de invitación. Cada sitio extra es código y pruebas; ninguno es «gratis».
7. **Relación con la votación.** Los momentos **no** son franjas de voto (eso ya lo aclaró Sho).
   Queda confirmar que `time_mode` sigue igual y que los momentos no alteran quórum, votos ni
   «mejores fechas».
8. **Qué pasa con lo ya guardado.** Hay juntes con `time_hint`/`confirmed_time` en texto libre
   («Desde las 20:00», «Salida por la mañana»). ¿Se intenta interpretar, se deja como texto heredado
   y solo los nuevos usan campos estructurados, o se pide al organizador que lo rellene?
9. **Cambios después de confirmar.** Si el organizador mueve el inicio/fin, ¿se avisa en el junte?,
   ¿se conserva el valor anterior en algún sitio? Hoy no hay historial de cambios de hora.
10. **Hora en la interfaz.** ¿Formato 24 h siempre, o respetar 12 h como hace el selector actual?
    ¿Cómo se escribe un rango («20:00 – 23:30»)?

## 2 bis. Decisiones ya confirmadas por Sho (4 dic 2026)

- **Dónde se piden:** horario tentativo (inicio y fin) al crear, y se puede ajustar al confirmar.
- **Zona horaria:** la del **lugar del junte**, con **equivalencia en la hora local de cada
  persona**. Falta decidir *cómo* se obtiene la zona del lugar (ver 2 ter).
- **Fin:** opcional y **puede cruzar medianoche** (22:00 → 02:00).
- **Momentos intermedios:** opcionales, no son franjas de voto; cada uno lleva **título + hora +
  nota opcional**.
- **Quién los edita:** cada miembro agrega los suyos; **el organizador puede editar todos**.
- **Dónde se ven:** detalle del junte, resumen de WhatsApp, exportación a calendario y portada de
  invitación (los cuatro).
- **Confirmación y compartir:** al confirmar el día debe abrirse el flujo de compartir el junte
  completo, con **imagen legible** y **mensaje de texto separado** con enlace y datos útiles.

## 2 ter. La única decisión pendiente: cómo se obtiene la zona del lugar

Opciones reales y su coste:

1. **Ciudad elegida por el organizador + geocodificación** (como ya hace el clima, con aviso): de
   ahí sale la zona IANA del lugar. Coste: otra consulta externa y un dato más que tratar; el
   invitado no necesita hacer nada.
2. **Zona del navegador de quien organiza**, editable en una lista: cero red, pero puede no ser la
   del lugar (alguien organizando desde otro país).
3. **Selector manual de zona (lista IANA)**, por defecto la del navegador: cero red, más fricción.
4. **Solo desfase fijo del lugar** (p. ej. UTC−4): simple, pero se rompe si el evento es en otro
   país o si cambia el horario de verano.

La equivalencia para cada persona no necesita decisión: se calcula con la zona del navegador de
quien mira (`Intl.DateTimeFormat().resolvedOptions().timeZone`), sin guardar nada.

## 3. Lo que NO se ha hecho

- No se añadieron columnas, migraciones ni RPC.
- No se tocó `CreateJunteModal`, `ConfirmDateModal`, `OwnerSettingsPanel`, el workspace, el `.ics`,
  Google Calendar, la tarjeta PNG ni el resumen de WhatsApp.
- No se modificó ningún junte real.

## 4. Orden sugerido una vez decidido

1. Migración aditiva (columnas nuevas nullable, sin tocar las viejas) + validaciones.
2. Formulario de creación y de confirmación; mostrar rango donde ya se muestra el texto.
3. Exportaciones (`.ics`/Google) con hora y zona, y resumen/tarjeta.
4. Momentos: tabla hija, RPC con límite, RLS por organizador/miembros según se decida.
5. Pruebas de interfaz renderizada + unitarias de formato/validación; luego build y deploy.
