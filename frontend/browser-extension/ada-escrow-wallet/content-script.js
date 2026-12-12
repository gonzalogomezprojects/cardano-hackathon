(() => {
  const REQ_CHANNEL = 'ADA_ESCROW_EXT_REQ';
  const RES_CHANNEL = 'ADA_ESCROW_EXT_RES';
  const EVT_CHANNEL = 'ADA_ESCROW_EXT_EVENT';

  // 1. Inject inpage.js into the page's MAIN world so window.cardano.adaEscrow is accessible
  function injectInpageProvider() {
    try {
      const container = document.head || document.documentElement;
      if (!container) return;
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('inpage.js');
      script.async = false;
      script.onload = () => script.remove();
      container.insertBefore(script, container.firstChild);
    } catch {
      // Ignore injection errors on restricted pages
    }
  }

  injectInpageProvider();

  // 2. Forward requests from web page -> background service worker -> back to web page
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') {
      return;
    }
    if (event.data.channel !== REQ_CHANNEL || !event.data.requestId) {
      return;
    }

    const { requestId, method, params } = event.data;

    chrome.runtime.sendMessage(
      {
        source: 'ADA_ESCROW_CONTENT',
        requestId,
        method,
        params,
        origin: window.location.origin,
      },
      (response) => {
        const runtimeErr = chrome.runtime.lastError;
        const targetOrigin = window.location.origin === 'null' ? '*' : window.location.origin;

        if (runtimeErr) {
          window.postMessage(
            {
              channel: RES_CHANNEL,
              requestId,
              error: runtimeErr.message || 'No se pudo comunicar con ADA Escrow Wallet.',
            },
            targetOrigin
          );
          return;
        }

        window.postMessage(
          {
            channel: RES_CHANNEL,
            requestId,
            result: response?.result,
            error: response?.error,
          },
          targetOrigin
        );
      }
    );
  });

  // 3. Forward state/account change broadcasts from extension popup/background -> web page
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.source !== 'ADA_ESCROW_BG_EVENT') return;
    const targetOrigin = window.location.origin === 'null' ? '*' : window.location.origin;
    window.postMessage(
      {
        channel: EVT_CHANNEL,
        eventName: message.eventName,
        payload: message.payload,
      },
      targetOrigin
    );
  });
})();
