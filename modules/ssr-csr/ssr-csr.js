(function() {
  'use strict';

  function byId(id) { return document.getElementById(id); }

  function renderSectionShell() {
    const metadataTab = byId('metadata');
    if (!metadataTab) return null;

    const section = document.createElement('div');
    section.className = 'metadata-section';

    const group = document.createElement('div');
    group.className = 'metadata-section';

    const content = document.createElement('div');
    content.className = 'meta-section';

    const container = document.createElement('div');
    container.className = 'meta-item';

    const label = document.createElement('div');
    label.className = 'meta-label';
    label.textContent = 'CSR/SSR';
    label.setAttribute('data-tooltip', 'This feature allows you to compare and count the client-side (CSR) and server-side (SSR) content-to-page ratio.');

    const value = document.createElement('div');
    value.className = 'meta-value';

    const leftControls = document.createElement('div');
    leftControls.className = 'csr-ssr-left-controls';
    leftControls.innerHTML = `
      <button id="ssrCsrRefresh" class="icon-btn" title="Re-analyze" aria-label="Re-analyze">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
          <path d="M23 4v6h-6"></path>
          <path d="M1 20v-6h6"></path>
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
        </svg>
      </button>
    `;

    const metrics = document.createElement('div');
    metrics.id = 'ssrCsrContainer';
    metrics.innerHTML = '<div class="loading-message">Analyzing CSR vs SSR…</div>';

    const controls = document.createElement('div');
    controls.className = 'csr-ssr-controls';
    controls.innerHTML = `
      <label style="display:inline-flex;align-items:center;gap:8px;font-size:12px;color:#e0e0e0;">
        <span class="toggle-switch"><input id="ssrCsrToggle" type="checkbox"><span class="toggle-slider"></span></span>
        <span>Highlight CSR</span>
      </label>
    `;

    value.appendChild(leftControls);
    value.appendChild(metrics);
    value.appendChild(controls);

    container.appendChild(label);
    container.appendChild(value);
    content.appendChild(container);
    group.appendChild(content);

    // Try to place the block above the Headings accordion (Структура заголовков)
    const headingsHost = byId('headingsContent');
    const headingsSection = headingsHost && headingsHost.closest ? headingsHost.closest('.metadata-section') : null;
    if (headingsSection && headingsSection.parentNode === metadataTab) {
      metadataTab.insertBefore(group, headingsSection);
    } else {
      metadataTab.appendChild(group);
    }
    // Attach floating HTML tooltip to label
    try {
      let tooltip = null;
      function showTip(text, x, y) {
        if (!tooltip) {
          tooltip = document.createElement('div');
          tooltip.className = 'pagespeed-float-tooltip';
          document.body.appendChild(tooltip);
        }
        tooltip.innerHTML = text;
        tooltip.style.display = 'block';
        const rect = tooltip.getBoundingClientRect();
        let left = x + 10;
        let top = y - rect.height - 10;
        if (left + rect.width > window.innerWidth) left = x - rect.width - 10;
        if (top < 0) top = y + 10;
        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
      }
      function hideTip() { if (tooltip) tooltip.style.display = 'none'; }
      label.addEventListener('mouseenter', (e) => showTip(label.getAttribute('data-tooltip') || '', e.clientX, e.clientY));
      label.addEventListener('mousemove', (e) => showTip(label.getAttribute('data-tooltip') || '', e.clientX, e.clientY));
      label.addEventListener('mouseleave', hideTip);
    } catch (_) {}
    // Bind controls
    try {
      const refreshBtn = group.querySelector('#ssrCsrRefresh');
      const toggle = group.querySelector('#ssrCsrToggle');
      if (refreshBtn) refreshBtn.addEventListener('click', () => window.SsrCsrModule.runAnalysis());
      if (toggle) toggle.addEventListener('change', async (e) => {
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          await chrome.tabs.sendMessage(tab.id, { action: 'toggleCsrHighlight', enabled: !!e.target.checked });
        } catch (_) {}
      });
    } catch (_) {}
    return metrics;
  }

  function renderResult(el, res) {
    if (!el) return;
    const total = (res?.ssrBytes || 0) + (res?.csrBytes || 0);
    const ssrPct = total > 0 ? Number(((res?.ssrBytes || 0) / total) * 100).toFixed(1) : '0.0';
    const csrPct = total > 0 ? (100 - parseFloat(ssrPct)).toFixed(1) : '0.0';
    const outlined = res?.outlinedCount || 0;

    const bar = `
      <div style="display:flex;flex-direction:column;gap:8px;min-width:260px;">
        <div class="csr-ssr-bar">
          <div class="csr-segment" style="width:${csrPct}%;"></div>
          <div class="ssr-segment" style="width:${ssrPct}%;"></div>
        </div>
        <div class="csr-ssr-labels">
          <div class="labels-left">
            <span class="csr-label">CSR (${csrPct}%)</span>
            <span class="info-dot" title="Client-side rendered content measured by text size">?</span>
            <span class="ssr-label">SSR (${ssrPct}%)</span>
            <span class="info-dot" title="Server-side rendered content measured by text size">?</span>
          </div>
        </div>
      </div>`;
    el.innerHTML = bar;
    // By default, highlighting is OFF
  }

  async function runAnalysis() {
    const container = byId('ssrCsrContainer') || renderSectionShell();
    if (!container) return;
    container.innerHTML = '<div class="loading-message">Analyzing CSR vs SSR…</div>';

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'analyzeCSRvsSSR', options: { observeMs: 0 } });
      if (response && response.result) {
        renderResult(container, response.result);
      } else {
        container.innerHTML = '<div class="no-data">Не удалось выполнить анализ CSR/SSR</div>';
      }
    } catch (e) {
      container.innerHTML = '<div class="no-data">Ошибка анализа CSR/SSR</div>';
    }
  }

  function initModule() {}

  window.SsrCsrModule = {
    initModule: initModule,
    runAnalysis: runAnalysis
  };
})();


