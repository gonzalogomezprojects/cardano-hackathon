import { useEffect, useMemo, useRef, useState } from 'react';
import { Snowflake, TrendingDown, TrendingUp } from 'lucide-react';
import { formatUsd } from '../data/escrowMath';

export interface LiveOracleSonarProps {
  active?: boolean;
  tone?: 'emerald' | 'blue';
  label?: string;
}

export function LiveOracleSonar({
  active = true,
  tone = 'emerald',
  label,
}: LiveOracleSonarProps) {
  const ringBg = tone === 'emerald' ? 'bg-[#008A05]/45' : 'bg-[#456AC3]/45';
  const coreBg = tone === 'emerald' ? 'bg-[#008A05]' : 'bg-[#456AC3]';

  return (
    <span
      className="inline-flex items-center gap-1.5 shrink-0"
      title={label ?? 'Escuchando precio real ADA/USD en tiempo real'}
    >
      <span
        className="relative inline-flex h-2.5 w-2.5 items-center justify-center shrink-0"
        aria-hidden="true"
      >
        {active && (
          <>
            <span
              className={`absolute inset-0 rounded-full ${ringBg} ada-sonar-ring pointer-events-none`}
            />
            <span
              className={`absolute inset-0 rounded-full ${ringBg} ada-sonar-ring-delayed pointer-events-none`}
            />
          </>
        )}
        <span
          className={`relative inline-block h-1.5 w-1.5 rounded-full ${
            active ? coreBg : 'bg-[#717171]'
          }`}
        />
      </span>
      {label && <span>{label}</span>}
    </span>
  );
}

