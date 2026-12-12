import type {
  ProductType,
  SettlementCurrency,
  SplitBreakdown,
  StablecoinTicker,
  TradeLogistics,
} from '../types/escrow';

export const PROTOCOL_CONSTANTS = {
  BUFFER_PERCENT: 15,
  PROTOCOL_FEE_PERCENT: 1,
  MIN_UTXO_ADA: 2.0,
  ESTIMATED_TX_FEE_ADA: 0.19,
  SCRIPT_ADDRESS_PREPROD:
    'addr_test1wzf8qsvksrhe8p552lm2rxt4ekxykzt0w7ul9aqm7yz9tkqrgz8qc',
  SCRIPT_HASH_PREPROD:
    '9270419680ef93869457f6a19975cd8c4b096f77b9f2f41bf10455d8',
  TREASURY_ADDRESS_PREPROD:
    'addr_test1qr9t3k8m5n2v6c4x7z1p0w9q8r7s6t5u4v3w2x1y0z9a8b7c6d5e7c5p',
  ORACLE_POLICY_ID:
    'a89ad2381ac6dd6bad359827fc4a5ee0f5ec92f1d838e0441aac71c5',
  ORACLE_UTXO_REF:
    'c0e11feeb66e7bcba6a261994eeb675a7df9678970a8d796515c9ec789a280c5#0',
  CARDANOSCAN_MAINNET_TX: 'https://cardanoscan.io/transaction/',
  CARDANOSCAN_PREPROD_TX: 'https://preprod.cardanoscan.io/transaction/',
  CARDANOSCAN_PREPROD_ADDR: 'https://preprod.cardanoscan.io/address/',
};

const TANGIBLE_CATEGORIES = new Set(['Granos / Café', 'Metales', 'Bienes Físicos']);

export function resolveProductType(item: {
  productType?: ProductType;
  category?: string;
  logistics?: TradeLogistics;
}): ProductType {
  if (item.productType === 'TANGIBLE' || item.productType === 'ELECTRONIC') {
    return item.productType;
  }
  if (item.logistics || (item.category && TANGIBLE_CATEGORIES.has(item.category))) {
    return 'TANGIBLE';
  }
  return 'ELECTRONIC';
}

export function isTangibleProduct(item: {
  productType?: ProductType;
  category?: string;
  logistics?: TradeLogistics;
}): boolean {
  return resolveProductType(item) === 'TANGIBLE';
}

export function isStablecoinCurrency(
  currency: SettlementCurrency
): currency is StablecoinTicker {
  return currency !== 'ADA';
}

