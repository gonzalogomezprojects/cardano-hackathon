use aiken/collection/list
use aiken/crypto.{Blake2b_256, Hash, VerificationKeyHash}
use aiken/interval.{Finite}
use aiken/primitive/bytearray
use cardano/address.{Address, from_verification_key}
use cardano/assets.{lovelace_of}
use cardano/transaction.{
  InlineDatum, Output, OutputReference, Transaction, find_input,
}
use ada_escrow/oracle.{
  calculate_lovelace_for_usd, extract_verified_oracle_price,
}
use ada_escrow/types.{protocol_fee_bps}

pub type CommodityLogistics {
  origin_country_iso: ByteArray,
  destination_country_iso: ByteArray,
  incoterm: ByteArray,
  encrypted_addresses_hash: Hash<Blake2b_256, ByteArray>,
}

pub type CommodityState {
  Locked
  Shipped { bill_of_lading_hash: ByteArray }
}

pub type CommodityEscrowDatum {
  buyer: VerificationKeyHash,
  exporter: VerificationKeyHash,
  amount_usd_cents: Int,
  deadline_posix: Int,
  logistics: CommodityLogistics,
  state: CommodityState,
}

pub type CommodityRedeemer {
  RegisterShipment { bill_of_lading_hash: ByteArray }
  ReleaseOnDelivery
  RefundExpired
}

validator commodity_escrow(
  oracle_nft_policy: ByteArray,
  oracle_nft_name: ByteArray,
  protocol_treasury: VerificationKeyHash,
) {
  spend(
    datum_opt: Option<CommodityEscrowDatum>,
    redeemer: CommodityRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(datum) = datum_opt

    expect bytearray.length(datum.logistics.encrypted_addresses_hash) == 32

    when redeemer is {
      RegisterShipment { bill_of_lading_hash } -> {
        expect Locked = datum.state
        expect Some(own_input) = find_input(tx.inputs, own_ref)
        let signed_by_exporter = list.has(tx.extra_signatories, datum.exporter)
        let valid_bl = bytearray.length(bill_of_lading_hash) == 32

        let next_datum =
          CommodityEscrowDatum {
            ..datum,
            state: Shipped { bill_of_lading_hash },
          }

        let preserved =
          list.any(
            tx.outputs,
            fn(out: Output) {
              out.address == own_input.output.address &&
              lovelace_of(out.value) >= lovelace_of(own_input.output.value) &&
              out.datum == InlineDatum(next_datum)
            },
          )

        signed_by_exporter && valid_bl && preserved
      }

      ReleaseOnDelivery -> {
        expect Shipped { .. } = datum.state
        expect Some(own_input) = find_input(tx.inputs, own_ref)
        let signed_by_buyer = list.has(tx.extra_signatories, datum.buyer)

        let oracle_price =
          extract_verified_oracle_price(
            tx.reference_inputs,
            oracle_nft_policy,
            oracle_nft_name,
            tx.validity_range,
          )

        let exporter_lovelace =
          calculate_lovelace_for_usd(datum.amount_usd_cents, oracle_price)
        let fee_lovelace = exporter_lovelace * protocol_fee_bps / 10_000
        let locked = lovelace_of(own_input.output.value)
        let exporter_paid =
          paid_to_pkh(tx.outputs, datum.exporter) >= exporter_lovelace
        let treasury_paid =
          paid_to_pkh(tx.outputs, protocol_treasury) >= fee_lovelace

        signed_by_buyer && locked >= exporter_lovelace + fee_lovelace && exporter_paid && treasury_paid
      }

      RefundExpired -> {
        let signed_by_buyer = list.has(tx.extra_signatories, datum.buyer)
        let past_deadline =
          when tx.validity_range.lower_bound.bound_type is {
            Finite(tx_start) -> tx_start > datum.deadline_posix
            _ -> False
          }
        signed_by_buyer && past_deadline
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
