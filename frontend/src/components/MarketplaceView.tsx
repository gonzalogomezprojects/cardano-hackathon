import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Code2,
  Coffee,
  Cpu,
  Gem,
  Globe,
  Heart,
  Laptop,
  LayoutGrid,
  List,
  Lock,
  Package,
  Palette,
  Plus,
  QrCode,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type {
  DealMode,
  MarketplaceListing,
  OracleSnapshot,
  ProductType,
  TradeLogistics,
} from '../types/escrow';
import {
  calculateLockDeposit,
  calculateReleaseSplit,
  formatAda,
  formatUsd,
  generateDeterministicHex,
  isTangibleProduct,
  shortenAddress,
} from '../data/escrowMath';
import { INITIAL_MARKETPLACE_LISTINGS, INITIAL_WALLET_ACCOUNTS } from '../data/seedData';
import { AdaIcon } from './AdaIcon';
import { AnimatedAdaPrice } from './AnimatedAdaPrice';

interface MarketplaceViewProps {
  listings: MarketplaceListing[];
  oracle: OracleSnapshot;
  onHireListing: (listing: MarketplaceListing) => void;
  onPublishListing: (listing: MarketplaceListing) => void;
}

type SortOption = 'recent' | 'oldest' | 'price_asc' | 'price_desc' | 'fastest';
type LayoutMode = 'cards' | 'list';

const SEED_TIMESTAMPS_BY_ID: Record<string, number> = Object.fromEntries(
  INITIAL_MARKETPLACE_LISTINGS.map((item, idx) => [
    item.id,
    item.createdAt ? Date.parse(item.createdAt) : idx,
  ])
);

