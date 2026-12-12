use aiken/collection/list
use aiken/interval.{Finite, Interval}
use cardano/assets.{quantity_of}
use cardano/transaction.{InlineDatum, Input}
use ada_escrow/types.{OraclePriceDatum, oracle_max_age_ms}

/// Valida que el precio del oráculo esté fresco y dentro de una ventana finita y acotada.
pub fn is_fresh(
  updated_at_posix: Int,
  validity_range: Interval<Int>,
  max_age_ms: Int,
) -> Bool {
  when (
    validity_range.lower_bound.bound_type,
    validity_range.upper_bound.bound_type,
  ) is {
    (Finite(tx_start_posix), Finite(tx_end_posix)) -> {
      let tx_window = tx_end_posix - tx_start_posix
      tx_window >= 0 && tx_window <= 900_000 && tx_end_posix - updated_at_posix <= max_age_ms && tx_end_posix >= updated_at_posix
    }
    _ -> False
  }
}

/// Extrae y valida el precio ADA/USD desde los Reference Inputs (CIP-31).
/// Garantiza:
///  1. El UTxO porta el NFT oficial del Oráculo (evita spoofing de precio).
///  2. El precio es positivo (> 0).
///  3. La cotización no expiró respecto al upper_bound del validity_range.
pub fn extract_verified_oracle_price(
  reference_inputs: List<Input>,
  oracle_policy: ByteArray,
  oracle_name: ByteArray,
  validity_range: Interval<Int>,
) -> Int {
  expect Some(oracle_input) =
    list.find(
      reference_inputs,
      fn(inp) {
        quantity_of(inp.output.value, oracle_policy, oracle_name) == 1
      },
    )

  expect InlineDatum(raw_datum) = oracle_input.output.datum
  expect oracle_datum: OraclePriceDatum = raw_datum

  expect oracle_datum.price_usd_micros > 0
  expect is_fresh(oracle_datum.updated_at_posix, validity_range, oracle_max_age_ms)

  oracle_datum.price_usd_micros
}

/// Convierte un monto pactado en centavos de USD a Lovelace exactos usando aritmética entera.
///
/// Fórmula:
///   Lovelace = (amount_usd_cents * 10_000_000_000) / price_usd_micros
pub fn calculate_lovelace_for_usd(
  amount_usd_cents: Int,
  price_usd_micros: Int,
) -> Int {
  expect amount_usd_cents > 0
  expect price_usd_micros > 0
  amount_usd_cents * 10_000_000_000 / price_usd_micros
}

test is_fresh_rechaza_precio_vencido() {
  let range = interval.between(1_000_000, 1_300_000)
  // updated_at fue hace 350_000 ms (> 300_000 ms max_age)
  !is_fresh(950_000, range, 300_000)
}

test is_fresh_rechaza_timestamp_futuro() {
  let range = interval.between(1_000_000, 1_100_000)
  // updated_at > tx_end
  !is_fresh(1_200_000, range, 300_000)
}

test is_fresh_rechaza_ventana_infinita() {
  let range = interval.after(1_000_000)
  !is_fresh(1_000_000, range, 300_000)
}