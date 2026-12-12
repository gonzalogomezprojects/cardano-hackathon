const STORAGE_KEY = 'ada_escrow_extension_state_v1';

const DEFAULT_STATE = {
  isConnected: true,
  activeRole: 'CLIENT',
  oraclePriceUsd: 0.684,
  accounts: [
    {
      id: 'acc-client',
      role: 'CLIENT',
      name: 'Cuenta Cliente (Empresa / Comprador)',
      subtitle: 'Fondea acuerdos, aprueba Release y reclama Refund',
      address: 'addr_test1qz8k9m4v7p2n6x3w8f5t0c9h2l4q7r6s5d3e8a1b4u7y9j2k4m9x',
      balanceAda: 24500.0,
      stablecoins: { USDM: 18500, USDA: 12000, USDCx: 9500 },
    },
    {
      id: 'acc-worker',
      role: 'WORKER',
      name: 'Cuenta Trabajador (Freelancer / Proveedor)',
      subtitle: 'Registra entregas (Deliver) y recibe el 100% pactado en USD',
      address: 'addr_test1qp4v6n8x2m5k7j3h9g1f4d6s8a0z2x4c6v8b0n2m4q6w8e9w8w2n',
      balanceAda: 1420.0,
      stablecoins: { USDM: 3200, USDA: 1500, USDCx: 800 },
    },
    {
      id: 'acc-treasury',
      role: 'TREASURY',
      name: 'Tesorería ADA Escrow (Fee 1%)',
      subtitle: 'Recibe automáticamente el 1% de protocolo en cada Release',
      address: 'addr_test1qr9t7y5u3i1o9p7a5s3d1f9g7h5j3k1l9z7x5c3v1b9n7m5d5e7c5p',
      balanceAda: 385.5,
      stablecoins: { USDM: 412, USDA: 185, USDCx: 90 },
    },
  ],
  agreements: [],
  txHistory: [],
  pendingSignature: null,
};

// In-memory map of active signature Promises waiting for user approval in popup window
const pendingResolvers = new Map();
let approvalWindowId = null;

function generateHex(seed, length = 64) {
  let hash = 2166136261;
  const input = `${seed}-${Date.now()}-${Math.random()}`;
  let out = '';
  for (let i = 0; i < length; i++) {
    const ch = input.charCodeAt(i % input.length);
    hash ^= ch + i * 31;
    hash = Math.imul(hash, 16777619) >>> 0;
    out += (hash % 16).toString(16);
  }
  return out;
}

async function loadState() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  if (stored && stored[STORAGE_KEY]) {
    return { ...DEFAULT_STATE, ...stored[STORAGE_KEY] };
  }
  await chrome.storage.local.set({ [STORAGE_KEY]: DEFAULT_STATE });
  return { ...DEFAULT_STATE };
}

async function saveState(nextState) {
  await chrome.storage.local.set({ [STORAGE_KEY]: nextState });
}

async function broadcastEventToTabs(eventName, payload) {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(
          tab.id,
          {
            source: 'ADA_ESCROW_BG_EVENT',
            eventName,
            payload,
          },
          () => {
            // Ignore tabs without content script
            void chrome.runtime.lastError;
          }
        );
      }
    }
  } catch {
    // Ignore broadcast errors
  }
}

async function openApprovalWindow(mode = 'approve') {
  if (approvalWindowId !== null) {
    try {
      await chrome.windows.update(approvalWindowId, { focused: true });
      return approvalWindowId;
    } catch {
      approvalWindowId = null;
    }
  }

  const win = await chrome.windows.create({
    url: chrome.runtime.getURL(`popup.html?mode=${mode}`),
    type: 'popup',
    width: 430,
    height: 700,
    focused: true,
  });
  approvalWindowId = win?.id ?? null;
  return approvalWindowId;
}

