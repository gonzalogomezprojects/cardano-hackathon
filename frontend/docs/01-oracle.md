# Oráculo ADA/USD — Especificación e Implementación (Cardano Preprod)

Este documento detalla la arquitectura, el modelo de seguridad y el despliegue en **Cardano Preprod** del oráculo de precios **ADA/USD** utilizado por los contratos inteligentes de `ADA-Escrow`.

---

## 1. Arquitectura General (CIP-31 Reference Inputs)

En el modelo eUTxO de Cardano, los validadores son estrictamente deterministas y no pueden realizar llamadas HTTP externas. Para resolver el precio de liquidación en USD sin generar contención de UTxOs:

1. **Publicación Off-Chain (`scripts/oraclePublisher.ts`):** Un servicio en TypeScript (Bun + Blaze SDK) consulta múltiples exchanges, calcula un precio verificado y actualiza un UTxO público en Cardano Preprod con un **`InlineDatum`** (`OraclePriceDatum`).
2. **Autenticidad mediante NFT (Anti-Spoofing):** El UTxO del oráculo porta exactamente **1 NFT oficial** (`ADA_USD_ORACLE`) minteado bajo un Native Script atado a la clave del operador del oráculo.
3. **Lectura sin Contención (CIP-31):** El validador de Aiken (`aiken-contracts/lib/ada_escrow/oracle.ak`) inspecciona `tx.reference_inputs`, localiza el UTxO con el NFT oficial y extrae el precio sin consumir el UTxO.

---

## 2. Despliegue Activo en Cardano Preprod

