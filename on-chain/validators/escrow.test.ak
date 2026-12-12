use aiken/collection/dict
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite, Interval, IntervalBound}
use cardano/address.{from_script, from_verification_key}
use cardano/assets.{from_asset, from_lovelace, zero}
use cardano/transaction.{Input, InlineDatum, NoDatum, Output, OutputReference, Transaction}
use escrow

fn escrow_input(address, datum: escrow.EscrowDatum, lovelace: Int) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"1111111111111111111111111111111111111111111111111111111111111111",
      output_index: 0,
    },
    output: Output {
      address,
      value: from_lovelace(lovelace),
      datum: InlineDatum(datum),
      reference_script: None,
    },
  }
}

fn transaction(
  inputs: List<Input>,
  reference_inputs: List<Input>,
  outputs: List<Output>,
  validity_range: Interval,
  extra_signatories: List<VerificationKeyHash>,
) -> Transaction {
  Transaction {
    inputs,
    reference_inputs,
    outputs,
    fee: 0,
    mint: zero,
    certificates: [],
    withdrawals: [],
    validity_range,
    extra_signatories,
    redeemers: [],
    datums: dict.empty,
    id: #"2222222222222222222222222222222222222222222222222222222222222222",
    votes: [],
    proposal_procedures: [],
    current_treasury_amount: None,
    treasury_donation: None,
  }
}

fn finite_interval(start: Int, end: Int) -> Interval {
  Interval {
    lower_bound: IntervalBound { bound_type: Finite(start), is_inclusive: True },
    upper_bound: IntervalBound { bound_type: Finite(end), is_inclusive: False },
  }
}

test validator_accepts_worker_delivery_and_preserves_escrow() {
  let client = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let worker = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  let delivery_hash = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
  let datum = escrow.EscrowDatum {
    client,
    worker,
    amount_usd_cents: 10_000,
    deadline_posix: 2_000_000,
    state: escrow.Locked,
  }
  let script_address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let own_input = escrow_input(script_address, datum, 250_000_000)
  let own_ref = own_input.output_reference
  let continued_datum = escrow.EscrowDatum {
    ..datum,
    state: escrow.Delivered { delivery_hash },
  }
  let continuation = Output {
    address: script_address,
    value: from_lovelace(250_000_000),
    datum: InlineDatum(continued_datum),
    reference_script: None,
  }
  let tx = transaction(
    [own_input],
    [],
    [continuation],
    finite_interval(1_000_000, 1_000_001),
    [worker],
  )

  escrow.escrow.spend(
    #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
    #"4144415f555344",
    Some(datum),
    escrow.Deliver { delivery_hash },
    own_ref,
    tx,
  )
}

test validator_rejects_delivery_without_worker_signature() {
  let client = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let worker = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  let delivery_hash = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
  let datum = escrow.EscrowDatum {
    client,
    worker,
    amount_usd_cents: 10_000,
    deadline_posix: 2_000_000,
    state: escrow.Locked,
  }
  let script_address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let own_input = escrow_input(script_address, datum, 250_000_000)
  let own_ref = own_input.output_reference
  let continued_datum = escrow.EscrowDatum {
    ..datum,
    state: escrow.Delivered { delivery_hash },
  }
  let continuation = Output {
    address: script_address,
    value: from_lovelace(250_000_000),
    datum: InlineDatum(continued_datum),
    reference_script: None,
  }
  let tx = transaction(
    [own_input],
    [],
    [continuation],
    finite_interval(1_000_000, 1_000_001),
    [],
  )

  !escrow.escrow.spend(
    #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
    #"4144415f555344",
    Some(datum),
    escrow.Deliver { delivery_hash },
    own_ref,
    tx,
  )
}

test validator_rejects_refund_before_deadline() {
  let client = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let worker = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  let datum = escrow.EscrowDatum {
    client,
    worker,
    amount_usd_cents: 10_000,
    deadline_posix: 2_000_000,
    state: escrow.Locked,
  }
  let script_address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let own_input = escrow_input(script_address, datum, 250_000_000)
  let own_ref = own_input.output_reference
  let refund = Output {
    address: from_verification_key(client),
    value: from_lovelace(250_000_000),
    datum: NoDatum,
    reference_script: None,
  }
  let tx = transaction(
    [own_input],
    [],
    [refund],
    finite_interval(1_999_000, 1_999_001),
    [client],
  )

  !escrow.escrow.spend(
    #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
    #"4144415f555344",
    Some(datum),
    escrow.Refund,
    own_ref,
    tx,
  )
}

test validator_accepts_usd_release_with_fresh_oracle_reference() {
  let client = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let worker = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  let delivery_hash = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
  let oracle_policy = #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
  let oracle_name = #"4144415f555344"
  let datum = escrow.EscrowDatum {
    client,
    worker,
    amount_usd_cents: 10_000,
    deadline_posix: 2_000_000,
    state: escrow.Delivered { delivery_hash },
  }
  let script_address = from_script(#"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd")
  let own_input = escrow_input(script_address, datum, 250_000_000)
  let own_ref = own_input.output_reference
  let oracle_input = Input {
    output_reference: OutputReference {
      transaction_id: #"3333333333333333333333333333333333333333333333333333333333333333",
      output_index: 0,
    },
    output: Output {
      address: from_verification_key(client),
      value: from_asset(oracle_policy, oracle_name, 1),
      datum: InlineDatum(escrow.OraclePriceDatum {
        price_usd_micros: 500_000,
        updated_at_posix: 1_650_000,
      }),
      reference_script: None,
    },
  }
  let worker_payment = Output {
    address: from_verification_key(worker),
    value: from_lovelace(200_000_000),
    datum: NoDatum,
    reference_script: None,
  }
  let client_refund = Output {
    address: from_verification_key(client),
    value: from_lovelace(50_000_000),
    datum: NoDatum,
    reference_script: None,
  }
  let tx = transaction(
    [own_input],
    [oracle_input],
    [worker_payment, client_refund],
    finite_interval(1_650_001, 1_650_002),
    [client],
  )

  escrow.escrow.spend(
    oracle_policy,
    oracle_name,
    Some(datum),
    escrow.Release,
    own_ref,
    tx,
  )
}
