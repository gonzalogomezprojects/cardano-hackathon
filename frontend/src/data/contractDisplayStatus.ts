// Display-only state for the legacy Contracts screen. No compiled validator
// bytes, hashes, or deployed addresses are stored in the frontend.
export const DEPLOYMENT_STATUS = {
  title: "Generated from the shared blueprint during build",
  codeBytes: 0,
  address: undefined as string | undefined,
  hash: "",
};

export const LEGACY_CONTRACT_STATUSES = [
  { title: "ADA/USD escrow", status: "Use the root on-chain component" },
  { title: "Oracle and commodity demos", status: "Not part of the active on-chain MVP" },
];

export interface AikenCheckResult {
  module: string;
  title: string;
  mem: number;
  cpu: number;
}

export const AIKEN_CHECK_RESULTS_RUN = {
  version: "1.1.24",
  date: "2026-12-12",
  scenarioCount: 4,
  packageTests: 17,
  errors: 0,
  warnings: 0,
} as const;

export const AIKEN_CHECK_RESULTS: AikenCheckResult[] = [
  {
    module: "escrow",
    title: "validator_accepts_worker_delivery_and_preserves_escrow",
    mem: 146049,
    cpu: 54144570,
  },
  {
    module: "escrow",
    title: "validator_rejects_delivery_without_worker_signature",
    mem: 144620,
    cpu: 53698009,
  },
  {
    module: "escrow",
    title: "validator_rejects_refund_before_deadline",
    mem: 127104,
    cpu: 42771119,
  },
  {
    module: "escrow",
    title: "validator_accepts_usd_release_with_fresh_oracle_reference",
    mem: 358903,
    cpu: 123494269,
  },
];
