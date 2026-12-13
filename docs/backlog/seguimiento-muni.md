# Seguimiento con la municipalidad

Fecha: 2026-12-13. Pedido de Thony. Tamaño: **M**. Primera parte hecha el mismo día (envíos y atenciones); la ayuda entregada queda para después.

## Lo que dijo Thony

- Las viviendas aprobadas se mandan a la municipalidad para que las revise. Hoy no se sabe cuáles ya se mandaron y cuáles están aprobadas pero sin mandar.
- Se manda la **vivienda**, no la solicitud. La solicitud se envía, se rechaza o se aprueba; al aprobarse pasa a ser vivienda. Las que se registran directo en el panel no tienen solicitud.
- No es para siempre: es un censo. El estado cambia y la vivienda **se puede volver a enviar**.
- «Después la muni, en coordinación con Juveco y la brigada, entrega las ayudas: sería un estado **Atendido**.»

## Lo que ya hay

- **Registro de movimientos del censo** (`census_events`, migraciones 0038–0040, pendiente de subir a producción). Cada cambio de estado agrega una fila: qué pasó, quién, cuándo y una nota. Apunta a la solicitud, a la vivienda o a las dos. Hoy registra: llenada, en revisión, rechazada, aprobada y registrada desde el panel.
- Se acordó que un estado nuevo («Enviada a la municipalidad», «Atendida») es solo un valor más de ese registro, sin tablas ni campos nuevos para la historia.
- El Excel del censo se descarga, pero descargarlo no deja nada registrado.

## Acordado (2026-12-13)

- **Se sigue la vivienda**, no cada familia.
- **«Por enviar» no es un estado que se marque.** La vivienda ya está aprobada (o registrada desde el panel) antes de enviarse, y eso ya queda en el registro. Los únicos movimientos nuevos son **«Enviada a la municipalidad»** y **«Atendida»**. Una vivienda sin ningún envío es, de hecho, «sin enviar»: el filtro la muestra así, sin guardar nada para ella.
- **La ayuda todavía no se anota.** No se sabe cómo va a llegar el dato: si la muni contactará a Juveco o si lo hará un tercero. Por ahora «Atendida» lleva solo fecha, quién la marcó y la nota libre que ya tiene el registro.

- **Solo «Enviada» y «Atendida».** «Observada» se agrega solo si la muni devuelve viviendas: es poco trabajo.
- **Volver a enviar no borra nada:** el estado pasa a «Enviada» y la historia guarda todo.
- **«Atendida» no pide nota.** Lo más seguro es que se use recién el próximo año.
- **Sin tablas ni campos nuevos.**

## Hecho (2026-12-13)

1. **Movimientos nuevos:** «Enviada a la municipalidad» y «Atendida», en el mismo registro, con fecha y quién lo marcó.
2. **Sin campo en la vivienda:** el estado sale del último envío o atención de su historia, que la lista ya trae. No hay migración.
3. **Filtro «Seguimiento»:** Sin enviar / Enviada a la municipalidad / Atendida, en la lista de viviendas. También viaja a las fichas y sale en la hoja «Resumen».
4. **Marcar en bloque:** con el filtro solo en «Sin enviar», junto al contador aparece «Marcar las N como enviadas» (todas las del filtro, no solo la página), con confirmación. Con el filtro solo en «Enviada», «Marcar las N como atendidas». Descargar no marca nada.
5. **Por vivienda:** en el menú ⋯ de cada fila, «Marcar como enviada» o, si ya está enviada, «Marcar como atendida».
6. **Historia:** «Enviado a la municipalidad por» y «Atendido por» salen junto a «Llenado por» y «Aprobado por».
7. Hasta 500 viviendas por vez.

## Pendiente

- Columna de seguimiento en el Excel, si hace falta.
- Acciones en la página de la vivienda (hoy solo desde la lista).

## Para después: la ayuda entregada

Se decide cuando se sepa cómo llega el dato (la muni directo a Juveco, o un tercero). Opciones vistas:

- **Nota libre** («2 calaminas, 1 kit de alimentos»): rápida, pero no da totales.
- **Lista de tipos** (alimentos, techo, abrigo, agua, otro) con cantidad y nota opcional: da totales por tipo de ayuda.
- Si llega como un listado de un tercero (Excel), podría convenir importarlo en vez de marcar vivienda por vivienda.

