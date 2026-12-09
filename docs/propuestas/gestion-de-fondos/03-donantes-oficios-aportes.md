[← Volver al índice](README.md)

# Aportes, oficios e insumos

Rehecho el 2026-12-09 con Thony. Todo lo que da la gente va en una sola sección, **Aportes**, y lo que se necesita y se compra va en otra, **Insumos y materiales**. Las dos son del proyecto, separadas de sus actividades.

## Lo que hay

- **Personas:** una sola tabla para todas, con barrio. Los negocios no existen: en el bingo el nombre del negocio se escribió en la nota del premio.
- **Premios donados:** guardan a la persona que donó. Es el único registro de donantes que hay, y es lo único que sale en «Quiénes apoyaron» de la portada.
- **Donaciones en dinero:** se anotaron como «otro ingreso» de una actividad. La portada las suma en «Donaciones y apoyos» porque el concepto dice «donación», «aporte», «apoyo» o «colabora». Se quedan así: las nuevas van como aportes.
- **Gastos:** solo de una actividad, con concepto y monto (arbitraje, impresiones). No hay compras del proyecto ni artículos.
- **Oficios:** no hay nada.

## Lo que falta

- **Negocios e instituciones**, agregados desde la ficha de la persona que los tiene a su cargo, como en el POS se agrega la empresa a un cliente. No hay página nueva en el menú.
- **Oficios:** a quién se entregó, quién le hace seguimiento y en qué estado está: `Por entregar → Entregado → Comprometido → Recibido`, o `No apoyará`.
- **Aportes:** lo que se recibió, con oficio o sin él. Primero va el oficio y después se recepciona el aporte. Quien apoya de palabra o por su cuenta se anota directo cuando llega.
- **Una sola lista de aportantes por proyecto**, agrupada por quien dio: «Bodega Rosita de Rosa Pérez» con todo lo que dio sumado (S/ 50, 3 kg de azúcar, 2 latas de leche), aunque haya llegado en días distintos o por varios oficios. Al desplegarla se ven los aportes uno por uno.
- **Catálogo de artículos** con categoría y unidad, compartido por aportes y compras.
- **Insumos y materiales:** lo que se necesita, lo que sobró de la gestión pasada, lo donado, lo comprado y lo que falta, por artículo.
- **Compras como boleta:** fecha, quién compró y líneas con artículo, cantidad y precio unitario.

## Lo que conlleva

### Entregable 1: negocios, oficios y aportes

Al subirlo, la ficha de una persona tiene sus negocios, y cada proyecto tiene la sección Aportes: oficios con su estado y aportes recibidos, en una sola lista por aportante.

```mermaid
erDiagram
    users ||--o{ organizations : "encargada"
    projects ||--o{ contributions : "recibe"
    activities |o--o{ contributions : "opcional"
    users ||--o{ contributions : "apoya"
    organizations |o--o{ contributions : "a nombre de"
    contributions ||--o{ contribution_lines : "lo que llegó"
    articles |o--o{ contribution_lines : "vacío = dinero"
    organizations {
        text id PK
        text owner_user_id FK "encargada, obligatorio"
        text type "BUSINESS | INSTITUTION"
        text name "máx. 120"
        text note "opcional, máx. 500"
    }
    contributions {
        text id PK
        text project_id FK
        text activity_id FK "opcional"
        text user_id FK "quién apoya, obligatorio"
        text organization_id FK "opcional"
        integer has_letter "con oficio"
        text status "TO_DELIVER | DELIVERED | COMMITTED | RECEIVED | DECLINED"
        text follower_id FK "opcional, seguimiento del oficio"
        text note "opcional, máx. 500"
    }
    contribution_lines {
        text id PK
        text contribution_id FK
        text article_id FK "vacío si es dinero"
        real quantity "soles si es dinero"
        text method "solo dinero: YAPE | CASH"
        text received_on "fecha"
        text received_by_id FK "integrante que recibió"
    }
    articles {
        text id PK
        text name "máx. 120, único"
        text category "FOOD | DISPOSABLES | TOYS | MATERIALS | SERVICES | OTHER"
        text unit "UNIT | DOZEN | KG | LITER | CAN | BOX | PACK | SERVICE"
    }
```

