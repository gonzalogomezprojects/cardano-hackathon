import { AdaEscrowWalletCore, type AdaEscrowWalletCoreProps } from './AdaEscrowWalletCore';

export interface WalletPluginDrawerProps extends Omit<AdaEscrowWalletCoreProps, 'variant'> {
  isOpen: boolean;
  onClose: () => void;
}

export function WalletPluginDrawer({
  isOpen,
  onClose,
  ...coreProps
}: WalletPluginDrawerProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        aria-label="Extensión de Navegador ADA Escrow Wallet"
        onClick={(e) => e.stopPropagation()}
        className="mt-16 mr-4 mb-4 flex w-full max-w-[420px] flex-col overflow-hidden rounded-2xl border border-[#DDDDDD] bg-white shadow-2xl"
      >
        <AdaEscrowWalletCore variant="drawer" onClose={onClose} {...coreProps} />
      </aside>
    </div>
  );
}
