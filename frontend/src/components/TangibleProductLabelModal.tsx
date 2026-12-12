import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Package,
  Printer,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { EscrowAgreement } from '../types/escrow';
import {
  PROTOCOL_CONSTANTS,
  formatAda,
  formatToken,
  formatUsd,
  isStablecoinCurrency,
  shortenAddress,
} from '../data/escrowMath';
import { AdaIcon } from './AdaIcon';

type LabelFormat = 'sticker_4x6' | 'card_landscape';
type CardanoscanNetwork = 'mainnet' | 'preprod';
type TxKind = 'lock' | 'deliver' | 'release' | 'refund';

interface TangibleProductLabelModalProps {
  agreement: EscrowAgreement;
  onClose: () => void;
}

const TX_KIND_META: Record<TxKind, { label: string; badge: string }> = {
  lock: { label: 'Tx Lock (Fondeo)', badge: 'Fondeo Escrow (Lock)' },
  deliver: { label: 'Tx Deliver (Entrega)', badge: 'Entrega Registrada (Deliver)' },
  release: { label: 'Tx Release (Liquidación)', badge: 'Liquidación Final (Release)' },
  refund: { label: 'Tx Refund (Reembolso)', badge: 'Reembolso (Refund)' },
};

const STATUS_TEXT: Record<EscrowAgreement['status'], string> = {
  LOCKED: 'Custodia Activa (Locked)',
  DELIVERED: 'En Tránsito / Entregado',
  RELEASED: 'Liquidado On-Chain',
  REFUNDED: 'Reembolsado',
};

function getAvailableTxs(agreement: EscrowAgreement): { kind: TxKind; hash: string }[] {
  const list: { kind: TxKind; hash: string }[] = [];
  if (agreement.txHashes.release) {
    list.push({ kind: 'release', hash: agreement.txHashes.release });
  }
  if (agreement.txHashes.deliver) {
    list.push({ kind: 'deliver', hash: agreement.txHashes.deliver });
  }
  if (agreement.txHashes.lock) {
    list.push({ kind: 'lock', hash: agreement.txHashes.lock });
  }
  if (agreement.txHashes.refund) {
    list.push({ kind: 'refund', hash: agreement.txHashes.refund });
  }
  return list;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawCardanoStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#456AC3';

  const drawDot = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x - 16, y - 16, r, 0, Math.PI * 2);
    ctx.fill();
  };

  // Inner ring (6 dots)
  [
    [16, 10.6],
    [20.7, 13.3],
    [20.7, 18.7],
    [16, 21.4],
    [11.3, 18.7],
    [11.3, 13.3],
  ].forEach(([x, y]) => drawDot(x, y, 1.55));

  // Middle ring A
  [
    [16, 5.6],
    [25, 10.8],
    [25, 21.2],
    [16, 26.4],
    [7, 21.2],
    [7, 10.8],
  ].forEach(([x, y]) => drawDot(x, y, 1.15));

  // Middle ring B
  [
    [20.9, 7.6],
    [25.7, 16],
    [20.9, 24.4],
    [11.1, 24.4],
    [6.3, 16],
    [11.1, 7.6],
  ].forEach(([x, y]) => drawDot(x, y, 1.0));

  // Outer ring
  [
    [16, 2.2],
    [27.9, 9.1],
    [27.9, 22.9],
    [16, 29.8],
    [4.1, 22.9],
    [4.1, 9.1],
  ].forEach(([x, y]) => drawDot(x, y, 0.72));

  ctx.restore();
}

