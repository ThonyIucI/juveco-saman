# Apellidos uniformes y árbol genealógico de Samán

Fecha: 2026-11-29. Pedido de Thony. Tamaño: por estimar (la parte de apellidos parece **S**; el árbol, **M** o más).

## Para qué sirve

Thony quiere sacar más adelante un **árbol genealógico de Samán**. Para relacionar a las personas, el apellido tiene que estar escrito **siempre igual**.

Hoy cada quien lo escribe a mano. Por ejemplo, en Samán hay familias **Urbina** y otras **Urvina**: suenan igual pero **no son la misma familia**. Si alguien escribe «Urvina» por error para un Urbina, el árbol los separa. Si se unen solos por sonar parecido, el árbol los mezcla.

El DNI resuelve quién es cada persona, pero no cómo se escribe su apellido cuando se carga a mano o llega del formulario público.

## Qué se quiere

1. **Un buscador en los campos de apellido** (paterno y materno), en Usuarios, en los integrantes de una vivienda y en el formulario público del censo:
   - Al escribir, sugiere los apellidos que **ya existen**.
   - Si se elige uno, queda escrito **exactamente** como ya está.
   - Si no existe, se crea con lo escrito.
2. **Sugerir mientras se escribe, nunca corregir solo** (Thony, 2026-11-29). «Parecido» es por cómo se va escribiendo: al teclear «Per» aparecen Pérez, Pereira, Perroni… Se elige uno o se sigue escribiendo uno nuevo. «Urbina» y «Urvina» son familias distintas: no se unen por sonar igual.
3. Cuando llega el DNI (RENIEC), los apellidos oficiales **mandan** sobre lo escrito a mano.

## Para qué se quiere usar después (Thony, 2026-11-29)

Define cómo guardar los apellidos. Lo que se quiere sacar:

- **Mapa de calor** de la distribución de cada apellido en Samán (las viviendas ya tienen coordenadas).
- **Árbol genealógico**: cómo se relacionan las personas.
- **Crecimiento poblacional** (sale de las fechas de nacimiento).
- **Influencia extranjera, procedencia y migraciones.**

## Hecho (2026-12-12): sugerencias sobre el texto, sin catálogo todavía

Thony eligió no crear la tabla de apellidos por ahora. Los apellidos siguen guardados como texto en cada persona, y los campos de apellido (Usuarios, integrantes y formulario público) sugieren los que ya existen por cómo empiezan, sin tildes ni mayúsculas. Al elegir uno queda escrito igual; si no está, se escribe el nuevo. La lista sale de una ruta pública que devuelve solo apellidos sueltos.

Cuando se diseñe el árbol, el catálogo se arma de una vez con estos apellidos, que para entonces ya estarán escritos de forma uniforme.

## Recomendación original (antes de la decisión de arriba)

- **Una tabla propia de apellidos** (catálogo) y, en cada persona, el id de su apellido paterno y el del materno. Con texto suelto, cada análisis tendría que limpiar variantes. Con catálogo, el apellido es uno solo y se le puede colgar información después: origen («español», «italiano», «quechua»…), notas. Eso es lo que permite ver influencia extranjera y procedencia.
- **El buscador del formulario público sí puede sugerir apellidos.** Muestra solo apellidos sueltos, no quién los lleva: no expone a nadie.
- **Lo que el catálogo no resuelve**, y va en ítems aparte:
  - El **árbol** necesita guardar quién es padre o madre de quién. Hoy solo se sabe el parentesco con el jefe de hogar, y eso no alcanza para un árbol de varias generaciones.
  - **Procedencia y migraciones** necesitan preguntas nuevas en el censo: lugar de nacimiento y desde qué año vive en Samán.

## Qué no se hace ahora

- El árbol, el mapa y los análisis: se diseñan después. Este ítem solo deja los apellidos listos para relacionar.
- Unir de golpe los apellidos que ya se escribieron distinto. Si hace falta, se revisa caso por caso.

## Relacionado

- Al aprobar una solicitud del censo ya se buscan personas parecidas sin DNI, comparando sin tildes ni mayúsculas (`apps/server/src/lib/census-candidates.ts`). Es la misma idea, pero para personas, no para apellidos.