function getListingTimestamp(item: MarketplaceListing): number {
  if (item.createdAt) {
    const parsed = Date.parse(item.createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const idMatch = item.id.match(/^mkt-(\d{10,})$/);
  if (idMatch) {
    return Number(idMatch[1]);
  }
  return SEED_TIMESTAMPS_BY_ID[item.id] ?? 0;
}

const CATEGORY_TABS = [
  { id: 'ALL', label: 'Todos', icon: LayoutGrid },
  { id: 'Granos / Café', label: 'Café y Granos', icon: Coffee },
  { id: 'Metales', label: 'Metales', icon: Gem },
  { id: 'Bienes Físicos', label: 'Bienes Físicos', icon: Package },
  { id: 'Smart Contracts', label: 'Smart Contracts', icon: Code2 },
  { id: 'Desarrollo dApp', label: 'dApps Web3', icon: Cpu },
  { id: 'Seguridad & Oráculos', label: 'Oráculos', icon: Shield },
  { id: 'Infraestructura B2B', label: 'Infraestructura', icon: Building2 },
  { id: 'Diseño & Producto', label: 'Diseño UI/UX', icon: Palette },
  { id: 'Legal & Cumplimiento', label: 'Legal Web3', icon: Scale },
];

const PHYSICAL_CATEGORY_LIST = new Set(['Granos / Café', 'Metales', 'Bienes Físicos']);

export function MarketplaceView({
  listings,
  oracle,
  onHireListing,
  onPublishListing,
}: MarketplaceViewProps) {
  const [modeFilter, setModeFilter] = useState<'ALL' | DealMode>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('cards');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [inspectedListing, setInspectedListing] = useState<MarketplaceListing | null>(null);

  // New listing form state
  const [newProductType, setNewProductType] = useState<ProductType>('ELECTRONIC');
  const [newTitle, setNewTitle] = useState('');
  const [newProvider, setNewProvider] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newMode, setNewMode] = useState<DealMode>('P2P');
  const [newCategory, setNewCategory] = useState('Desarrollo dApp');
  const [newPriceUsd, setNewPriceUsd] = useState(450);
  const [newDays, setNewDays] = useState(5);
  const [newDescription, setNewDescription] = useState('');
  const [newQuantityLabel, setNewQuantityLabel] = useState('');
  const [newOriginCountry, setNewOriginCountry] = useState('Colombia');
  const [newDestinationCountry, setNewDestinationCountry] = useState('Estados Unidos');
  const [newIncoterm, setNewIncoterm] = useState<TradeLogistics['incoterm']>('DAP');

  const toggleSaved = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filtered = useMemo(() => {
    const base = listings.filter((item) => {
      if (modeFilter !== 'ALL' && item.mode !== modeFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.providerName.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.logistics?.originCountry.toLowerCase().includes(q) ?? false) ||
          (item.logistics?.destinationCountry.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...base].sort((a, b) => a.priceUsd - b.priceUsd);
    }
    if (sortBy === 'price_desc') {
      return [...base].sort((a, b) => b.priceUsd - a.priceUsd);
    }
    if (sortBy === 'fastest') {
      return [...base].sort((a, b) => a.deliveryDays - b.deliveryDays);
    }
    if (sortBy === 'oldest') {
      return [...base].sort((a, b) => getListingTimestamp(a) - getListingTimestamp(b));
    }
    return [...base].sort((a, b) => getListingTimestamp(b) - getListingTimestamp(a));
  }, [listings, modeFilter, categoryFilter, searchQuery, sortBy]);

  const handleCategoryChange = (value: string) => {
    setNewCategory(value);
    if (PHYSICAL_CATEGORY_LIST.has(value)) {
      setNewProductType('TANGIBLE');
    } else {
      setNewProductType('ELECTRONIC');
    }
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newProvider.trim()) return;

    const isTangible = newProductType === 'TANGIBLE';
    const commodityType: TradeLogistics['commodityType'] =
      newCategory === 'Granos / Café'
        ? 'Granos / Café'
        : newCategory === 'Metales'
          ? 'Metales'
          : 'Bienes Físicos';

    const logisticsPayload: TradeLogistics | undefined = isTangible
      ? {
          commodityType,
          quantityLabel: newQuantityLabel.trim() || '1 unidad / lote físico verificado',
          incoterm: newIncoterm,
          originCountry: newOriginCountry.trim() || 'Colombia',
          destinationCountry: newDestinationCountry.trim() || 'Estados Unidos',
          privateOriginAddress: 'Dirección exacta de origen cifrada (se define al firmar el Escrow)',
          privateDestinationAddress:
            'Dirección exacta de destino cifrada (se define al firmar el Escrow)',
          encryptedAddressHash: `blake2b256:${generateDeterministicHex(
            `${newTitle}-${newOriginCountry}-${newDestinationCountry}-${Date.now()}`,
            64
          )}`,
        }
      : undefined;

    const created: MarketplaceListing = {
      id: `mkt-${Date.now()}`,
      title: newTitle.trim(),
      providerName: newProvider.trim(),
      providerRole:
        newRole.trim() ||
        (isTangible ? 'Proveedor de bienes físicos · Cardano' : 'Proveedor digital · Cardano'),
      avatarUrl: '',
      mode: newMode,
      productType: newProductType,
      category: newCategory,
      priceUsd: Math.max(25, newPriceUsd),
      deliveryDays: Math.max(1, newDays),
      completedEscrows: 1,
      workerAddress: INITIAL_WALLET_ACCOUNTS[1].address,
      deliverables: isTangible
        ? [
            'Etiqueta física imprimible con código QR al Tx Hash en Cardanoscan',
            'Liquidación protegida en ADA (con Oráculo) o Stablecoin Cardano',
            'Direcciones físicas privadas visibles únicamente para las wallets propietarias',
          ]
        : [
            'Entrega electrónica verificada con hash SHA-256 on-chain',
            'Liquidación protegida en ADA (con Oráculo) o Stablecoin Cardano',
            'Garantía de reembolso automático si vence el deadline',
          ],
      description:
        newDescription.trim() ||
        (isTangible
          ? 'Producto tangible publicado en ADA Escrow con etiqueta QR verificable en Cardanoscan al concretar la operación.'
          : 'Servicio electrónico publicado en el Marketplace ADA Escrow con liquidación garantizada en Cardano.'),
      createdAt: new Date().toISOString(),
      logistics: logisticsPayload,
    };
    onPublishListing(created);
    setShowPublishModal(false);
    setNewTitle('');
    setNewProvider('');
    setNewRole('');
    setNewDescription('');
    setNewQuantityLabel('');
  };

  return (
    <div className="space-y-8">
      {/* Airbnb-style Centered Floating Search Bar */}
      <section className="flex flex-col items-center text-center pt-1">
        <p className="text-xs font-medium text-[#6A6A6A]">
          Marketplace Descentralizado · P2P, B2B y B2C sobre Cardano · 1% fee
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#222222] md:text-[38px] md:leading-[1.12] max-w-3xl">
          Contrata servicios y materias primas con garantía automática en Cardano
        </h1>

        {/* Signature Airbnb Rounded Search Pill */}
        <div className="mt-6 flex w-full max-w-[820px] flex-col sm:flex-row items-stretch sm:items-center rounded-2xl sm:rounded-full border border-[#DDDDDD] bg-white p-2 shadow-[0_3px_12px_rgba(0,0,0,0.08)]">
          <div className="flex flex-1 flex-col px-4 py-1.5 text-left">
            <label htmlFor="mkt-search" className="text-[11px] font-semibold text-[#222222]">
              Qué buscas
            </label>
            <input
              id="mkt-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Café, cobre, Aiken, diseño, Colombia…"
              className="w-full bg-transparent text-sm text-[#222222] placeholder:text-[#717171] focus:outline-none"
            />
          </div>

          <div className="hidden sm:block h-8 w-px bg-[#EBEBEB]" />

          <div className="flex flex-col px-4 py-1.5 text-left sm:w-44">
            <label htmlFor="mkt-mode" className="text-[11px] font-semibold text-[#222222]">
              Modalidad
            </label>
            <select
              id="mkt-mode"
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'ALL' | DealMode)}
              className="w-full bg-transparent text-sm text-[#6A6A6A] focus:outline-none cursor-pointer"
            >
              <option value="ALL">Todas (P2P/B2B/B2C)</option>
              <option value="P2P">P2P Freelance</option>
              <option value="B2B">B2B Empresas</option>
              <option value="B2C">B2C Directo</option>
            </select>
          </div>

          <div className="hidden sm:block h-8 w-px bg-[#EBEBEB]" />

          <div className="flex flex-col px-4 py-1.5 text-left sm:w-44">
            <label htmlFor="mkt-sort" className="text-[11px] font-semibold text-[#222222]">
              Ordenar por
            </label>
            <select
              id="mkt-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full bg-transparent text-sm text-[#6A6A6A] focus:outline-none cursor-pointer"
            >
              <option value="recent">Más recientes primero</option>
              <option value="oldest">Más antiguos primero</option>
              <option value="price_asc">Menor precio USD</option>
              <option value="price_desc">Mayor precio USD</option>
              <option value="fastest">Entrega más rápida</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('marketplace-grid');
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
            aria-label="Explorar resultados"
            className="mt-2 sm:mt-0 inline-flex h-11 sm:w-11 items-center justify-center gap-2 rounded-xl sm:rounded-full bg-[#456AC3] px-4 sm:px-0 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer shrink-0"
          >
            <Search className="h-4 w-4" />
            <span className="sm:hidden">Buscar</span>
          </button>
        </div>
      </section>

      {/* Airbnb Horizontal Category Icon Strip + Utility Controls */}
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EBEBEB] pb-2">
        <div className="flex items-center gap-7 overflow-x-auto pb-2 flex-1">
          {CATEGORY_TABS.map((cat) => {
            const Icon = cat.icon;
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`group relative flex flex-col items-center gap-1.5 pb-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#222222] font-semibold'
                    : 'text-[#717171] hover:text-[#222222]'
                }`}
              >
                <Icon
                  className={`h-5 w-5 transition-colors ${
                    active ? 'text-[#222222]' : 'text-[#717171] group-hover:text-[#222222]'
                  }`}
                />
                <span>{cat.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#222222]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 pb-2 shrink-0">
          <div className="inline-flex items-center rounded-xl border border-[#DDDDDD] bg-[#F7F7F7] p-0.5">
            <button
              type="button"
              onClick={() => setLayoutMode('cards')}
              aria-label="Vista en Cards"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                layoutMode === 'cards'
                  ? 'bg-white text-[#222222] shadow-sm'
                  : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('list')}
              aria-label="Vista en Lista"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                layoutMode === 'list'
                  ? 'bg-white text-[#222222] shadow-sm'
                  : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Lista
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPublishModal((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#222222] bg-white px-3.5 py-2 text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer whitespace-nowrap"
          >
            {showPublishModal ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showPublishModal ? 'Cancelar' : 'Publicar oferta'}
          </button>
        </div>
      </section>

      {/* Inline Publish Listing Drawer */}
      {showPublishModal && (
        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-[#DDDDDD] bg-[#F7F7F7] p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#222222]">
                Publicar nueva oferta en el Marketplace
              </h2>
              <p className="mt-0.5 text-xs text-[#6A6A6A]">
                Indica si es un producto tangible (habilita etiqueta física con QR de Cardanoscan) o electrónico.
              </p>
            </div>
            <span className="text-xs text-[#6A6A6A]">Liquidación en ADA o Stablecoin</span>
          </div>

          {/* Product Type Selector: Tangible vs Electronic */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#222222]">
              Tipo de producto o entregable
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setNewProductType('TANGIBLE');
                  if (!PHYSICAL_CATEGORY_LIST.has(newCategory)) {
                    setNewCategory('Bienes Físicos');
                  }
                }}
                className={`flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                  newProductType === 'TANGIBLE'
                    ? 'border-[#456AC3] bg-white shadow-xs'
                    : 'border-[#DDDDDD] bg-white/70 hover:border-[#B0B0B0]'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    newProductType === 'TANGIBLE'
                      ? 'bg-[#456AC3] text-white'
                      : 'bg-[#F0F0F0] text-[#484848]'
                  }`}
                >
                  <Package className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#222222]">
                    Producto Tangible (Físico)
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#6A6A6A]">
                    Bienes físicos, equipos o materias primas. Al machear el Escrow habilita{' '}
                    <strong className="font-semibold text-[#222222]">etiqueta imprimible con QR</strong>{' '}
                    a cardanoscan.io para adherir al empaque.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNewProductType('ELECTRONIC');
                  if (PHYSICAL_CATEGORY_LIST.has(newCategory)) {
                    setNewCategory('Desarrollo dApp');
                  }
                }}
                className={`flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all cursor-pointer ${
                  newProductType === 'ELECTRONIC'
                    ? 'border-[#222222] bg-white shadow-xs'
                    : 'border-[#DDDDDD] bg-white/70 hover:border-[#B0B0B0]'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    newProductType === 'ELECTRONIC'
                      ? 'bg-[#222222] text-white'
                      : 'bg-[#F0F0F0] text-[#484848]'
                  }`}
                >
                  <Laptop className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#222222]">
                    Producto / Servicio Electrónico
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#6A6A6A]">
                    Software, auditoría, diseño, licencias o entregables digitales verificados mediante enlace y hash SHA-256 on-chain.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#222222]">
                {newProductType === 'TANGIBLE'
                  ? 'Nombre del producto o lote físico'
                  : 'Título del servicio o producto digital'}
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={
                  newProductType === 'TANGIBLE'
                    ? 'Ej. Lote de Café Especialidad 500 kg o Reloj Edición Limitada'
                    : 'Ej. Desarrollo de contrato Plutus V3'
                }
                className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222222]">Nombre o Empresa</label>
              <input
                type="text"
                required
                value={newProvider}
                onChange={(e) => setNewProvider(e.target.value)}
                placeholder="Ej. Estudio Andino Web3"
                className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222222]">Especialidad</label>
              <input
                type="text"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder={
                  newProductType === 'TANGIBLE'
                    ? 'Ej. Exportador Certificado · Empaque sellado'
                    : 'Ej. Ingeniero Aiken · MeshJS'
                }
                className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222222]">Modalidad</label>
              <select
                value={newMode}
                onChange={(e) => setNewMode(e.target.value as DealMode)}
                className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
              >
                <option value="P2P">P2P (Freelance directo)</option>
                <option value="B2B">B2B (Entre empresas)</option>
                <option value="B2C">B2C (Venta directa)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222222]">Categoría</label>
              <select
                value={newCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
              >
                <option value="Bienes Físicos">Bienes Físicos (Tangible)</option>
                <option value="Granos / Café">Granos / Café (Tangible)</option>
                <option value="Metales">Metales (Tangible)</option>
                <option value="Smart Contracts">Smart Contracts (Electrónico)</option>
                <option value="Desarrollo dApp">Desarrollo dApp (Electrónico)</option>
                <option value="Seguridad & Oráculos">Seguridad & Oráculos (Electrónico)</option>
                <option value="Infraestructura B2B">Infraestructura B2B (Electrónico)</option>
                <option value="Diseño & Producto">Diseño & Producto (Electrónico)</option>
                <option value="Legal & Cumplimiento">Legal & Cumplimiento (Electrónico)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222222]">Precio (USD)</label>
                <input
                  type="number"
                  min={25}
                  value={newPriceUsd}
                  onChange={(e) => setNewPriceUsd(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 font-mono text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222222]">Plazo (días)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={newDays}
                  onChange={(e) => setNewDays(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 font-mono text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Extra Tangible Product Dispatch Metadata */}
          {newProductType === 'TANGIBLE' && (
            <div className="rounded-xl border border-[#456AC3]/25 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#222222]">
                  <QrCode className="h-4 w-4 text-[#456AC3]" />
                  Datos para envío físico y etiqueta QR Cardanoscan
                </span>
                <span className="text-[11px] font-medium text-[#456AC3]">
                  Etiqueta imprimible habilitada al fondear el acuerdo
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-medium text-[#222222]">
                    Cantidad / Empaque
                  </label>
                  <input
                    type="text"
                    value={newQuantityLabel}
                    onChange={(e) => setNewQuantityLabel(e.target.value)}
                    placeholder="Ej. 1 caja · 500 kg · 2 uds"
                    className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#222222]">
                    País origen
                  </label>
                  <input
                    type="text"
                    value={newOriginCountry}
                    onChange={(e) => setNewOriginCountry(e.target.value)}
                    placeholder="Ej. Colombia"
                    className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#222222]">
                    País destino
                  </label>
                  <input
                    type="text"
                    value={newDestinationCountry}
                    onChange={(e) => setNewDestinationCountry(e.target.value)}
                    placeholder="Ej. Estados Unidos"
                    className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#222222]">
                    Incoterm
                  </label>
                  <select
                    value={newIncoterm}
                    onChange={(e) =>
                      setNewIncoterm(e.target.value as TradeLogistics['incoterm'])
                    }
                    className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3 py-2 font-mono text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
                  >
                    <option value="DAP">DAP (Puerta a puerta)</option>
                    <option value="CIF">CIF (Costo, seguro y flete)</option>
                    <option value="FOB">FOB (Puerto origen)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#222222]">Descripción breve</label>
            <textarea
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder={
                newProductType === 'TANGIBLE'
                  ? 'Detalla especificaciones físicas, seriales, empaque y condiciones de entrega…'
                  : 'Detalla los entregables digitales cubiertos por el contrato de garantía…'
              }
              className="mt-1 w-full rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2.5 text-xs text-[#222222] focus:border-[#222222] focus:outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#456AC3] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
            >
              Publicar oferta
            </button>
          </div>
        </form>
      )}

      {/* Results meta strip */}
      <div
        id="marketplace-grid"
        className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6A6A6A]"
      >
        <span>
          <strong className="font-semibold text-[#222222]">{filtered.length}</strong> ofertas verificadas en Cardano Preprod
          {sortBy === 'recent' && ' · Ordenadas de más reciente a más antigua'}
        </span>
        <span className="inline-flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
          <span>Oráculo en vivo:</span>
          <AdaIcon className="h-3.5 w-3.5" />
          <span>1 ADA =</span>
          <AnimatedAdaPrice
            priceUsd={oracle.priceUsd}
            decimals={4}
            showSonar
            isListening={oracle.isRealtimeStream || oracle.isLiveApi}
            className="font-mono text-xs font-semibold tabular-nums text-[#222222]"
          />
          <span>· Acepta ADA (+15% colchón) o Stablecoin (1:1)</span>
        </span>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-[#222222]">
            No encontramos ofertas para esa búsqueda
          </p>
          <p className="mt-1 text-sm text-[#6A6A6A]">
            Prueba limpiando los filtros o seleccionando otra categoría.
          </p>
          <button
            type="button"
            onClick={() => {
              setModeFilter('ALL');
              setCategoryFilter('ALL');
              setSearchQuery('');
            }}
            className="mt-5 rounded-xl bg-[#222222] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer"
          >
            Mostrar todas las ofertas
          </button>
        </div>
      ) : layoutMode === 'cards' ? (
        /* AIRBNB PHOTO-FIRST CARD GALLERY */
        <div className="grid grid-cols-1 gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const calc = calculateLockDeposit(item.priceUsd, oracle.priceUsd, 15);
            const isSaved = savedIds.includes(item.id);
            const initials = item.providerName
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <article key={item.id} className="group flex flex-col">
                {/* Large Airbnb Aspect-[4/3] Rounded-2xl Media Frame */}
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F7F7F7]">
                  <button
                    type="button"
                    onClick={() => setInspectedListing(item)}
                    className="block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#456AC3]"
                  >
                    {item.avatarUrl ? (
                      <img
                        src={item.avatarUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-[#F0F0F0] text-[#222222]">
                        <span className="font-display text-3xl font-bold">{initials}</span>
                        <span className="mt-1 text-xs text-[#6A6A6A]">{item.category}</span>
                      </div>
                    )}
                  </button>

                  {/* Airbnb Top-Right Subtle Favorite Heart Button */}
                  <button
                    type="button"
                    onClick={() => toggleSaved(item.id)}
                    aria-label={isSaved ? 'Quitar de favoritos' : 'Guardar oferta'}
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/25 backdrop-blur-sm text-white hover:scale-105 transition-transform cursor-pointer"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        isSaved ? 'fill-[#456AC3] text-[#456AC3]' : 'text-white'
                      }`}
                    />
                  </button>
                </div>

                {/* Airbnb Clean Typographic Stack Directly Under Photo */}
                <div className="mt-3.5 flex flex-1 flex-col justify-between space-y-2">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectedListing(item)}
                        className="text-left font-display text-[15px] font-semibold leading-snug text-[#222222] hover:underline cursor-pointer line-clamp-1"
                      >
                        {item.title}
                      </button>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#222222] shrink-0 pt-0.5">
                        <Star className="h-3.5 w-3.5 fill-[#222222] text-[#222222]" />
                        <span className="font-mono tabular-nums">5.0</span>
                        <span className="text-[#6A6A6A]">({item.completedEscrows})</span>
                      </span>
                    </div>

                    <p className="text-[13px] text-[#6A6A6A] truncate">
                      {item.providerName} · {item.mode} ·{' '}
                      <span
                        className={
                          isTangibleProduct(item)
                            ? 'font-medium text-[#456AC3]'
                            : 'text-[#6A6A6A]'
                        }
                      >
                        {isTangibleProduct(item) ? 'Producto tangible' : 'Electrónico'}
                      </span>
                    </p>

                    {item.logistics ? (
                      <p className="inline-flex items-center gap-1.5 text-[13px] text-[#6A6A6A]">
                        <Globe className="h-3.5 w-3.5 text-[#222222] shrink-0" />
                        <span>
                          {item.logistics.originCountry} → {item.logistics.destinationCountry} · {item.logistics.incoterm} · Etiqueta QR
                        </span>
                      </p>
                    ) : isTangibleProduct(item) ? (
                      <p className="inline-flex items-center gap-1.5 text-[13px] text-[#456AC3]">
                        <QrCode className="h-3.5 w-3.5 shrink-0" />
                        <span>Producto físico · Etiqueta QR Cardanoscan al fondear</span>
                      </p>
                    ) : (
                      <p className="text-[13px] text-[#6A6A6A]">
                        Entrega digital en {item.deliveryDays} días · Protección Oráculo o Stablecoin
                      </p>
                    )}
                  </div>

                  {/* Price + Actions Line */}
                  <div className="flex items-baseline justify-between gap-3 pt-1.5">
                    <div className="inline-flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
                      <span className="text-[15px] font-bold text-[#222222]">
                        ${item.priceUsd.toLocaleString('en-US')} USD
                      </span>
                      <span className="inline-flex items-center gap-1 font-sans text-xs text-[#6A6A6A]">
                        <span>· Lock</span>
                        <AdaIcon className="h-3.5 w-3.5" />
                        <span className="font-mono">{formatAda(calc.totalLockedAda, 0)}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-semibold shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectedListing(item)}
                        className="text-[#222222] underline underline-offset-2 hover:text-[#6A6A6A] cursor-pointer"
                      >
                        Detalle
                      </button>
                      <button
                        type="button"
                        onClick={() => onHireListing(item)}
                        className="inline-flex items-center gap-1 text-[#456AC3] hover:text-[#3756A6] cursor-pointer"
                      >
                        Contratar
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* CLEAN LIST VIEW */
        <div className="divide-y divide-[#EBEBEB] overflow-hidden rounded-2xl border border-[#EBEBEB] bg-white">
          {filtered.map((item) => {
            const calc = calculateLockDeposit(item.priceUsd, oracle.priceUsd, 15);
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-[#F7F7F7] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  {item.avatarUrl ? (
                    <img
                      src={item.avatarUrl}
                      alt={item.providerName}
                      referrerPolicy="no-referrer"
                      className="h-14 w-16 rounded-xl object-cover shrink-0 bg-[#F7F7F7]"
                    />
                  ) : (
                    <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-xl bg-[#F0F0F0] font-display text-sm font-bold text-[#222222]">
                      {item.providerName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs text-[#6A6A6A]">
                      {isTangibleProduct(item) ? 'Producto tangible (QR)' : 'Electrónico'} ·{' '}
                      {item.mode} · {item.category} · {item.deliveryDays} días
                      {item.logistics
                        ? ` · ${item.logistics.originCountry} → ${item.logistics.destinationCountry}`
                        : ''}
                    </p>
                    <p className="font-display text-sm font-semibold text-[#222222] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#6A6A6A] truncate">
                      {item.providerName} — {item.providerRole}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-5 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <p className="text-sm font-bold text-[#222222]">
                      {formatUsd(item.priceUsd, 0)}
                    </p>
                    <p className="inline-flex items-center justify-end gap-1 text-xs text-[#6A6A6A]">
                      <span>Lock</span>
                      <AdaIcon className="h-3.5 w-3.5" />
                      <span>{formatAda(calc.totalLockedAda, 1)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectedListing(item)}
                      className="rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2 text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] cursor-pointer whitespace-nowrap"
                    >
                      Ver detalle
                    </button>
                    <button
                      type="button"
                      onClick={() => onHireListing(item)}
                      className="rounded-xl bg-[#456AC3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3756A6] cursor-pointer whitespace-nowrap"
                    >
                      Contratar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Airbnb-style Listing Detail & Escrow Reservation Modal */}
      {inspectedListing && (
        <ListingDetailModal
          listing={inspectedListing}
          oracle={oracle}
          onClose={() => setInspectedListing(null)}
          onHire={() => {
            const target = inspectedListing;
            setInspectedListing(null);
            onHireListing(target);
          }}
        />
      )}
    </div>
  );
}

interface ListingDetailModalProps {
  listing: MarketplaceListing;
  oracle: OracleSnapshot;
  onClose: () => void;
  onHire: () => void;
}

function ListingDetailModal({
  listing,
  oracle,
  onClose,
  onHire,
}: ListingDetailModalProps) {
  const lockCalc = calculateLockDeposit(listing.priceUsd, oracle.priceUsd, 15);
  const scenarios = [
    { label: 'ADA cae -10%', pct: -10 },
    { label: 'ADA estable (0%)', pct: 0 },
    { label: 'ADA sube +15%', pct: 15 },
  ].map((s) => {
    const releasePrice = Number((oracle.priceUsd * (1 + s.pct / 100)).toFixed(4));
    const split = calculateReleaseSplit(
      listing.priceUsd,
      lockCalc.totalLockedAda,
      oracle.priceUsd,
      releasePrice,
      1,
      'ADA'
    );
    return { ...s, releasePrice, split };
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detalle y simulación para ${listing.title}`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EBEBEB] bg-white px-6 py-4">
          <p className="text-xs font-medium text-[#6A6A6A]">
            {isTangibleProduct(listing) ? 'Producto tangible' : 'Producto / Servicio electrónico'} ·{' '}
            {listing.mode} · {listing.category} · {listing.completedEscrows} escrows verificados
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12">
          {/* Left: Photo + Description + Deliverables */}
          <div className="lg:col-span-7 space-y-5">
            {listing.avatarUrl && (
              <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#F7F7F7]">
                <img
                  src={listing.avatarUrl}
                  alt={listing.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div>
              <h2 className="font-display text-2xl font-bold text-[#222222]">
                {listing.title}
              </h2>
              <p className="mt-1 text-sm text-[#6A6A6A]">
                Ofrecido por <strong className="text-[#222222]">{listing.providerName}</strong> · {listing.providerRole}
              </p>
              <p className="mt-0.5 font-mono text-xs text-[#717171]">
                Wallet Cardano: {shortenAddress(listing.workerAddress, 12, 8)}
              </p>
            </div>

            <p className="border-t border-[#EBEBEB] pt-4 text-sm leading-relaxed text-[#484848]">
              {listing.description}
            </p>

            {isTangibleProduct(listing) && (
              <div className="rounded-xl border border-[#456AC3]/25 bg-[#EEF2FB]/60 p-4 space-y-2 text-xs">
                <p className="inline-flex items-center gap-1.5 font-semibold text-[#222222]">
                  <QrCode className="h-4 w-4 text-[#456AC3]" />
                  Producto tangible con etiqueta QR imprimible de Cardanoscan
                </p>
                <p className="leading-relaxed text-[#484848]">
                  Al fondear este acuerdo en Cardano, podrás imprimir una etiqueta física con el código QR del{' '}
                  <strong className="text-[#222222]">Transaction Hash</strong> apuntando a{' '}
                  <span className="font-mono text-[#456AC3]">cardanoscan.io</span> para colocarla en el empaque y que cualquier teléfono verifique la operación.
                </p>
                {listing.logistics && (
                  <>
                    <p className="inline-flex items-center gap-1.5 pt-1 font-medium text-[#222222]">
                      <Globe className="h-3.5 w-3.5 text-[#456AC3]" />
                      Ruta: {listing.logistics.originCountry} → {listing.logistics.destinationCountry} ({listing.logistics.incoterm}) · {listing.logistics.quantityLabel}
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-[#008A05] font-medium">
                      <Lock className="h-3.5 w-3.5" />
                      Las direcciones exactas de origen y destino solo se revelan a las wallets propietarias al firmar el contrato.
                    </p>
                  </>
                )}
              </div>
            )}

            <div className="border-t border-[#EBEBEB] pt-4">
              <h3 className="font-display text-sm font-semibold text-[#222222]">
                Entregables incluidos en el Escrow
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#484848]">
                {listing.deliverables.map((d) => (
                  <li key={d} className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#008A05]" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right: Airbnb Floating Checkout / Escrow Calculator Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#DDDDDD] bg-white p-6 shadow-[0_6px_16px_rgba(0,0,0,0.08)] space-y-5">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-2xl font-bold tabular-nums text-[#222222]">
                  ${listing.priceUsd.toLocaleString('en-US')} USD
                </span>
                <span className="text-xs text-[#6A6A6A]">
                  Plazo {listing.deliveryDays} días
                </span>
              </div>

              <div className="space-y-2 border-y border-[#EBEBEB] py-4 text-xs">
                <div className="flex justify-between items-center">
                  <span className="inline-flex items-center gap-1.5 text-[#6A6A6A]">
                    <AdaIcon className="h-3.5 w-3.5" />
                    <span>Opción ADA (+15% colchón)</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-[#222222]">
                    <AdaIcon className="h-3.5 w-3.5" />
                    <span>{formatAda(lockCalc.totalLockedAda, 1)}</span>
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6A6A6A]">Opción Stablecoin (USDM/USDA)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#008A05]">
                    ${(listing.priceUsd * 1.01).toLocaleString('en-US', { minimumFractionDigits: 2 })} (0% colchón)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6A6A6A]">Fee del protocolo</span>
                  <span className="font-mono font-semibold tabular-nums text-[#222222]">
                    1.0% (${(listing.priceUsd * 0.01).toFixed(2)})
                  </span>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#222222]">
                  Simulación del split en Aiken (Modo ADA)
                </p>
                <div className="mt-2.5 divide-y divide-[#EBEBEB] rounded-xl border border-[#EBEBEB] text-[11px]">
                  {scenarios.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between px-3 py-2.5"
                    >
                      <div>
                        <p className="inline-flex items-center gap-1 font-medium text-[#222222]">
                          <AdaIcon className="h-3.5 w-3.5" />
                          <span>{row.label}</span>
                        </p>
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[#6A6A6A]">
                          <span>1 ADA =</span>
                          <AnimatedAdaPrice
                            priceUsd={row.releasePrice}
                            decimals={4}
                            showSonar={row.pct === 0}
                            isListening={oracle.isRealtimeStream || oracle.isLiveApi}
                            className="font-mono text-[11px] font-medium tabular-nums text-[#6A6A6A]"
                          />
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="inline-flex items-center justify-end gap-1 font-semibold text-[#008A05]">
                          <span>Prov:</span>
                          <AdaIcon className="h-3 w-3" />
                          <span>{formatAda(row.split.workerAda, 0)}</span>
                        </p>
                        <p className="text-[#6A6A6A]">
                          Vuelto: {formatAda(row.split.clientRefundAda, 0)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onHire}
                className="w-full rounded-xl bg-[#456AC3] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer"
              >
                Configurar y contratar con Escrow
              </button>
              <p className="text-center text-[11px] text-[#6A6A6A]">
                Podrás elegir pagar en ADA o Stablecoin en el siguiente paso.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
