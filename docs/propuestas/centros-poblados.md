# Centros poblados en el empadronamiento (propuesta, 2026-11-30)

La encuesta pasa a preguntar primero el centro poblado. Si es Samán, pide el barrio como hoy; si es otro, basta con el centro poblado. El panel los distingue en filtros, padrón y Excel, y se puede trabajar parado en un solo centro poblado, como las tiendas de id-pos. Son unas **13 horas** en tres entregas; la primera, la que recibe información de los otros pueblos, son **4 horas**.

## Acordado

- Centros poblados de momento: Samán, Samán Chico (SCH), La Noria (LN), Monterón (MO), Golondrinas (GO) y Mallares (MLL).
- El código de una vivienda fuera de Samán sale de las iniciales de su centro poblado: «LN-0001».
- Cuando se conozcan los barrios de otro centro poblado, se agregan y se asignan a sus viviendas sin cambiarles el código.
- En Usuarios se muestra el barrio de la persona si lo tiene y, si no, su centro poblado.
- Por ahora brigadistas y administradores ven todos los centros poblados.
- El Excel se descarga por centro poblado. Solo el que tiene barrios se separa por barrio.

## Lo que hay

- **Cinco barrios fijos**, todos de Samán. Cada uno tiene su color y sus iniciales, que dan el código de la vivienda («SR-0001»). El correlativo va por barrio.
- **Toda vivienda tiene barrio, obligatorio**, y no se cambia después de creada, porque el código lleva sus iniciales.
- **La encuesta pública** arranca con una sola pregunta: «¿En qué barrio está la casa?». Tocar un barrio ya avanza al siguiente paso. Las personas registradas toman el barrio de la vivienda.
- **Las personas** tienen un barrio opcional. Se usa en Usuarios, en los equipos y en las ventas de cartillas, para mostrarlo y filtrar.
- **El panel** filtra el padrón por barrio, y el Excel trae una hoja de resumen y una hoja por barrio.
- **Los datos del padrón ya llegan completos al navegador** y se filtran ahí. Por eso, limitar la vista a un centro poblado no necesita consultas nuevas.

## Lo que falta

- Nada en el sistema sabe qué es un centro poblado: los barrios no dicen a qué pueblo pertenecen.
- Una casa de La Noria no tiene dónde quedar: no hay barrio que elegir y la vivienda lo exige.
- La encuesta no puede preguntar el pueblo antes del barrio.
- El panel no filtra ni descarga por centro poblado.
- No hay forma de «pararse» en un centro poblado para ver solo lo suyo.

## Decisión de modelo de datos

<details>
<summary>Detalle técnico — qué se comparó y por qué se eligió</summary>

Se compararon dos caminos.

**A. Centro poblado como dato nuevo en la vivienda.** La vivienda guarda su centro poblado y el barrio pasa a ser opcional. Es lo más «limpio» en el papel, pero cuesta caro aquí:

- La base es SQLite (D1). Volver opcional un campo obligatorio obliga a rehacer la tabla de viviendas entera.
- Esa tabla tiene a las familias y a las solicitudes aprobadas apuntándole. En D1 las llaves foráneas no se pueden apagar, así que rehacerla arriesga borrar el vínculo de cada solicitud aprobada con su vivienda.
- Además cambia la regla del código (hoy sale del barrio) y la forma de impedir códigos repetidos.
- Lo mismo pasa con las solicitudes, que también exigen barrio.

**B. Cada centro poblado sin barrios entra como una «zona» más de la lista de barrios (recomendado).** La lista de barrios crece de cinco a diez:

- los cinco de Samán;
- Samán Chico, La Noria, Monterón, Golondrinas y Mallares, cada uno como zona única con sus iniciales.

En el código, cada zona dice a qué centro poblado pertenece. Las ventajas:

- **No cambia ninguna tabla:** basta con agregar cinco filas a la lista de barrios.
- **No cambian las viviendas, las solicitudes ni las personas.** El código sale solo («LN-0001»), con su correlativo propio.
- **Usuarios muestra «La Noria»** para quien no tiene barrio, sin regla especial, porque esa zona se llama como su pueblo.
- **No se rompe nada en el celular de nadie:** los borradores de la encuesta que ya están a medio llenar siguen siendo válidos.

