export type DealMode = 'P2P' | 'B2B' | 'B2C';

export type ProductType = 'TANGIBLE' | 'ELECTRONIC';

export type SettlementCurrency = 'ADA' | 'USDM' | 'USDA' | 'USDCx';

export type StablecoinTicker = 'USDM' | 'USDA' | 'USDCx';

export type EscrowStatus = 'LOCKED' | 'DELIVERED' | 'RELEASED' | 'REFUNDED';

export type WalletRole = 'CLIENT' | 'WORKER' | 'TREASURY';

export type AppSection =
  | 'dashboard'
  | 'create'
  | 'marketplace'
  | 'wallet'
  | 'contracts'
  | 'timeline';

export interface SplitBreakdown {
  currency: SettlementCurrency;
  oraclePriceUsd: number;
  workerAda: number;
  workerUsdValue: number;
  protocolFeeAda: number;
  protocolFeeUsdValue: number;
  clientRefundAda: number;
  clientRefundUsdValue: number;
  totalLockedAda: number;
  /** En modo Stablecoin, montos exactos en el token nativo (1:1 USD) */
  workerTokenAmount?: number;
  protocolFeeTokenAmount?: number;
  clientRefundMinUtxoAda?: number;
  priceDeltaPercent: number;
  bufferAbsorbedFullDrop: boolean;
  networkFeeAda: number;
}

export interface EscrowEventLog {
  id: string;
  action: 'Lock' | 'Deliver' | 'Release' | 'Refund';
  timestamp: string;
  actorRole: WalletRole;
  actorAddress: string;
  txHash: string;
  note: string;
  oraclePriceAtAction?: number;
}

export interface TradeLogistics {
  commodityType: 'Granos / Café' | 'Metales' | 'Bienes Físicos';
  quantityLabel: string;
  incoterm: 'FOB' | 'CIF' | 'DAP';
  originCountry: string;
  destinationCountry: string;
  /** Visible únicamente para las wallets propietarias del contrato (Cliente o Proveedor) */
  privateOriginAddress: string;
  /** Visible únicamente para las wallets propietarias del contrato (Cliente o Proveedor) */
  privateDestinationAddress: string;
  /** Hash criptográfico almacenado en el Datum on-chain sin exponer direcciones físicas */
  encryptedAddressHash: string;
}

export interface EscrowAgreement {
  id: string;
  title: string;
  description: string;
  mode: DealMode;
  productType?: ProductType;
  category: string;
  currency: SettlementCurrency;
  status: EscrowStatus;
  amountUsd: number;
  bufferPercent: number; // 15% para ADA, 0% para Stablecoin
  protocolFeePercent: number; // 1%
  lockPriceUsd: number;
  lockedAda: number;
  /** Monto bloqueado en token nativo si currency es USDM / USDA / USDCx */
  lockedTokenAmount?: number;
  baseAdaAtLock: number;
  bufferAdaAtLock: number;
  clientAddress: string;
  clientLabel: string;
  workerAddress: string;
  workerLabel: string;
  scriptAddress: string;
  utxoRef: string;
  createdAt: string;
  deadlineIso: string;
  logistics?: TradeLogistics;
  deliveryUrl?: string;
  deliveryHash?: string;
  deliveredAt?: string;
  settlement?: SplitBreakdown;
  settledAt?: string;
  txHashes: {
    lock: string;
    deliver?: string;
    release?: string;
    refund?: string;
  };
  /** True cuando el contrato fue firmado y enviado a la blockchain real de Cardano Preprod */
  onChainPreprod?: boolean;
  /** Dirección de tesorería usada en el Datum real de Preprod */
  treasuryAddress?: string;
  /** TxHash del Reference Script (CIP-33) usado en Cardano Preprod */
  refScriptTxHash?: string;
  events: EscrowEventLog[];
}

export interface WalletAccount {
  id: string;
  role: WalletRole;
  name: string;
  subtitle: string;
  address: string;
  pubKeyHash: string;
  balanceAda: number;
  stablecoins: Record<StablecoinTicker, number>;
}

export interface WalletTxHistoryItem {
  id: string;
  txHash: string;
  action: 'Lock' | 'Deliver' | 'Release' | 'Refund' | 'Faucet';
  agreementId?: string;
  agreementTitle?: string;
  amountDeltaAda: number;
  amountDeltaToken?: number;
  currency?: SettlementCurrency;
  timestamp: string;
  role: WalletRole;
  network: 'Preprod Testnet';
}

export interface PendingTxOutput {
  label: string;
  address: string;
  amountAda: number;
  tokenAmount?: number;
  tokenTicker?: StablecoinTicker;
  usdEquivalent?: number;
  kind: 'script' | 'worker' | 'treasury' | 'client';
}

export interface PendingTxRequest {
  id: string;
  action: 'Lock' | 'Deliver' | 'Release' | 'Refund';
  requiredRole: WalletRole;
  title: string;
  summary: string;
  agreementId?: string;
  networkFeeAda: number;
  oraclePriceUsd: number;
  validityRangeLabel: string;
  outputs: PendingTxOutput[];
  datumJson: Record<string, unknown>;
  cborPreviewHex: string;
  onConfirm: (externalTxHash?: string) => void;
}

export interface OracleSnapshot {
  priceUsd: number;
  previousPriceUsd?: number;
  lastDirection?: 'up' | 'down' | 'flat';
  tickCount?: number;
  isRealtimeStream?: boolean;
  recentHistory?: number[];
  change24hPercent: number;
  source: string;
  updatedAt: string;
  oracleUtxoRef: string;
  oraclePolicyId: string;
  isLiveApi: boolean;
}

export interface MarketplaceListing {
  id: string;
  title: string;
  providerName: string;
  providerRole: string;
  avatarUrl: string;
  mode: DealMode;
  productType?: ProductType;
  category: string;
  priceUsd: number;
  deliveryDays: number;
  completedEscrows: number;
  workerAddress: string;
  deliverables: string[];
  description: string;
  createdAt?: string;
  logistics?: TradeLogistics;
}

export interface SourceCodeFile {
  id: string;
  path: string;
  group: 'On-chain (Aiken)' | 'Off-chain (MeshJS + Oráculo)' | 'Tests (Aiken & Yaci)';
  language: 'aiken' | 'typescript' | 'toml' | 'json';
  summary: string;
  content: string;
}

export interface ExternalCip30Wallet {
  key: string;
  name: string;
  icon?: string;
  apiVersion?: string;
}