- `organizations.owner_user_id`: la persona encargada (un usuario). En el aporte se elige a una persona **o** a un negocio, en un solo buscador; el negocio ya trae a su encargada (Thony, 2026-12-09). El aporte guarda igual a la persona, para agrupar y para el «Sr.»/«Sra.» de la lista pública.
- `contributions` (aporte, con o sin oficio, en una sola tabla): con oficio, el estado avanza Por entregar → Entregado → Comprometido → Recibido, o No apoyará. Sin oficio nace como Recibido. `activity_id` va si el aporte es de una actividad, como los trofeos y balones del campeonato.
- `contribution_lines`: lo que llegó, cada cosa con su fecha y quién la recibió. Si Rosita dio azúcar un día y leche otro, son dos líneas del mismo aporte. Sin artículo es dinero: `quantity` son soles y `method` dice Yape o efectivo. Con artículo, `quantity` va en su unidad y `method` queda vacío. Cada fila deja una sola celda vacía.
- `articles`: se crean al escribirlos en una línea, sin página aparte. La unidad se puede corregir; si ya tiene registros, se avisa que se leerán en la nueva unidad.
- **Apoyos de trabajo o inmateriales** («Mano de obra», «Préstamo de ollas») son artículos de la categoría Servicios. Cuentan en la lista de aportantes, pero no en el balance ni en Insumos y materiales.
- **Balance:** el dinero recibido suma al proyecto o, si tiene actividad, a esa actividad. No se cuenta dos veces.

<details>
<summary>Detalle técnico: por qué una sola tabla para oficio y aporte</summary>

Primero va el oficio y, cuando llega el apoyo, se le agregan líneas. Con oficio y aporte en tablas separadas, la lista por aportante tendría que juntar dos registros de la misma persona. En una sola tabla, el aporte es la relación con esa persona en el proyecto: su oficio, si tiene, y todo lo que llegó.

Para las líneas se comparó una tabla para dinero y otra para artículos (cero celdas vacías) con una sola tabla y una celda vacía por fila. Se eligió la segunda: una tabla menos y la lista se lee en una sola consulta.

</details>

### Entregable 2: insumos y materiales

Al subirlo, cada proyecto tiene la sección Insumos y materiales: lo que se necesita por artículo y las compras.

```mermaid
erDiagram
    projects ||--o{ project_supplies : "necesita"
    articles ||--o{ project_supplies : ""
    projects ||--o{ purchases : "compra"
    activities |o--o{ purchases : "opcional"
    purchases ||--|{ purchase_lines : "boleta"
    articles ||--o{ purchase_lines : ""
    project_supplies {
        text id PK
        text project_id FK
        text article_id FK
        real needed_quantity "cuánto se necesita"
        real initial_quantity "sobrante de la gestión pasada"
    }
    purchases {
        text id PK
        text project_id FK
        text activity_id FK "opcional"
        text purchased_on "fecha"
        text purchased_by_id FK "quién compró"
        text note "opcional, máx. 500"
    }
    purchase_lines {
        text id PK
        text purchase_id FK
        text article_id FK
        real quantity
        real unit_price "soles"
    }
```

- Por artículo se ve: necesitamos, había (sobrante), donado, comprado y falta.
- Un artículo comprado o donado que no estaba en la lista igual aparece, con «necesitamos» vacío.
- El total de las compras se resta del balance del proyecto o, si la compra es de una actividad, de esa actividad.
- Los gastos de hoy (arbitraje, impresiones) siguen en su actividad, sin cambios.

### Entregable 3: premios donados y lista pública de aportantes

- Cada premio donado del bingo pasa a ser un aporte de ese bingo, con su donante. El negocio que está en la nota se asigna a mano.
- La portada y el PDF del balance muestran la lista de aportantes solo con nombres: «Bodega Rosita de la Sra. Rosa Pérez».

### Pruebas

<details>
<summary>Qué se prueba</summary>

- Agregar un negocio desde la ficha de una persona y elegirlo en un oficio.
- Crear un oficio, avanzar su estado y recepcionar un aporte desde él: el oficio pasa a «Recibido».
- Anotar un aporte sin oficio, con dinero y un artículo nuevo.
- Dos aportes de la misma persona en días distintos salen juntos en la lista, con lo dado sumado.
- El dinero de un aporte suma al balance del proyecto; el de un aporte del campeonato, al del campeonato.
- Lo que necesitamos suma sobrante, donado y comprado, y muestra lo que falta.
- No se puede eliminar a una persona con negocios, oficios o aportes. Sale el aviso en español.

</details>

## Riesgos

- **Artículos casi repetidos.** «Azúcar» y «Azucar» parten la suma en dos. El buscador tiene que mostrar los parecidos antes de crear uno nuevo.
- **Unidad equivocada.** Anotar «1» en un artículo en kg pensando en una bolsa de 5 kg deja la cantidad mal. La pantalla muestra la unidad junto a la cantidad.
- **Eliminar personas.** Cada tabla nueva que apunta a una persona (negocio, oficio, aporte, quién recibió, quién compró) se suma a la protección de eliminar. Si falta una, sale un error de la base en vez del aviso.
- **«Sr.» o «Sra.» en la lista pública.** Sale del género de la ficha de la persona encargada, que es opcional. Si falta, va solo el nombre: «Bodega Rosita de Rosa Pérez».
