(() => {
  if (window.__ADA_ESCROW_INPAGE_LOADED__) return;
  window.__ADA_ESCROW_INPAGE_LOADED__ = true;

  const REQ_CHANNEL = 'ADA_ESCROW_EXT_REQ';
  const RES_CHANNEL = 'ADA_ESCROW_EXT_RES';
  const EVT_CHANNEL = 'ADA_ESCROW_EXT_EVENT';

  const pendingCalls = new Map();
  const listeners = new Map();
  let reqCounter = 0;

  function sendRpc(method, params) {
    return new Promise((resolve, reject) => {
      const requestId = `ada_escrow_${Date.now()}_${++reqCounter}`;
      pendingCalls.set(requestId, { resolve, reject });

      window.postMessage(
        {
          channel: REQ_CHANNEL,
          requestId,
          method,
          params: params ?? null,
        },
        window.location.origin === 'null' ? '*' : window.location.origin
      );
    });
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') {
      return;
    }

    if (event.data.channel === RES_CHANNEL && event.data.requestId) {
      const pending = pendingCalls.get(event.data.requestId);
      if (!pending) return;
      pendingCalls.delete(event.data.requestId);

      if (event.data.error) {
        pending.reject(new Error(String(event.data.error)));
      } else {
        pending.resolve(event.data.result);
      }
      return;
    }

    if (event.data.channel === EVT_CHANNEL && event.data.eventName) {
      const set = listeners.get(event.data.eventName);
      if (set) {
        set.forEach((cb) => {
          try {
            cb(event.data.payload);
          } catch {
            // Ignore listener errors
          }
        });
      }
    }
  });

  function on(eventName, callback) {
    if (!listeners.has(eventName)) {
      listeners.set(eventName, new Set());
    }
    listeners.get(eventName).add(callback);
    return () => {
      listeners.get(eventName)?.delete(callback);
    };
  }

  function createEnabledApi() {
    return {
      // Standard CIP-30 compatible methods
      getNetworkId: () => Promise.resolve(0), // 0 = Cardano Preprod Testnet
      getChangeAddress: async () => {
        const state = await sendRpc('GET_STATE');
        const acc = state.accounts.find((a) => a.role === state.activeRole) || state.accounts[0];
        return acc.address;
      },
      getBalance: async () => {
        const state = await sendRpc('GET_STATE');
        const acc = state.accounts.find((a) => a.role === state.activeRole) || state.accounts[0];
        return String(Math.round(acc.balanceAda * 1_000_000));
      },
      getUsedAddresses: async () => {
        const state = await sendRpc('GET_STATE');
        return state.accounts.map((a) => a.address);
      },

      // ADA Escrow MetaMask-style request/response RPCs
      getState: () => sendRpc('GET_STATE'),
      switchRole: (role) => sendRpc('SWITCH_ROLE', { role }),
      requestFaucet: (role) => sendRpc('REQUEST_FAUCET', { role }),
      syncAppState: (snapshot) => sendRpc('SYNC_APP_STATE', snapshot),
      openWalletWindow: () => sendRpc('OPEN_WALLET_WINDOW'),
      requestSignature: (txRequest) => sendRpc('REQUEST_SIGNATURE', txRequest),
      on,
    };
  }

  const adaEscrowProvider = {
    isAdaEscrowExtension: true,
    name: 'ADA Escrow Wallet',
    apiVersion: '0.1.0',
    icon: 'https://s3.coinmarketcap.com/static-gravity/image/4aec70f6f1254e4f89650cc68ae49f3c.png',
    isEnabled: async () => {
      try {
        const state = await sendRpc('GET_STATE');
        return Boolean(state?.isConnected);
      } catch {
        return false;
      }
    },
    enable: async () => {
      await sendRpc('ENABLE');
      return createEnabledApi();
    },
    on,
  };

  window.cardano = window.cardano || {};
  window.cardano.adaEscrow = adaEscrowProvider;

  window.dispatchEvent(
    new CustomEvent('ada-escrow-extension#initialized', {
      detail: { name: adaEscrowProvider.name, apiVersion: adaEscrowProvider.apiVersion },
    })
  );
})();
