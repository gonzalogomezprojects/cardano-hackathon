import { useEffect, useMemo, useState } from 'react';
import {
  Coins,
  Globe,
  Laptop,
  Lock,
  Package,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  DealMode,
  MarketplaceListing,
  OracleSnapshot,
  ProductType,
  SettlementCurrency,
  StablecoinTicker,
  TradeLogistics,
} from '../types/escrow';
import {
  calculateLockDeposit,
  calculateReleaseSplit,
  calculateStablecoinLock,
  formatAda,
  formatToken,
  formatUsd,
  generateDeterministicHex,
  isStablecoinCurrency,
  resolveProductType,
} from '../data/escrowMath';
import { INITIAL_WALLET_ACCOUNTS } from '../data/seedData';
import { AdaIcon } from './AdaIcon';
import { AnimatedAdaPrice } from './AnimatedAdaPrice';

interface CreateEscrowViewProps {
  oracle: OracleSnapshot;
  prefillListing: MarketplaceListing | null;
  onClearPrefill: () => void;
  onSubmitLock: (payload: {
    title: string;
    description: string;
    mode: DealMode;
    productType: ProductType;
    category: string;
    currency: SettlementCurrency;
    amountUsd: number;
    workerAddress: string;
    workerLabel: string;
    deadlineDays: number;
    logistics?: TradeLogistics;
  }) => void;
}

const AMOUNT_PRESETS = [500, 1200, 4200, 14500];
const STABLECOINS: { ticker: StablecoinTicker; label: string; issuer: string }[] = [
  { ticker: 'USDM', label: 'USDM', issuer: 'Mehen · Respaldado 1:1 Fiat' },
  { ticker: 'USDA', label: 'USDA', issuer: 'Anzens · Token Nativo Cardano' },
  { ticker: 'USDCx', label: 'USDCx', issuer: 'Cross-chain USD · Cardano' },
];

