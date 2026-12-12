use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite, Interval}
use aiken/primitive/bytearray
use aiken/collection/list.{List}
use cardano/address.{Address, from_script, from_verification_key}
use cardano/assets.{from_lovelace, lovelace_of, quantity_of}
use cardano/transaction.{Input, InlineDatum, NoDatum, Output, OutputReference, Transaction, find_input}

const oracle_max_age_ms: Int = 300_000
const max_tx_window_ms: Int = 900_000

pub type EscrowState {
  Locked
  Delivered { delivery_hash: ByteArray }
}

pub type EscrowDatum {
  client: VerificationKeyHash,
  worker: VerificationKeyHash,
  amount_usd_cents: Int,
  deadline_posix: Int,
  state: EscrowState,
}

pub type EscrowRedeemer {
  Deliver { delivery_hash: ByteArray }
  Release
  Refund
  TopUp
}

pub type OraclePriceDatum {
  price_usd_micros: Int,
  updated_at_posix: Int,
}

validator escrow(oracle_nft_policy: ByteArray, oracle_nft_name: ByteArray) {
  spend(datum_opt: Option<EscrowDatum>, redeemer: EscrowRedeemer, own_ref: OutputReference, tx: Transaction) {
    expect Some(datum) = datum_opt
    expect datum.amount_usd_cents > 0

    when redeemer is {
      Deliver { delivery_hash } -> {
        expect Locked = datum.state
        expect bytearray.length(delivery_hash) == 32
        expect Some(own_input) = find_input(tx.inputs, own_ref)
        expect only_one_script_input(tx.inputs, own_input.output.address)
        expect own_input.output.value == from_lovelace(lovelace_of(own_input.output.value))
        let expected = EscrowDatum { ..datum, state: Delivered { delivery_hash } }
        list.any(tx.outputs, fn(out: Output) {
          out.address == own_input.output.address &&
          out.value == own_input.output.value &&
          out.datum == InlineDatum(expected)
        }) && list.has(tx.extra_signatories, datum.worker)
      }

      Release -> {
        expect Delivered { .. } = datum.state
        expect Some(own_input) = find_input(tx.inputs, own_ref)
        expect only_one_script_input(tx.inputs, own_input.output.address)
        expect own_input.output.value == from_lovelace(lovelace_of(own_input.output.value))
        expect Some(oracle_input) = list.find(tx.reference_inputs, fn(inp) {
          quantity_of(inp.output.value, oracle_nft_policy, oracle_nft_name) == 1
        })
        expect InlineDatum(oracle_raw) = oracle_input.output.datum
        expect oracle: OraclePriceDatum = oracle_raw
        expect oracle.price_usd_micros > 0
        expect fresh_oracle(oracle.updated_at_posix, tx.validity_range)
        expect Some(start) = finite_lower(tx.validity_range)
        expect Some(end) = finite_upper(tx.validity_range)

        let locked_lovelace = lovelace_of(own_input.output.value)
        expect Some((worker_lovelace, fee_lovelace, refund_lovelace)) =
          release_amounts(datum.amount_usd_cents, locked_lovelace, oracle.price_usd_micros)

        list.has(tx.extra_signatories, datum.client) &&
          paid_to_pkh(tx.outputs, datum.worker) >= worker_lovelace &&
          (refund_lovelace == 0 || paid_to_pkh(tx.outputs, datum.client) >= refund_lovelace) &&
          no_script_output(tx.outputs, own_input.output.address) &&
          end >= oracle.updated_at_posix && end - oracle.updated_at_posix <= oracle_max_age_ms &&
          end - start >= 0 && end - start <= max_tx_window_ms
      }

      Refund -> {
        expect Some(own_input) = find_input(tx.inputs, own_ref)
        expect only_one_script_input(tx.inputs, own_input.output.address)
        expect own_input.output.value == from_lovelace(lovelace_of(own_input.output.value))
        expect Some(start) = finite_lower(tx.validity_range)
        list.has(tx.extra_signatories, datum.client) &&
          start > datum.deadline_posix &&
          paid_to_pkh(tx.outputs, datum.client) >= lovelace_of(own_input.output.value) &&
          !list.any(tx.outputs, fn(out: Output) {
            out.address == own_input.output.address && out.datum == InlineDatum(datum)
          })
      }

      TopUp -> {
        expect Some(own_input) = find_input(tx.inputs, own_ref)
        expect own_input.output.value == from_lovelace(lovelace_of(own_input.output.value))
        list.has(tx.extra_signatories, datum.client) &&
          only_one_script_input(tx.inputs, own_input.output.address) &&
          valid_topup(tx.outputs, own_input.output, datum)
      }
    }
  }

  else(_) { fail }
}

fn fresh_oracle(updated_at: Int, validity_range: Interval<Int>) -> Bool {
  when (finite_lower(validity_range), finite_upper(validity_range)) is {
    (Some(start), Some(end)) ->
      end >= updated_at && end - updated_at <= oracle_max_age_ms &&
        end >= start && end - start <= max_tx_window_ms
    _ -> False
  }
}

