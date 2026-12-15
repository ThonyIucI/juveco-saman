# Ingresos y egresos (movimientos de dinero)

Estado: en conversación (2026-12-14). No se codea hasta que Thony apruebe la propuesta. Reemplaza a «pagos a cuenta en las compras».

## Lo que dijo Thony (2026-12-14)

- Hay que registrar el contrato de un show de la chocolatada. Es del proyecto, no del bingo. Ya se pagó un adelanto; el resto se paga después.
- **Registros y movimientos son cosas distintas.** En el bingo todo se registró como pago por cartilla, pero al final se tuvo que manejar por entregas porque no todos ingresaron sus cartillas.
- Una compra es de artículos, es decir, de objetos. Un servicio (un show, un pasaje) no es una compra.
- Así como hay aportes que entran, hay montos que salen y que no son compras:
  - donación de la comisión a terceros;
  - gastos de la comisión, como pasajes;
  - contratos (un show, maquinaria) y mantenimientos.
- Hay egresos que no son de ninguna actividad, ni siquiera de un proyecto, pero tienen que salir en el balance general (maquinaria, mantenimiento).
- Al final de la gestión se deja un solo monto y la lista de materiales recibidos.
- Se debe ver tanto lo pagado como lo que falta pagar.
- No quiere una tabla de gastos solo para proyectos ni agregar `project_id` a `activity_expenses`. Pregunta si conviene una sola tabla de ingresos y egresos, quizá polimórfica, y si eso respeta una estructura sólida. Lo compara con los egresos por centro de costo de iManager.

## Lo que hay hoy

- **Dinero en el bingo:** está repartido en `activity_item_payments` (cobros por cartilla), `activity_incomes` (otros ingresos y entregas del equipo) y `activity_expenses` (gastos). Todo esto es solo de actividades.
- **Aportes:** sus líneas de dinero llevan monto y método (Yape o efectivo). Sus líneas de artículos son la lista de materiales recibidos.
- **Compras:** van al proyecto y, si aplica, a la actividad. Sus líneas llevan artículo, cantidad y precio.
- **Balance:** se arma sumando cada una de esas tablas por separado.

## Propuesta para discutir

1. **Separar los registros de los movimientos.**
   - Registros: las cartillas y quién debe, los aportes con su lista de cosas, las compras con su boleta y los contratos con su total.
   - Movimientos: la plata que de verdad entra o sale de la caja de la comisión.
   - El balance y el «monto final» salen solo de los movimientos.
2. **Una sola tabla de movimientos (libro de caja).** Cada fila lleva:
   - si entra o sale;
   - el monto y la fecha;
   - cómo (Yape o efectivo);
   - un concepto (máx. 160) y una nota (máx. 500);
   - una categoría (venta, aporte, compra, servicio o contrato, gasto de la comisión, donación a terceros…);
   - quién la registró.
3. **Centro de costo en la misma fila, como en iManager:**
   - proyecto opcional y actividad opcional; si hay actividad, el proyecto es el suyo;
   - sin los dos, va al balance general (maquinaria, mantenimiento).
4. **Sin polimorfismo «tipo + id».** Esa forma deja a la base sin poder comprobar que el registro de origen existe y complica las consultas.
   - Un movimiento puede apuntar, de forma opcional, al registro que paga o cobra: una compra, un aporte, un contrato o una entrega. Va en columnas propias con su referencia real, y como mucho una de ellas.
   - Los gastos simples (pasajes, una donación a terceros) son solo el movimiento, sin registro aparte.
5. **Registros con total, pagados por partes:** compra, servicio o contrato, donación a terceros. El registro tiene su total y sus pagos son movimientos que apuntan a él. «Por pagar» = total − pagado. Una compra al contado lleva un solo pago por el total.
6. **Lo que ya existe se pasa con una migración de datos:**
   - los gastos de actividad pasan a movimientos de salida;
   - los otros ingresos y las entregas, a movimientos de entrada;
   - las líneas de dinero de los aportes, a movimientos de entrada.
   - Los cobros por cartilla quedan como registro de quién debe. Hay que decidir cuáles entran a caja: los cobros o las entregas, para no contar dos veces.

## Acordado (Thony, 2026-12-14)

1. **Una sola caja, con Yape y efectivo.** A veces la plata cambia de forma (un Yape se retira en efectivo, o al revés): el total no cambia, solo cuánto hay en cada forma. Hay que soportar los dos métodos y ese cambio.
2. **En el bingo, el movimiento es la entrega a tesorería.** Las cartillas son imprecisas y quedan solo como registro.
3. **Sí interesa saber quién tiene la plata**, porque no siempre se entrega todo.
4. **Cualquier registro con total se puede pagar por partes**, no solo los contratos: una compra, un servicio, una donación a terceros. Por pagar = total − lo pagado, en todos los casos.

## Cómo se pasaría lo que ya existe (explicado a Thony, 2026-12-14)

Nada se escribe encima. En la misma migración se crea la tabla de movimientos y se copian los montos y fechas que ya hay. Las pantallas pasan a leer de ahí. Las tablas viejas se borran después, en un cambio aparte, cuando se compruebe que los totales del balance dan igual antes y después.

- Gastos de actividad: cada uno pasa a un movimiento de salida con esa actividad como centro de costo. La tabla de gastos desaparece.
- Otros ingresos: igual, movimientos de entrada.
- Entregas: la entrega queda como registro (quién, cuántas cartillas) y su plata (Yape y efectivo) pasa a movimientos que apuntan a ella.
- Dinero de aportes: pasa a movimientos de entrada que apuntan al aporte. Las líneas de artículos se quedan: son la lista de materiales.
- Compras: se quedan como registro. Cada una recibe un movimiento de salida por su total, porque hasta hoy se asumía pagada. Desde ahí se pueden pagar por partes.
- Cobros por cartilla: se quedan como registro. En las actividades que no tienen entregas, los cobros son la única plata que se registró: pasan a movimientos, igual que hoy el balance usa los cobros cuando no hay entregas. Así los números no cambian.

El balance mantiene su forma. Lo nuevo: el balance general (lo que no es de ningún proyecto), lo que falta pagar y cuánto hay en Yape, en efectivo y en manos de quién.

## Dudas abiertas

1. Categoría del egreso: ¿solo concepto libre, o además una categoría para agrupar en el balance? Si es categoría, ¿lista fija o editable?
2. Confirmar la forma de llevar quién tiene la plata: cada movimiento dice quién la recibió o la pagó, y un «traspaso» (de un integrante a la tesorera, o de Yape a efectivo) mueve la plata sin cambiar el total.
3. Orden de trabajo: primero los movimientos con centro de costo y los egresos simples (resuelve el show y la maquinaria); después los registros con total y sus pagos por partes; al final, pasar lo existente.

## Siguiente paso

Si Thony aprueba la dirección, escribir la propuesta técnica en `docs/propuestas/ingresos-y-egresos/` (diagrama de tablas, entregables y estimado) antes de codear.
