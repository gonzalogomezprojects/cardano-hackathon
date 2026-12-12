# To-do del equipo por features

Basado en el [Product](../product/PRODUCT.md), el [protocolo](../protocol/ada-usd-escrow.md) y el estado actual del repositorio. Cada fila es asignable: completen **Responsable**, actualicen **Estado** y adjunten evidencia antes de marcarla terminada.

## Alcance

Escrow en ADA para **un servicio freelance y un entregable**, cotizado en USD. El cliente deposita y puede recargar si falta ADA; el trabajador registra la entrega; el cliente libera el pago o recupera los fondos después del plazo. Comisión cero. Marketplace, productos tangibles, stablecoins, hitos, préstamos y rendimiento quedan fuera del MVP. No usar fondos reales.

## Estado actual

- `just build` pasa; Aiken 1.1.24 reporta 17/17 pruebas aprobadas.
- Off-chain: 10 pruebas pasan; la integración devnet de GiftCard se omite si no hay devnet.
- Hay builders de escrow y pruebas con transacciones simuladas, pero no están conectados al flujo de wallet de la app.
- El frontend es una demo; las acciones CIP-30 de escrow están deshabilitadas.
- El validador implementa `Deliver`, `Release`, `Refund` y `TopUp`; falta cobertura adversarial directa del handler.
- Hay código de lectura/publicación del oráculo y un workflow manual, sin programación automática. No hay UTxO de oráculo ni direcciones/IDs Preprod verificados.
- La integración devnet cubre GiftCard, no escrow. `just test` no completó la fase devnet en Windows: Yaci no admite allí la instalación npm y Docker no pudo enlazar el puerto 3001.
- `ContractsLibrary` fue evaluada, pero no integrada; hay que resolverlo frente al requisito del hackathon antes de declarar lista la entrega.

## Tablero