export function TangibleProductLabelModal({
  agreement,
  onClose,
}: TangibleProductLabelModalProps) {
  const availableTxs = useMemo(() => getAvailableTxs(agreement), [agreement]);
  const [selectedTxKind, setSelectedTxKind] = useState<TxKind>(
    () => availableTxs[0]?.kind ?? 'lock'
  );
  const [network, setNetwork] = useState<CardanoscanNetwork>(() =>
    agreement.onChainPreprod ? 'preprod' : 'mainnet'
  );
  const [labelFormat, setLabelFormat] = useState<LabelFormat>('sticker_4x6');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);

  const activeTx =
    availableTxs.find((t) => t.kind === selectedTxKind) ??
    availableTxs[0] ?? {
      kind: 'lock' as TxKind,
      hash: agreement.txHashes.lock,
    };

  const cardanoscanBaseUrl =
    network === 'mainnet'
      ? PROTOCOL_CONSTANTS.CARDANOSCAN_MAINNET_TX
      : PROTOCOL_CONSTANTS.CARDANOSCAN_PREPROD_TX;
  const cardanoscanUrl = `${cardanoscanBaseUrl}${activeTx.hash}`;
  const isStable = isStablecoinCurrency(agreement.currency);

  const lockedDisplay = isStable
    ? formatToken(
        agreement.lockedTokenAmount ?? agreement.amountUsd * 1.01,
        agreement.currency,
        2
      )
    : formatAda(agreement.lockedAda, 2);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(cardanoscanUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 640,
      color: {
        dark: '#111827',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [cardanoscanUrl]);

  useEffect(() => {
    const onAfterPrint = () => {
      document.body.classList.remove('ada-printing-label');
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      document.body.classList.remove('ada-printing-label');
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  const handlePrint = () => {
    document.body.classList.add('ada-printing-label');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('ada-printing-label');
    }, 800);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(cardanoscanUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadPng = async () => {
    if (!qrDataUrl || isExportingPng) return;
    setIsExportingPng(true);
    try {
      const isPortrait = labelFormat === 'sticker_4x6';
      const width = isPortrait ? 1200 : 1640;
      const height = isPortrait ? 1760 : 1040;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White paper stock background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // Outer printable sticker frame
      const pad = 42;
      const cardX = pad;
      const cardY = pad;
      const cardW = width - pad * 2;
      const cardH = height - pad * 2;

      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#111827';
      ctx.stroke();

      // Top Cardano brand bar
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
      ctx.clip();
      ctx.fillStyle = '#456AC3';
      ctx.fillRect(cardX, cardY, cardW, 18);
      ctx.restore();

      // Load QR image
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = qrDataUrl;
      });

      const innerX = cardX + 48;
      const innerW = cardW - 96;

      // Header Brand + Agreement ID
      drawCardanoStarburst(ctx, innerX + 26, cardY + 76, 1.45);
      ctx.fillStyle = '#111827';
      ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('ADA Escrow', innerX + 64, cardY + 72);

      ctx.fillStyle = '#6A6A6A';
      ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
      ctx.fillText('Certificado de Producto Tangible · Cardano Plutus V3', innerX + 64, cardY + 102);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#456AC3';
      ctx.font = '700 28px "JetBrains Mono", monospace';
      ctx.fillText(agreement.id, cardX + cardW - 48, cardY + 72);
      ctx.fillStyle = '#111827';
      ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
      ctx.fillText(STATUS_TEXT[agreement.status], cardX + cardW - 48, cardY + 102);
      ctx.textAlign = 'left';

      // Divider
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerX, cardY + 132);
      ctx.lineTo(innerX + innerW, cardY + 132);
      ctx.stroke();

      if (isPortrait) {
        // Title & logistics block
        ctx.fillStyle = '#111827';
        ctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
        const titleLines = wrapCanvasText(ctx, agreement.title, innerW, 2);
        titleLines.forEach((line, idx) => {
          ctx.fillText(line, innerX, cardY + 188 + idx * 46);
        });

        let cursorY = cardY + 198 + titleLines.length * 46;
        ctx.fillStyle = '#4B5563';
        ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
        const metaLine = agreement.logistics
          ? `${agreement.logistics.quantityLabel}  ·  ${agreement.logistics.originCountry} → ${agreement.logistics.destinationCountry} (${agreement.logistics.incoterm})`
          : `${agreement.mode} · ${agreement.category} · Producto Tangible Verificado`;
        ctx.fillText(metaLine, innerX, cursorY);

        // QR container
        cursorY += 42;
        const qrBoxH = 690;
        drawRoundedRect(ctx, innerX, cursorY, innerW, qrBoxH, 24);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#CBD5E1';
        ctx.stroke();

        const qrSize = 480;
        const qrX = innerX + (innerW - qrSize) / 2;
        const qrY = cursorY + 40;
        drawRoundedRect(ctx, qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 20);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#E2E8F0';
        ctx.stroke();
        ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#111827';
        ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(
          'Escanea con cualquier teléfono para verificar en Cardanoscan',
          innerX + innerW / 2,
          qrY + qrSize + 66
        );
        ctx.fillStyle = '#456AC3';
        ctx.font = '600 20px "JetBrains Mono", monospace';
        ctx.fillText(
          `${TX_KIND_META[activeTx.kind].badge} · ${network === 'mainnet' ? 'cardanoscan.io' : 'preprod.cardanoscan.io'}`,
          innerX + innerW / 2,
          qrY + qrSize + 104
        );
        ctx.textAlign = 'left';

        // Transaction Hash strip
        const hashBoxY = cursorY + qrBoxH + 34;
        drawRoundedRect(ctx, innerX, hashBoxY, innerW, 178, 18);
        ctx.fillStyle = '#F7F7F7';
        ctx.fill();
        ctx.strokeStyle = '#E5E7EB';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#6A6A6A';
        ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
        ctx.fillText('TRANSACTION HASH (OPERACIÓN MACHEADA ON-CHAIN)', innerX + 26, hashBoxY + 38);

        ctx.fillStyle = '#111827';
        ctx.font = '600 24px "JetBrains Mono", monospace';
        ctx.fillText(activeTx.hash.slice(0, 32), innerX + 26, hashBoxY + 80);
        ctx.fillText(activeTx.hash.slice(32), innerX + 26, hashBoxY + 114);

        ctx.fillStyle = '#456AC3';
        ctx.font = '500 18px "JetBrains Mono", monospace';
        const displayUrl =
          cardanoscanUrl.length > 74 ? `${cardanoscanUrl.slice(0, 72)}…` : cardanoscanUrl;
        ctx.fillText(displayUrl, innerX + 26, hashBoxY + 154);

        // Custody Metadata Footer
        const footY = hashBoxY + 218;
        ctx.strokeStyle = '#E5E7EB';
        ctx.beginPath();
        ctx.moveTo(innerX, footY);
        ctx.lineTo(innerX + innerW, footY);
        ctx.stroke();

        const colW = innerW / 3;
        const fields = [
          {
            label: 'VALOR PACTADO',
            val: formatUsd(agreement.amountUsd, 2),
            sub: `Fondeo: ${lockedDisplay}`,
          },
          {
            label: 'PROVEEDOR / EXPORTADOR',
            val: agreement.workerLabel,
            sub: shortenAddress(agreement.workerAddress, 10, 6),
          },
          {
            label: 'COMPRADOR / CLIENTE',
            val: agreement.clientLabel,
            sub: shortenAddress(agreement.clientAddress, 10, 6),
          },
        ];

        fields.forEach((f, idx) => {
          const x = innerX + idx * colW;
          ctx.fillStyle = '#6A6A6A';
          ctx.font = '600 16px "DM Sans", system-ui, sans-serif';
          ctx.fillText(f.label, x, footY + 42);
          ctx.fillStyle = '#111827';
          ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
          const shortVal = f.val.length > 22 ? `${f.val.slice(0, 20)}…` : f.val;
          ctx.fillText(shortVal, x, footY + 76);
          ctx.fillStyle = '#6A6A6A';
          ctx.font = '500 17px "JetBrains Mono", monospace';
          ctx.fillText(f.sub, x, footY + 106);
        });

        ctx.fillStyle = '#6A6A6A';
        ctx.font = '500 17px "DM Sans", system-ui, sans-serif';
        ctx.fillText(
          `Emitida: ${new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })} · Direcciones físicas privadas cifradas en Datum (no expuestas en empaque).`,
          innerX,
          cardY + cardH - 36
        );
      } else {
        // Landscape 14x9 cm Authenticity Card layout
        const leftW = 860;
        const rightX = innerX + leftW + 44;
        const rightW = innerW - leftW - 44;

        ctx.fillStyle = '#111827';
        ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
        const titleLines = wrapCanvasText(ctx, agreement.title, leftW, 2);
        titleLines.forEach((line, idx) => {
          ctx.fillText(line, innerX, cardY + 200 + idx * 48);
        });

        const metaY = cardY + 215 + titleLines.length * 48;
        ctx.fillStyle = '#4B5563';
        ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
        const metaLine = agreement.logistics
          ? `${agreement.logistics.quantityLabel} · ${agreement.logistics.originCountry} → ${agreement.logistics.destinationCountry} (${agreement.logistics.incoterm})`
          : `${agreement.mode} · ${agreement.category} · Producto Tangible`;
        ctx.fillText(metaLine, innerX, metaY);

        // Tx hash box on left
        const hashY = metaY + 42;
        drawRoundedRect(ctx, innerX, hashY, leftW, 186, 18);
        ctx.fillStyle = '#F7F7F7';
        ctx.fill();
        ctx.strokeStyle = '#E5E7EB';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#6A6A6A';
        ctx.font = '600 17px "DM Sans", system-ui, sans-serif';
        ctx.fillText(
          `OPERACIÓN MACHEADA · ${TX_KIND_META[activeTx.kind].badge.toUpperCase()}`,
          innerX + 24,
          hashY + 38
        );
        ctx.fillStyle = '#111827';
        ctx.font = '600 22px "JetBrains Mono", monospace';
        ctx.fillText(activeTx.hash.slice(0, 32), innerX + 24, hashY + 82);
        ctx.fillText(activeTx.hash.slice(32), innerX + 24, hashY + 116);
        ctx.fillStyle = '#456AC3';
        ctx.font = '500 17px "JetBrains Mono", monospace';
        const shortUrl =
          cardanoscanUrl.length > 64 ? `${cardanoscanUrl.slice(0, 62)}…` : cardanoscanUrl;
        ctx.fillText(shortUrl, innerX + 24, hashY + 158);

        // Custody metadata grid bottom-left
        const gridY = hashY + 224;
        const cols = [
          { label: 'MONTO PACTADO', val: formatUsd(agreement.amountUsd, 2), sub: lockedDisplay },
          {
            label: 'PROVEEDOR',
            val: agreement.workerLabel,
            sub: shortenAddress(agreement.workerAddress, 9, 5),
          },
          {
            label: 'COMPRADOR',
            val: agreement.clientLabel,
            sub: shortenAddress(agreement.clientAddress, 9, 5),
          },
        ];
        cols.forEach((c, idx) => {
          const x = innerX + idx * (leftW / 3);
          ctx.fillStyle = '#6A6A6A';
          ctx.font = '600 15px "DM Sans", system-ui, sans-serif';
          ctx.fillText(c.label, x, gridY);
          ctx.fillStyle = '#111827';
          ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
          const shortVal = c.val.length > 18 ? `${c.val.slice(0, 16)}…` : c.val;
          ctx.fillText(shortVal, x, gridY + 34);
          ctx.fillStyle = '#6A6A6A';
          ctx.font = '500 16px "JetBrains Mono", monospace';
          ctx.fillText(c.sub, x, gridY + 62);
        });

        // Right column QR Panel
        const qrBoxY = cardY + 168;
        const qrBoxH = cardH - 220;
        drawRoundedRect(ctx, rightX, qrBoxY, rightW, qrBoxH, 24);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 2;
        ctx.stroke();

        const qrSize = Math.min(rightW - 76, 460);
        const qrX = rightX + (rightW - qrSize) / 2;
        const qrY = qrBoxY + 46;
        drawRoundedRect(ctx, qrX - 16, qrY - 16, qrSize + 32, qrSize + 32, 18);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#E2E8F0';
        ctx.stroke();
        ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#111827';
        ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('Escanea con tu teléfono', rightX + rightW / 2, qrY + qrSize + 64);
        ctx.fillStyle = '#456AC3';
        ctx.font = '600 18px "JetBrains Mono", monospace';
        ctx.fillText(
          network === 'mainnet' ? 'cardanoscan.io' : 'preprod.cardanoscan.io',
          rightX + rightW / 2,
          qrY + qrSize + 98
        );
        ctx.textAlign = 'left';
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `etiqueta-qr-${agreement.id.toLowerCase()}-${activeTx.kind}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Etiqueta imprimible con QR Cardanoscan para ${agreement.id}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Top Modal Header (Hidden on Print) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEBEB] bg-white px-6 py-4 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FB] text-[#456AC3]">
              <Package className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#222222] truncate">
                Etiqueta física verificable · {agreement.id}
              </h2>
              <p className="text-xs text-[#6A6A6A] truncate">
                Adhiere este sello con QR al producto tangible para que cualquier teléfono verifique el hash en Cardanoscan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista de etiqueta"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Config Toolbar (Hidden on Print) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EBEBEB] bg-[#F7F7F7] px-6 py-3.5 text-xs print:hidden">
          <div className="flex flex-wrap items-center gap-4">
            {/* Operation hash selector */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="label-tx-select"
                className="font-semibold text-[#222222] whitespace-nowrap"
              >
                Operación:
              </label>
              <select
                id="label-tx-select"
                value={activeTx.kind}
                onChange={(e) => setSelectedTxKind(e.target.value as TxKind)}
                className="rounded-lg border border-[#DDDDDD] bg-white px-2.5 py-1.5 font-mono text-xs text-[#222222] focus:border-[#456AC3] focus:outline-none cursor-pointer"
              >
                {availableTxs.map((tx) => (
                  <option key={tx.kind} value={tx.kind}>
                    {TX_KIND_META[tx.kind].label}
                  </option>
                ))}
              </select>
            </div>

            {/* Cardanoscan Domain Toggle */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#DDDDDD] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setNetwork('mainnet')}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  network === 'mainnet'
                    ? 'bg-[#222222] text-white'
                    : 'text-[#6A6A6A] hover:text-[#222222]'
                }`}
              >
                cardanoscan.io
              </button>
              <button
                type="button"
                onClick={() => setNetwork('preprod')}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  network === 'preprod'
                    ? 'bg-[#222222] text-white'
                    : 'text-[#6A6A6A] hover:text-[#222222]'
                }`}
              >
                preprod.cardanoscan.io
              </button>
            </div>

            {/* Format Toggle */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#DDDDDD] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setLabelFormat('sticker_4x6')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  labelFormat === 'sticker_4x6'
                    ? 'bg-[#456AC3] text-white'
                    : 'text-[#6A6A6A] hover:text-[#222222]'
                }`}
              >
                Etiqueta 10×15 cm
              </button>
              <button
                type="button"
                onClick={() => setLabelFormat('card_landscape')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  labelFormat === 'card_landscape'
                    ? 'bg-[#456AC3] text-white'
                    : 'text-[#6A6A6A] hover:text-[#222222]'
                }`}
              >
                Tarjeta 14×9 cm
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!qrDataUrl || isExportingPng}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#222222] bg-white px-3.5 py-2 text-xs font-semibold text-[#222222] hover:bg-[#EBEBEB]/60 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {isExportingPng ? 'Generando…' : 'Descargar PNG (300 DPI)'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!qrDataUrl}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#456AC3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3756A6] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir etiqueta
            </button>
          </div>
        </div>

        {/* Scrollable Label Preview Stage */}
        <div className="flex-1 overflow-y-auto bg-[#F0F2F5] p-6 sm:p-8">
          <div className="ada-printable-label-root flex justify-center">
            {/* PHYSICAL PRINTABLE LABEL SURFACE */}
            <div
              className={`relative overflow-hidden rounded-2xl border-2 border-[#111827] bg-white text-[#111827] shadow-[0_12px_32px_rgba(0,0,0,0.12)] print:shadow-none ${
                labelFormat === 'sticker_4x6'
                  ? 'w-full max-w-[460px]'
                  : 'w-full max-w-[780px]'
              }`}
            >
              {/* Top Cardano structural bar */}
              <div className="h-2 w-full bg-[#456AC3]" />

              {/* Subtle cut-guide corner marks */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-4 h-2.5 w-2.5 border-l border-t border-[#9CA3AF]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-4 h-2.5 w-2.5 border-r border-t border-[#9CA3AF]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2.5 left-2.5 h-2.5 w-2.5 border-b border-l border-[#9CA3AF]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2.5 right-2.5 h-2.5 w-2.5 border-b border-r border-[#9CA3AF]"
              />

              <div className="p-6 sm:p-7 space-y-5">
                {/* Brand & Agreement ID Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
                  <div className="flex items-center gap-2.5">
                    <AdaIcon className="h-8 w-8 shrink-0" />
                    <div>
                      <p className="font-display text-lg font-extrabold leading-tight tracking-tight text-[#111827]">
                        ADA Escrow
                      </p>
                      <p className="text-[11px] font-medium text-[#6A6A6A]">
                        Sello de Producto Tangible · Cardano Plutus V3
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-bold tracking-tight text-[#456AC3] tabular-nums">
                      {agreement.id}
                    </p>
                    <p className="text-[11px] font-semibold text-[#111827]">
                      {STATUS_TEXT[agreement.status]}
                    </p>
                  </div>
                </div>

                {/* Responsive Body: Portrait vs Landscape */}
                <div
                  className={
                    labelFormat === 'card_landscape'
                      ? 'grid grid-cols-1 gap-6 md:grid-cols-12 md:items-center'
                      : 'space-y-5'
                  }
                >
                  {/* Product Details & Hash Column */}
                  <div
                    className={
                      labelFormat === 'card_landscape'
                        ? 'md:col-span-7 space-y-4 order-2 md:order-1'
                        : 'space-y-4'
                    }
                  >
                    <div>
                      <p className="text-[11px] font-semibold text-[#456AC3]">
                        Producto Tangible · {agreement.mode} · {agreement.category}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-bold leading-snug text-[#111827]">
                        {agreement.title}
                      </h3>
                      {agreement.logistics && (
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#484848]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#111827]">
                            <Globe className="h-3.5 w-3.5 text-[#456AC3]" />
                            {agreement.logistics.originCountry} →{' '}
                            {agreement.logistics.destinationCountry} ({agreement.logistics.incoterm})
                          </span>
                          <span aria-hidden="true" className="text-[#BDBDBD]">
                            ·
                          </span>
                          <span>{agreement.logistics.quantityLabel}</span>
                        </div>
                      )}
                    </div>

                    {/* Portrait QR sits cleanly between product header and tx hash */}
                    {labelFormat === 'sticker_4x6' && (
                      <div className="flex flex-col items-center rounded-2xl border border-[#D1D5DB] bg-[#F8FAFC] px-5 py-5 text-center">
                        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 shadow-xs">
                          {qrDataUrl ? (
                            <img
                              src={qrDataUrl}
                              alt={`Código QR de verificación Cardanoscan para ${agreement.id}`}
                              className="h-52 w-52 sm:h-56 sm:w-56 object-contain"
                            />
                          ) : (
                            <div className="flex h-52 w-52 items-center justify-center text-xs text-[#6A6A6A]">
                              Generando QR…
                            </div>
                          )}
                        </div>
                        <p className="mt-3 inline-flex items-center gap-1.5 font-display text-xs font-bold text-[#111827]">
                          <Smartphone className="h-3.5 w-3.5 text-[#456AC3]" />
                          Escanea con cualquier teléfono
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6A6A6A]">
                          Abre directamente el registro oficial de la operación en{' '}
                          <strong className="font-mono text-[#456AC3]">
                            {network === 'mainnet' ? 'cardanoscan.io' : 'preprod.cardanoscan.io'}
                          </strong>
                        </p>
                      </div>
                    )}

                    {/* Matched Transaction Hash Block */}
                    <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F7F7] p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-semibold text-[#6A6A6A]">
                          Operación macheada · {TX_KIND_META[activeTx.kind].badge}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#008A05]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verificable
                        </span>
                      </div>
                      <p className="break-all font-mono text-[11.5px] font-semibold leading-relaxed text-[#111827] tabular-nums">
                        {activeTx.hash}
                      </p>
                      <p className="truncate font-mono text-[10.5px] text-[#456AC3]">
                        {cardanoscanUrl}
                      </p>
                    </div>

                    {/* Custody Summary Grid */}
                    <div className="grid grid-cols-3 gap-3 border-t border-[#E5E7EB] pt-3.5 text-[11px]">
                      <div className="min-w-0">
                        <p className="text-[#6A6A6A]">Monto pactado</p>
                        <p className="mt-0.5 font-mono font-bold text-[#111827] tabular-nums">
                          {formatUsd(agreement.amountUsd, 2)}
                        </p>
                        <p className="font-mono text-[10px] text-[#6A6A6A] truncate">
                          {lockedDisplay}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[#6A6A6A]">Proveedor</p>
                        <p className="mt-0.5 font-semibold text-[#111827] truncate">
                          {agreement.workerLabel}
                        </p>
                        <p className="font-mono text-[10px] text-[#6A6A6A] truncate">
                          {shortenAddress(agreement.workerAddress, 8, 5)}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[#6A6A6A]">Comprador</p>
                        <p className="mt-0.5 font-semibold text-[#111827] truncate">
                          {agreement.clientLabel}
                        </p>
                        <p className="font-mono text-[10px] text-[#6A6A6A] truncate">
                          {shortenAddress(agreement.clientAddress, 8, 5)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Landscape QR Column */}
                  {labelFormat === 'card_landscape' && (
                    <div className="md:col-span-5 order-1 md:order-2 flex flex-col items-center justify-center rounded-2xl border border-[#D1D5DB] bg-[#F8FAFC] p-5 text-center">
                      <div className="rounded-xl border border-[#E5E7EB] bg-white p-3 shadow-xs">
                        {qrDataUrl ? (
                          <img
                            src={qrDataUrl}
                            alt={`Código QR de verificación Cardanoscan para ${agreement.id}`}
                            className="h-48 w-48 object-contain"
                          />
                        ) : (
                          <div className="flex h-48 w-48 items-center justify-center text-xs text-[#6A6A6A]">
                            Generando QR…
                          </div>
                        )}
                      </div>
                      <p className="mt-3 inline-flex items-center gap-1.5 font-display text-xs font-bold text-[#111827]">
                        <Smartphone className="h-3.5 w-3.5 text-[#456AC3]" />
                        Escanea con tu teléfono
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#456AC3]">
                        {network === 'mainnet' ? 'cardanoscan.io' : 'preprod.cardanoscan.io'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Subtle Privacy & Verification Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-[10px] text-[#6A6A6A]">
                  <span>
                    Emitida:{' '}
                    {new Date().toLocaleDateString('es-ES', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}{' '}
                    · Direcciones físicas privadas cifradas en el Datum (no visibles en empaque).
                  </span>
                  <span className="font-mono font-semibold text-[#111827]">
                    QR NIVEL H · CARDANO
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Verification Link Strip (Hidden on Print) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EBEBEB] bg-white px-6 py-3.5 text-xs print:hidden">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[#6A6A6A] shrink-0">Destino del QR:</span>
            <span className="truncate font-mono text-[11px] font-medium text-[#222222]">
              {cardanoscanUrl}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 font-semibold text-[#222222] hover:text-[#456AC3] transition-colors cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#008A05]" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar URL
                </>
              )}
            </button>
            <a
              href={cardanoscanUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#456AC3] underline underline-offset-2 hover:text-[#3756A6]"
            >
              Probar en Cardanoscan
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
