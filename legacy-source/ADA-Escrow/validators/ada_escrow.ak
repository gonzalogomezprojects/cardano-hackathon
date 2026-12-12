use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use aiken/primitive/bytearray
use cardano/address.{Address, from_script, from_verification_key}
use cardano/assets.{add, from_lovelace, lovelace_of}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, find_input,
  placeholder,
}
use ada_escrow/oracle.{
  calculate_lovelace_for_usd, extract_verified_oracle_price,
}
use ada_escrow/types.{
  Deliver, Delivered, EscrowDatum, EscrowRedeemer, Locked, OraclePriceDatum,
  Refund, Release, protocol_fee_bps,
}

validator ada_escrow(
  oracle_nft_policy: ByteArray,
  oracle_nft_name: ByteArray,
  protocol_treasury: VerificationKeyHash,
) {
  spend(
    datum_opt: Option<EscrowDatum>,
    redeemer: EscrowRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(datum) = datum_opt

    when redeemer is {
      // 1. ENTREGA: El trabajador adjunta evidencia (hash SHA-256)
      //    y actualiza el Datum manteniendo el UTxO bloqueado en el validador.
      Deliver { delivery_hash } -> {
        expect Locked = datum.state
        expect Some(own_input) = find_input(tx.inputs, own_ref)

        let signed_by_worker =
          list.has(tx.extra_signatories, datum.worker)

        let valid_hash = bytearray.length(delivery_hash) == 32

        let expected_datum =
          EscrowDatum {
            ..datum,
            state: Delivered { delivery_hash },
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

      // 2. RELEASE (Split Automático en 3 Salidas Obligatorias vía Oráculo CIP-31)
      Release -> {
        expect Delivered { .. } = datum.state
        expect Some(own_input) = find_input(tx.inputs, own_ref)

        let signed_by_client =
          list.has(tx.extra_signatories, datum.client)

        let oracle_price_usd_micros =
          extract_verified_oracle_price(
            tx.reference_inputs,
            oracle_nft_policy,
            oracle_nft_name,
            tx.validity_range,
          )

        let locked_lovelace = lovelace_of(own_input.output.value)

        let target_worker_lovelace =
          calculate_lovelace_for_usd(
            datum.amount_usd_cents,
            oracle_price_usd_micros,
          )

        let target_fee_lovelace =
          target_worker_lovelace * protocol_fee_bps / 10_000

        let total_required = target_worker_lovelace + target_fee_lovelace

        let (worker_payout, fee_payout, client_refund) =
          if locked_lovelace >= total_required {
            (
              target_worker_lovelace,
              target_fee_lovelace,
              locked_lovelace - total_required,
            )
          } else {
            let capped_fee =
              locked_lovelace * protocol_fee_bps / (10_000 + protocol_fee_bps)
            (locked_lovelace - capped_fee, capped_fee, 0)
          }

        let worker_paid =
          paid_to_pkh(tx.outputs, datum.worker) >= worker_payout

        let treasury_paid =
          paid_to_pkh(tx.outputs, protocol_treasury) >= fee_payout

        let client_refunded =
          if client_refund > 2_000_000 {
            paid_to_pkh(tx.outputs, datum.client) >= client_refund - 500_000
          } else {
            True
          }

        signed_by_client && worker_paid && treasury_paid && client_refunded
      }

      // 3. REFUND (Vencimiento nativo con validity_range)
      Refund -> {
        let signed_by_client =
          list.has(tx.extra_signatories, datum.client)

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
// REAL AIKEN UNIT TESTS (executed via `aiken check`)
// ============================================================================

const test_client_pkh = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const test_worker_pkh = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const test_treasury_pkh = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const test_oracle_policy = #"c3f9a82e14d70b5598a1f62e84d3b2190c4e7f8a12b34c56d78e90f1"
const test_oracle_name = #"4144415f555344"
const test_script_hash = #"11111111111111111111111111111111111111111111111111111111"

test conversion_usd_500_a_lovelace() {
  calculate_lovelace_for_usd(50_000, 500_000) == 1_000_000_000
}

test release_absorbe_caida_12_porciento() {
  let own_ref = OutputReference { transaction_id: #"00", output_index: 0 }
  let datum =
    EscrowDatum {
      client: test_client_pkh,
      worker: test_worker_pkh,
      amount_usd_cents: 50_000,
      deadline_posix: 1_750_000_000_000,
      state: Delivered {
        delivery_hash: #"1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      },
    }

  let script_input =
    Input {
      output_reference: own_ref,
      output: Output {
        address: from_script(test_script_hash),
        value: from_lovelace(1_150_000_000),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }

  let oracle_ref =
    Input {
      output_reference: OutputReference { transaction_id: #"99", output_index: 0 },
      output: Output {
        address: from_script(#"22222222222222222222222222222222222222222222222222222222"),
        value: from_lovelace(2_000_000)
          |> add(test_oracle_policy, test_oracle_name, 1),
        datum: InlineDatum(
          OraclePriceDatum {
            price_usd_micros: 440_000,
            updated_at_posix: 1_749_000_000_000,
          },
        ),
        reference_script: None,
      },
    }

  let tx =
    Transaction {
      ..placeholder,
      inputs: [script_input],
      reference_inputs: [oracle_ref],
      extra_signatories: [test_client_pkh],
      validity_range: interval.between(1_749_000_010_000, 1_749_000_120_000),
      outputs: [
        Output {
          address: from_verification_key(test_worker_pkh),
          value: from_lovelace(1_136_363_636),
          datum: NoDatum,
          reference_script: None,
        },
        Output {
          address: from_verification_key(test_treasury_pkh),
          value: from_lovelace(11_363_636),
          datum: NoDatum,
          reference_script: None,
        },
        Output {
          address: from_verification_key(test_client_pkh),
          value: from_lovelace(2_272_728),
          datum: NoDatum,
          reference_script: None,
        },
      ],
    }

  ada_escrow.spend(
    test_oracle_policy,
    test_oracle_name,
    test_treasury_pkh,
    Some(datum),
    Release,
    own_ref,
    tx,
  )
}

test refund_despues_de_deadline() {
  let own_ref = OutputReference { transaction_id: #"01", output_index: 0 }
  let datum =
    EscrowDatum {
      client: test_client_pkh,
      worker: test_worker_pkh,
      amount_usd_cents: 50_000,
      deadline_posix: 1_750_000_000_000,
      state: Locked,
    }

  let tx =
    Transaction {
      ..placeholder,
      extra_signatories: [test_client_pkh],
      validity_range: interval.after(1_750_000_060_000),
    }

  ada_escrow.spend(
    test_oracle_policy,
    test_oracle_name,
    test_treasury_pkh,
    Some(datum),
    Refund,
    own_ref,
    tx,
  )
}