export function CreateEscrowView({
  oracle,
  prefillListing,
  onClearPrefill,
  onSubmitLock,
}: CreateEscrowViewProps) {
  const [mode, setMode] = useState<DealMode>('B2B');
  const [productType, setProductType] = useState<ProductType>('TANGIBLE');
  const [currencyFamily, setCurrencyFamily] = useState<'ADA' | 'STABLECOIN'>('ADA');
  const [stablecoinTicker, setStablecoinTicker] = useState<StablecoinTicker>('USDM');

  const [title, setTitle] = useState('Exportación Café Arábiga Lavado 1,000 kg (Colombia → Alemania)');
  const [category, setCategory] = useState('Granos / Café');
  const [amountUsd, setAmountUsd] = useState<number>(6200);
  const [workerLabel, setWorkerLabel] = useState('Cooperativa Cafetalera Andina');
  const [workerAddress, setWorkerAddress] = useState(INITIAL_WALLET_ACCOUNTS[1].address);
  const [deadlineDays, setDeadlineDays] = useState<number>(14);
  const [description, setDescription] = useState(
    'Acuerdo de compraventa de materia prima protegido por contrato de garantía en Cardano. Pago pactado en USD y liquidado en la moneda seleccionada al confirmar entrega.'
  );

  // Optional international trade / raw material logistics (addresses strictly visible to owners)
  const [includeLogistics, setIncludeLogistics] = useState<boolean>(true);
  const [commodityType, setCommodityType] =
    useState<TradeLogistics['commodityType']>('Granos / Café');
  const [quantityLabel, setQuantityLabel] = useState('1,000 kg · Café Arábiga Lavado SCA 86.5');
  const [incoterm, setIncoterm] = useState<TradeLogistics['incoterm']>('CIF');
  const [originCountry, setOriginCountry] = useState('Colombia');
  const [destinationCountry, setDestinationCountry] = useState('Alemania');
  const [privateOriginAddress, setPrivateOriginAddress] = useState(
    'Bodega Zona Franca Puerto de Buenaventura, Muelle 4, Valle del Cauca, Colombia'
  );
  const [privateDestinationAddress, setPrivateDestinationAddress] = useState(
    'Speicherstadt Coffee Terminal, Am Sandtorkai 72, 20457 Hamburgo, Alemania'
  );

  // Live volatility simulator slider (-20% to +35%) for ADA mode
  const [simulatedChangePct, setSimulatedChangePct] = useState<number>(-10);

  const selectedCurrency: SettlementCurrency =
    currencyFamily === 'ADA' ? 'ADA' : stablecoinTicker;
  const isStable = isStablecoinCurrency(selectedCurrency);

  useEffect(() => {
    if (!prefillListing) return;
    const resolvedType = resolveProductType(prefillListing);
    setMode(prefillListing.mode);
    setProductType(resolvedType);
    setTitle(prefillListing.title);
    setCategory(prefillListing.category);
    setAmountUsd(prefillListing.priceUsd);
    setWorkerLabel(prefillListing.providerName);
    setWorkerAddress(prefillListing.workerAddress);
    setDeadlineDays(prefillListing.deliveryDays);
    setDescription(prefillListing.description);
    if (prefillListing.logistics) {
      setIncludeLogistics(true);
      setCommodityType(prefillListing.logistics.commodityType);
      setQuantityLabel(prefillListing.logistics.quantityLabel);
      setIncoterm(prefillListing.logistics.incoterm);
      setOriginCountry(prefillListing.logistics.originCountry);
      setDestinationCountry(prefillListing.logistics.destinationCountry);
      setPrivateOriginAddress(prefillListing.logistics.privateOriginAddress);
      setPrivateDestinationAddress(prefillListing.logistics.privateDestinationAddress);
    } else {
      setIncludeLogistics(resolvedType === 'TANGIBLE');
    }
    onClearPrefill();
  }, [prefillListing, onClearPrefill]);

  const safeAmountUsd = Number.isFinite(amountUsd) && amountUsd >= 10 ? amountUsd : 10;

  const adaLockCalc = useMemo(
    () => calculateLockDeposit(safeAmountUsd, oracle.priceUsd, 15),
    [safeAmountUsd, oracle.priceUsd]
  );

  const stableLockCalc = useMemo(
    () => calculateStablecoinLock(safeAmountUsd, 1),
    [safeAmountUsd]
  );

  const simulatedReleasePrice = Number(
    Math.max(0.05, oracle.priceUsd * (1 + simulatedChangePct / 100)).toFixed(4)
  );

  const simulatedSplit = useMemo(
    () =>
      calculateReleaseSplit(
        safeAmountUsd,
        isStable ? stableLockCalc.minUtxoAda : adaLockCalc.totalLockedAda,
        isStable ? 1.0 : oracle.priceUsd,
        simulatedReleasePrice,
        1,
        selectedCurrency
      ),
    [
      safeAmountUsd,
      isStable,
      stableLockCalc.minUtxoAda,
      adaLockCalc.totalLockedAda,
      oracle.priceUsd,
      simulatedReleasePrice,
      selectedCurrency,
    ]
  );

  const workerPctBar = isStable
    ? 99.0
    : Math.min(
        100,
        (simulatedSplit.workerAda / Math.max(simulatedSplit.totalLockedAda, 1)) * 100
      );
  const feePctBar = isStable
    ? 1.0
    : Math.min(
        100 - workerPctBar,
        (simulatedSplit.protocolFeeAda / Math.max(simulatedSplit.totalLockedAda, 1)) * 100
      );
  const clientPctBar = isStable ? 0 : Math.max(0, 100 - workerPctBar - feePctBar);

  const web2SavingsUsd = safeAmountUsd * 0.14;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !workerAddress.trim() || safeAmountUsd < 10) return;

    const logisticsPayload: TradeLogistics | undefined =
      productType === 'TANGIBLE' && includeLogistics
        ? {
            commodityType,
            quantityLabel: quantityLabel.trim() || 'Lote de mercancía certificada',
            incoterm,
            originCountry: originCountry.trim() || 'Colombia',
            destinationCountry: destinationCountry.trim() || 'Alemania',
            privateOriginAddress:
              privateOriginAddress.trim() || 'Dirección privada de origen',
            privateDestinationAddress:
              privateDestinationAddress.trim() || 'Dirección privada de destino',
            encryptedAddressHash: `blake2b256:${generateDeterministicHex(
              `${originCountry}-${destinationCountry}-${privateOriginAddress}-${privateDestinationAddress}`,
              64
            )}`,
          }
        : undefined;

    onSubmitLock({
      title: title.trim(),
      description: description.trim(),
      mode,
      productType,
      category,
      currency: selectedCurrency,
      amountUsd: safeAmountUsd,
      workerAddress: workerAddress.trim(),
      workerLabel: workerLabel.trim() || 'Proveedor Cardano',
      deadlineDays,
      logistics: logisticsPayload,
    });
  };

  return (
    <div className="space-y-8">
      {/* Airbnb "Confirma y paga" Checkout Header */}
      <div className="border-b border-[#EBEBEB] pb-6">
        <p className="text-xs font-semibold text-[#456AC3]">
          Paso 1 · Lock en Plutus V3 · ADA con Oráculo o Stablecoin Cardano
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#222222] md:text-[34px]">
          Confirma y fondea tu Acuerdo Escrow
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#6A6A6A]">
          Elige si deseas establecer el contrato en <strong className="font-semibold text-[#222222]">ADA nativo</strong> (con colchón del 15% y oráculo de precio) o directamente en una <strong className="font-semibold text-[#222222]">Stablecoin de Cardano</strong> (USDM, USDA o USDCx con paridad 1:1 USD).
        </p>
      </div>

      {/* Airbnb 2-Column Checkout Layout */}
      <form
        id="create-escrow-form"
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start"
      >
        {/* LEFT COLUMN: Clean White Sections Divided by #EBEBEB Hairlines */}
        <div className="lg:col-span-7 divide-y divide-[#EBEBEB]">
          {/* Section 1: Currency & Deal Mode */}
          <section className="pb-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#222222]">
                  1. Moneda y modalidad del contrato
                </h2>
                <p className="mt-0.5 text-xs text-[#6A6A6A]">
                  Define el activo de liquidación y el tipo de operación comercial.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-full border border-[#EBEBEB] bg-[#F7F7F7] p-1">
                {(['P2P', 'B2B', 'B2C'] as DealMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      mode === m
                        ? 'bg-[#222222] text-white'
                        : 'text-[#6A6A6A] hover:text-[#222222]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#222222]">
                  <Coins className="h-4 w-4 text-[#456AC3]" />
                  Moneda de liquidación
                </span>
                <span className="font-mono text-xs text-[#6A6A6A]">
                  {selectedCurrency === 'ADA'
                    ? 'ADA + Oráculo (+15% colchón)'
                    : `Stablecoin ${selectedCurrency} (1:1 USD)`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCurrencyFamily('ADA')}
                  className={`rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                    currencyFamily === 'ADA'
                      ? 'border-[#222222] bg-[#F7F7F7]'
                      : 'border-[#EBEBEB] bg-white hover:border-[#B0B0B0]'
                  }`}
                >
                  <p className="inline-flex items-center gap-2 text-sm font-bold text-[#222222]">
                    <AdaIcon className="h-5 w-5" />
                    <span>ADA Nativo (Oráculo)</span>
                  </p>
                  <p className="mt-1 text-xs text-[#6A6A6A]">
                    Máxima liquidez en Cardano · Colchón 15% reembolsable
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCurrencyFamily('STABLECOIN')}
                  className={`rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                    currencyFamily === 'STABLECOIN'
                      ? 'border-[#222222] bg-[#F7F7F7]'
                      : 'border-[#EBEBEB] bg-white hover:border-[#B0B0B0]'
                  }`}
                >
                  <p className="text-sm font-bold text-[#222222]">
                    Stablecoin Cardano
                  </p>
                  <p className="mt-1 text-xs text-[#6A6A6A]">
                    USDM / USDA / USDCx · Paridad 1:1 USD y 0% colchón
                  </p>
                </button>
              </div>

              {currencyFamily === 'STABLECOIN' && (
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  {STABLECOINS.map((sc) => {
                    const active = stablecoinTicker === sc.ticker;
                    return (
                      <button
                        key={sc.ticker}
                        type="button"
                        onClick={() => setStablecoinTicker(sc.ticker)}
                        className={`rounded-xl border-2 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#008A05] bg-[#F0FDF4] text-[#222222]'
                            : 'border-[#EBEBEB] bg-white text-[#222222] hover:border-[#B0B0B0]'
                        }`}
                      >
                        <p className="font-mono text-xs font-bold">{sc.label}</p>
                        <p className="mt-0.5 text-[10.5px] text-[#6A6A6A] truncate">
                          {sc.issuer}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Product Type Selector: Tangible vs Electronic */}
            <div className="space-y-2.5 border-t border-[#EBEBEB] pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#222222]">
                  <Package className="h-4 w-4 text-[#456AC3]" />
                  Tipo de producto pactado
                </span>
                <span className="text-[11px] text-[#6A6A6A]">
                  {productType === 'TANGIBLE'
                    ? 'Habilita etiqueta QR imprimible'
                    : 'Entregable digital sin etiqueta'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setProductType('TANGIBLE');
                    setIncludeLogistics(true);
                  }}
                  className={`rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                    productType === 'TANGIBLE'
                      ? 'border-[#456AC3] bg-[#EEF2FB]/50'
                      : 'border-[#EBEBEB] bg-white hover:border-[#B0B0B0]'
                  }`}
                >
                  <p className="inline-flex items-center gap-2 text-xs font-bold text-[#222222]">
                    <Package className="h-4 w-4 text-[#456AC3]" />
                    <span>Producto Tangible (Físico)</span>
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#6A6A6A]">
                    Permite imprimir etiqueta con código QR del Tx Hash en cardanoscan.io para pegar al producto.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProductType('ELECTRONIC');
                    setIncludeLogistics(false);
                  }}
                  className={`rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                    productType === 'ELECTRONIC'
                      ? 'border-[#222222] bg-[#F7F7F7]'
                      : 'border-[#EBEBEB] bg-white hover:border-[#B0B0B0]'
                  }`}
                >
                  <p className="inline-flex items-center gap-2 text-xs font-bold text-[#222222]">
                    <Laptop className="h-4 w-4 text-[#222222]" />
                    <span>Producto / Servicio Electrónico</span>
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#6A6A6A]">
                    Código, auditoría, diseño o activo digital verificado por hash SHA-256 sin empaque físico.
                  </p>
                </button>
              </div>
            </div>
          </section>

          {/* Section 2: Contract Terms (EscrowDatum) */}
          <section className="py-7 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[#222222]">
                2. Detalles del acuerdo (EscrowDatum)
              </h2>
              <p className="mt-0.5 text-xs text-[#6A6A6A]">
                Estos parámetros quedan registrados de forma inmutable en el UTxO del validador Aiken.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#222222]">
                  Título del acuerdo
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#222222]">
                    Monto pactado ({isStable ? selectedCurrency : 'USD'})
                  </label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-sm text-[#6A6A6A]">
                      $
                    </span>
                    <input
                      type="number"
                      min={10}
                      max={50000}
                      step={10}
                      required
                      value={amountUsd}
                      onChange={(e) => setAmountUsd(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#DDDDDD] bg-white py-3 pl-8 pr-16 font-mono text-sm font-bold tabular-nums text-[#222222] focus:border-[#222222] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-mono text-xs text-[#6A6A6A]">
                      {isStable ? selectedCurrency : 'USD'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {AMOUNT_PRESETS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAmountUsd(val)}
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                          amountUsd === val
                            ? 'border-[#222222] bg-[#222222] text-white'
                            : 'border-[#DDDDDD] bg-white text-[#6A6A6A] hover:border-[#222222] hover:text-[#222222]'
                        }`}
                      >
                        ${val.toLocaleString('en-US')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#222222]">
                    Deadline (plazo de entrega)
                  </label>
                  <select
                    value={deadlineDays}
                    onChange={(e) => setDeadlineDays(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                  >
                    <option value={3}>3 días (Entrega express)</option>
                    <option value={7}>7 días (Sprint semanal)</option>
                    <option value={14}>14 días (Hito estándar)</option>
                    <option value={30}>30 días (Exportación / Proyecto)</option>
                  </select>
                  <p className="mt-2 text-[11px] text-[#6A6A6A]">
                    Si vence sin aprobación, habilita Refund nativo en Aiken.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#222222]">
                    Nombre del trabajador / proveedor
                  </label>
                  <input
                    type="text"
                    required
                    value={workerLabel}
                    onChange={(e) => setWorkerLabel(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#222222]">
                    Categoría
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCategory(val);
                      if (
                        val === 'Granos / Café' ||
                        val === 'Metales' ||
                        val === 'Bienes Físicos'
                      ) {
                        setProductType('TANGIBLE');
                        setIncludeLogistics(true);
                      } else {
                        setProductType('ELECTRONIC');
                        setIncludeLogistics(false);
                      }
                    }}
                    className="mt-1.5 w-full rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                  >
                    <option value="Granos / Café">Granos / Café (Materia Prima)</option>
                    <option value="Metales">Metales (Cobre, Plata, Oro)</option>
                    <option value="Bienes Físicos">Bienes Físicos (Producto Tangible)</option>
                    <option value="Desarrollo dApp">Desarrollo dApp</option>
                    <option value="Smart Contracts">Smart Contracts (Aiken)</option>
                    <option value="Seguridad & Oráculos">Seguridad & Oráculos</option>
                    <option value="Diseño & Producto">Diseño & Producto</option>
                    <option value="Infraestructura B2B">Infraestructura B2B</option>
                    <option value="Legal & Cumplimiento">Legal & Cumplimiento</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#222222]">
                  Wallet Cardano del trabajador / exportador (addr_test1…)
                </label>
                <input
                  type="text"
                  required
                  value={workerAddress}
                  onChange={(e) => setWorkerAddress(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 font-mono text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#222222]">
                  Alcance y criterio de aceptación
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DDDDDD] bg-white px-4 py-3 text-xs leading-relaxed text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Section 3: International Trade & Private Owner-Only Addresses */}
          <section className="pt-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-[#222222]">
                  <Globe className="h-5 w-5 text-[#456AC3]" />
                  3. Envío internacional / Materia prima
                </h2>
                <p className="mt-0.5 text-xs text-[#6A6A6A]">
                  Café, metales o bienes físicos con direcciones físicas visibles únicamente para los propietarios del contrato.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIncludeLogistics((v) => !v)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  includeLogistics
                    ? 'bg-[#222222] text-white'
                    : 'border border-[#DDDDDD] bg-white text-[#222222] hover:border-[#222222]'
                }`}
              >
                {includeLogistics ? 'Incluido' : 'Activar logística'}
              </button>
            </div>

            {includeLogistics && (
              <div className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#222222]">Tipo</label>
                    <select
                      value={commodityType}
                      onChange={(e) =>
                        setCommodityType(e.target.value as TradeLogistics['commodityType'])
                      }
                      className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    >
                      <option value="Granos / Café">Granos / Café</option>
                      <option value="Metales">Metales</option>
                      <option value="Bienes Físicos">Bienes Físicos</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#222222]">Incoterm</label>
                    <select
                      value={incoterm}
                      onChange={(e) =>
                        setIncoterm(e.target.value as TradeLogistics['incoterm'])
                      }
                      className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 font-mono text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    >
                      <option value="CIF">CIF (Costo, Seguro y Flete)</option>
                      <option value="FOB">FOB (Puerto de Origen)</option>
                      <option value="DAP">DAP (Entrega en Destino)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#222222]">
                      Cantidad / Calidad
                    </label>
                    <input
                      type="text"
                      value={quantityLabel}
                      onChange={(e) => setQuantityLabel(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#222222]">
                      País de origen (público)
                    </label>
                    <input
                      type="text"
                      required={includeLogistics}
                      value={originCountry}
                      onChange={(e) => setOriginCountry(e.target.value)}
                      placeholder="Ej. Colombia, Chile, Perú"
                      className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#222222]">
                      País de destino (público)
                    </label>
                    <input
                      type="text"
                      required={includeLogistics}
                      value={destinationCountry}
                      onChange={(e) => setDestinationCountry(e.target.value)}
                      placeholder="Ej. Alemania, Estados Unidos, España"
                      className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-3 border-t border-[#EBEBEB] pt-3.5">
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#008A05]">
                      <Lock className="h-3 w-3" />
                      Dirección exacta de origen (cifrada — solo propietarios)
                    </label>
                    <input
                      type="text"
                      required={includeLogistics}
                      value={privateOriginAddress}
                      onChange={(e) => setPrivateOriginAddress(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#008A05]">
                      <Lock className="h-3 w-3" />
                      Dirección exacta de destino (cifrada — solo propietarios)
                    </label>
                    <input
                      type="text"
                      required={includeLogistics}
                      value={privateDestinationAddress}
                      onChange={(e) => setPrivateDestinationAddress(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#6A6A6A]">
                    On-chain solo se publica la ruta ({originCountry || 'Origen'} →{' '}
                    {destinationCountry || 'Destino'}) y el hash Blake2b-256. Las direcciones físicas únicamente son visibles para las wallets del Cliente y del Proveedor.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Airbnb Sticky Floating Reservation / Settlement Card */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl border border-[#DDDDDD] bg-white p-6 shadow-[0_6px_16px_rgba(0,0,0,0.08)] space-y-5">
          {/* Top Summary Header */}
          <div className="flex items-start justify-between gap-3 border-b border-[#EBEBEB] pb-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#6A6A6A]">
                {productType === 'TANGIBLE' ? 'Producto tangible' : 'Electrónico'} · {mode} ·{' '}
                {category} · {selectedCurrency}
              </p>
              <h2 className="mt-1 font-display text-base font-bold text-[#222222] line-clamp-2">
                {title || 'Nuevo Acuerdo Escrow'}
              </h2>
              {productType === 'TANGIBLE' && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#456AC3]">
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  <span>Incluye etiqueta imprimible QR a Cardanoscan al confirmar Lock</span>
                </p>
              )}
            </div>
            <SlidersHorizontal className="h-4 w-4 text-[#456AC3] shrink-0 mt-1" />
          </div>

          {/* Lock Deposit Summary */}
          <div className="space-y-2.5 text-xs">
            {!isStable ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex flex-wrap items-center gap-1.5 text-[#6A6A6A]">
                    <span>Base ({formatUsd(safeAmountUsd, 2)} @</span>
                    <AnimatedAdaPrice
                      priceUsd={oracle.priceUsd}
                      decimals={4}
                      showSonar
                      isListening={oracle.isRealtimeStream || oracle.isLiveApi}
                      suffix="USD/ADA"
                      className="font-mono text-xs font-semibold tabular-nums text-[#222222]"
                    />
                    <span>)</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#222222]">
                    {formatAda(adaLockCalc.baseAda, 2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6A6A6A]">Colchón volatilidad (+15% reembolsable)</span>
                  <span className="font-mono tabular-nums text-[#222222]">
                    +{formatAda(adaLockCalc.bufferAda, 2)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#EBEBEB] pt-2.5 text-sm font-bold text-[#222222]">
                  <span>Total a fondear en Lock</span>
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <AdaIcon className="h-4 w-4" />
                    <span>{formatAda(adaLockCalc.totalLockedAda, 2)}</span>
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-[#6A6A6A]">Principal pactado (1:1 USD)</span>
                  <span className="font-mono tabular-nums text-[#222222]">
                    {formatToken(stableLockCalc.baseToken, selectedCurrency, 2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6A6A6A]">Fee protocolo (1%) · Colchón 0%</span>
                  <span className="font-mono tabular-nums text-[#008A05]">
                    +{formatToken(stableLockCalc.feeToken, selectedCurrency, 2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6A6A6A]">Depósito minUTxO Cardano (reembolsable)</span>
                  <span className="font-mono tabular-nums text-[#222222]">
                    {formatAda(stableLockCalc.minUtxoAda, 2)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#EBEBEB] pt-2.5 text-sm font-bold text-[#222222]">
                  <span>Total a fondear en Lock</span>
                  <span className="font-mono tabular-nums">
                    {formatToken(stableLockCalc.totalLockedToken, selectedCurrency, 2)} + 2.00 ₳
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Interactive Price Slider (ADA) OR 1:1 Stablecoin Box */}
          {!isStable ? (
            <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#222222]">
                  <AdaIcon className="h-4 w-4" />
                  <span>Simulador ADA al Release</span>
                </span>
                <div className="flex items-center justify-end gap-1.5 text-right font-mono tabular-nums">
                  <AnimatedAdaPrice
                    priceUsd={simulatedReleasePrice}
                    decimals={4}
                    showSonar={simulatedChangePct === 0}
                    isListening={oracle.isRealtimeStream || oracle.isLiveApi}
                    className="font-mono text-base font-bold tabular-nums text-[#222222]"
                  />
                  <span
                    className={`text-xs font-semibold ${
                      simulatedChangePct >= 0 ? 'text-[#008A05]' : 'text-[#B45309]'
                    }`}
                  >
                    {simulatedChangePct > 0 ? '+' : ''}
                    {simulatedChangePct}%
                  </span>
                </div>
              </div>

              <input
                type="range"
                min={-20}
                max={35}
                step={1}
                value={simulatedChangePct}
                onChange={(e) => setSimulatedChangePct(Number(e.target.value))}
                aria-label="Variación porcentual simulada del precio de ADA"
                className="w-full accent-[#456AC3] cursor-pointer"
              />

              <div className="flex justify-between font-mono text-[10.5px] text-[#6A6A6A]">
                <span>-20%</span>
                <span>-12% cubierto</span>
                <span>0%</span>
                <span>+15%</span>
                <span>+35%</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#008A05]/25 bg-[#F0FDF4] p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#008A05]">
                  Paridad fija · 1 {selectedCurrency} = $1.0000 USD
                </span>
                <span className="font-mono font-semibold text-[#008A05]">Colchón: 0%</span>
              </div>
              <p className="leading-relaxed text-[#222222]">
                Bloquea exactamente{' '}
                <strong className="font-mono">
                  {formatToken(stableLockCalc.totalLockedToken, selectedCurrency, 2)}
                </strong>{' '}
                y devuelve los <strong className="font-mono">2.00 ₳</strong> de minUTxO al completarse el Release.
              </p>
            </div>
          )}

          {/* Proportional Visual Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#6A6A6A]">
              <span>Distribución atómica del UTxO</span>
              <span className="font-mono tabular-nums font-medium text-[#222222]">
                {isStable ? 'Split nativo Aiken' : '3 salidas obligatorias'}
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EBEBEB]">
              <div
                style={{ width: `${workerPctBar}%` }}
                className="bg-[#008A05] transition-all duration-150"
                title="Salida 1: Trabajador"
              />
              <div
                style={{ width: `${Math.max(feePctBar, 1.5)}%` }}
                className="bg-[#B0B0B0] transition-all duration-150"
                title="Salida 2: Protocolo (1%)"
              />
              {!isStable && (
                <div
                  style={{ width: `${clientPctBar}%` }}
                  className="bg-[#456AC3] transition-all duration-150"
                  title="Salida 3: Retorno de colchón al Cliente"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium">
              <span className="text-[#008A05]">
                Proveedor ({workerPctBar.toFixed(1)}%)
              </span>
              <span className="text-[#6A6A6A]">
                Protocolo ({feePctBar.toFixed(1)}%)
              </span>
              {!isStable && (
                <span className="text-[#456AC3]">
                  Retorno Cliente ({clientPctBar.toFixed(1)}%)
                </span>
              )}
            </div>
          </div>

          {/* 3 Mandatory Outputs Breakdown */}
          <div className="divide-y divide-[#EBEBEB] rounded-xl border border-[#EBEBEB] bg-white text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <div className="min-w-0 pr-2">
                <p className="font-semibold text-[#222222]">1. Proveedor</p>
                <p className="text-[11px] text-[#6A6A6A] truncate">
                  {isStable
                    ? `100% en ${selectedCurrency} directo`
                    : simulatedSplit.bufferAbsorbedFullDrop
                      ? '100% del monto pactado en USD'
                      : 'Caída >13%: saldo máximo del colchón'}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <p className="inline-flex items-center justify-end gap-1 font-bold text-[#008A05]">
                  {isStable ? (
                    formatToken(simulatedSplit.workerTokenAmount ?? safeAmountUsd, selectedCurrency, 2)
                  ) : (
                    <>
                      <AdaIcon className="h-3.5 w-3.5" />
                      <span>{formatAda(simulatedSplit.workerAda, 2)}</span>
                    </>
                  )}
                </p>
                <p className="text-[11px] text-[#6A6A6A]">
                  {formatUsd(simulatedSplit.workerUsdValue, 2)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5">
              <div className="min-w-0 pr-2">
                <p className="font-semibold text-[#222222]">2. Protocolo (1%)</p>
                <p className="text-[11px] text-[#6A6A6A] truncate">
                  Ahorras {formatUsd(web2SavingsUsd, 0)} vs. Web2 (15%)
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <p className="inline-flex items-center justify-end gap-1 font-bold text-[#222222]">
                  {isStable ? (
                    formatToken(
                      simulatedSplit.protocolFeeTokenAmount ?? safeAmountUsd * 0.01,
                      selectedCurrency,
                      2
                    )
                  ) : (
                    <>
                      <AdaIcon className="h-3.5 w-3.5" />
                      <span>{formatAda(simulatedSplit.protocolFeeAda, 2)}</span>
                    </>
                  )}
                </p>
                <p className="text-[11px] text-[#6A6A6A]">
                  {formatUsd(simulatedSplit.protocolFeeUsdValue, 2)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5">
              <div className="min-w-0 pr-2">
                <p className="font-semibold text-[#222222]">
                  {isStable ? '3. Retorno minUTxO' : '3. Reembolso al Cliente'}
                </p>
                <p className="text-[11px] text-[#6A6A6A] truncate">
                  {isStable
                    ? 'Regresa 2.00 ADA de custodia'
                    : 'Sobrante del colchón de vuelta a ti'}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <p className="inline-flex items-center justify-end gap-1 font-bold text-[#222222]">
                  <AdaIcon className="h-3.5 w-3.5" />
                  <span>{formatAda(simulatedSplit.clientRefundAda, 2)}</span>
                </p>
                <p className="text-[11px] text-[#6A6A6A]">
                  {formatUsd(simulatedSplit.clientRefundUsdValue, 2)}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Airbnb Coral CTA */}
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#456AC3] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
          >
            {isStable ? (
              <>
                <Lock className="h-4 w-4" />
                <span>
                  Fondear {formatToken(stableLockCalc.totalLockedToken, selectedCurrency, 2)} y Firmar
                </span>
              </>
            ) : (
              <>
                <AdaIcon className="h-4 w-4 bg-white p-0.5" />
                <span>Fondear {formatAda(adaLockCalc.totalLockedAda, 2)} y Firmar</span>
              </>
            )}
          </button>

          {/* Outcome Verification Note */}
          <div className="flex items-start gap-2.5 rounded-xl bg-[#F7F7F7] p-3.5 text-[11.5px] leading-relaxed text-[#6A6A6A]">
            <ShieldCheck
              className={`h-4 w-4 shrink-0 mt-0.5 ${
                simulatedSplit.bufferAbsorbedFullDrop ? 'text-[#008A05]' : 'text-[#B45309]'
              }`}
            />
            <p>
              {isStable
                ? `Contrato en Stablecoin ${selectedCurrency}: bloquea exactamente ${formatToken(stableLockCalc.totalLockedToken, selectedCurrency, 2)} sin colchón adicional.`
                : simulatedSplit.bufferAbsorbedFullDrop
                  ? simulatedChangePct < 0
                    ? `Aunque ADA cayó un ${Math.abs(simulatedChangePct)}%, el colchón absorbe la diferencia: el proveedor recibe ${formatUsd(safeAmountUsd, 2)} íntegros y recuperas ${formatAda(simulatedSplit.clientRefundAda, 2)}.`
                    : `Con ADA ${simulatedChangePct > 0 ? `subiendo +${simulatedChangePct}%` : 'estable'}, el proveedor recibe ${formatUsd(safeAmountUsd, 2)} y recuperas ${formatAda(simulatedSplit.clientRefundAda, 2)}.`
                  : `Escenario extremo (${simulatedChangePct}%): supera el colchón del 15% y protege al proveedor con todo el saldo disponible menos el 1% de protocolo.`}
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
