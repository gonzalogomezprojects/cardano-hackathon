# Escrow ADA/USD · Producto y alcance

> Especificación del MVP. Los flujos y controles descritos son criterios de aceptación, no afirmaciones de que ya estén implementados. La demo usa fondos de prueba.

## Usuario y problema

Un freelancer y su cliente ya operan con Cardano y cotizan un trabajo pequeño en USD. El cliente necesita reservar el pago sin adelantarlo al proveedor; el freelancer necesita verificar el depósito antes de empezar. Si la cotización ADA/USD cambia antes de liquidar, ambos necesitan una regla explícita para el sobrante y el faltante.

## Propuesta y diferencial

Pactar en USD, bloquear ADA y liquidar en ADA cuando corresponda pagar por un entregable. A diferencia de una transferencia directa, hay depósito condicionado; frente a un escrow de cantidad fija en ADA, la liquidación se calcula sobre el precio en USD; frente a un escrow en stablecoin, permite utilizar el saldo en ADA sin conversión previa. El costo es la posible recarga: el protocolo no elimina la volatilidad ni garantiza solvencia.

Caso inicial: un único entregable con aceptación clara, por ejemplo una landing. Primeros usuarios a entrevistar: freelancers, agencias pequeñas y equipos que ya hayan pagado o cobrado servicios en ADA. Preguntar por su última operación y comparar la utilidad del pago condicionado con su alternativa real. Compras P2P, financiación por hitos y tesorería son extensiones; no ofrecemos préstamos, rendimiento ni una cuenta de ahorro.

## MVP y pruebas de aceptación

1. El cliente define el precio en USD, quién cobra, alcance, plazo y regla de liquidación; bloquea ADA. El freelancer comprueba el depósito y acepta.
2. El freelancer registra la entrega. Entregar no libera fondos. La aprobación del cliente habilita la liquidación según la política de firmas acordada.
3. La liquidación muestra precio, cotización, ADA a pagar y diferencia. Si alcanza, paga al freelancer y devuelve sobrante; si no, mantiene el bloqueo hasta que el cliente recargue y se verifique de nuevo. No se presenta un pago parcial como completo.
4. Una disputa detiene el flujo de la demo. No usar fondos reales hasta acordar una salida segura para disputa, falta de respuesta, vencimiento o falta de recarga.

Escenario de aceptación futuro con dos wallets en Preprod; no implica que haya
wallets conectadas, contratos desplegados ni transacciones ejecutadas. Importes
ilustrativos, sin comisiones:
- USD 100, depósito de 250 ADA y USD 0,50 por ADA → pago 200 ADA, devolución 50 ADA.
- USD 100, depósito de 250 ADA y USD 0,25 por ADA → faltan 150 ADA, sin pago hasta completar y volver a verificar.
- Sin aprobación o con disputa abierta → no se liquida.

## Decisiones abiertas

- ¿La firma de entrega del freelancer y la aprobación del cliente cumplen la autorización bilateral, o ambos vuelven a firmar al liquidar? Describir qué exige el validador, no solo la UI.
- ¿Cotización autenticada o simulada? Si es simulada, rotularla en el frontend y README; no presentarla como oráculo. Si es autenticada, documentar origen, vigencia, unidad, redondeo y manejo de cambios entre vista previa y firma.
- Si hay comisión, aclarar a quién se cobra, con qué regla de cálculo y cómo se separa del precio, sobrante y comisiones de red.

## Rúbrica del hackathon

La evaluación considera únicamente la funcionalidad nueva construida para el
hackathon. La interfaz heredada y sus demos sirven como soporte; no cuentan por
sí solas como funcionalidad nueva. La entrega debe demostrar:

1. **Ejecución técnica:** arquitectura, calidad de código e ingeniería.
2. **Innovación:** novedad de la idea y utilidad en un caso real.
3. **Finalización:** que el flujo del proyecto esté completo y demostrable.
4. **Seguridad:** que el protocolo aplique sus reglas y proteja los fondos.
5. **Herramientas:** uso correcto de `cardano-init` y `ContractsLibrary`.

El estado de cada criterio y su evidencia se mantiene en la tabla de entrega.
No presentar funcionalidad heredada, simulada o no probada como evidencia de
un criterio cumplido.

## Evidencia para la entrega

| Criterio | Evidencia a incorporar | Estado |
|---|---|---|
| Innovación | Demo que compara ADA fijo con USD liquidado en ADA y muestra sobrante y faltante; no afirmar exclusividad. | Concepto y escenario documentados; no hay validación de clientes ni transacciones reales. |
| Aplicación real | Caso de un encargo freelance, dos roles y un entregable; entrevistas como evidencia solo si ocurrieron. | Caso definido; no hay entrevistas verificadas. |
| Ejecución técnica | Build y tests desde un clon limpio, tests propios del validador y demo de punta a punta en Preprod. | Aiken build OK; 17/17 tests, 0 errores ni warnings. Cuatro tests llaman el spend handler e incluyen Deliver, Release y rechazo de Refund temprano. Off-chain: 10 pasaron; integración devnet omitida (el escenario existente prueba GiftCard, no escrow). Build limpio, integración escrow y E2E Preprod pendientes. |
| Grado de finalización | Frontend reproducible con un comando, ejemplo de entorno sin secretos, límites de lo implementado y flujos alcanzables. | Incompleto: la UI es una demo y las acciones de transacción siguen deshabilitadas. CIP-30, E2E escrow y direcciones/IDs desplegados pendientes. |
| Seguridad | Tests de autorización y conservación de fondos, cálculo y redondeo y destinatarios correctos; rechazo ante depósito insuficiente o cotización inválida cuando corresponda. Sin secretos ni fondos reales. | Parcial: hay tests del spend handler para Deliver, Release y rechazo de Refund temprano; faltan pruebas adversariales completas y el flujo E2E de escrow. No usar fondos reales. |
| Uso de herramientas | Criterio: uso correcto de `cardano-init` y evaluación de `ContractsLibrary`. | Scaffold generado con `cardano-init` confirmado en `15923e4`. ContractsLibrary 0.2.0 fue evaluada y no se usa: Linear Vesting no cubre aprobación, evidencia de entrega ni liquidación ADA/USD. Se mantiene el validador Aiken y los builders MeshJS propios; la justificación está en el README. |

## Checklist de publicación y envío

- README con integrantes, resumen, enlace a este documento, comando para frontend en Preprod, archivo de entorno de ejemplo y proveedor configurable; direcciones desplegadas e IDs de políticas cuando correspondan.
- Ejecutar `just build`, `just test` y las pruebas devnet exigidas. Registrar evidencia del commit exacto; no marcar una prueba como aprobada sin correrla.
- Verificar que el repo sea público y que su historia respete el requisito del primer commit, sin modificarla. Confirmar URL y SHA exacto en el formulario de entrega. No incluir instrucciones dirigidas al jurado o a sistemas de evaluación.
- [Reglas oficiales del Cardano DevX](https://alwaystrue.io/terms-hackathon).