Su costo aparece recién cuando se conozcan los barrios de otro pueblo. Asignarle un barrio a una vivienda de La Noria sin cambiar su código obliga a que la vivienda guarde aparte su barrio fino. Ese día se agrega ese campo nuevo, que es opcional y no exige rehacer la tabla, y se mantiene lo acordado. Hacerlo hoy sería pagar por un caso que todavía no existe.

**Impacto en consultas:** ninguno. El padrón, el mapa y el Excel ya leen todo y filtran en el navegador; distinguir el pueblo es mirar a qué centro poblado pertenece la zona, sin consultar nada más.

</details>

```mermaid
erDiagram
  neighborhoods {
    text id PK
    text name "Santa Rosa… o La Noria (zona única); máx. 120"
  }
  dwellings {
    text id PK
    text neighborhood_id FK "sin cambios: barrio o zona del pueblo"
    integer local_sequence "sin cambios: correlativo por zona"
  }
  users {
    text id PK
    text neighborhood_id FK "sin cambios; opcional"
  }
  census_submissions {
    text id PK
    text neighborhood_id FK "sin cambios"
  }
  neighborhoods ||--o{ dwellings : "zona"
  neighborhoods ||--o{ users : "barrio"
  neighborhoods ||--o{ census_submissions : "zona"
```

- **neighborhoods:** sin columnas nuevas. Se insertan cinco filas, una por pueblo, con el nombre del pueblo. El centro poblado de cada zona, sus iniciales y su color viven en las constantes del código, igual que hoy viven las iniciales de los barrios.

## Lo que conlleva

### Entregable 1: la encuesta y el panel reciben casas de cualquier centro poblado — 4 h

Al subirlo, cualquiera de los seis pueblos puede llenar la encuesta. El panel registra viviendas y personas de esos pueblos, con su código propio. Todavía no se filtra ni se descarga por pueblo: eso va en el entregable 2.

<details>
<summary>Tareas</summary>

| Tarea | Estimado |
| --- | --- |
| Centros poblados y sus zonas en las constantes, con iniciales; migración de datos con las cinco zonas nuevas | 20 min |
| Color del badge para las cinco zonas nuevas | 15 min |
| Encuesta pública: primero el centro poblado. Samán muestra sus barrios; otro pueblo avanza directo. El resumen y el paso de vivienda dicen «Centro poblado» y, si aplica, «Barrio» | 1 h 30 min |
| Alta de vivienda en el panel: centro poblado y, si es Samán, barrio. El código propuesto sale igual que hoy | 1 h |
| Formulario de persona en Usuarios: el mismo par centro poblado → barrio | 45 min |
| Revisar que el servidor acepte las zonas nuevas en vivienda, solicitud y persona (ya valida contra la lista) | 10 min |

</details>

### Entregable 2: el panel distingue y descarga por centro poblado — 3 h 30 min

Al subirlo, el padrón, Usuarios y las ventas filtran por centro poblado. El Excel se descarga de un pueblo: Samán, con su hoja por barrio; los demás, en una sola hoja.

<details>
<summary>Tareas</summary>

| Tarea | Estimado |
| --- | --- |
| Filtros del padrón: «Centro poblado» y, debajo, «Barrio» solo si es Samán | 1 h |
| Excel: elegir el centro poblado al descargar. Resumen y una hoja por barrio en Samán; resumen y una hoja en los demás | 1 h 30 min |
| Filtros de Usuarios y de ventas de cartillas con centro poblado | 45 min |
| Lista y detalle de solicitudes, detalle de vivienda y resumen del mapa: mostrar el pueblo donde hoy dice barrio | 15 min |

</details>

### Entregable 3: trabajar parado en un centro poblado, como las tiendas de id-pos — 4 h 30 min

Al subirlo, el menú lateral tiene un selector de centro poblado, en el mismo lugar que el de tiendas en id-pos. Elegido un pueblo, el padrón, el mapa, las solicitudes, Usuarios y el Excel muestran solo lo suyo, y al crear una vivienda o una persona el pueblo viene ya puesto.

Se comporta como en id-pos:

- La elección se recuerda en ese navegador y sobrevive a recargar la página.
- Cambiar de pueblo te lleva al padrón con sus datos.
- Elegir el mismo pueblo en el que ya estás no hace nada.