// If user closes the popup approval window manually, reject the pending signature cleanly
chrome.windows.onRemoved.addListener(async (closedWindowId) => {
  if (closedWindowId !== approvalWindowId) return;
  approvalWindowId = null;

  const state = await loadState();
  if (state.pendingSignature) {
    const pendingId = state.pendingSignature.requestId;
    state.pendingSignature = null;
    await saveState(state);

    const resolver = pendingResolvers.get(pendingId);
    if (resolver) {
      pendingResolvers.delete(pendingId);
      resolver({
        result: {
          approved: false,
          reason: 'Ventana de firma cerrada por el usuario.',
        },
      });
    }
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return false;

  // Messages originating from web page (via content-script.js)
  if (message.source === 'ADA_ESCROW_CONTENT') {
    (async () => {
      const state = await loadState();
      const { method, params, requestId, origin } = message;

      switch (method) {
        case 'GET_STATE': {
          sendResponse({ result: state });
          return;
        }

        case 'ENABLE': {
          state.isConnected = true;
          await saveState(state);
          await broadcastEventToTabs('stateChanged', state);
          sendResponse({ result: { connected: true, activeRole: state.activeRole } });
          return;
        }

        case 'SWITCH_ROLE': {
          if (params?.role) {
            state.activeRole = params.role;
            state.isConnected = true;
            await saveState(state);
            await broadcastEventToTabs('stateChanged', state);
          }
          sendResponse({ result: { activeRole: state.activeRole } });
          return;
        }

        case 'REQUEST_FAUCET': {
          const role = params?.role || state.activeRole;
          state.accounts = state.accounts.map((acc) =>
            acc.role === role
              ? {
                  ...acc,
                  balanceAda: Number((acc.balanceAda + 1000).toFixed(2)),
                  stablecoins: {
                    ...acc.stablecoins,
                    USDM: Number(((acc.stablecoins?.USDM || 0) + 2500).toFixed(2)),
                  },
                }
              : acc
          );
          await saveState(state);
          await broadcastEventToTabs('stateChanged', state);
          sendResponse({ result: { ok: true, role } });
          return;
        }

        case 'SYNC_APP_STATE': {
          if (params && typeof params === 'object') {
            if (Array.isArray(params.accounts) && params.accounts.length > 0) {
              state.accounts = params.accounts;
            }
            if (params.activeRole) {
              state.activeRole = params.activeRole;
            }
            if (typeof params.isConnected === 'boolean') {
              state.isConnected = params.isConnected;
            }
            if (typeof params.oraclePriceUsd === 'number') {
              state.oraclePriceUsd = params.oraclePriceUsd;
            }
            if (Array.isArray(params.agreements)) {
              state.agreements = params.agreements;
            }
            if (Array.isArray(params.txHistory)) {
              state.txHistory = params.txHistory;
            }
            await saveState(state);
          }
          sendResponse({ result: { synced: true } });
          return;
        }

        case 'OPEN_WALLET_WINDOW': {
          await openApprovalWindow('wallet');
          sendResponse({ result: { opened: true } });
          return;
        }

        case 'REQUEST_SIGNATURE': {
          // Hold response open until user approves/rejects inside the native extension window
          const pendingSig = {
            ...params,
            requestId,
            origin: origin || 'ADA Escrow dApp',
            createdAt: new Date().toISOString(),
          };
          state.pendingSignature = pendingSig;
          await saveState(state);

          pendingResolvers.set(requestId, sendResponse);
          await openApprovalWindow('approve');
          return;
        }

        default: {
          sendResponse({ error: `Método desconocido: ${method}` });
        }
      }
    })();

    return true; // Keep message channel open for async sendResponse
  }

  // Messages originating from the extension Popup UI (popup.js)
  if (message.source === 'ADA_ESCROW_POPUP') {
    (async () => {
      const state = await loadState();

      if (message.type === 'POPUP_GET_STATE') {
        sendResponse({ state });
        return;
      }

      if (message.type === 'POPUP_CONNECT') {
        state.isConnected = true;
        await saveState(state);
        await broadcastEventToTabs('stateChanged', state);
        sendResponse({ state });
        return;
      }

      if (message.type === 'POPUP_DISCONNECT') {
        state.isConnected = false;
        await saveState(state);
        await broadcastEventToTabs('stateChanged', state);
        sendResponse({ state });
        return;
      }

      if (message.type === 'POPUP_SWITCH_ROLE') {
        state.activeRole = message.role;
        state.isConnected = true;
        await saveState(state);
        await broadcastEventToTabs('stateChanged', state);
        sendResponse({ state });
        return;
      }

      if (message.type === 'POPUP_FAUCET') {
        const role = state.activeRole;
        state.accounts = state.accounts.map((acc) =>
          acc.role === role
            ? {
                ...acc,
                balanceAda: Number((acc.balanceAda + 1000).toFixed(2)),
                stablecoins: {
                  ...acc.stablecoins,
                  USDM: Number(((acc.stablecoins?.USDM || 0) + 2500).toFixed(2)),
                },
              }
            : acc
        );
        await saveState(state);
        await broadcastEventToTabs('faucetCompleted', { role, state });
        await broadcastEventToTabs('stateChanged', state);
        sendResponse({ state });
        return;
      }

      if (message.type === 'POPUP_QUICK_ACTION') {
        await broadcastEventToTabs('quickAction', {
          agreementId: message.agreementId,
          action: message.action,
        });
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'POPUP_RESOLVE_SIGNATURE') {
        const pending = state.pendingSignature;
        if (!pending) {
          sendResponse({ ok: false });
          return;
        }

        const reqId = pending.requestId;
        state.pendingSignature = null;
        await saveState(state);

        const resolver = pendingResolvers.get(reqId);
        if (resolver) {
          pendingResolvers.delete(reqId);
          if (message.approved) {
            const txHash = generateHex(`${pending.action}-${pending.agreementId}`);
            resolver({
              result: {
                approved: true,
                txHash,
                signedByRole: state.activeRole,
                signedAt: new Date().toISOString(),
              },
            });
          } else {
            resolver({
              result: {
                approved: false,
                reason: 'Firma rechazada por el usuario en ADA Escrow Wallet.',
              },
            });
          }
        }

        if (approvalWindowId !== null) {
          const winToClose = approvalWindowId;
          approvalWindowId = null;
          chrome.windows.remove(winToClose, () => {
            void chrome.runtime.lastError;
          });
        }

        sendResponse({ ok: true, state });
      }
    })();

    return true;
  }

  return false;
});