export function roundAda(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function formatAda(value: number, decimals = 2): string {
  return `${value.toLocaleString('es-ES', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ₳`;
}

export function formatToken(value: number, ticker: SettlementCurrency, decimals = 2): string {
  if (ticker === 'ADA') return formatAda(value, decimals);
  return `${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ${ticker}`;
}

export function formatUsd(value: number, decimals = 2): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} USD`;
}

export function shortenAddress(addr: string, start = 14, end = 8): string {
  if (addr.length <= start + end + 3) return addr;
  return `${addr.slice(0, start)}…${addr.slice(-end)}`;
}

export function shortenHash(hash: string, start = 10, end = 8): string {
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

export function calculateLockDeposit(amountUsd: number, adaPriceUsd: number, bufferPercent = 15) {
  const safePrice = Math.max(adaPriceUsd, 0.01);
  const baseAda = roundAda(amountUsd / safePrice);
  const bufferAda = roundAda(baseAda * (bufferPercent / 100));
  const totalLockedAda = roundAda(baseAda + bufferAda);
  return {
    baseAda,
    bufferAda,
    totalLockedAda,
  };
}

/**
 * En modo Stablecoin (USDM / USDA / USDCx), el depósito es 1:1 en USD + 1% fee de protocolo,
 * sin necesidad de colchón de volatilidad (0%), acompañado de 2.00 ADA de minUTxO reembolsable.
 */
export function calculateStablecoinLock(amountUsd: number, protocolFeePercent = 1) {
  const baseToken = roundAda(amountUsd);
  const feeToken = roundAda(amountUsd * (protocolFeePercent / 100));
  const totalLockedToken = roundAda(baseToken + feeToken);
  return {
    baseToken,
    feeToken,
    totalLockedToken,
    minUtxoAda: PROTOCOL_CONSTANTS.MIN_UTXO_ADA,
  };
}

export function calculateReleaseSplit(
  amountUsd: number,
  lockedAda: number,
  lockPriceUsd: number,
  releasePriceUsd: number,
  protocolFeePercent = 1,
  currency: SettlementCurrency = 'ADA'
): SplitBreakdown {
  if (currency !== 'ADA') {
    const workerToken = roundAda(amountUsd);
    const feeToken = roundAda(amountUsd * (protocolFeePercent / 100));
    const minUtxoRefund = PROTOCOL_CONSTANTS.MIN_UTXO_ADA;
    return {
      currency,
      oraclePriceUsd: 1.0,
      workerAda: 0,
      workerUsdValue: workerToken,
      protocolFeeAda: 0,
      protocolFeeUsdValue: feeToken,
      clientRefundAda: minUtxoRefund,
      clientRefundUsdValue: minUtxoRefund * Math.max(releasePriceUsd, 0.01),
      totalLockedAda: lockedAda,
      workerTokenAmount: workerToken,
      protocolFeeTokenAmount: feeToken,
      clientRefundMinUtxoAda: minUtxoRefund,
      priceDeltaPercent: 0,
      bufferAbsorbedFullDrop: true,
      networkFeeAda: PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
    };
  }

  const safeReleasePrice = Math.max(releasePriceUsd, 0.01);
  const targetWorkerAda = roundAda(amountUsd / safeReleasePrice);
  const targetProtocolFeeAda = roundAda(targetWorkerAda * (protocolFeePercent / 100));
  const totalNeededAda = roundAda(targetWorkerAda + targetProtocolFeeAda);

  let workerAda = targetWorkerAda;
  let protocolFeeAda = targetProtocolFeeAda;
  let clientRefundAda = roundAda(lockedAda - totalNeededAda);
  let bufferAbsorbedFullDrop = true;

  if (clientRefundAda < 0) {
    bufferAbsorbedFullDrop = false;
    protocolFeeAda = roundAda(lockedAda * (protocolFeePercent / (100 + protocolFeePercent)));
    workerAda = roundAda(Math.max(0, lockedAda - protocolFeeAda));
    clientRefundAda = 0;
  }

  const priceDeltaPercent = ((safeReleasePrice - lockPriceUsd) / lockPriceUsd) * 100;

  return {
    currency: 'ADA',
    oraclePriceUsd: safeReleasePrice,
    workerAda,
    workerUsdValue: workerAda * safeReleasePrice,
    protocolFeeAda,
    protocolFeeUsdValue: protocolFeeAda * safeReleasePrice,
    clientRefundAda,
    clientRefundUsdValue: clientRefundAda * safeReleasePrice,
    totalLockedAda: lockedAda,
    priceDeltaPercent,
    bufferAbsorbedFullDrop,
    networkFeeAda: PROTOCOL_CONSTANTS.ESTIMATED_TX_FEE_ADA,
  };
}

export function generateDeterministicHex(seed: string, length = 64): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const chars = '0123456789abcdef';
  let result = '';
  let state = Math.abs(hash) + Date.now();
  for (let i = 0; i < length; i++) {
    state = (state * 1664525 + 1013904223) >>> 0;
    result += chars[state % 16];
  }
  return result;
}

export function buildCborPreview(action: string, amountAda: number, oraclePrice: number): string {
  const tagMap: Record<string, string> = {
    Lock: '84a40081825820',
    Deliver: '84a50081825820',
    Release: '84a60081825820',
    Refund: '84a50081825820',
  };
  const prefix = tagMap[action] ?? '84a40081825820';
  const lovelaceHex = Math.round(amountAda * 1_000_000)
    .toString(16)
    .padStart(12, '0');
  const oracleHex = Math.round(oraclePrice * 1_000_000)
    .toString(16)
    .padStart(8, '0');
  return `${prefix}${lovelaceHex}1a${oracleHex}d8799f581c9a4b7e2f10c84d3a6b5e2109f8c7a6b5d4e3f2ff`;
}