| Parámetro | Valor |
| :--- | :--- |
| **Red** | Cardano Preprod Testnet |
| **Oracle Address** | `addr_test1vpe6he8aklc9ckxaguxpwwcaf5n9cluqd8fzzc640acz6kc8l2cyc` |
| **Policy ID (NFT)** | `a89ad2381ac6dd6bad359827fc4a5ee0f5ec92f1d838e0441aac71c5` |
| **Asset Name (UTF-8)** | `ADA_USD_ORACLE` |
| **Asset Name (Hex)** | `4144415f5553445f4f5241434c45` |
| **TxHash de Génesis / Mint** | `c0e11feeb66e7bcba6a261994eeb675a7df9678970a8d796515c9ec789a280c5` |
| **UTxO Ref Inicial** | `c0e11feeb66e7bcba6a261994eeb675a7df9678970a8d796515c9ec789a280c5#0` |
| **Explorador** | [Ver en Cardanoscan Preprod](https://preprod.cardanoscan.io/transaction/c0e11feeb66e7bcba6a261994eeb675a7df9678970a8d796515c9ec789a280c5) |

---

## 3. Formato On-Chain y Validación en Aiken

Definido en `aiken-contracts/lib/ada_escrow/types.ak` y validado en `aiken-contracts/lib/ada_escrow/oracle.ak`:

```aiken
pub type OraclePriceDatum {
  /// Precio ADA/USD escalado por 1_000_000 (ej. $0.125958 USD = 125_958)
  price_usd_micros: Int,
  /// Timestamp POSIX en milisegundos cuando se publicó la cotización
  updated_at_posix: Int,
}
```

### Reglas de validación exigidas on-chain (`extract_verified_oracle_price`)

- **Autenticidad:** Debe existir un `reference_input` con `quantity_of(..., oracle_policy, oracle_name) == 1`.
- **Sanidad:** `price_usd_micros > 0`.
- **Frescura y Ventana Acotada:** Tanto `lower_bound` como `upper_bound` de `tx.validity_range` deben ser `Finite`. La ventana de la transacción (`tx_end - tx_start`) no puede superar los **15 minutos** (`900_000 ms`), y la antigüedad del precio (`tx_end - updated_at_posix`) no puede exceder `oracle_max_age_ms` (**5 minutos** / `300_000 ms`), rechazando también timestamps futuros.
- **Aritmética Entera Segura:** La conversión USD → Lovelace multiplica antes de dividir (`amount_usd_cents * 10_000_000_000 / price_usd_micros`) para evitar truncamiento.

---

## 4. Agregador Multi-Fuente y Estrategia de Actualización

- **Fuentes (`scripts/oraclePriceFeed.ts`):** Consulta en paralelo a **Binance, Kraken, Coinbase y CoinGecko**.
- **Quórum y Mediana:** Exige al menos **3 fuentes activas**, calcula la mediana y descarta cualquier *outlier* que se desvíe más de un **5%** respecto a la mediana inicial.
- **Disparadores (`scripts/oraclePublisher.ts`):** El bot verifica el precio cada 30 segundos y publica un nuevo UTxO on-chain si:
  - El precio varía **≥ 0.5%** respecto a la última publicación (protección contra arbitraje de latencia), o
  - Transcurrieron **3 minutos** (*heartbeat*, manteniendo el dato siempre por debajo del límite de 5 minutos del contrato).

---

## 5. Matriz de Seguridad Cubierta

| Vector | Riesgo | Mitigación Implementada |
| :--- | :--- | :--- |
| **V1 — Spoofing** | Inyección de UTxO falso como `reference_input`. | Verificación estricta de NFT único (`Policy ID` + `Asset Name`). |
| **V2 — Stale Price** | Uso de cotizaciones congeladas/vencidas. | `oracle_max_age_ms` (5 min) + `validity_range` finito y acotado (≤ 15 min). |
| **V3 — Single-Source Spike** | Pico aislado en un solo exchange. | Mediana de 4 exchanges de alta liquidez (mínimo 3 vivos). |
| **V4 — Outliers / Escala** | API corrupta devolviendo 0 o valores anómalos. | Filtro de desvío > 5% off-chain y `price_usd_micros > 0` on-chain. |
| **V5 — Front-Running** | Arbitraje por latencia en caídas bruscas. | Actualización por desvío (≥ 0.5%) + *heartbeat* de 3 min. |
| **V6 — Subcolateralización** | Caída fuerte de ADA durante el escrow. | Colchón de volatilidad del 15% con devolución de excedente (`escrowMath.ts`). |
| **V8 — Truncamiento** | Pérdida de precisión en Plutus/Aiken. | Aritmética de punto fijo escalada (multiplicar antes de dividir). |

---

## 6. Ejecución Local del Bot Publicador

1. Configurar las variables en `.env` (nunca subir este archivo al repositorio):

   ```env
   BLOCKFROST_PREPROD_API_KEY=preprodXXXXXXXXXXXXXXXXXXXX
   ORACLE_PRIVATE_KEY=<clave_privada_ed25519_hex_64_caracteres>
   ```

2. Instalar dependencias y correr el publicador con Bun:

   ```bash
   bun install
   bun scripts/oraclePublisher.ts
   ```

---

## 7. Consumo Dinámico (Backend + Frontend) y Tests

* **Endpoint Dinámico (`GET /api/oracle/latest` en `server.ts`):** Consulta Blockfrost Preprod por el NFT oficial (`Policy ID + Asset Name`), localiza el UTxO vivo actual sin depender de hashes hardcodeados, decodifica el `InlineDatum` CBOR y devuelve `utxoRef`, `priceUsd`, `ageMs` e `isFresh` (< 5 min).
* **Integración Frontend (`src/hooks/useAdaOracle.ts`):** Realiza polling cada 15 segundos a `/api/oracle/latest` para mantener actualizado el `oracleUtxoRef` real de Preprod y usar el precio on-chain cuando está fresco, con fallback automático a WebSockets/REST de exchanges.
* **Tests Unitarios en Aiken (`aiken-contracts/lib/ada_escrow/oracle.ak`):** Validados con `aiken check` (8/8 tests pasando), incluyendo pruebas negativas sobre `is_fresh` que rechazan precios vencidos (> 5 min), timestamps futuros y ventanas de validez infinitas.

---

## 8. Automatización en la Nube (GitHub Actions)

Para mantener el precio fresco en Preprod sin depender de una máquina local, el publicador corre automáticamente mediante `.github/workflows/oracle-publisher.yml`:

* **Frecuencia:** Cron cada 5 minutos (`*/5 * * * *`) con una ventana de ejecución de 4.5 minutos (`timeout 270`) para publicar y cerrar prolijo antes del siguiente ciclo.
* **Control de concurrencia:** Grupo `oracle-publisher` (`cancel-in-progress: false`) para evitar que dos instancias intenten gastar el mismo UTxO del NFT al mismo tiempo.
* **Secrets requeridos en GitHub (Settings → Secrets → Actions):**
  * `BLOCKFROST_PREPROD_API_KEY`
  * `ORACLE_PRIVATE_KEY`
* **Disparo manual:** Soporta `workflow_dispatch` desde la pestaña **Actions**.