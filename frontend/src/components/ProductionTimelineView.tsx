import { useState } from 'react';
import { CheckCircle2, Clock, ExternalLink, ShieldCheck } from 'lucide-react';
import type { EscrowAgreement, OracleSnapshot } from '../types/escrow';
import {
  PROTOCOL_CONSTANTS,
  formatAda,
  formatToken,
  formatUsd,
  isStablecoinCurrency,
  shortenAddress,
  shortenHash,
} from '../data/escrowMath';
import { PRODUCTION_ROADMAP, type ProductionPhase } from '../data/seedData';
import { AdaIcon } from './AdaIcon';
import { AnimatedAdaPrice } from './AnimatedAdaPrice';

interface ProductionTimelineViewProps {
  agreements: EscrowAgreement[];
  selectedAgreementId: string | null;
  oracle: OracleSnapshot;
  onSelectAgreement: (id: string) => void;
  onOpenAgreementInDashboard: (id: string) => void;
}

export function ProductionTimelineView({
  agreements,
  selectedAgreementId,
  oracle,
  onSelectAgreement,
  onOpenAgreementInDashboard,
}: ProductionTimelineViewProps) {
  const [streamFilter, setStreamFilter] = useState<'ALL' | ProductionPhase['stream']>('ALL');

  const activeAgreement =
    agreements.find((a) => a.id === selectedAgreementId) ?? agreements[0] ?? null;

  const filteredRoadmap = PRODUCTION_ROADMAP.filter((p) =>
    streamFilter === 'ALL' ? true : p.stream === streamFilter
  );

  const isStable = activeAgreement ? isStablecoinCurrency(activeAgreement.currency) : false;

  const actorSteps = activeAgreement
    ? [
        {
          stepNumber: '01',
          name: 'Lock (Fondeo del Cliente)',
          actor: `Cliente · ${activeAgreement.clientLabel}`,
          actorAddress: activeAgreement.clientAddress,
          completed: true,
          timestamp: activeAgreement.createdAt,
          txHash: activeAgreement.txHashes.lock,
          detail: isStable
            ? `Bloquea ${formatToken(activeAgreement.lockedTokenAmount ?? activeAgreement.amountUsd * 1.01, activeAgreement.currency, 2)} (1:1 USD + 1% fee) y 2.00 ₳ de minUTxO con Inline Datum en el validador Aiken.`
            : `Bloquea ${formatAda(activeAgreement.lockedAda, 2)} (${formatUsd(activeAgreement.amountUsd, 2)} + 15% colchón) con Inline Datum en el validador Aiken.`,
          priceBadge: !isStable
            ? {
                label: 'Precio Lock',
                priceUsd: activeAgreement.lockPriceUsd,
                frozen: true,
              }
            : null,
        },
        {
          stepNumber: '02',
          name: 'Entrega Verificada (Deliver)',
          actor: `Trabajador · ${activeAgreement.workerLabel}`,
          actorAddress: activeAgreement.workerAddress,
          completed:
            activeAgreement.status === 'DELIVERED' ||
            activeAgreement.status === 'RELEASED',
          timestamp: activeAgreement.deliveredAt,
          txHash: activeAgreement.txHashes.deliver,
          detail: activeAgreement.deliveryUrl
            ? `Entregable firmado on-chain (${activeAgreement.deliveryUrl}) con prueba criptográfica ${shortenHash(activeAgreement.deliveryHash ?? '', 14, 8)} almacenada en el nuevo Datum.`
            : 'Pendiente de firma del trabajador. Al entregar, el Redeemer Deliver exige firma de datum.worker y mantiene intacto el UTxO bloqueado.',
          priceBadge: null,
        },
        {
          stepNumber: '03',
          name: isStable
            ? `Release Directo (${activeAgreement.currency})`
            : 'Oráculo CIP-31 y Release (Split 3 Salidas)',
          actor: isStable
            ? `Cliente · Liquidación ${activeAgreement.currency}`
            : 'Cliente + Oráculo ADA/USD',
          actorAddress: PROTOCOL_CONSTANTS.SCRIPT_ADDRESS_PREPROD,
          completed: activeAgreement.status === 'RELEASED',
          timestamp: activeAgreement.settledAt,
          txHash: activeAgreement.txHashes.release,
          detail: activeAgreement.settlement
            ? isStable
              ? `Liquidación 1:1 ejecutada: Salida 1 (Proveedor): ${formatToken(activeAgreement.settlement.workerTokenAmount ?? activeAgreement.amountUsd, activeAgreement.currency, 2)} · Salida 2 (Protocolo 1%): ${formatToken(activeAgreement.settlement.protocolFeeTokenAmount ?? activeAgreement.amountUsd * 0.01, activeAgreement.currency, 2)} · Salida 3 (Retorno minUTxO): ${formatAda(activeAgreement.settlement.clientRefundAda, 2)}.`
              : `Salida 1 (Trabajador): ${formatAda(activeAgreement.settlement.workerAda, 2)} (${formatUsd(activeAgreement.settlement.workerUsdValue, 2)}) · Salida 2 (Protocolo 1%): ${formatAda(activeAgreement.settlement.protocolFeeAda, 2)} · Salida 3 (Retorno Cliente): ${formatAda(activeAgreement.settlement.clientRefundAda, 2)}.`
            : 'Al aprobar el cliente, MeshJS adjunta el Reference Input del Oráculo y Aiken valida las 3 salidas obligatorias en una sola transacción atómica.',
          priceBadge: !isStable
            ? activeAgreement.settlement
              ? {
                  label: 'Precio Release',
                  priceUsd: activeAgreement.settlement.oraclePriceUsd,
                  frozen: true,
                }
              : activeAgreement.status !== 'REFUNDED'
                ? {
                    label: 'Oráculo en vivo',
                    priceUsd: oracle.priceUsd,
                    frozen: false,
                  }
                : null
            : null,
        },
        {
          stepNumber: '04',
          name: 'Salvaguarda Refund (validity_range)',
          actor: 'Cliente · Garantía temporal',
          actorAddress: activeAgreement.clientAddress,
          completed: activeAgreement.status === 'REFUNDED',
          timestamp:
            activeAgreement.status === 'REFUNDED'
              ? activeAgreement.settledAt
              : activeAgreement.deadlineIso,
          txHash: activeAgreement.txHashes.refund,
          detail:
            activeAgreement.status === 'REFUNDED'
              ? `Ejecutado tras expirar el deadline. El cliente recuperó íntegramente sus ${formatAda(activeAgreement.lockedAda, 2)}.`
              : `Ruta de protección automática: si pasa el ${new Date(activeAgreement.deadlineIso).toLocaleDateString('es-ES')} sin aprobación, el cliente recupera el 100% de sus fondos sin intervención de terceros.`,
          priceBadge: null,
        },
      ]
    : [];

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="border-b border-[#EBEBEB] pb-6">
        <p className="text-xs font-semibold text-[#456AC3]">
          Trazabilidad de Actores y Hoja de Ruta Técnica
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#222222] md:text-[34px]">
          Circuito de Entrega y Timeline de Producción
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#6A6A6A]">
          Visualiza el recorrido completo de cada convenio entre Cliente, Proveedor y Oráculo en Cardano, junto al plan de ingeniería por frentes de trabajo hasta Mainnet.
        </p>
      </div>

      {/* SECTION 1: Interactive Actor Settlement Circuit */}
      <section className="rounded-2xl border border-[#DDDDDD] bg-white p-6 md:p-7 shadow-[0_6px_16px_rgba(0,0,0,0.06)] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EBEBEB] pb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#222222]">
              Circuito Operativo de Actores por Convenio
            </h2>
            <p className="mt-0.5 text-xs text-[#6A6A6A]">
              Selecciona cualquier acuerdo real de la plataforma para auditar su línea de tiempo paso a paso.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeAgreement?.id ?? ''}
              onChange={(e) => onSelectAgreement(e.target.value)}
              aria-label="Seleccionar acuerdo para ver su circuito"
              className="rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2 text-xs font-medium text-[#222222] focus:border-[#222222] focus:outline-none"
            >
              {agreements.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.id} — {ag.title} ({ag.status})
                </option>
              ))}
            </select>

            {activeAgreement && (
              <button
                type="button"
                onClick={() => onOpenAgreementInDashboard(activeAgreement.id)}
                className="rounded-xl bg-[#222222] px-4 py-2 text-xs font-semibold text-white hover:bg-[#333333] transition-colors cursor-pointer shrink-0"
              >
                Operar contrato
              </button>
            )}
          </div>
        </div>

        {/* 4-Step Actor Timeline Cards */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          {actorSteps.map((step) => (
            <div
              key={step.stepNumber}
              className={`flex flex-col justify-between rounded-2xl border p-5 ${
                step.completed
                  ? 'border-[#222222] bg-white'
                  : 'border-[#EBEBEB] bg-[#F7F7F7]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#456AC3]">
                    Paso {step.stepNumber}
                  </span>
                  {step.completed ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008A05]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirmado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6A6A6A]">
                      <Clock className="h-3.5 w-3.5" />
                      En espera
                    </span>
                  )}
                </div>

                <h3 className="mt-2 inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#222222]">
                  {!isStable && (step.stepNumber === '01' || step.stepNumber === '03') && (
                    <AdaIcon className="h-4 w-4" />
                  )}
                  <span>{step.name}</span>
                </h3>
                <p className="mt-1 text-xs font-medium text-[#6A6A6A]">{step.actor}</p>
                <p className="font-mono text-[10.5px] text-[#6A6A6A]">
                  {shortenAddress(step.actorAddress, 10, 6)}
                </p>

                <p className="mt-3 text-xs leading-relaxed text-[#6A6A6A]">
                  {step.detail}
                </p>

                {step.priceBadge && (
                  <div className="mt-3 rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] px-3 py-2 text-[11px]">
                    <p className="text-[#6A6A6A]">{step.priceBadge.label}</p>
                    <div className="mt-1">
                      <AnimatedAdaPrice
                        priceUsd={step.priceBadge.priceUsd}
                        decimals={4}
                        frozen={step.priceBadge.frozen}
                        showFrozenLabel={step.priceBadge.frozen}
                        showSonar={!step.priceBadge.frozen}
                        isListening={oracle.isRealtimeStream || oracle.isLiveApi}
                        suffix="USD/ADA"
                        className="font-mono text-xs font-semibold tabular-nums text-[#222222]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 border-t border-[#EBEBEB] pt-3 text-[11px]">
                {step.txHash ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#6A6A6A]">
                      {step.timestamp
                        ? new Date(step.timestamp).toLocaleDateString('es-ES', {
                            day: '2-digit',
                            month: 'short',
                          })
                        : 'On-chain'}
                    </span>
                    <a
                      href={`${PROTOCOL_CONSTANTS.CARDANOSCAN_PREPROD_TX}${step.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono font-medium text-[#222222] underline underline-offset-2 hover:text-[#456AC3]"
                    >
                      {shortenHash(step.txHash, 7, 5)}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : (
                  <span className="text-[#6A6A6A]">Sin transacción firmada aún</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 2: Production Engineering Roadmap */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#222222]">
              Timeline de Producción (On-chain · Off-chain · Frontend · Mainnet)
            </h2>
            <p className="mt-0.5 text-sm text-[#6A6A6A]">
              Plan de 8 semanas distribuido en los 3 frentes de trabajo hasta el lanzamiento auditado en Cardano Mainnet.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#EBEBEB] bg-[#F7F7F7] p-1">
            {(
              [
                'ALL',
                'On-chain (Aiken)',
                'Off-chain (MeshJS + Oráculo)',
                'Frontend & Plugin CIP-30',
                'Auditoría & Mainnet',
              ] as const
            ).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStreamFilter(s)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  streamFilter === s
                    ? 'bg-[#222222] text-white'
                    : 'text-[#6A6A6A] hover:text-[#222222]'
                }`}
              >
                {s === 'ALL' ? 'Todos los frentes' : s}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredRoadmap.map((phase) => (
            <article
              key={phase.id}
              className="flex flex-col justify-between rounded-2xl border border-[#EBEBEB] bg-white p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono font-semibold text-[#456AC3]">
                    Fase {phase.phaseNumber} · {phase.duration} · {phase.stream}
                  </span>
                  <span
                    className={`font-semibold shrink-0 ${
                      phase.status === 'Completado'
                        ? 'text-[#008A05]'
                        : phase.status === 'En Preprod'
                          ? 'text-[#222222]'
                          : 'text-[#6A6A6A]'
                    }`}
                  >
                    {phase.status}
                  </span>
                </div>

                <h3 className="mt-2 font-display text-lg font-bold text-[#222222]">
                  {phase.title}
                </h3>
                <p className="mt-1 text-xs text-[#6A6A6A]">Responsable: {phase.owner}</p>

                <ul className="mt-4 space-y-2.5 border-t border-[#EBEBEB] pt-4 text-xs text-[#6A6A6A]">
                  {phase.deliverables.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#008A05]" />
                      <span className="text-[#222222]">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 border-t border-[#EBEBEB] pt-3.5 text-xs">
                <span className="text-[#6A6A6A]">Hito de verificación: </span>
                <span className="font-semibold text-[#222222]">
                  {phase.verificationMilestone}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