export interface AnimatedAdaPriceProps {
  priceUsd: number;
  decimals?: number;
  recentHistory?: number[];
  showSparkline?: boolean;
  /** Cuando true, congela el precio histórico sin animación y muestra el icono de congelado */
  frozen?: boolean;
  /** Muestra etiqueta breve "Congelado" junto al icono de nieve cuando frozen=true */
  showFrozenLabel?: boolean;
  /** Muestra la animación de sonar indicando escucha activa del precio real */
  showSonar?: boolean;
  /** Controla si el sonar emite ondas activas (por ejemplo, cuando el stream está activo) */
  isListening?: boolean;
  /** Muestra "USD" o sufijo personalizado (ej. "/ADA") */
  suffix?: string;
  showUnit?: boolean;
  className?: string;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const SLOT_HEIGHT_EM = 1.25;

function RollingDigit({
  digit,
  highlightClass,
}: {
  digit: number;
  highlightClass: string;
}) {
  return (
    <span
      className={`relative inline-block w-[0.62em] overflow-hidden align-middle ${highlightClass}`}
      style={{ height: `${SLOT_HEIGHT_EM}em` }}
      aria-hidden="true"
    >
      <span
        className="absolute inset-x-0 top-0 flex flex-col items-center transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
        style={{ transform: `translateY(-${digit * SLOT_HEIGHT_EM}em)` }}
      >
        {DIGITS.map((d) => (
          <span
            key={d}
            className="flex w-full shrink-0 items-center justify-center leading-none"
            style={{ height: `${SLOT_HEIGHT_EM}em` }}
          >
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

function LivePriceSparkline({
  points,
  direction,
}: {
  points: number[];
  direction: 'up' | 'down' | 'flat';
}) {
  const pathData = useMemo(() => {
    if (points.length < 2) return null;
    const width = 72;
    const height = 24;
    const padY = 4;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min;

    const coords = points.map((val, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y =
        span === 0
          ? height / 2
          : height - padY - ((val - min) / span) * (height - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });

    const d = coords
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x},${pt.y}`)
      .join(' ');
    const last = coords[coords.length - 1];
    return { d, last, width, height };
  }, [points]);

  if (!pathData) return null;

  const strokeColor =
    direction === 'up'
      ? '#008A05'
      : direction === 'down'
        ? '#C13515'
        : '#456AC3';

  return (
    <svg
      width={pathData.width}
      height={pathData.height}
      viewBox={`0 0 ${pathData.width} ${pathData.height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <path
        d={pathData.d}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="transition-colors duration-300"
      />
      <circle
        cx={pathData.last.x}
        cy={pathData.last.y}
        r="2.5"
        fill={strokeColor}
        className="transition-colors duration-300"
      />
    </svg>
  );
}

export function AnimatedAdaPrice({
  priceUsd,
  decimals = 4,
  recentHistory = [],
  showSparkline = false,
  frozen = false,
  showFrozenLabel = false,
  showSonar = false,
  isListening = true,
  suffix,
  showUnit = true,
  className = 'font-mono text-3xl font-bold tabular-nums text-[#222222]',
}: AnimatedAdaPriceProps) {
  const prevPriceRef = useRef<number>(priceUsd);
  const [flashDir, setFlashDir] = useState<'up' | 'down' | null>(null);
  const [flashKey, setFlashKey] = useState<number>(0);

  useEffect(() => {
    if (frozen) {
      prevPriceRef.current = priceUsd;
      setFlashDir(null);
      return;
    }
    const prev = prevPriceRef.current;
    if (priceUsd === prev) return;

    const dir = priceUsd > prev ? 'up' : 'down';
    prevPriceRef.current = priceUsd;
    setFlashDir(dir);
    setFlashKey((k) => k + 1);

    const timer = setTimeout(() => {
      setFlashDir(null);
    }, 780);

    return () => clearTimeout(timer);
  }, [priceUsd, frozen]);

  const numericFormatted = `$${priceUsd.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
  const fullAccessibleLabel = formatUsd(priceUsd, decimals);

  // FROZEN / FINALIZED MODE: Static locked price with Snowflake icon
  if (frozen) {
    return (
      <span
        className="inline-flex items-center gap-1.5 whitespace-nowrap"
        title="Precio ADA/USD congelado on-chain (valor definitivo)"
      >
        <Snowflake
          className="h-3.5 w-3.5 text-[#456AC3] shrink-0"
          aria-hidden="true"
        />
        <span className={`inline-flex items-baseline leading-none ${className}`}>
          <span>{numericFormatted}</span>
          {showUnit && (
            <span className="ml-1 text-[0.72em] font-semibold tracking-wide text-[#6A6A6A]">
              {suffix ?? 'USD'}
            </span>
          )}
        </span>
        {showFrozenLabel && (
          <span className="font-sans text-[11px] font-medium text-[#456AC3]">
            · Congelado
          </span>
        )}
      </span>
    );
  }

  // LIVE / LISTENING MODE: Rolling odometer digits + optional sonar + sparkline
  const chars = numericFormatted.split('');

  const highlightClass =
    flashDir === 'up'
      ? 'text-[#008A05] transition-colors duration-500'
      : flashDir === 'down'
        ? 'text-[#C13515] transition-colors duration-500'
        : 'transition-colors duration-500';

  const tickAnimClass =
    flashDir === 'up'
      ? 'animate-ada-tick-up'
      : flashDir === 'down'
        ? 'animate-ada-tick-down'
        : '';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      {showSonar && <LiveOracleSonar active={isListening} />}

      <span
        aria-label={`Precio ADA en tiempo real ${fullAccessibleLabel}`}
        className={`inline-flex items-center leading-none select-all ${className}`}
      >
        {chars.map((ch, idx) => {
          const isNum = ch >= '0' && ch <= '9';
          if (isNum) {
            return (
              <RollingDigit
                key={`slot-${idx}`}
                digit={Number(ch)}
                highlightClass={highlightClass}
              />
            );
          }
          return (
            <span
              key={`sym-${idx}`}
              aria-hidden="true"
              className={`inline-flex items-center leading-none ${highlightClass}`}
              style={{ height: `${SLOT_HEIGHT_EM}em` }}
            >
              {ch}
            </span>
          );
        })}
        {showUnit && (
          <span
            aria-hidden="true"
            className="ml-1 text-[0.62em] font-semibold tracking-wide text-[#6A6A6A]"
          >
            {suffix ?? 'USD'}
          </span>
        )}
        <span className="sr-only">{fullAccessibleLabel}</span>
      </span>

      {flashDir && (
        <span
          key={flashKey}
          className={`inline-flex items-center ${tickAnimClass} ${
            flashDir === 'up' ? 'text-[#008A05]' : 'text-[#C13515]'
          }`}
          aria-hidden="true"
        >
          {flashDir === 'up' ? (
            <TrendingUp className="h-3.5 w-3.5" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5" />
          )}
        </span>
      )}

      {showSparkline && recentHistory.length >= 2 && (
        <LivePriceSparkline
          points={recentHistory}
          direction={flashDir ?? 'flat'}
        />
      )}
    </span>
  );
}
