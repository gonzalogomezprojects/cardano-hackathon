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

export const AIKEN_CHECK_RESULTS: never[] = [];
