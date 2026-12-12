use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use aiken/primitive/bytearray
use cardano/address.{Address, from_script, from_verification_key}
use cardano/assets.{from_lovelace, lovelace_of}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, find_input,
  placeholder,
}
use ada_escrow/oracle.{calculate_lovelace_for_usd}
use ada_escrow/types.{protocol_fee_bps}

/// Estado del contrato listo para despliegue directo en Cardano Preprod Testnet
pub type PreprodEscrowState {
  PreprodLocked
  PreprodDelivered { delivery_hash: ByteArray }
}

/// Datum autocontenido para operar Lock / Deliver / Release / Refund en Preprod
/// sin depender de un NFT de oráculo externo de terceros.
pub type PreprodEscrowDatum {
  client: VerificationKeyHash,
  worker: VerificationKeyHash,
  treasury: VerificationKeyHash,
  amount_usd_cents: Int,
  deadline_posix: Int,
  state: PreprodEscrowState,
}

pub type PreprodEscrowRedeemer {
  /// Paso 2: El proveedor (o contraparte) sella el hash SHA-256 de la entrega en el Datum
  PreprodDeliver { delivery_hash: ByteArray }
  /// Paso 3: El cliente aprueba y liquida el split de 3 salidas al precio ADA/USD firmado
  PreprodRelease { oracle_price_usd_micros: Int }
  /// Paso 4: El cliente reclama el 100% de sus tADA si venció deadline_posix
  PreprodRefund
}

/// Validador Plutus V3 sin parámetros: genera una dirección fija addr_test1w...
/// reutilizable mediante Reference Script (CIP-33) en Cardano Preprod Testnet.
validator ada_escrow_preprod {
  spend(
    datum_opt: Option<PreprodEscrowDatum>,
    redeemer: PreprodEscrowRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(datum) = datum_opt

    when redeemer is {
      PreprodDeliver { delivery_hash } -> {
        expect PreprodLocked = datum.state
        expect Some(own_input) = find_input(tx.inputs, own_ref)

        let signed_by_worker = list.has(tx.extra_signatories, datum.worker)
        let valid_hash = bytearray.length(delivery_hash) == 32

        let expected_datum =
          PreprodEscrowDatum {
            ..datum,
            state: PreprodDelivered { delivery_hash },
          }

        let continuing_output_valid =
          list.any(
            tx.outputs,
            fn(out: Output) {
              out.address == own_input.output.address &&
              lovelace_of(out.value) >= lovelace_of(own_input.output.value) &&
              out.datum == InlineDatum(expected_datum)
            },
          )

        signed_by_worker && valid_hash && continuing_output_valid
      }

      PreprodRelease { oracle_price_usd_micros } -> {
        expect PreprodDelivered { .. } = datum.state
        expect Some(own_input) = find_input(tx.inputs, own_ref)
        expect oracle_price_usd_micros > 0

        let signed_by_client = list.has(tx.extra_signatories, datum.client)
        let locked_lovelace = lovelace_of(own_input.output.value)

        let target_worker_lovelace =
          calculate_lovelace_for_usd(
            datum.amount_usd_cents,
            oracle_price_usd_micros,
          )
        let target_fee_lovelace =
          target_worker_lovelace * protocol_fee_bps / 10_000
        let total_required = target_worker_lovelace + target_fee_lovelace

        let (worker_payout, fee_payout) =
          if locked_lovelace >= total_required {
            (target_worker_lovelace, target_fee_lovelace)
          } else {
            let capped_fee =
              locked_lovelace * protocol_fee_bps / (10_000 + protocol_fee_bps)
            (locked_lovelace - capped_fee, capped_fee)
          }

        let worker_paid =
          paid_to_pkh(tx.outputs, datum.worker) >= worker_payout
        let treasury_paid =
          paid_to_pkh(tx.outputs, datum.treasury) >= fee_payout

        signed_by_client && worker_paid && treasury_paid
      }

      PreprodRefund -> {
        let signed_by_client = list.has(tx.extra_signatories, datum.client)
        let after_deadline =
          when tx.validity_range.lower_bound.bound_type is {
            Finite(tx_start_posix) -> tx_start_posix > datum.deadline_posix
            _ -> False
          }
        signed_by_client && after_deadline
      }
    }
  }

  else(_) {
    fail
  }
}

fn paid_to_pkh(outputs: List<Output>, pkh: VerificationKeyHash) -> Int {
  let target_addr: Address = from_verification_key(pkh)
  list.foldl(
    outputs,
    0,
    fn(out, acc) {
      if out.address.payment_credential == target_addr.payment_credential {
        acc + lovelace_of(out.value)
      } else {
        acc
      }
    },
  )
}

// ============================================================================
// REAL AIKEN UNIT TESTS FOR PREPROD VALIDATOR
// ============================================================================

const p_client = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const p_worker = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const p_treasury = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const p_script = #"11111111111111111111111111111111111111111111111111111111"

test preprod_validator_release_split_ok() {
  let own_ref = OutputReference { transaction_id: #"02", output_index: 0 }
  let datum =
    PreprodEscrowDatum {
      client: p_client,
      worker: p_worker,
      treasury: p_treasury,
      amount_usd_cents: 50_000,
      deadline_posix: 1_750_000_000_000,
      state: PreprodDelivered {
        delivery_hash: #"1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      },
    }

  let script_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: from_script(p_script),
        value: from_lovelace(1_150_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }

  let tx =
    Transaction {
      ..placeholder,
      inputs: [script_input],
      extra_signatories: [p_client],
      outputs: [
        Output {
          address: from_verification_key(p_worker),
          value: from_lovelace(1_000_000_000),
          datum: NoDatum,
          reference_script: None,
        },
        Output {
          address: from_verification_key(p_treasury),
          value: from_lovelace(10_000_000),
          datum: NoDatum,
          reference_script: None,
        },
        Output {
          address: from_verification_key(p_client),
          value: from_lovelace(140_000_000),
          datum: NoDatum,
          reference_script: None,
        },
      ],
    }

  ada_escrow_preprod.spend(
    Some(datum),
    PreprodRelease { oracle_price_usd_micros: 500_000 },
    own_ref,
    tx,
  )
}

test preprod_validator_refund_ok() {
  let own_ref = OutputReference { transaction_id: #"03", output_index: 0 }
  let datum =
    PreprodEscrowDatum {
      client: p_client,
      worker: p_worker,
      treasury: p_treasury,
      amount_usd_cents: 50_000,
      deadline_posix: 1_750_000_000_000,
      state: PreprodLocked,
    }

  let tx =
    Transaction {
      ..placeholder,
      extra_signatories: [p_client],
      validity_range: interval.after(1_750_000_060_000),
    }

  ada_escrow_preprod.spend(Some(datum), PreprodRefund, own_ref, tx)
}