fn finite_lower(range: Interval<Int>) -> Option<Int> {
  when range.lower_bound.bound_type is {
    Finite(value) -> Some(value)
    _ -> None
  }
}

fn finite_upper(range: Interval<Int>) -> Option<Int> {
  when range.upper_bound.bound_type is {
    Finite(value) -> Some(value)
    _ -> None
  }
}

fn paid_to_pkh(outputs: List<Output>, pkh: VerificationKeyHash) -> Int {
  let target: Address = from_verification_key(pkh)
  list.foldl(outputs, 0, fn(out, total) {
    if out.address.payment_credential == target.payment_credential {
      total + lovelace_of(out.value)
    } else { total }
  })
}

fn no_script_output(outputs: List<Output>, script_address: Address) -> Bool {
  !list.any(outputs, fn(out) { out.address == script_address })
}

fn valid_topup(outputs: List<Output>, own_output: Output, datum: EscrowDatum) -> Bool {
  let continuations = list.filter(outputs, fn(out) {
    out.address == own_output.address
  })
  when continuations is {
    [continuing] ->
      continuing.datum == InlineDatum(datum) &&
        continuing.value == from_lovelace(lovelace_of(continuing.value)) &&
        lovelace_of(continuing.value) > lovelace_of(own_output.value)
    _ -> False
  }
}

fn only_one_script_input(inputs: List<Input>, script_address: Address) -> Bool {
  list.length(list.filter(inputs, fn(input) {
    input.output.address == script_address
  })) == 1
}

fn test_script_input(address: Address, output_index: Int) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"1111111111111111111111111111111111111111111111111111111111111111",
      output_index,
    },
    output: Output { address, value: from_lovelace(1), datum: NoDatum, reference_script: None },
  }
}

pub fn release_amounts(amount_usd_cents: Int, locked_lovelace: Int, price_usd_micros: Int) -> Option<(Int, Int, Int)> {
  if amount_usd_cents <= 0 || locked_lovelace < 0 || price_usd_micros <= 0 {
    None
  } else {
    let worker = amount_usd_cents * 10_000_000_000 / price_usd_micros
    let fee = 0
    if locked_lovelace < worker + fee {
      None
    } else {
      Some((worker, fee, locked_lovelace - worker - fee))
    }
  }
}

test release_amounts_pays_usd_amount_and_returns_surplus() {
  release_amounts(10_000, 250_000_000, 500_000) == Some((200_000_000, 0, 50_000_000))
}

test release_amounts_rejects_insufficient_escrow() {
  release_amounts(10_000, 250_000_000, 250_000) == None
}

test release_amounts_rejects_invalid_price() {
  release_amounts(10_000, 250_000_000, 0) == None
}

test topup_preserves_state_and_adds_ada() {
  let datum = EscrowDatum {
    client: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    worker: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    amount_usd_cents: 10_000,
    deadline_posix: 2_000_000,
    state: Delivered { delivery_hash: #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc" },
  }
  let address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let own_output = Output { address, value: from_lovelace(250_000_000), datum: InlineDatum(datum), reference_script: None }
  let continued = Output { address, value: from_lovelace(400_000_000), datum: InlineDatum(datum), reference_script: None }
  valid_topup([continued], own_output, datum)
}

test topup_rejects_duplicate_continuations() {
  let datum = EscrowDatum {
    client: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    worker: #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    amount_usd_cents: 10_000,
    deadline_posix: 2_000_000,
    state: Locked,
  }
  let address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let own_output = Output { address, value: from_lovelace(250_000_000), datum: InlineDatum(datum), reference_script: None }
  let one = Output { address, value: from_lovelace(300_000_000), datum: InlineDatum(datum), reference_script: None }
  let two = Output { address, value: from_lovelace(300_000_000), datum: InlineDatum(datum), reference_script: None }
  !valid_topup([one, two], own_output, datum)
}

test one_script_input_guard_allows_unrelated_inputs() {
  let script_address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let unrelated_address = from_verification_key(#"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee")
  let unrelated_input = Input {
    output_reference: OutputReference {
      transaction_id: #"2222222222222222222222222222222222222222222222222222222222222222",
      output_index: 0,
    },
    output: Output { address: unrelated_address, value: from_lovelace(1), datum: NoDatum, reference_script: None },
  }
  only_one_script_input([test_script_input(script_address, 0), unrelated_input], script_address)
}

test one_script_input_guard_rejects_duplicate_escrow_inputs() {
  let script_address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  !only_one_script_input(
    [test_script_input(script_address, 0), test_script_input(script_address, 1)],
    script_address,
  )
}

test release_cannot_recreate_the_spending_script_output() {
  let address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let output = Output { address, value: from_lovelace(1_000_000), datum: NoDatum, reference_script: None }
  !no_script_output([output], address)
}