| ID | Feature | Responsable | Estado | Qué hay que hacer | Criterio de aceptación | Dependencias |
|---|---|---|---|---|---|---|
| DEC-01 | Decisiones de producto | Por asignar | Bloqueante | Definir si la aceptación del depósito por el trabajador es una confirmación en la app o una transición on-chain. El Product la menciona; el protocolo solo tiene `Locked` y `Delivered`, sin acción `Accept`. Actualizar ambos documentos. | Product, protocolo y textos de la app describen el mismo flujo; no hay reglas implícitas. | — |
| DEC-02 | Disputas y abandono | Por asignar | Bloqueante para fondos reales | Definir qué ocurre ante disputa, falta de respuesta y vencimiento. Hasta acordar una salida segura, bloquear la demo ante una disputa y no usar fondos reales. | Product y protocolo delimitan los casos soportados y cuándo se detiene el flujo. | — |
| DEC-03 | Fuente de cotización | Por asignar | Bloqueante para release | Decidir si la cotización es simulada o autenticada. Si es simulada, rotularla como demo. Si es autenticada, definir fuente, unidad, vigencia, redondeo y cambios antes de la firma; alinearlo con el NFT de oráculo. | App, Product y protocolo coinciden; una cotización simulada no habilita liberaciones reales. | — |
| DEC-04 | Comisión del MVP | Por asignar | Vigente: 0 | Mantener comisión cero. Si se propone cambiarla, definir beneficiario y cálculo; actualizar Product, salidas del validador y pruebas antes de implementarla. | Especificación y pruebas confirman comisión cero, o hay una decisión aprobada y pruebas para la nueva regla. | — |
| TOOL-01 | Herramientas del hackathon | Por asignar | Pendiente de confirmar | Conservar evidencia del scaffold y primer commit de `cardano-init`. Resolver `ContractsLibrary`: integrar un patrón compatible o conseguir confirmación escrita del organizador para la arquitectura alternativa. | README refleja las herramientas reales; no se afirma integración de `ContractsLibrary` sin evidencia o aprobación. | Antes de la entrega |
| VAL-01 | Seguridad: entrega | Por asignar | Parcial | Añadir pruebas directas del handler para firma válida/incorrecta del trabajador, hash inválido y activos nativos no permitidos. | `Deliver` acepta solo firma y entrega válidas, conserva valor/datum esperados y rechaza casos inválidos. | DEC-01 |
| VAL-02 | Seguridad: liberación | Por asignar | Parcial | Probar firma del cliente; NFT ausente/incorrecto; precio inválido o vencido; intervalo inválido o amplio; pago/cambio incorrectos; depósito insuficiente. | `Release` paga el monto calculado, devuelve el sobrante al cliente y rechaza casos inválidos sin pago parcial. | DEC-03, DEC-04 |
| VAL-03 | Seguridad: recarga y reembolso | Por asignar | Parcial | Probar recarga autorizada que conserva datum y crea una continuación; reembolso completo después del plazo; rechazos antes del plazo y ante continuación duplicada. | `TopUp` y `Refund` cumplen el protocolo y cada caso positivo/negativo tiene prueba directa del handler. | DEC-02 |
| OFF-01 | Builders de escrow | Por asignar | Parcial: builders y pruebas simuladas | Conectar `create`, `deliver`, `release`, `refund` y `topUp` al blueprint generado y al provider. Antes de pedir firma, validar UTxO, datum, rol, ADA, referencia del oráculo, salidas e intervalo de validez. | Se usa el blueprint de `just build`; entradas inválidas o vencidas se rechazan antes de firmar. | DEC-01, DEC-03, VAL-01–VAL-03 |
| OFF-02 | Confirmación de transacciones | Por asignar | Pendiente | Añadir pruebas con provider para construir, firmar, enviar y observar transacciones. Mantener el estado pendiente hasta confirmar inclusión. | La app no marca como confirmada una transacción que el provider aún no observó; errores y timeouts quedan visibles. | OFF-01 |
| ORA-01 | Publicador del oráculo | Por asignar | Código presente; revisión pendiente | Alinear policy ID, asset name, datum, unidad y frescura con el validador y `.env.example`. Mantener claves fuera del navegador. Revisar el workflow manual; no programarlo automáticamente sin decisión del equipo. | NFT y configuración coinciden con el validador; claves en secretos/servidor; workflow sigue manual hasta aprobación. | DEC-03 |
| ORA-02 | Oráculo en Preprod | Por asignar | No verificado | Obtener y observar con el provider un UTxO Preprod fresco con NFT y datum correctos. Registrar policy ID y asset name solo después de verificarlos en la red. | El provider encuentra el UTxO configurado; el validador acepta precio fresco y rechaza precio ausente, distinto o vencido. | ORA-01 |
| UI-01 | Wallets CIP-30 y roles | Por asignar | Parcial: demo/base | Conectar wallets de cliente y trabajador; validar rol antes de construir o pedir firma. No pedir ni guardar frases semilla. | Cada acción requiere la wallet y rol correctos y muestra la transacción que se firmará. | DEC-01, OFF-01 |
| UI-02 | Flujo de servicio | Por asignar | Demo; acciones deshabilitadas | Implementar creación/fondeo, entrega, liberación, recarga y reembolso con los builders. Mostrar USD, cotización, ADA requerido, sobrante/faltante y salidas antes de firmar. | Dos wallets de prueba recorren los estados soportados; no hay pago parcial por faltante y una disputa detiene el flujo. | UI-01, OFF-01, ORA-01, DEC-02–DEC-04 |
| UI-03 | Estado observado en cadena | Por asignar | Demo | Reemplazar confirmaciones simuladas por estados de envío, error e inclusión observados en el provider. Mostrar ID de transacción solo cuando corresponda. | El estado visible coincide con inclusión y UTxOs del provider; no hay falsos éxitos. | OFF-02, UI-02 |
| DEV-01 | Escrow E2E en devnet | Por asignar | No existe; solo GiftCard | Añadir a Yaci el flujo crear/fondear → entrega → liberación con oráculo fresco; incluir rechazo por rol incorrecto u oráculo vencido. | Se ejecutan transacciones reales de escrow en devnet y se verifican UTxOs/salidas; el caso no se omite. | VAL-01–VAL-03, OFF-01, ORA-01 |
| DEV-02 | Recarga y reembolso E2E | Por asignar | Pendiente | Extender DEV-01 con depósito insuficiente → recarga → nueva verificación → liberación y reembolso tras el plazo. Incluirlo en `just test`, exigir devnet activa y ejecutarlo en Linux, WSL2 o Docker compatible. | `just test` ejecuta y aprueba los flujos E2E de escrow en un entorno compatible; quedan registrados comando y resultado. | DEV-01, OFF-02 |
| PRE-01 | Configuración y direcciones Preprod | Por asignar | No listo | Configurar `CARDANO_NETWORK=preprod`, provider externo y NFT de oráculo. Derivar desde el blueprint y verificar en Preprod direcciones de scripts y policy IDs requeridos. No copiar valores históricos sin comprobarlos. | README incluye solo direcciones/IDs observados y verificados en la red; no versiona secretos. | TOOL-01, DEV-02, ORA-02 |
| PRE-02 | Aceptación Preprod | Por asignar | No listo | Con dos wallets y ADA de prueba, recorrer creación, entrega, liberación con oráculo fresco, recarga por faltante y reembolso por plazo. | Se registran UTxOs/transacciones por caso; no se muestra éxito antes de confirmación y no se usan fondos reales. | PRE-01, UI-02, UI-03 |
| PRE-03 | Entrega reproducible | Por asignar | Pendiente | Verificar desde clon limpio el comando único del frontend Preprod, `.env.example` y clave externa del provider. Actualizar README con integrantes, descripción, IDs verificados y evidencia del commit final. | Otra persona puede levantarlo siguiendo README; `just build` y `just test`, incluida E2E, pasan; README coincide con el commit entregado. | PRE-02 |
| PROD-01 | Validación del servicio | Por asignar | Sin entrevistas verificadas | Entrevistar freelancers o agencias pequeñas sobre un pago reciente por servicio y registrar hallazgos anonimizados, sin datos personales. | Los resultados distinguen observaciones de hipótesis; no se afirma validación de clientes si no ocurrió. | En paralelo |
| PITCH-01 | Modelo de negocio y pitch | Por asignar | PDF existente; cifras hipotéticas | Revisar el pitch según el alcance de comisión cero. Mantener los ingresos como hipótesis hasta validar demanda, costos y mecanismo de cobro. | El pitch separa hechos y supuestos; no presenta clientes, costos o ingresos no validados como resultados. | DEC-04, PROD-01 |

## Orden sugerido

1. Resolver `DEC-01`–`DEC-04` y `TOOL-01`.
2. Avanzar en paralelo `VAL-01`–`VAL-03`, `OFF-01` y `ORA-01`.
3. Integrar `UI-01`–`UI-03`; luego completar `DEV-01` y `DEV-02`.
4. Con E2E aprobada, completar `PRE-01`–`PRE-03`.
5. `PROD-01` y `PITCH-01` pueden avanzar en paralelo.

## Documentos de referencia

- [Product y alcance](../product/PRODUCT.md)
- [Protocolo ADA/USD](../protocol/ada-usd-escrow.md)
- [Runbook de testing y Preprod](../runbooks/testing-and-preprod.md)
- [Nota de integración del oráculo](../integrations/oracle.md)
