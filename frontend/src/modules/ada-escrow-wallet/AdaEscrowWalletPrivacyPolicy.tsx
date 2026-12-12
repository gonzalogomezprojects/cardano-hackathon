import { useState } from 'react';
import { Check, Copy, Lock } from 'lucide-react';
import { getPrivacyPolicyUrl } from './extensionBridge';

export function AdaEscrowWalletPrivacyPolicy() {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const policyUrl = getPrivacyPolicyUrl();

  const handleCopyPolicyUrl = async () => {
    try {
      await navigator.clipboard.writeText(policyUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <section className="rounded-2xl border border-[#DDDDDD] bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EBEBEB] pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FB] text-[#456AC3]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#456AC3]">
              Documento público para Chrome Web Store
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-[#222222]">
              Política de Privacidad — ADA Escrow Wallet
            </h2>
            <p className="mt-1 text-xs text-[#6A6A6A]">
              Última actualización: diciembre 2026 · Extensión Manifest V3 (Cardano Preprod)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopyPolicyUrl}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDDDDD] bg-white px-3.5 py-2 text-xs font-semibold text-[#222222] hover:border-[#222222] transition-colors cursor-pointer shrink-0"
        >
          {copiedUrl ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#008A05]" />
              URL copiada
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[#6A6A6A]" />
              Copiar URL para Google
            </>
          )}
        </button>
      </div>

      <div className="space-y-4 text-xs leading-relaxed text-[#6A6A6A]">
        <div>
          <h3 className="font-semibold text-[#222222]">1. Propósito único de la extensión</h3>
          <p className="mt-1">
            <strong className="text-[#222222]">ADA Escrow Wallet</strong> expone una interfaz
            compatible con el estándar <span className="font-mono text-[#222222]">CIP-30</span>{' '}
            (<span className="font-mono text-[#222222]">window.cardano.adaEscrow</span>) para
            permitir al usuario revisar y aprobar solicitudes de firma de contratos de custodia
            (<span className="font-mono text-[#222222]">Lock</span>,{' '}
            <span className="font-mono text-[#222222]">Deliver</span>,{' '}
            <span className="font-mono text-[#222222]">Release</span> y{' '}
            <span className="font-mono text-[#222222]">Refund</span>) en la plataforma ADA Escrow
            sobre la red de pruebas Cardano Preprod.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-[#222222]">
            2. Recopilación de datos y privacidad
          </h3>
          <ul className="mt-1 space-y-1.5">
            <li>
              • <strong className="text-[#222222]">Cero recopilación de datos personales:</strong>{' '}
              no solicitamos ni almacenamos nombres reales, correos electrónicos, direcciones IP ni
              identificadores de navegación.
            </li>
            <li>
              • <strong className="text-[#222222]">Sin servidores de seguimiento ni analítica:</strong>{' '}
              la extensión no realiza llamadas a servicios de publicidad, telemetría ni terceros.
            </li>
            <li>
              • <strong className="text-[#222222]">Almacenamiento 100% local:</strong> el estado de
              la sesión (rol activo, saldos de prueba Preprod, historial local de firmas y solicitud
              de aprobación en curso) se guarda únicamente en el dispositivo del usuario mediante{' '}
              <span className="font-mono text-[#222222]">chrome.storage.local</span>.
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-semibold text-[#222222]">
            3. Uso de permisos de Manifest V3
          </h3>
          <div className="mt-2 overflow-hidden rounded-xl border border-[#EBEBEB]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F7] text-[#222222]">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Permiso / Recurso</th>
                  <th className="px-3.5 py-2.5 font-semibold">Finalidad estricta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEBEB] bg-white">
                <tr>
                  <td className="px-3.5 py-2.5 font-mono text-[#222222] whitespace-nowrap">
                    storage
                  </td>
                  <td className="px-3.5 py-2.5">
                    Persiste localmente el rol seleccionado, el estado de conexión CIP-30 y la
                    transacción pendiente mientras el usuario la revisa en la ventana emergente.
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2.5 font-mono text-[#222222] whitespace-nowrap">
                    content_scripts
                  </td>
                  <td className="px-3.5 py-2.5">
                    Inyecta el proveedor <span className="font-mono">window.cardano.adaEscrow</span>{' '}
                    únicamente en los dominios autorizados de ADA Escrow y retransmite mensajes de
                    firma entre la pestaña y la ventana de aprobación.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h3 className="font-semibold text-[#222222]">
            4. Eliminación de datos y control del usuario
          </h3>
          <p className="mt-1">
            El usuario puede desconectar su wallet en cualquier momento desde la ventana de la
            extensión o eliminar por completo todos los datos locales desinstalando{' '}
            <strong className="text-[#222222]">ADA Escrow Wallet</strong> desde{' '}
            <span className="font-mono text-[#222222]">chrome://extensions</span>.
          </p>
        </div>

        <div className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] px-4 py-3 text-[11px]">
          <span className="font-semibold text-[#222222]">Enlace directo de esta política: </span>
          <span className="font-mono break-all text-[#456AC3]">{policyUrl}</span>
        </div>
      </div>
    </section>
  );
}
