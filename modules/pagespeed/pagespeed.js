// PageSpeed module - fetches CrUX metrics and history, caches results, and renders UI

(function() {
    // Dependencies (injected from popup)
    let getUserId = null;
    let getFromStorage = null;
    let logApiUsage = null;

    // State
    let currentUrl = '';
    let currentType = 'url'; // 'url' | 'origin'
    let currentDevice = 'PHONE'; // 'PHONE' | 'DESKTOP' | 'TABLET'
    let metricsCacheKey = '';
    let historyCacheKey = '';
    let chartInstances = { lcp: null, inp: null, cls: null, fcp: null, ttfb: null };
    let skeletonRendered = false;

    const API_BASE = 'https://chrome-external-api.onrender.com';
    const API_KEY = 'BONUS300FREESPINS';

    const METRICS = [
        'cumulative_layout_shift',
        'first_contentful_paint',
        'interaction_to_next_paint',
        'largest_contentful_paint',
        'experimental_time_to_first_byte'
    ];

    function byId(id) {
        return document.getElementById(id);
    }

    function getClassification(metric, value) {
        // Returns 'good' | 'warn' | 'bad'
        if (metric === 'LCP') {
            const sec = value / 1000;
            if (sec <= 2.5) return 'good';
            if (sec <= 4.0) return 'warn';
            return 'bad';
        }
        if (metric === 'CLS') {
            const v = value;
            if (v <= 0.1) return 'good';
            if (v <= 0.25) return 'warn';
            return 'bad';
        }
        if (metric === 'INP') {
            const ms = value;
            if (ms <= 200) return 'good';
            if (ms <= 500) return 'warn';
            return 'bad';
        }
        if (metric === 'FCP') {
            const sec = value / 1000;
            if (sec <= 1.8) return 'good';
            if (sec <= 3.0) return 'warn';
            return 'bad';
        }
        if (metric === 'TTFB') {
            const ms = value;
            if (ms <= 800) return 'good';
            if (ms <= 1800) return 'warn';
            return 'bad';
        }
        return 'good';
    }

    function fmtValue(metric, value) {
        if (metric === 'CLS') {
            return Number(value).toFixed(2);
        }
        if (metric === 'LCP' || metric === 'FCP') {
            return (value / 1000).toFixed(2) + 's';
        }
        if (metric === 'INP' || metric === 'TTFB') {
            return Math.round(value) + 'ms';
        }
        return String(value);
    }

    function buildCacheKeys(url, type, device) {
        const keyTarget = type === 'origin' ? new URL(url).origin : url;
        metricsCacheKey = `pagespeed_cache::${type}::${device}::${keyTarget}`;
        historyCacheKey = `pagespeed_history_cache::${type}::${device}::${keyTarget}`;
    }

    function getChartsContainerHtml() {
        return `
            <div class="chart-block">
                <div class="label">LCP</div>
                <div class="canvas-wrap"><canvas id="psChartLcp"></canvas></div>
            </div>
            <div class="chart-block">
                <div class="label">INP</div>
                <div class="canvas-wrap"><canvas id="psChartInp"></canvas></div>
            </div>
            <div class="chart-block">
                <div class="label">CLS</div>
                <div class="canvas-wrap"><canvas id="psChartCls"></canvas></div>
            </div>
            <div class="chart-block">
                <div class="label">FCP</div>
                <div class="canvas-wrap"><canvas id="psChartFcp"></canvas></div>
            </div>
            <div class="chart-block">
                <div class="label">TTFB</div>
                <div class="canvas-wrap"><canvas id="psChartTtfb"></canvas></div>
            </div>
        `;
    }

    function renderSkeleton(container) {
        container.innerHTML = `
            <div id="psLastLoadMetrics" class="pagespeed-metrics">
                <div class="pagespeed-header">
                    <h3>PageSpeed Last load page</h3>
                </div>
                <div id="psLastLoadContent"></div>
            </div>
            <div id="psHistoryMetrics" class="pagespeed-metrics">
                <div class="pagespeed-header">
                    <h3>PageSpeed History (Google CrUX)</h3>
                    <div class="pagespeed-controls">
                        <div class="ps-type-tabs" id="psTypeTabs">
                            <button class="ps-type-tab" data-type="url">Current URL</button>
                            <button class="ps-type-tab" data-type="origin">Similar URLs</button>
                        </div>
                        <select id="psDeviceSelect" class="ps-device-select">
                            <option value="PHONE" selected>Phone</option>
                            <option value="DESKTOP">Desktop</option>
                            <option value="TABLET">Tablet</option>
                        </select>
                    </div>
                </div>
                <div id="psPeriod" class="pagespeed-period"></div>
                <div class="pagespeed-metrics-grid">
                    <div class="pagespeed-metric"><div class="label">LCP</div><div id="psLcp" class="value">—</div><div class="note">Largest Contentful Paint</div></div>
                    <div class="pagespeed-metric"><div class="label">CLS</div><div id="psCls" class="value">—</div><div class="note">Cumulative Layout Shift</div></div>
                    <div class="pagespeed-metric"><div class="label">INP</div><div id="psInp" class="value">—</div><div class="note">Interaction to Next Paint</div></div>
                    <div class="pagespeed-metric"><div class="label">FCP</div><div id="psFcp" class="value">—</div><div class="note">First Contentful Paint</div></div>
                    <div class="pagespeed-metric"><div class="label">TTFB</div><div id="psTtfb" class="value">—</div><div class="note">Time to First Byte</div></div>
                </div>
            </div>
            <div class="pagespeed-chart">
                ${getChartsContainerHtml()}
            </div>
        `;
    }

    function applyMetricValue(elementId, metricCode, value) {
        const el = byId(elementId);
        if (!el) return;
        const cls = getClassification(metricCode, value);
        el.classList.remove('metric-good', 'metric-warn', 'metric-bad');
        el.classList.add(cls === 'good' ? 'metric-good' : cls === 'warn' ? 'metric-warn' : 'metric-bad');
        el.textContent = fmtValue(metricCode, metricCode === 'CLS' ? Number(value) : value);
    }

    function renderPeriod(record) {
        const el = byId('psPeriod');
        if (!el || !record || !record.collectionPeriod) return;
        const ld = record.collectionPeriod.lastDate;
        const fmt = (d) => `${String(d.day).padStart(2,'0')}.${String(d.month).padStart(2,'0')}.${d.year}`;
        el.textContent = `Данные на ${fmt(ld)}`;
    }

    function buildCharts(historyRecord) {
        try {
            if (!historyRecord) return;
            // Destroy previous charts
            ['lcp','inp','cls','fcp','ttfb'].forEach(k => { if (chartInstances[k]) { chartInstances[k].destroy(); chartInstances[k] = null; } });

            const periods = historyRecord.collectionPeriods || [];
            const labels = periods.map(p => `${String(p.lastDate.day).padStart(2,'0')}.${String(p.lastDate.month).padStart(2,'0')}`);

            function extractP75s(metricKey) {
                const m = historyRecord.metrics?.[metricKey]?.percentilesTimeseries?.p75s || [];
                return m.map(v => {
                    if (metricKey === 'cumulative_layout_shift') return Number(v);
                    return Number(v);
                });
            }

            const lcp = extractP75s('largest_contentful_paint');
            const inp = extractP75s('interaction_to_next_paint');
            const cls = extractP75s('cumulative_layout_shift');
            const fcp = extractP75s('first_contentful_paint');
            const ttfb = extractP75s('experimental_time_to_first_byte');

            // Compute dynamic ranges and x tick step
            const finite = (n) => Number.isFinite(n);
            const maxLcp = lcp.filter(finite).length ? Math.max(...lcp.filter(finite)) : 1000;
            const maxInp = inp.filter(finite).length ? Math.max(...inp.filter(finite)) : 100;
            const maxCls = cls.filter(finite).length ? Math.max(...cls.filter(finite)) : 0.3;
            const maxFcp = fcp.filter(finite).length ? Math.max(...fcp.filter(finite)) : 1000;
            const maxTtfb = ttfb.filter(finite).length ? Math.max(...ttfb.filter(finite)) : 800;
            const maxTicks = 6;
            const step = Math.max(1, Math.ceil(labels.length / maxTicks));

            const colors = {
                base: '#7fbf7f', // default green for all
                warn: '#ffd93d',
                bad: '#ef9a9a'
            };

            function baseColor(metricCode) { return colors.base; }

            function segmentColorFor(metricCode) {
                return (ctx) => {
                    const y = ctx.p1.parsed.y;
                    const clsf = getClassification(metricCode, metricCode === 'CLS' ? y : y);
                    if (clsf === 'bad') return colors.bad;
                    if (clsf === 'warn') return colors.warn;
                    return baseColor(metricCode);
                };
            }

            function pointColorFor(metricCode) {
                return (ctx) => {
                    const y = ctx.parsed?.y ?? ctx.raw;
                    const clsf = getClassification(metricCode, metricCode === 'CLS' ? y : y);
                    if (clsf === 'bad') return colors.bad;
                    if (clsf === 'warn') return colors.warn;
                    return baseColor(metricCode);
                };
            }

            const commonOptions = {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { intersect: false, mode: 'index' },
                plugins: { legend: { display: false }, tooltip: { position: 'nearest' } },
                layout: { padding: { left: 6, right: 6, top: 6, bottom: 6 } },
                scales: {
                    y: { ticks: { display: false }, grid: { display: false }, beginAtZero: true, reverse: true },
                    x: { 
                        ticks: { 
                            color: '#b0b0b0', 
                            maxRotation: 0,
                            minRotation: 0,
                            autoSkip: false,
                            callback: function(value, index) { 
                                return index % step === 0 ? labels[index] : ''; 
                            }
                        },
                        grid: { display: false }
                    }
                }
            };

            const ctxLcp = byId('psChartLcp');
            const ctxInp = byId('psChartInp');
            const ctxCls = byId('psChartCls');
            const ctxFcp = byId('psChartFcp');
            const ctxTtfb = byId('psChartTtfb');

            if (ctxLcp) {
                chartInstances.lcp = new Chart(ctxLcp, {
                    type: 'line',
                    data: { labels, datasets: [{
                        label: 'LCP (ms)', data: lcp,
                        borderWidth: 2, pointRadius: 2, tension: 0.3,
                        segment: { borderColor: segmentColorFor('LCP') },
                        borderColor: colors.base,
                        pointBackgroundColor: pointColorFor('LCP'),
                        pointBorderColor: pointColorFor('LCP')
                    }]},
                    options: {
                        ...commonOptions,
                        scales: {
                            y: {
                                ...commonOptions.scales.y,
                                suggestedMax: Math.ceil(maxLcp * 1.1)
                            },
                            x: commonOptions.scales.x
                        }
                    }
                });
            }

            if (ctxInp) {
                chartInstances.inp = new Chart(ctxInp, {
                    type: 'line',
                    data: { labels, datasets: [{
                        label: 'INP (ms)', data: inp,
                        borderWidth: 2, pointRadius: 2, tension: 0.3,
                        segment: { borderColor: segmentColorFor('INP') },
                        borderColor: colors.base,
                        pointBackgroundColor: pointColorFor('INP'),
                        pointBorderColor: pointColorFor('INP')
                    }]},
                    options: {
                        ...commonOptions,
                        scales: {
                            y: {
                                ...commonOptions.scales.y,
                                suggestedMax: Math.ceil(maxInp * 1.1)
                            },
                            x: commonOptions.scales.x
                        }
                    }
                });
            }

            if (ctxCls) {
                chartInstances.cls = new Chart(ctxCls, {
                    type: 'line',
                    data: { labels, datasets: [{
                        label: 'CLS', data: cls,
                        borderWidth: 2, pointRadius: 2, tension: 0.3,
                        segment: { borderColor: segmentColorFor('CLS') },
                        borderColor: colors.base,
                        pointBackgroundColor: pointColorFor('CLS'),
                        pointBorderColor: pointColorFor('CLS')
                    }]},
                    options: {
                        ...commonOptions,
                        scales: {
                            y: {
                                ...commonOptions.scales.y,
                                ticks: { display: false },
                                suggestedMax: Math.max(0.3, Number((maxCls * 1.1).toFixed(2)))
                            },
                            x: commonOptions.scales.x
                        }
                    }
                });
            }

            if (ctxFcp) {
                chartInstances.fcp = new Chart(ctxFcp, {
                    type: 'line',
                    data: { labels, datasets: [{
                        label: 'FCP (ms)', data: fcp,
                        borderWidth: 2, pointRadius: 2, tension: 0.3,
                        segment: { borderColor: segmentColorFor('FCP') },
                        borderColor: colors.base,
                        pointBackgroundColor: pointColorFor('FCP'),
                        pointBorderColor: pointColorFor('FCP')
                    }]},
                    options: {
                        ...commonOptions,
                        scales: {
                            y: {
                                ...commonOptions.scales.y,
                                suggestedMax: Math.ceil(maxFcp * 1.1)
                            },
                            x: commonOptions.scales.x
                        }
                    }
                });
            }

            if (ctxTtfb) {
                chartInstances.ttfb = new Chart(ctxTtfb, {
                    type: 'line',
                    data: { labels, datasets: [{
                        label: 'TTFB (ms)', data: ttfb,
                        borderWidth: 2, pointRadius: 2, tension: 0.3,
                        segment: { borderColor: segmentColorFor('TTFB') },
                        borderColor: colors.base,
                        pointBackgroundColor: pointColorFor('TTFB'),
                        pointBorderColor: pointColorFor('TTFB')
                    }]},
                    options: {
                        ...commonOptions,
                        scales: {
                            y: {
                                ...commonOptions.scales.y,
                                suggestedMax: Math.ceil(maxTtfb * 1.1)
                            },
                            x: commonOptions.scales.x
                        }
                    }
                });
            }

            // Hover synchronization between charts
            const allCharts = ['lcp','inp','cls','fcp','ttfb'].map(k => chartInstances[k]).filter(Boolean);
            function centerY(ch) {
                const ca = ch.chartArea; return (ca.top + ca.bottom) / 2;
            }
            function updateTooltipAtIndex(ch, index) {
                if (!ch) return;
                ch.setActiveElements([{ datasetIndex: 0, index }]);
                const meta = ch.getDatasetMeta(0);
                const pt = meta && meta.data && meta.data[index] ? meta.data[index] : null;
                const pos = pt ? { x: pt.x, y: centerY(ch) } : undefined;
                ch.tooltip.setActiveElements([{ datasetIndex: 0, index }], pos);
                ch.update();
            }
            function setActiveOnAll(index) {
                allCharts.forEach(ch => updateTooltipAtIndex(ch, index));
            }
            function clearActiveAll() {
                allCharts.forEach(ch => { if (ch) { ch.setActiveElements([]); ch.tooltip.setActiveElements([], {x:0,y:0}); ch.update(); } });
            }
            allCharts.forEach(ch => {
                if (!ch) return;
                ch.canvas.addEventListener('mousemove', (evt) => {
                    const points = ch.getElementsAtEventForMode(evt, 'index', { intersect: false }, true);
                    if (points && points.length) {
                        const idx = points[0].index;
                        setActiveOnAll(idx);
                    }
                });
                ch.canvas.addEventListener('mouseout', () => {
                    clearActiveAll();
                });
            });
        } catch (e) {
            console.error('Error building PageSpeed charts:', e);
        }
    }

    async function fetchCrux(url, type, device, forceRefresh) {
        try {
            // Try storage first
            if (!forceRefresh) {
                const cached = await getFromStorage(metricsCacheKey);
                if (cached && cached.data && cached.record) return cached;
            }

            const userId = await getUserId();
            let token = null;
            try {
                const sess = await new Promise((resolve) => chrome.storage.local.get(['supabase_auth_session'], (r) => resolve(r.supabase_auth_session)));
                token = sess && sess.access_token ? sess.access_token : null;
            } catch(_) {}
            const payload = {
                formFactor: device,
                metrics: METRICS,
                request_url: url,
                user_id: userId,
                is_fresh: false
            };
            if (type === 'origin') {
                payload.origin = new URL(url).origin;
            } else {
                payload.url = url;
            }

            logApiUsage && logApiUsage('google/crux/api', userId);

            const res = await fetch(`${API_BASE}/google/crux/api`, {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            const wrapper = { data, record: data.record, last_updated: new Date().toISOString() };
            // Cache only successful responses with record
            if (data && data.record) {
                const toSave = {};
                toSave[metricsCacheKey] = wrapper;
                chrome.storage.local.set(toSave);
            }
            return wrapper;
        } catch (e) {
            console.error('CrUX API error:', e);
            return null;
        }
    }

    async function fetchCruxHistory(url, type, device, forceRefresh) {
        try {
            if (!forceRefresh) {
                const cached = await getFromStorage(historyCacheKey);
                if (cached && cached.data && cached.record) return cached;
            }

            const userId = await getUserId();
            let token = null;
            try {
                const sess = await new Promise((resolve) => chrome.storage.local.get(['supabase_auth_session'], (r) => resolve(r.supabase_auth_session)));
                token = sess && sess.access_token ? sess.access_token : null;
            } catch(_) {}
            const payload = {
                formFactor: device,
                metrics: METRICS,
                request_url: url,
                user_id: userId,
                is_fresh: false
            };
            if (type === 'origin') {
                payload.origin = new URL(url).origin;
            } else {
                payload.url = url;
            }

            logApiUsage && logApiUsage('google/crux/history-api', userId);

            const res = await fetch(`${API_BASE}/google/crux/history-api`, {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            const wrapper = { data, record: data.record, last_updated: new Date().toISOString() };
            // Cache only successful responses with record
            if (data && data.record) {
                const toSave = {};
                toSave[historyCacheKey] = wrapper;
                chrome.storage.local.set(toSave);
            }
            return wrapper;
        } catch (e) {
            console.error('CrUX History API error:', e);
            return null;
        }
    }

    async function loadAndRender(forceRefresh = false) {
        try {
            const container = document.querySelector('#pagespeed .pagespeed-section');
            if (!container) return;
            if (!skeletonRendered) {
                renderSkeleton(container);
                attachHandlers();
                skeletonRendered = true;
            }

            // Populate last load vitals from Performance API via content script
            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                const vitalsResp = await chrome.tabs.sendMessage(tab.id, { action: 'getPageVitals' });
                const wrap = document.getElementById('psLastLoadContent');
                if (wrap && vitalsResp && vitalsResp.vitals) {
                    const v = vitalsResp.vitals;
                    wrap.innerHTML = `
                        <div class="pagespeed-metrics-grid">
                            <div class="pagespeed-metric" data-tooltip="LCP — время от начала загрузки до отрисовки самого большого элемента на первом экране."><div class="label">LCP</div><div id="psLcpNow" class="value">—</div><div class="note">Largest Contentful Paint</div></div>
                            <div class="pagespeed-metric" data-tooltip="CLS — суммарный сдвиг макета во время просмотра страницы."><div class="label">CLS</div><div id="psClsNow" class="value">—</div><div class="note">Cumulative Layout Shift</div></div>
                            <div class="pagespeed-metric" data-tooltip="INP — общая отзывчивость на действия пользователя за всё время сессии."><div class="label">INP</div><div id="psInpNow" class="value">—</div><div class="note">Interaction to Next Paint</div></div>
                            <div class="pagespeed-metric" data-tooltip="FCP — время до появления первого содержимого на экране."><div class="label">FCP</div><div id="psFcpNow" class="value">—</div><div class="note">First Contentful Paint</div></div>
                            <div class="pagespeed-metric" data-tooltip="TTFB — время до получения первого байта ответа от сервера."><div class="label">TTFB</div><div id="psTtfbNow" class="value">—</div><div class="note">Time to First Byte</div></div>
                        </div>
                        <div id="psNowHtmlBlocks" class="pagespeed-now-html"></div>
                    `;
                    if (typeof v.lcp === 'number') applyMetricValue('psLcpNow', 'LCP', v.lcp);
                    if (typeof v.cls === 'number') applyMetricValue('psClsNow', 'CLS', v.cls);
                    if (typeof v.inp === 'number') applyMetricValue('psInpNow', 'INP', v.inp);
                    if (typeof v.fcp === 'number') applyMetricValue('psFcpNow', 'FCP', v.fcp);
                    if (typeof v.ttfb === 'number') applyMetricValue('psTtfbNow', 'TTFB', v.ttfb);

                    // Render HTML snippets for LCP and FCP if available
                    const htmlWrap = document.getElementById('psNowHtmlBlocks');
                    if (htmlWrap) {
                        const blocks = [];
                        if (v.lcpElementHtml) {
                            blocks.push(`<div class="pagespeed-now-snippet"><div class="snippet-title">LCP Element</div><pre class="snippet-code">${window.Utils ? window.Utils.sanitizeHtml(v.lcpElementHtml) : v.lcpElementHtml}</pre></div>`);
                        }
                        if (v.fcpElementHtml) {
                            blocks.push(`<div class="pagespeed-now-snippet"><div class="snippet-title">FCP Element</div><pre class="snippet-code">${window.Utils ? window.Utils.sanitizeHtml(v.fcpElementHtml) : v.fcpElementHtml}</pre></div>`);
                        }
                        htmlWrap.innerHTML = blocks.join('');
                    }
                    // Setup floating tooltip to keep within viewport
                    const metrics = wrap.querySelectorAll('.pagespeed-metric[data-tooltip]');
                    let tt = null;
                    function showTooltip(text, x, y) {
                        if (!tt) {
                            tt = document.createElement('div');
                            tt.className = 'pagespeed-float-tooltip';
                            document.body.appendChild(tt);
                        }
                        tt.textContent = text;
                        // position near cursor, clamped to viewport
                        const padding = 8;
                        const vw = window.innerWidth;
                        const vh = window.innerHeight;
                        tt.style.left = '0px';
                        tt.style.top = '0px';
                        tt.style.display = 'block';
                        // after display to compute size
                        const rect = tt.getBoundingClientRect();
                        let tx = Math.min(Math.max(padding, x + 12), vw - rect.width - padding);
                        let ty = Math.min(Math.max(padding, y + 12), vh - rect.height - padding);
                        tt.style.left = tx + 'px';
                        tt.style.top = ty + 'px';
                    }
                    function hideTooltip() { if (tt) tt.style.display = 'none'; }
                    metrics.forEach(el => {
                        el.addEventListener('mouseenter', (e) => {
                            showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY);
                        });
                        el.addEventListener('mousemove', (e) => {
                            showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY);
                        });
                        el.addEventListener('mouseleave', hideTooltip);
                    });
                }
            } catch (e) {
                console.warn('PageVitals unavailable:', e);
            }

            // Show loading state for History: hide only metrics grid & period, keep header/controls visible
            try {
                const metricsGrid = document.querySelector('#psHistoryMetrics .pagespeed-metrics-grid');
                const periodEl = document.getElementById('psPeriod');
                if (metricsGrid) metricsGrid.style.display = 'none';
                if (periodEl) periodEl.style.display = 'none';
                const chartBox = document.querySelector('#pagespeed .pagespeed-chart');
                if (chartBox) chartBox.innerHTML = '<div class="loading-message">Загрузка данных PageSpeed History…</div>';
            } catch (e) {}

            const [metricsWrap, historyWrap] = await Promise.all([
                fetchCrux(currentUrl, currentType, currentDevice, forceRefresh),
                fetchCruxHistory(currentUrl, currentType, currentDevice, forceRefresh)
            ]);

            if (metricsWrap && metricsWrap.record) {
                const r = metricsWrap.record;
                const m = r.metrics || {};
                const lcp = m.largest_contentful_paint?.percentiles?.p75;
                const cls = parseFloat(m.cumulative_layout_shift?.percentiles?.p75);
                const inp = m.interaction_to_next_paint?.percentiles?.p75;
                const fcp = m.first_contentful_paint?.percentiles?.p75;
                const ttfb = m.experimental_time_to_first_byte?.percentiles?.p75;

                if (typeof lcp === 'number') applyMetricValue('psLcp', 'LCP', lcp);
                if (!isNaN(cls)) applyMetricValue('psCls', 'CLS', cls);
                if (typeof inp === 'number') applyMetricValue('psInp', 'INP', inp);
                if (typeof fcp === 'number') applyMetricValue('psFcp', 'FCP', fcp);
                if (typeof ttfb === 'number') applyMetricValue('psTtfb', 'TTFB', ttfb);

                renderPeriod(r);
            } else {
                const periodEl = byId('psPeriod');
                if (periodEl) {
                    periodEl.textContent = 'Нет данных метрик для выбранных параметров';
                }
            }

            if (historyWrap && historyWrap.record) {
                // Ensure history metrics grid and period are visible
                const metricsGrid = document.querySelector('#psHistoryMetrics .pagespeed-metrics-grid');
                const periodEl = document.getElementById('psPeriod');
                if (metricsGrid) metricsGrid.style.display = '';
                if (periodEl) periodEl.style.display = '';
                // Rebuild chart container (replace loader with canvases)
                const chartBox = document.querySelector('#pagespeed .pagespeed-chart');
                if (chartBox) chartBox.innerHTML = getChartsContainerHtml();
                buildCharts(historyWrap.record);
            } else {
                // Hide history metrics block when no data
                const metricsGrid = document.querySelector('#psHistoryMetrics .pagespeed-metrics-grid');
                const periodEl = document.getElementById('psPeriod');
                if (metricsGrid) metricsGrid.style.display = 'none';
                if (periodEl) periodEl.style.display = 'none';
                const chartBox = document.querySelector('#pagespeed .pagespeed-chart');
                if (chartBox) {
                    chartBox.innerHTML = '<div class="no-data">Нет данных истории PageSpeed для выбранных параметров. Попробуйте поискать для похожих URL или сменить устройство.</div>';
                }
            }
        } catch (e) {
            console.error('PageSpeed render error:', e);
        }
    }

    function attachHandlers() {
        const deviceSelect = byId('psDeviceSelect');
        const typeTabs = document.querySelectorAll('#psTypeTabs .ps-type-tab');
        if (deviceSelect) {
            deviceSelect.value = currentDevice;
            deviceSelect.addEventListener('change', () => {
                currentDevice = deviceSelect.value;
                buildCacheKeys(currentUrl, currentType, currentDevice);
                loadAndRender(false);
            });
        }
        if (typeTabs && typeTabs.length) {
            typeTabs.forEach(btn => {
                if (btn.getAttribute('data-type') === currentType) btn.classList.add('active');
                btn.addEventListener('click', () => {
                    currentType = btn.getAttribute('data-type');
                    // toggle active state
                    typeTabs.forEach(b => b.classList.toggle('active', b === btn));
                    buildCacheKeys(currentUrl, currentType, currentDevice);
                    loadAndRender(false);
                });
            });
        }
    }

    async function initializePageSpeedTab() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            currentUrl = tab?.url || '';
            buildCacheKeys(currentUrl, currentType, currentDevice);
            await loadAndRender(false);
        } catch (e) {
            console.error('Failed to initialize PageSpeed tab:', e);
        }
    }

    function initPageSpeedModule(deps) {
        getUserId = deps.getUserId;
        getFromStorage = deps.getFromStorage;
        logApiUsage = deps.logApiUsage;
    }

    window.PageSpeedModule = {
        initPageSpeedModule: initPageSpeedModule,
        initializePageSpeedTab: initializePageSpeedTab
    };
})();