Hay dos diferencias, por lo acordado:

- **Opción «Todos».** id-pos no la tiene, porque cada persona solo ve sus tiendas. Aquí todos ven todos los pueblos.
- **No hace falta pedir datos nuevos al servidor al cambiar.** El padrón ya llega completo y se limita en el navegador. id-pos, en cambio, recarga todo lo de la tienda.

<details>
<summary>Detalle técnico — qué se tomó de id-pos y qué no</summary>

En id-pos, la tienda elegida viaja en cada pedido al servidor para que este devuelva solo lo de esa tienda. Aquí todavía no hace falta: el volumen del padrón es chico y el navegador ya lo filtra.

Si más adelante cada brigada debe ver solo su pueblo, el mismo selector pasa a mandarse al servidor y este pasa a hacer valer el límite. Hoy, filtrar solo en la pantalla no protege nada; da lo mismo, porque todos ven todo.

</details>

<details>
<summary>Tareas</summary>

| Tarea | Estimado |
| --- | --- |
| Selector de centro poblado en el menú lateral, con «Todos», recordado en el navegador; al cambiar lleva al padrón | 1 h 30 min |
| Padrón, mapa y solicitudes limitados al pueblo elegido (se suma a los filtros, no los reemplaza) | 1 h 30 min |
| Usuarios limitado al pueblo elegido; las personas sin barrio quedan en «Todos» | 45 min |
| Excel y altas toman el pueblo elegido por defecto | 45 min |

</details>

### Pruebas — 1 h

<details>
<summary>Qué se prueba</summary>

- Encuesta desde el celular:
  - una casa de Samán (elige barrio) y una de La Noria (no pide barrio);
  - aprobarlas y ver los códigos «SR-…» y «LN-0001».
- Un borrador de encuesta de antes del cambio sigue abriendo y se puede enviar.
- Alta de vivienda y de persona en el panel con un pueblo sin barrios.
- Filtros del padrón y de Usuarios por pueblo; una persona sin barrio de Mallares se ve como «Mallares».
- Excel de Samán (hojas por barrio) y de Golondrinas (una hoja). Los totales del resumen cuadran con el padrón filtrado.
- Selector: cambiar de pueblo, recargar la página y ver que se mantiene; con «Todos» se ve todo.
- Brigadista: hace lo mismo que el administrador en todos los pueblos.

</details>

## Estimado

| Entregable | Horas |
| --- | --- |
| 1. La encuesta y el panel reciben casas de cualquier centro poblado | 4 h |
| 2. El panel distingue y descarga por centro poblado | 3 h 30 min |
| 3. Trabajar parado en un centro poblado | 4 h 30 min |
| Pruebas | 1 h |
| **Total** | **13 h** |

Es trabajo efectivo de desarrollo; no incluye definiciones ni despliegue. El entregable 1 se puede subir solo y ya permite que los otros pueblos se registren. Entre el 1 y el 2, sus viviendas se mezclan con las de Samán en el padrón y el Excel. Se distinguen por el color y el código, pero no se pueden separar.

## Decisiones pendientes

- **Dónde arranca el mapa para marcar la casa a mano.** Hoy arranca en un punto fijo de Samán. Para alguien de Mallares, que no use «Ubicarme», el mapa abre lejos de su casa. Recomendación: guardar un punto de inicio por pueblo, que se marca una sola vez en el mapa. Son 30 minutos más en el entregable 1.
- **Colores de las cinco zonas nuevas.** Recomendación: tonos de la misma paleta de segmentos de id-pos, distintos de los cinco de Samán.

## Riesgos

- **Excel entre los entregables 1 y 2.** Si solo se sube el 1, el Excel actual reparte por los cinco barrios de Samán y las casas de los otros pueblos no salen en ninguna hoja. Recomendación: subir el 1 y el 2 juntos, o agregar en el 1 una hoja «Otros centros poblados» (15 min).
- **Barrios de otros pueblos más adelante.** Cumplir lo acordado (asignarlos sin cambiar el código) exige ese día un campo aparte en la vivienda. Es un cambio chico, pero no es gratis.
- **Iniciales que se parezcan.** MA (María Auxiliadora) y MO (Monterón) se distinguen por una letra. Están bien, pero conviene que el selector muestre el nombre completo y no solo las iniciales.
