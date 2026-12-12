import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Laptop,
  Lock,
  Package,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Shield,
  Undo2,
} from 'lucide-react';
import type {
  DealMode,
  EscrowAgreement,
  EscrowStatus,
  OracleSnapshot,
  WalletAccount,
} from '../types/escrow';
import {
  PROTOCOL_CONSTANTS,
  calculateReleaseSplit,
  formatAda,
  formatToken,
  formatUsd,
  generateDeterministicHex,
  isStablecoinCurrency,
  isTangibleProduct,
  shortenAddress,
  shortenHash,
} from '../data/escrowMath';
import { AdaIcon } from './AdaIcon';
import { AnimatedAdaPrice, LiveOracleSonar } from './AnimatedAdaPrice';
import { TangibleProductLabelModal } from './TangibleProductLabelModal';

interface EscrowDashboardViewProps {
  agreements: EscrowAgreement[];
  selectedAgreementId: string | null;
  onSelectAgreement: (id: string) => void;
  oracle: OracleSnapshot;
  simulatedShockPercent: number;
  onSetSimulatedShock: (pct: number) => void;
  onRefreshOracle: () => void;
  isRefreshingOracle: boolean;
  isWalletConnected: boolean;
  activeAccount: WalletAccount;
  onOpenWalletPlugin: () => void;
  onNavigateCreate: () => void;
  onTriggerDeliver: (agreement: EscrowAgreement, deliveryUrl: string, deliveryHash: string) => void;
  onTriggerRelease: (agreement: EscrowAgreement) => void;
  onTriggerRefund: (agreement: EscrowAgreement) => void;
  onSimulateExpireDeadline: (agreementId: string) => void;
}

const STATUS_LABELS: Record<EscrowStatus, string> = {
  LOCKED: 'Bloqueado',
  DELIVERED: 'Entregado',
  RELEASED: 'Liquidado',
  REFUNDED: 'Reembolsado',
};

const SHOCK_PRESETS = [
  { label: '-12%', value: -12 },
  { label: '-6%', value: -6 },
  { label: 'Mercado real', value: 0 },
  { label: '+10%', value: 10 },
  { label: '+20%', value: 20 },
];

