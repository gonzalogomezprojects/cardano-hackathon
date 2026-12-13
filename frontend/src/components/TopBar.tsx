import { Wallet } from 'lucide-react';
import type { AppSection, WalletAccount } from '../types/escrow';
import { formatAda, shortenAddress } from '../data/escrowMath';
import { AdaIcon } from './AdaIcon';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  isWalletConnected: boolean;
  activeAccount: WalletAccount;
  pendingTxCount: number;
  isBrowserExtensionInstalled?: boolean;
  onOpenWalletPlugin: () => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'dashboard', label: 'Acuerdos' },
  { id: 'create', label: 'Crear Escrow' },
  { id: 'wallet', label: 'ADA Escrow Wallet' },
  { id: 'contracts', label: 'Contratos Aiken' },
  { id: 'timeline', label: 'Timeline' },
];

export function TopBar({
  activeSection,
  onNavigate,
  isWalletConnected,
  activeAccount,
  pendingTxCount,
  isBrowserExtensionInstalled = false,
  onOpenWalletPlugin,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#EBEBEB] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-3 sm:gap-6 sm:px-6 sm:py-3.5">
        {/* Zone 1: Single-line Airbnb-style coral brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('marketplace')}
          className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-[#456AC3] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#3756A6] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#456AC3] rounded sm:text-xl"
        >
          <AdaIcon className="h-5 w-5 sm:h-6 sm:w-6" />
          <span>ADA Escrow</span>
        </button>

        {/* Zone 2: Desktop single-line text links */}
        <nav
          aria-label="Navegación principal"
          className="hidden lg:flex items-center gap-5 text-sm font-medium xl:gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222222] rounded ${
                  isActive
                    ? 'text-[#222222] font-semibold'
                    : 'text-[#6A6A6A] hover:text-[#222222]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#222222]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary Airbnb-style rounded wallet button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenWalletPlugin}
            title={
              isBrowserExtensionInstalled
                ? 'Abrir extensión ADA Escrow Wallet instalada en el navegador'
                : 'Abrir ADA Escrow Wallet'
            }
            className="inline-flex items-center gap-2 rounded-full border border-[#DDDDDD] bg-white px-3 py-1.5 text-xs font-medium text-[#222222] shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:shadow-[0_3px_10px_rgba(0,0,0,0.12)] transition-shadow whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#456AC3] sm:gap-2.5 sm:px-4 sm:py-2 sm:text-sm"
          >
            <Wallet className="h-4 w-4 text-[#456AC3] shrink-0" />
            {isWalletConnected ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums text-[#222222]">
                <AdaIcon className="h-3.5 w-3.5" />
                <span>
                  {formatAda(activeAccount.balanceAda, 0)} · {shortenAddress(activeAccount.address, 7, 4)}
                </span>
              </span>
            ) : (
                <>
                  <span className="sm:hidden">Conectar</span>
                  <span className="hidden sm:inline">Conectar Wallet</span>
                </>
            )}
            {pendingTxCount > 0 && (
              <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#456AC3] px-1.5 font-mono text-xs font-bold text-white">
                {pendingTxCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile & tablet compact scrollable nav row */}
      <nav
        aria-label="Navegación móvil y tablet"
        className="flex lg:hidden items-center gap-4 overflow-x-auto border-t border-[#EBEBEB] px-4 text-xs font-medium no-scrollbar sm:gap-5 sm:px-6"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative shrink-0 cursor-pointer whitespace-nowrap py-2.5 transition-colors ${
                isActive ? 'text-[#222222] font-semibold' : 'text-[#6A6A6A] hover:text-[#222222]'
              }`}
            >
              {item.label}
              {isActive && (
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-[#222222]" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