export function EscrowDashboardView({
  agreements,
  selectedAgreementId,
  onSelectAgreement,
  oracle,
  simulatedShockPercent,
  onSetSimulatedShock,
  onRefreshOracle,
  isRefreshingOracle,
  isWalletConnected,
  activeAccount,
  onOpenWalletPlugin,
  onNavigateCreate,
  onTriggerDeliver,
  onTriggerRelease,
  onTriggerRefund,
  onSimulateExpireDeadline,
}: EscrowDashboardViewProps) {
  const [modeFilter, setModeFilter] = useState<'ALL' | DealMode>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | 'ADA' | 'STABLE'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EscrowStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPrivateAddresses, setShowPrivateAddresses] = useState(false);
  const [labelAgreement, setLabelAgreement] = useState<EscrowAgreement | null>(null);
  const [deliveryUrlInput, setDeliveryUrlInput] = useState(
    'https://github.com/ada-escrow/entregable-verificado/releases/tag/v1.0'
  );

  const filteredAgreements = useMemo(() => {
    return agreements.filter((ag) => {
      if (modeFilter !== 'ALL' && ag.mode !== modeFilter) return false;
      if (currencyFilter === 'ADA' && ag.currency !== 'ADA') return false;
      if (currencyFilter === 'STABLE' && ag.currency === 'ADA') return false;
      if (statusFilter !== 'ALL' && ag.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ag.title.toLowerCase().includes(q) ||
          ag.id.toLowerCase().includes(q) ||
          ag.workerLabel.toLowerCase().includes(q) ||
          ag.clientLabel.toLowerCase().includes(q) ||
          ag.category.toLowerCase().includes(q) ||
          ag.currency.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [agreements, modeFilter, currencyFilter, statusFilter, searchQuery]);

  const selectedAgreement =
    agreements.find((a) => a.id === selectedAgreementId) ??
    filteredAgreements[0] ??
    agreements[0] ??
    null;

  // Aggregate KPIs
  const totalLockedAda = useMemo(
    () =>
      agreements
        .filter((a) => a.status === 'LOCKED' || a.status === 'DELIVERED')
        .reduce((sum, a) => sum + a.lockedAda, 0),
    [agreements]
  );

  const totalVolumeUsd = useMemo(
    () => agreements.reduce((sum, a) => sum + a.amountUsd, 0),
    [agreements]
  );

  const activeCount = useMemo(
    () => agreements.filter((a) => a.status === 'LOCKED' || a.status === 'DELIVERED').length,
    [agreements]
  );

  const estimatedFeeSavingsUsd = useMemo(
    () => totalVolumeUsd * 0.14,
    [totalVolumeUsd]
  );

  const liveSplitPreview = useMemo(() => {
    if (!selectedAgreement) return null;
    if (selectedAgreement.settlement) return selectedAgreement.settlement;
    return calculateReleaseSplit(
      selectedAgreement.amountUsd,
      selectedAgreement.lockedAda,
      selectedAgreement.lockPriceUsd,
      oracle.priceUsd,
      selectedAgreement.protocolFeePercent,
      selectedAgreement.currency
    );
  }, [selectedAgreement, oracle.priceUsd]);

  const isSelectedExpired = selectedAgreement
    ? new Date(selectedAgreement.deadlineIso).getTime() < Date.now()
    : false;

  const isContractOwner = Boolean(
    selectedAgreement &&
      isWalletConnected &&
      (activeAccount.address === selectedAgreement.clientAddress ||
        activeAccount.address === selectedAgreement.workerAddress)
  );

  const ownerRoleLabel =
    selectedAgreement && activeAccount.address === selectedAgreement.clientAddress
      ? 'Cliente (Comprador)'
      : 'Trabajador / Exportador';

  const handleDeliverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement || !deliveryUrlInput.trim()) return;
    const computedHash = `sha256:${generateDeterministicHex(
      `${selectedAgreement.id}-${deliveryUrlInput.trim()}`,
      64
    )}`;
    onTriggerDeliver(selectedAgreement, deliveryUrlInput.trim(), computedHash);
  };

  return (
    <div className="space-y-10">
      {/* Editorial Hero + Live Oracle Card */}
      <section className="grid grid-cols-1 gap-8 border-b border-[#EBEBEB] pb-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs font-semibold text-[#456AC3]">
            Cardano Preprod · Plutus V3 (Aiken) · P2P, B2B y B2C
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#222222] md:text-[38px] md:leading-[1.12]">
            Acuerdos pactados en USD, liquidados en ADA sin riesgo de volatilidad
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-[#6A6A6A]">
            En Cardano las stablecoins tienen baja liquidez en DEXs y los usuarios operan con ADA nativo. ADA Escrow bloquea el equivalente en ADA más un colchón del 15% (o stablecoins USDM/USDA/USDCx 1:1) y, al aprobar la entrega, el validador Aiken ejecuta un split atómico de 3 salidas: 100% USD al proveedor, 1% al protocolo y devolución automática del sobrante al cliente.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onNavigateCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-[#456AC3] px-5 py-3 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Crear Acuerdo Escrow
            </button>
            <a
              href={`${PROTOCOL_CONSTANTS.CARDANOSCAN_PREPROD_ADDR}${PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#222222] bg-white px-5 py-3 text-sm font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors"
            >
              Ver validador en Cardanoscan
              <ExternalLink className="h-3.5 w-3.5 text-[#6A6A6A]" />
            </a>
          </div>
        </div>

        {/* Right: Floating Oracle Reference Input + Volatility Stress Tester */}
        <div className="lg:col-span-5 rounded-2xl border border-[#DDDDDD] bg-white p-6 shadow-[0_6px_16px_rgba(0,0,0,0.08)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#6A6A6A]">
              Oráculo Reference Input (CIP-31)
            </p>
            <button
              type="button"
              onClick={onRefreshOracle}
              disabled={isRefreshingOracle}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#222222] underline underline-offset-2 hover:text-[#456AC3] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshingOracle ? 'animate-spin' : ''}`}
              />
              Actualizar feed
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <AdaIcon className="h-7 w-7 shrink-0" />
              <AnimatedAdaPrice
                priceUsd={oracle.priceUsd}
                decimals={4}
                recentHistory={oracle.recentHistory}
                showSparkline
                className="font-mono text-3xl font-bold tabular-nums text-[#222222]"
              />
            </div>
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                oracle.change24hPercent >= 0 ? 'text-[#008A05]' : 'text-[#C13515]'
              }`}
            >
              {oracle.change24hPercent >= 0 ? '+' : ''}
              {oracle.change24hPercent.toFixed(2)}% (24h)
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6A6A6A]">
            <span className="inline-flex items-center gap-2">
              <LiveOracleSonar
                active={simulatedShockPercent === 0 && (oracle.isRealtimeStream || oracle.isLiveApi)}
                tone={oracle.isRealtimeStream ? 'emerald' : 'blue'}
                label={
                  simulatedShockPercent !== 0
                    ? oracle.source
                    : oracle.isRealtimeStream
                      ? 'Escuchando en vivo'
                      : oracle.source
                }
              />
              <span className="font-mono tabular-nums text-[11px]">
                ·{' '}
                {new Date(oracle.updatedAt).toLocaleTimeString('es-ES', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            </span>
            <span className="font-mono text-[11px]">
              UTxO {shortenHash(oracle.oracleUtxoRef, 10, 6)}
            </span>
          </div>

          <div className="mt-5 border-t border-[#EBEBEB] pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#222222]">
                Simulador de choque ADA/USD
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#456AC3]">
                {simulatedShockPercent === 0
                  ? 'Sin ajuste'
                  : `${simulatedShockPercent > 0 ? '+' : ''}${simulatedShockPercent}%`}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6A6A6A]">
              Mueve el precio del oráculo para comprobar en vivo cómo el split protege el pago en USD.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SHOCK_PRESETS.map((preset) => {
                const active = simulatedShockPercent === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onSetSimulatedShock(preset.value)}
                    className={`rounded-full px-3 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#222222] text-white'
                        : 'border border-[#DDDDDD] bg-white text-[#222222] hover:border-[#222222]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Quiet KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-5">
          <p className="text-xs font-medium text-[#6A6A6A]">TVL bloqueado en contrato</p>
          <p className="mt-2 inline-flex items-center gap-2 font-mono text-2xl font-bold tabular-nums text-[#222222]">
            <AdaIcon className="h-5 w-5" />
            <span>{formatAda(totalLockedAda, 2)}</span>
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-[#6A6A6A]">
            ≈ {formatUsd(totalLockedAda * oracle.priceUsd, 2)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-5">
          <p className="text-xs font-medium text-[#6A6A6A]">Acuerdos en curso</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#222222]">
            {activeCount} activos
          </p>
          <p className="mt-1 text-xs text-[#6A6A6A]">
            {agreements.length} contratos totales registrados
          </p>
        </div>

        <div className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-5">
          <p className="text-xs font-medium text-[#6A6A6A]">Fee protocolo vs. Web2</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#008A05]">
            1.0% fijo
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-[#6A6A6A]">
            Ahorro estimado: {formatUsd(estimatedFeeSavingsUsd, 0)} vs. 15%
          </p>
        </div>

        <div className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-5">
          <p className="text-xs font-medium text-[#6A6A6A]">Colchón de volatilidad</p>
          <p className="mt-2 inline-flex items-center gap-2 font-mono text-2xl font-bold tabular-nums text-[#222222]">
            <AdaIcon className="h-5 w-5" />
            <span>+15.0% ADA</span>
          </p>
          <p className="mt-1 text-xs text-[#6A6A6A]">
            Absorbe caídas hasta -13.0% sin pérdidas
          </p>
        </div>
      </section>

      {/* Main Split Workspace: Agreements Table (Left) + Floating Inspector & Settlement Card (Right) */}
      <section className="grid grid-cols-1 gap-8 xl:grid-cols-12 xl:items-start">
        {/* Left: Table & Filters */}
        <div className="xl:col-span-7 flex flex-col rounded-2xl border border-[#EBEBEB] bg-white overflow-hidden">
          <div className="border-b border-[#EBEBEB] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#222222]">
                  Acuerdos Escrow Activos
                </h2>
                <p className="text-xs text-[#6A6A6A]">
                  Selecciona un contrato para inspeccionar su Datum, simular el split o firmar una acción.
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6A6A6A]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar acuerdo o actor…"
                  className="w-full rounded-full border border-[#DDDDDD] bg-white py-2 pl-8 pr-3 text-xs text-[#222222] placeholder:text-[#6A6A6A] focus:border-[#222222] focus:outline-none"
                />
              </div>
            </div>

            {/* Functional Filter Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1 rounded-full bg-[#F7F7F7] p-1 border border-[#EBEBEB]">
                {(['ALL', 'P2P', 'B2B', 'B2C'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      modeFilter === m
                        ? 'bg-[#222222] text-white'
                        : 'text-[#6A6A6A] hover:text-[#222222]'
                    }`}
                  >
                    {m === 'ALL' ? 'Todos' : m}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 rounded-full bg-[#F7F7F7] p-1 border border-[#EBEBEB]">
                {(['ALL', 'ADA', 'STABLE'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrencyFilter(c)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      currencyFilter === c
                        ? 'bg-[#222222] text-white'
                        : 'text-[#6A6A6A] hover:text-[#222222]'
                    }`}
                  >
                    {c === 'ALL' ? (
                      'Moneda: Todas'
                    ) : c === 'ADA' ? (
                      <span className="inline-flex items-center gap-1">
                        <AdaIcon className="h-3.5 w-3.5" />
                        <span>ADA</span>
                      </span>
                    ) : (
                      'Stablecoin'
                    )}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 rounded-full bg-[#F7F7F7] p-1 border border-[#EBEBEB] overflow-x-auto max-w-full">
                {(['ALL', 'LOCKED', 'DELIVERED', 'RELEASED', 'REFUNDED'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === s
                        ? 'bg-[#222222] text-white'
                        : 'text-[#6A6A6A] hover:text-[#222222]'
                    }`}
                  >
                    {s === 'ALL' ? 'Estado: Todos' : STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredAgreements.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <p className="text-sm font-semibold text-[#222222]">
                No hay acuerdos que coincidan con los filtros actuales.
              </p>
              <p className="mt-1 text-xs text-[#6A6A6A]">
                Ajusta los filtros o crea un nuevo contrato de garantía en Cardano Preprod.
              </p>
              <button
                type="button"
                onClick={() => {
                  setModeFilter('ALL');
                  setCurrencyFilter('ALL');
                  setStatusFilter('ALL');
                  setSearchQuery('');
                }}
                className="mt-4 rounded-xl border border-[#222222] px-4 py-2 text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
              >
                Restablecer filtros
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EBEBEB] bg-[#F7F7F7] text-[#6A6A6A]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Acuerdo</th>
                    <th className="px-3 py-3 font-semibold">Tipo / Moneda</th>
                    <th className="px-3 py-3 font-semibold text-right">Pactado USD</th>
                    <th className="px-3 py-3 font-semibold text-right">Fondeo</th>
                    <th className="px-5 py-3 font-semibold text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBEBEB]">
                  {filteredAgreements.map((ag) => {
                    const isSelected = selectedAgreement?.id === ag.id;
                    const expired =
                      ag.status === 'LOCKED' &&
                      new Date(ag.deadlineIso).getTime() < Date.now();
                    const stable = isStablecoinCurrency(ag.currency);
                    return (
                      <tr
                        key={ag.id}
                        onClick={() => onSelectAgreement(ag.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#EEF2FB]'
                            : 'hover:bg-[#F7F7F7]'
                        }`}
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-[#222222] line-clamp-1">
                              {ag.title}
                            </p>
                            {isTangibleProduct(ag) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectAgreement(ag.id);
                                  setLabelAgreement(ag);
                                }}
                                title="Imprimir etiqueta QR de Cardanoscan para este producto tangible"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#DDDDDD] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#456AC3] hover:border-[#456AC3] hover:bg-[#EEF2FB] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                              >
                                <QrCode className="h-3 w-3" />
                                Etiqueta QR
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6A6A6A]">
                            <span className="font-mono">{ag.id}</span> ·{' '}
                            <span
                              className={
                                isTangibleProduct(ag)
                                  ? 'font-medium text-[#456AC3]'
                                  : 'text-[#6A6A6A]'
                              }
                            >
                              {isTangibleProduct(ag) ? 'Tangible' : 'Electrónico'}
                            </span>
                            {ag.onChainPreprod ? (
                              <>
                                {' '}·{' '}
                                <span className="font-semibold text-[#008A05]">Preprod real</span>
                              </>
                            ) : null}{' '}
                            · {ag.workerLabel}
                            {ag.logistics
                              ? ` · ${ag.logistics.originCountry} → ${ag.logistics.destinationCountry}`
                              : ''}
                          </p>
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          <span className="text-[#6A6A6A]">{ag.mode}</span>
                          <span className="mx-1 text-[#DDDDDD]">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono font-semibold ${
                              stable ? 'text-[#008A05]' : 'text-[#222222]'
                            }`}
                          >
                            {!stable && <AdaIcon className="h-3.5 w-3.5" />}
                            <span>{ag.currency}</span>
                          </span>
                        </td>
                        <td className="px-3 py-4 text-right font-mono font-semibold tabular-nums text-[#222222] whitespace-nowrap">
                          ${ag.amountUsd.toLocaleString('en-US')}
                        </td>
                        <td className="px-3 py-4 text-right font-mono tabular-nums text-[#6A6A6A] whitespace-nowrap">
                          {stable ? (
                            formatToken(ag.lockedTokenAmount ?? ag.amountUsd * 1.01, ag.currency, 1)
                          ) : (
                            <span className="inline-flex items-center justify-end gap-1">
                              <AdaIcon className="h-3.5 w-3.5" />
                              <span>{formatAda(ag.lockedAda, 1)}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              ag.status === 'RELEASED'
                                ? 'text-[#008A05]'
                                : ag.status === 'DELIVERED'
                                  ? 'text-[#222222]'
                                  : ag.status === 'REFUNDED'
                                    ? 'text-[#C13515]'
                                    : expired
                                      ? 'text-[#C13515]'
                                      : 'text-[#B45309]'
                            }`}
                          >
                            {expired ? 'Vencido · Refund' : STATUS_LABELS[ag.status]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Floating Agreement Inspector, Live 3-Output Split & Action Panel */}
        <div className="xl:col-span-5 xl:sticky xl:top-24 rounded-2xl border border-[#DDDDDD] bg-white p-6 shadow-[0_6px_16px_rgba(0,0,0,0.08)]">
          {!selectedAgreement || !liveSplitPreview ? (
            <div className="py-12 text-center text-sm text-[#6A6A6A]">
              Selecciona un acuerdo para ver su liquidación y acciones on-chain.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Agreement Header */}
              <div className="border-b border-[#EBEBEB] pb-4">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6A6A6A]">
                  <span className="font-mono">
                    {selectedAgreement.id} · {selectedAgreement.mode} ·{' '}
                    {isTangibleProduct(selectedAgreement) ? 'Producto tangible' : 'Electrónico'}
                  </span>
                  <span
                    className={`font-semibold ${
                      selectedAgreement.status === 'RELEASED'
                        ? 'text-[#008A05]'
                        : selectedAgreement.status === 'DELIVERED'
                          ? 'text-[#222222]'
                          : selectedAgreement.status === 'REFUNDED'
                            ? 'text-[#C13515]'
                            : isSelectedExpired
                              ? 'text-[#C13515]'
                              : 'text-[#B45309]'
                    }`}
                  >
                    {isSelectedExpired && selectedAgreement.status === 'LOCKED'
                      ? 'Plazo Vencido'
                      : STATUS_LABELS[selectedAgreement.status]}
                  </span>
                </div>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#222222]">
                  {selectedAgreement.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6A6A6A]">
                  {selectedAgreement.description}
                </p>
              </div>

              {/* 4-Step Progress Bar */}
              <div className="grid grid-cols-4 gap-2 text-[11px]">
                {[
                  {
                    step: '1. Lock',
                    done: true,
                  },
                  {
                    step: '2. Entrega',
                    done:
                      selectedAgreement.status === 'DELIVERED' ||
                      selectedAgreement.status === 'RELEASED',
                  },
                  {
                    step: '3. Release',
                    done: selectedAgreement.status === 'RELEASED',
                  },
                  {
                    step: '4. Refund',
                    done: selectedAgreement.status === 'REFUNDED',
                  },
                ].map((s) => (
                  <div
                    key={s.step}
                    className={`border-t-2 pt-2 font-semibold ${
                      s.done
                        ? 'border-[#456AC3] text-[#222222]'
                        : 'border-[#EBEBEB] text-[#6A6A6A]'
                    }`}
                  >
                    {s.step}
                  </div>
                ))}
              </div>

              {/* Contract Parameters */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-[#EBEBEB] py-4 text-xs">
                <div>
                  <p className="text-[#6A6A6A]">Monto pactado ({selectedAgreement.currency})</p>
                  <p className="mt-0.5 font-mono font-bold tabular-nums text-[#222222]">
                    {formatUsd(selectedAgreement.amountUsd, 2)}
                  </p>
                </div>
                <div>
                  <p className="text-[#6A6A6A]">
                    {isStablecoinCurrency(selectedAgreement.currency)
                      ? `Depositado (${selectedAgreement.currency} + minUTxO)`
                      : 'Depositado (Base + 15%)'}
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono font-bold tabular-nums text-[#222222]">
                    {isStablecoinCurrency(selectedAgreement.currency) ? (
                      <>
                        <span>
                          {formatToken(
                            selectedAgreement.lockedTokenAmount ?? selectedAgreement.amountUsd * 1.01,
                            selectedAgreement.currency,
                            2
                          )}{' '}
                          + 2
                        </span>
                        <AdaIcon className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        <AdaIcon className="h-3.5 w-3.5" />
                        <span>{formatAda(selectedAgreement.lockedAda, 2)}</span>
                      </>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[#6A6A6A]">
                    {isStablecoinCurrency(selectedAgreement.currency)
                      ? 'Paridad de contrato'
                      : 'Precio ADA al Lock'}
                  </p>
                  <div className="mt-0.5 font-mono tabular-nums text-[#222222]">
                    {isStablecoinCurrency(selectedAgreement.currency) ? (
                      `1 ${selectedAgreement.currency} = $1.0000 USD`
                    ) : (
                      <AnimatedAdaPrice
                        priceUsd={selectedAgreement.lockPriceUsd}
                        decimals={4}
                        frozen
                        showFrozenLabel
                        className="font-mono text-xs font-semibold tabular-nums text-[#222222]"
                      />
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-[#6A6A6A]">Deadline (validity_range)</p>
                  <p className="mt-0.5 font-mono tabular-nums text-[#222222]">
                    {new Date(selectedAgreement.deadlineIso).toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <div>
                  <p className="text-[#6A6A6A]">Cliente</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#222222]">
                    {shortenAddress(selectedAgreement.clientAddress, 10, 5)}
                  </p>
                </div>
                <div>
                  <p className="text-[#6A6A6A]">Trabajador / Proveedor</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#222222]">
                    {shortenAddress(selectedAgreement.workerAddress, 10, 5)}
                  </p>
                </div>
              </div>

              {/* Printable Cardanoscan QR Label Banner for Tangible Products */}
              {isTangibleProduct(selectedAgreement) ? (
                <div className="rounded-xl border border-[#456AC3]/30 bg-[#EEF2FB]/70 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#456AC3] text-white">
                        <Package className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#222222]">
                          Etiqueta física QR · Operación macheada
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#484848]">
                          Imprime el sello con el código QR del{' '}
                          <strong className="text-[#222222]">Transaction Hash</strong> en{' '}
                          <span className="font-mono text-[#456AC3]">cardanoscan.io</span> para adherirlo al producto pactado y escanearlo desde cualquier teléfono.
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLabelAgreement(selectedAgreement)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#456AC3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                  >
                    <Printer className="h-4 w-4" />
                    Imprimir o descargar etiqueta QR (Cardanoscan)
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-[#6A6A6A]">
                  <Laptop className="h-3.5 w-3.5 text-[#222222] shrink-0" />
                  <span>
                    Producto / servicio electrónico · Entregable digital verificado por hash SHA-256 (sin etiqueta física).
                  </span>
                </div>
              )}

              {/* International Trade Logistics & Owner-Only Private Addresses */}
              {selectedAgreement.logistics && (
                <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#222222]">
                      <Globe className="h-3.5 w-3.5 text-[#456AC3] shrink-0" />
                      Envío Internacional · {selectedAgreement.logistics.originCountry} →{' '}
                      {selectedAgreement.logistics.destinationCountry}
                    </span>
                    <span className="font-mono text-[11px] text-[#6A6A6A]">
                      {selectedAgreement.logistics.incoterm} · {selectedAgreement.logistics.commodityType}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#6A6A6A]">
                    Mercancía: <strong className="font-medium text-[#222222]">{selectedAgreement.logistics.quantityLabel}</strong>
                  </p>

                  <div className="border-t border-[#EBEBEB] pt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#222222]">
                        <Lock className="h-3.5 w-3.5 text-[#008A05] shrink-0" />
                        Direcciones exactas (solo propietarios)
                      </span>
                      {isContractOwner ? (
                        <button
                          type="button"
                          onClick={() => setShowPrivateAddresses((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#222222] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer"
                        >
                          {showPrivateAddresses ? (
                            <>
                              <EyeOff className="h-3 w-3" />
                              Ocultar
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" />
                              Descifrar ({ownerRoleLabel})
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onOpenWalletPlugin}
                          className="text-[11px] font-semibold text-[#B45309] underline underline-offset-2 hover:text-[#222222] cursor-pointer"
                        >
                          Cambiar a wallet propietaria
                        </button>
                      )}
                    </div>

                    {isContractOwner && showPrivateAddresses ? (
                      <div className="space-y-2 rounded-xl border border-[#008A05]/25 bg-[#F0FDF4] p-3 text-[11px]">
                        <div>
                          <p className="font-semibold text-[#6A6A6A]">
                            Dirección de origen ({selectedAgreement.logistics.originCountry}):
                          </p>
                          <p className="mt-0.5 text-[#222222]">
                            {selectedAgreement.logistics.privateOriginAddress}
                          </p>
                        </div>
                        <div className="border-t border-[#008A05]/15 pt-2">
                          <p className="font-semibold text-[#6A6A6A]">
                            Dirección de destino ({selectedAgreement.logistics.destinationCountry}):
                          </p>
                          <p className="mt-0.5 text-[#222222]">
                            {selectedAgreement.logistics.privateDestinationAddress}
                          </p>
                        </div>
                        <p className="pt-1 font-mono text-[10px] font-medium text-[#008A05]">
                          Autorizado vía CIP-30 · Propietario: {ownerRoleLabel}
                        </p>
                      </div>
                    ) : isContractOwner ? (
                      <p className="text-[11px] text-[#6A6A6A]">
                        Tu wallet está verificada como propietaria ({ownerRoleLabel}). Pulsa{' '}
                        <strong className="text-[#222222]">Descifrar</strong> para revelar las direcciones de origen y destino.
                      </p>
                    ) : (
                      <div className="space-y-1.5 rounded-xl border border-[#B45309]/25 bg-[#FFFBEB] p-3 text-[11px]">
                        <p className="font-mono text-[#6A6A6A]">
                          Origen ({selectedAgreement.logistics.originCountry}): ••••••••••••••••••••••
                        </p>
                        <p className="font-mono text-[#6A6A6A]">
                          Destino ({selectedAgreement.logistics.destinationCountry}): ••••••••••••••••••••••
                        </p>
                        <p className="pt-1 text-[#B45309]">
                          Acceso restringido: solo la wallet del Cliente o del Proveedor propietario puede descifrar estas direcciones.
                        </p>
                      </div>
                    )}

                    <p className="truncate font-mono text-[10.5px] text-[#6A6A6A]">
                      Hash on-chain: {selectedAgreement.logistics.encryptedAddressHash}
                    </p>
                  </div>
                </div>
              )}

              {/* Delivery Evidence (when delivered or released) */}
              {selectedAgreement.deliveryUrl && (
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-[#222222]">Evidencia de entrega on-chain</p>
                  <p className="truncate font-mono text-[11px] text-[#222222] underline underline-offset-2">
                    {selectedAgreement.deliveryUrl}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[#6A6A6A]">
                    {selectedAgreement.deliveryHash}
                  </p>
                </div>
              )}

              {/* 3-Output Automatic Split Breakdown */}
              {selectedAgreement.status !== 'REFUNDED' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#222222]">
                      {selectedAgreement.status === 'RELEASED'
                        ? `Liquidación ejecutada (${selectedAgreement.currency})`
                        : isStablecoinCurrency(selectedAgreement.currency)
                          ? `Liquidación directa en ${selectedAgreement.currency} (1:1 USD)`
                          : 'Vista previa del Split Aiken (precio actual)'}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#222222]">
                      {isStablecoinCurrency(selectedAgreement.currency) ? (
                        `1 ${selectedAgreement.currency} = $1.00`
                      ) : selectedAgreement.status === 'RELEASED' ||
                        Boolean(selectedAgreement.settlement) ? (
                        <AnimatedAdaPrice
                          priceUsd={liveSplitPreview.oraclePriceUsd}
                          decimals={4}
                          frozen
                          showFrozenLabel
                          suffix="USD/ADA"
                          className="font-mono text-xs font-semibold tabular-nums text-[#222222]"
                        />
                      ) : (
                        <AnimatedAdaPrice
                          priceUsd={liveSplitPreview.oraclePriceUsd}
                          decimals={4}
                          showSonar
                          isListening={
                            simulatedShockPercent === 0 &&
                            (oracle.isRealtimeStream || oracle.isLiveApi)
                          }
                          suffix="USD/ADA"
                          className="font-mono text-xs font-semibold tabular-nums text-[#222222]"
                        />
                      )}
                    </span>
                  </div>

                  <div className="divide-y divide-[#EBEBEB] rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] text-xs">
                    <div className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="font-semibold text-[#222222]">
                          1. Trabajador ({selectedAgreement.workerLabel})
                        </p>
                        <p className="text-[11px] text-[#6A6A6A]">
                          {isStablecoinCurrency(selectedAgreement.currency)
                            ? `100% del monto en ${selectedAgreement.currency} sin volatilidad`
                            : 'Pago protegido en USD sin pérdida por volatilidad'}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="inline-flex items-center justify-end gap-1 font-bold text-[#008A05]">
                          {isStablecoinCurrency(selectedAgreement.currency) ? (
                            formatToken(
                              liveSplitPreview.workerTokenAmount ?? selectedAgreement.amountUsd,
                              selectedAgreement.currency,
                              2
                            )
                          ) : (
                            <>
                              <AdaIcon className="h-3.5 w-3.5" />
                              <span>{formatAda(liveSplitPreview.workerAda, 2)}</span>
                            </>
                          )}
                        </p>
                        <p className="text-[11px] text-[#6A6A6A]">
                          {formatUsd(liveSplitPreview.workerUsdValue, 2)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="font-semibold text-[#222222]">
                          2. Tesorería Protocolo (1% fee)
                        </p>
                        <p className="text-[11px] text-[#6A6A6A]">
                          Vs. 10–20% en plataformas freelance tradicionales
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="inline-flex items-center justify-end gap-1 font-bold text-[#222222]">
                          {isStablecoinCurrency(selectedAgreement.currency) ? (
                            formatToken(
                              liveSplitPreview.protocolFeeTokenAmount ??
                                selectedAgreement.amountUsd * 0.01,
                              selectedAgreement.currency,
                              2
                            )
                          ) : (
                            <>
                              <AdaIcon className="h-3.5 w-3.5" />
                              <span>{formatAda(liveSplitPreview.protocolFeeAda, 2)}</span>
                            </>
                          )}
                        </p>
                        <p className="text-[11px] text-[#6A6A6A]">
                          {formatUsd(liveSplitPreview.protocolFeeUsdValue, 2)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="font-semibold text-[#222222]">
                          {isStablecoinCurrency(selectedAgreement.currency)
                            ? '3. Retorno minUTxO al Cliente'
                            : '3. Reembolso de colchón al Cliente'}
                        </p>
                        <p className="text-[11px] text-[#6A6A6A]">
                          {isStablecoinCurrency(selectedAgreement.currency)
                            ? 'Devuelve los 2.00 ADA de custodia del UTxO'
                            : liveSplitPreview.priceDeltaPercent >= 0
                              ? `ADA subió +${liveSplitPreview.priceDeltaPercent.toFixed(1)}%: mayor retorno al cliente`
                              : `ADA cayó ${liveSplitPreview.priceDeltaPercent.toFixed(1)}%: absorbido por el colchón del 15%`}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="inline-flex items-center justify-end gap-1 font-bold text-[#222222]">
                          <AdaIcon className="h-3.5 w-3.5" />
                          <span>{formatAda(liveSplitPreview.clientRefundAda, 2)}</span>
                        </p>
                        <p className="text-[11px] text-[#6A6A6A]">
                          {formatUsd(liveSplitPreview.clientRefundUsdValue, 2)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Interactive Action Area by Contract State */}
              {selectedAgreement.status === 'LOCKED' && !isSelectedExpired && (
                <div className="space-y-3 border-t border-[#EBEBEB] pt-4">
                  <form onSubmit={handleDeliverSubmit} className="space-y-3">
                    <label className="block text-xs font-semibold text-[#222222]">
                      Paso 2 — Registrar Entrega (Firma del Trabajador)
                    </label>
                    <input
                      type="url"
                      required
                      value={deliveryUrlInput}
                      onChange={(e) => setDeliveryUrlInput(e.target.value)}
                      placeholder="https://github.com/... o ipfs://..."
                      className="w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 font-mono text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#456AC3] px-4 py-3 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Firmar Entrega (Deliver)
                      </button>
                      <button
                        type="button"
                        onClick={() => onSimulateExpireDeadline(selectedAgreement.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-3 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Clock className="h-3.5 w-3.5 text-[#B45309]" />
                        Simular vencimiento
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {selectedAgreement.status === 'LOCKED' && isSelectedExpired && (
                <div className="space-y-3 border-t border-[#EBEBEB] pt-4">
                  <p className="text-xs leading-relaxed text-[#C13515]">
                    El plazo pactado venció sin aprobación de entrega. El validador Aiken habilita el Redeemer Refund validando validity_range &gt; deadline_posix.
                  </p>
                  <button
                    type="button"
                    onClick={() => onTriggerRefund(selectedAgreement)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C13515] px-4 py-3 text-xs font-semibold text-white hover:bg-[#A62B10] transition-colors cursor-pointer"
                  >
                    <Undo2 className="h-4 w-4" />
                    Reclamar {formatAda(selectedAgreement.lockedAda, 2)} (Ejecutar Refund)
                  </button>
                </div>
              )}

              {selectedAgreement.status === 'DELIVERED' && (
                <div className="space-y-2.5 border-t border-[#EBEBEB] pt-4">
                  <button
                    type="button"
                    onClick={() => onTriggerRelease(selectedAgreement)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#456AC3] px-4 py-3 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Aprobar y Ejecutar Release (Split 3 salidas)
                  </button>
                  <p className="flex flex-wrap items-center gap-1 text-[11px] text-[#6A6A6A]">
                    <span>
                      Abrirá la extensión ADA Escrow Wallet para firmar el Redeemer Release con el
                      precio actual del oráculo:
                    </span>
                    <AnimatedAdaPrice
                      priceUsd={oracle.priceUsd}
                      decimals={4}
                      showSonar
                      isListening={
                        simulatedShockPercent === 0 &&
                        (oracle.isRealtimeStream || oracle.isLiveApi)
                      }
                      className="font-mono text-[11px] font-semibold tabular-nums text-[#222222]"
                    />
                  </p>
                </div>
              )}

              {/* Cardanoscan Preprod On-Chain Proof Links */}
              <div className="border-t border-[#EBEBEB] pt-4 space-y-2">
                <p className="text-xs font-semibold text-[#222222]">
                  Verificación On-Chain (Cardanoscan Preprod)
                </p>
                <div className="space-y-1.5 text-xs">
                  {(
                    [
                      { label: 'Tx Lock', hash: selectedAgreement.txHashes.lock },
                      { label: 'Tx Deliver', hash: selectedAgreement.txHashes.deliver },
                      { label: 'Tx Release', hash: selectedAgreement.txHashes.release },
                      { label: 'Tx Refund', hash: selectedAgreement.txHashes.refund },
                    ] as const
                  )
                    .filter((tx) => Boolean(tx.hash))
                    .map((tx) => (
                      <div
                        key={tx.label}
                        className="flex items-center justify-between gap-2 font-mono text-[11px]"
                      >
                        <span className="text-[#6A6A6A]">{tx.label}</span>
                        <a
                          href={`${PROTOCOL_CONSTANTS.CARDANOSCAN_PREPROD_TX}${tx.hash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#222222] underline underline-offset-2 hover:text-[#456AC3]"
                        >
                          {shortenHash(tx.hash!, 12, 8)}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Why ADA + Oracle vs Stablecoins Comparison Matrix */}
      <section className="rounded-2xl border border-[#EBEBEB] bg-white p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-5">
          <div>
            <h2 className="font-display text-xl font-bold text-[#222222]">
              Por qué ADA + Oráculo en Aiken y no solo una stablecoin en Cardano
            </h2>
            <p className="mt-1 text-sm text-[#6A6A6A]">
              Diferencial técnico frente a escrows básicos de stablecoin y marketplaces centralizados.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#222222]">
            <Shield className="h-4 w-4 text-[#456AC3]" />
            Protección bilateral nativa en eUTxO
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EBEBEB] text-[#6A6A6A]">
              <tr>
                <th className="py-3.5 pr-4 font-semibold">Criterio</th>
                <th className="py-3.5 px-4 font-bold text-[#456AC3]">
                  ADA Escrow (Aiken + Oráculo)
                </th>
                <th className="py-3.5 px-4 font-semibold">
                  Escrow Stablecoin (USDCx / USDM / USDA)
                </th>
                <th className="py-3.5 pl-4 font-semibold">
                  Plataformas Web2 (Upwork / Fiverr)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEBEB] text-[#6A6A6A]">
              <tr>
                <td className="py-3.5 pr-4 font-semibold text-[#222222]">Liquidez del activo</td>
                <td className="py-3.5 px-4 font-medium text-[#222222]">
                  Máxima: ADA nativo disponible en toda wallet
                </td>
                <td className="py-3.5 px-4">Baja liquidez en DEXs y fricción de swap</td>
                <td className="py-3.5 pl-4">Fiat bancario con retenciones de 5–14 días</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-semibold text-[#222222]">Comisión por acuerdo</td>
                <td className="py-3.5 px-4 font-mono font-bold text-[#008A05]">1.0% on-chain</td>
                <td className="py-3.5 px-4 font-mono">1–2% + slippage de swap en DEX</td>
                <td className="py-3.5 pl-4 font-mono font-semibold text-[#C13515]">
                  10% – 20% por operación
                </td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-semibold text-[#222222]">
                  Protección ante volatilidad
                </td>
                <td className="py-3.5 px-4 font-medium text-[#222222]">
                  Colchón 15% + split exacto en USD vía Oráculo
                </td>
                <td className="py-3.5 px-4">Depende de paridad y custodio del emisor</td>
                <td className="py-3.5 pl-4">Sin exposición cripto, pero censurable</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-semibold text-[#222222]">Arquitectura técnica</td>
                <td className="py-3.5 px-4 font-medium text-[#222222]">
                  Reference Input CIP-31 + 3 salidas atómicas + validity_range
                </td>
                <td className="py-3.5 px-4">Contrato de custodia básico nivel tutorial</td>
                <td className="py-3.5 pl-4">Base de datos centralizada con custodia total</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onNavigateCreate}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#222222] underline underline-offset-4 hover:text-[#456AC3] transition-colors cursor-pointer"
          >
            Probar simulador de volatilidad y crear acuerdo
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Printable QR Label Modal for Tangible Products */}
      {labelAgreement && (
        <TangibleProductLabelModal
          agreement={labelAgreement}
          onClose={() => setLabelAgreement(null)}
        />
      )}
    </div>
  );
}
