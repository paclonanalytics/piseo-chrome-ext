// Traffic Module: fetches and displays Semrush and Similarweb data with caching

(function() {
	const SEMRUSH_ENDPOINT = 'https://chrome-external-api.onrender.com/apify/semrush/run';
	const SIMILARWEB_ENDPOINT = 'https://chrome-external-api.onrender.com/apify/similarweb/run';
	const AHREFS_ENDPOINT = 'https://chrome-external-api.onrender.com/apify/ahrefs/run';
	const API_KEY = 'BONUS300FREESPINS';

	let trafficDataCache = null; // in-memory cache for current popup session
	let ahrefsDataCache = null; // in-memory cache for URL mode
	let ahrefsRequestPromise = null; // in-flight request promise for URL mode
	let ahrefsInFlightUrl = '';
	let currentTrafficType = 'domain';
	let trafficRequestPromise = null; // in-flight promise for domain traffic
	let trafficInFlightDomain = '';

	function getDomainFromUrl(url) {
		try {
			const u = new URL(url);
			return u.hostname.replace(/^www\./, '');
		} catch (_) {
			return null;
		}
	}

	function buildSemrushPayload(domain, pageUrl, userId, isFresh) {
		return {
			urls: [domain],
			include_overview: true,
			include_authority: true,
			include_traffic: true,
			include_top_websites: false,
			industry_top_websites: 'all',
			country_top_websites: 'global',
			url: pageUrl || 'string',
			user_id: userId || 'anonymous',
			is_fresh: Boolean(isFresh)
		};
	}

	function buildSimilarwebPayload(domain, userId, isFresh) {
		return {
			websites: [domain],
			user_id: userId || 'anonymous',
			is_fresh: Boolean(isFresh)
		};
	}

async function postJson(url, body) {
    let token = null;
    try {
        const sess = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        token = sess && sess.access_token ? sess.access_token : null;
    } catch(_) {}
    const res = await fetch(url, {
			method: 'POST',
			headers: {
				'accept': 'application/json',
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
			},
			body: JSON.stringify(body)
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return res.json();
	}

	function getStorageKey(domain) {
		return `traffic_cache_${domain}`;
	}

	function getAhrefsStorageKey(url) {
		return `ahrefs_cache_${url}`;
	}

	async function loadFromCache(domain) {
		const key = getStorageKey(domain);
		const cached = await window.Utils.getFromStorage(key);
		return cached || null;
	}

	async function saveToCache(domain, data) {
		const key = getStorageKey(domain);
		const payload = { ...data, last_updated: new Date().toISOString() };
		return chrome.storage.local.set({ [key]: payload });
	}

	function renderLoader() {
		const container = document.getElementById('trafficContainer');
		if (!container) return;
		container.innerHTML = '';
		const message = document.createElement('div');
		message.className = 'loading-message';
		const smallLoader = window.Utils.createLoader('loader-small');
		const text = document.createElement('span');
		text.textContent = 'Loading traffic data... This may take a little while.';
		text.style.marginLeft = '6px';
		message.appendChild(smallLoader);
		message.appendChild(text);
		container.appendChild(message);
	}

	function fmtNumber(n) {
		if (n === null || n === undefined) return '-';
		return n.toLocaleString();
	}

	function fmtPercent(p) {
		if (p === null || p === undefined) return '-';
		const val = (p * 100);
		const signClass = val > 0 ? 'pos' : (val < 0 ? 'neg' : 'neu');
		return `<span class="${signClass}">${val.toFixed(1)}%</span>`;
	}

	function fmtDuration(seconds) {
		if (seconds === null || seconds === undefined) return '-';
		const m = Math.floor(seconds / 60);
		const s = Math.round(seconds % 60);
		return `${m}:${String(s).padStart(2, '0')}`;
	}

	function computeMomFromSeries(series, accessor) {
		if (!Array.isArray(series) || series.length < 2) return null;
		let arr = series.slice();
		// If items have a date field, compute by last two months by date
		if (arr[0] && arr[0].date) {
			arr = arr.slice().sort((a, b) => new Date(a.date) - new Date(b.date)); // ascending
		}
		const lastItem = arr[arr.length - 1];
		const prevItem = arr[arr.length - 2];
		const last = accessor(lastItem);
		const prev = accessor(prevItem);
		if (!Number.isFinite(last) || !Number.isFinite(prev) || prev === 0) return null;
		return (last - prev) / prev;
	}

	function extractSemrush(semrushJson) {
		const items = Array.isArray(semrushJson?.items) ? semrushJson.items : [];
		const authority = items.find(x => x?.type === 'domain_authority') || null;
		const traffic = items.find(x => x?.type === 'website_traffic') || null;
		return { authority, traffic };
	}

	function renderTrafficUI({ domain, url, semrush, similarweb }) {
		const container = document.getElementById('trafficContainer');
		if (!container) return;
		container.innerHTML = '';

		const headerTabs = document.createElement('div');
		headerTabs.className = 'traffic-type-tabs';
		const domainSafe = window.Utils ? window.Utils.escapeHtml(domain || '') : (domain || '');
		const urlSafe = window.Utils ? window.Utils.escapeHtml(url || '') : (url || '');
		headerTabs.innerHTML = `
			<div class="traffic-type-title">Traffic & Backlinks <span class="traffic-type-label">${domainSafe}</span></div>
			<button class="traffic-type-tab active" data-type="domain">Domain</button>
			<button class="traffic-type-tab" data-type="url">URL</button>
		`;
		container.appendChild(headerTabs);

		const domainView = document.createElement('div');
		domainView.id = 'trafficDomainView';
		domainView.className = 'traffic-blocks';

		const urlView = document.createElement('div');
		urlView.id = 'trafficUrlView';
		urlView.className = 'traffic-blocks';
		urlView.style.display = 'none';

		const { authority, traffic } = extractSemrush(semrush || {});

		// Primary metrics row
		const primaryRow = document.createElement('div');
		primaryRow.className = 'traffic-row primary';

		if (traffic?.visits !== undefined) {
			const mom = traffic?.visits_month_over_month_change;
			primaryRow.innerHTML += card('Total Traffic', fmtNumber(traffic.visits), fmtPercent(mom));
		}

		if (traffic?.traffic_organic !== undefined) {
			const momOrg = computeMomFromSeries(traffic?.search_traffic_history, x => x?.organic_traffic);
			primaryRow.innerHTML += card('Organic Traffic', fmtNumber(traffic.traffic_organic), fmtPercent(momOrg));
		}

		if (traffic?.organic_keywords_value !== undefined) {
			const momKw = computeMomFromSeries(traffic?.search_traffic_history, x => x?.organic_keywords_value);
			primaryRow.innerHTML += card('Organic Keywords', fmtNumber(traffic.organic_keywords_value), fmtPercent(momKw));
		}

		if (authority?.backlinks !== undefined) {
			primaryRow.innerHTML += card('Backlinks', fmtNumber(authority.backlinks), fmtPercent(authority?.backlinks_month_over_month_change));
		}

		if (authority?.referral_domains !== undefined) {
			primaryRow.innerHTML += card('Domains', fmtNumber(authority.referral_domains), fmtPercent(authority?.referral_domains_month_over_month_change));
		}

		if (primaryRow.innerHTML) domainView.appendChild(primaryRow);

		// Secondary compact metrics
		const secondaryRow = document.createElement('div');
		secondaryRow.className = 'traffic-row secondary';
		if (traffic?.pages_per_visit !== undefined) secondaryRow.innerHTML += pill('Pages/Visit', String((traffic.pages_per_visit).toFixed(2)));
		if (traffic?.time_on_site !== undefined) secondaryRow.innerHTML += pill('Avg. Visit Duration', fmtDuration(traffic.time_on_site));
		if (traffic?.bounce_rate !== undefined) secondaryRow.innerHTML += pill('Bounce rate', `${(traffic.bounce_rate * 100).toFixed(1)}%`);
		if (secondaryRow.innerHTML) domainView.appendChild(secondaryRow);

		// Organic Traffic & Keywords chart + Top keywords
		if (Array.isArray(traffic?.search_traffic_history) && traffic.search_traffic_history.length) {
			const row = document.createElement('div');
			row.className = 'traffic-row split-3-1';
			const semrushUrl = `https://www.semrush.com/analytics/overview/?q=${encodeURIComponent(domain || '')}&searchType=domain&protocol=https`;
			row.innerHTML = `
				<div class="panel chart-panel">
					<div class="panel-title">Organic Traffic & Keywords</div>
					<a class="panel-logo semrush" href="${semrushUrl}" target="_blank" rel="noopener noreferrer" title="Open in Semrush" aria-label="Open in Semrush">
						<img src="https://www.semrush.com/__static__/apple-touch-icon.a7f1927cca17.png" alt="Semrush"/>
					</a>
					<div class="canvas-wrap"><canvas id="trafficKeywordsChart"></canvas></div>
				</div>
				<div class="panel">
					<div class="panel-title">Top keywords</div>
					<div class="table-container"><table class="compact-table" id="topKeywordsTable">
						<thead><tr><th>Keyword</th><th>Pos.</th><th>Volume</th><th>Traffic %</th></tr></thead>
						<tbody></tbody>
					</table></div>
				</div>
			`;
			domainView.appendChild(row);
		}

		// Backlinks & Domains chart + Top pages
		const hasBackHist = Array.isArray(authority?.backlinks_history) && authority.backlinks_history.length;
		const hasDomHist = Array.isArray(authority?.referral_domains_history) && authority.referral_domains_history.length;
		if (hasBackHist || hasDomHist) {
			const row = document.createElement('div');
			row.className = 'traffic-row split-3-1';
			const semrushUrl2 = `https://www.semrush.com/analytics/backlinks/overview/?q=${encodeURIComponent(domain || '')}&searchType=domain`;
			row.innerHTML = `
				<div class="panel chart-panel">
					<div class="panel-title">Backlinks & Domains</div>
					<a class="panel-logo semrush" href="${semrushUrl2}" target="_blank" rel="noopener noreferrer" title="Open in Semrush" aria-label="Open in Semrush">
						<img src="https://www.semrush.com/__static__/apple-touch-icon.a7f1927cca17.png" alt="Semrush"/>
					</a>
					<div class="canvas-wrap"><canvas id="backlinksDomainsChart"></canvas></div>
				</div>
				<div class="panel">
					<div class="panel-title">Top pages</div>
					<div class="table-container"><table class="compact-table" id="topPagesTable">
						<thead><tr><th>URL</th><th>Backlinks</th><th>Domains</th></tr></thead>
						<tbody></tbody>
					</table></div>
				</div>
			`;
			domainView.appendChild(row);
		}

		// Traffic Channel + Top Countries
		const hasChannels = traffic?.traffic_by_channel && typeof traffic.traffic_by_channel === 'object';
		const topCountries = similarweb?.items?.[0]?.topCountries;
		if (hasChannels || Array.isArray(topCountries)) {
			const row = document.createElement('div');
			row.className = 'traffic-row split-1-1';
			const swIcon = 'https://www.similarweb.com/favicon.ico';
			const swLink = `https://pro.similarweb.com/#/digitalsuite/websiteanalysis/overview/website-performance/*/999/1m?webSource=Total&key=${encodeURIComponent(domain || '')}`;
			row.innerHTML = `
				<div class="panel">
					<div class="panel-title">Traffic Channel</div>
					<a class="panel-logo semrush" href="https://www.semrush.com/analytics/traffic/traffic-overview" target="_blank" rel="noopener noreferrer" title="Open in Semrush" aria-label="Open in Semrush">
						<img src="https://www.semrush.com/__static__/apple-touch-icon.a7f1927cca17.png" alt="Semrush"/>
					</a>
					<div class="table-container"><table class="compact-table" id="trafficChannelTable">
						<thead><tr><th>Traffic Channel</th><th>Traffic %</th></tr></thead>
						<tbody></tbody>
					</table></div>
				</div>
				<div class="panel">
					<div class="panel-title">Top Countries</div>
					<a class="panel-logo similarweb" href="${swLink}" target="_blank" rel="noopener noreferrer" title="Open in Similarweb" aria-label="Open in Similarweb">
						<img src="${swIcon}" alt="Similarweb"/>
					</a>
					<div class="table-container"><table class="compact-table" id="topCountriesTable">
						<thead><tr><th>Country</th><th>Traffic %</th></tr></thead>
						<tbody></tbody>
					</table></div>
				</div>
			`;
			domainView.appendChild(row);
		}

		container.appendChild(domainView);
		container.appendChild(urlView);

		// Ensure correct initial visibility based on remembered selection (default Domain)
		try {
			const activeType = currentTrafficType || 'domain';
			if (activeType === 'url') {
				domainView.style.display = 'none';
				urlView.style.display = '';
			} else {
				domainView.style.display = '';
				urlView.style.display = 'none';
			}
		} catch (e) {}

		// attach tab handlers for Domain/URL
		try {
			const domainBtn = headerTabs.querySelector('button[data-type="domain"]');
			const urlBtn = headerTabs.querySelector('button[data-type="url"]');
			if (domainBtn && urlBtn) {
				const setActive = (btn) => {
					[domainBtn, urlBtn].forEach(b => b.classList.remove('active'));
					btn.classList.add('active');
				};
				domainBtn.addEventListener('click', () => {
					setActive(domainBtn);
					currentTrafficType = 'domain';
					domainView.style.display = '';
					urlView.style.display = 'none';
					const lbl = headerTabs.querySelector('.traffic-type-label');
					if (lbl) lbl.textContent = domain || '';
				});
				urlBtn.addEventListener('click', async () => {
					setActive(urlBtn);
					currentTrafficType = 'url';
					domainView.style.display = 'none';
					urlView.style.display = '';
					const lbl = headerTabs.querySelector('.traffic-type-label');
					if (lbl) lbl.textContent = url || '';
					await initializeAhrefsUrlTab(urlView);
				});
			}
		} catch (e) { console.debug('Traffic type tabs bind error', e); }

		// Render tables
		if (Array.isArray(traffic?.organic_keywords)) {
			const tbody = document.querySelector('#topKeywordsTable tbody');
			if (tbody) {
				tbody.innerHTML = traffic.organic_keywords.map(k => {
					const trafficShare = (k?.traffic_share ?? 0) * 100;
					return `<tr><td>${window.Utils.escapeHtml(k.keyword || k.name || '')}</td><td>${k.rank ?? '-'}</td><td>${fmtNumber(k.search_volume ?? k.volume ?? 0)}</td><td>${trafficShare.toFixed(1)}%</td></tr>`;
				}).join('');
			}
		}

		if (Array.isArray(authority?.backlink_indexed_pages)) {
			const tbody = document.querySelector('#topPagesTable tbody');
			if (tbody) {
				tbody.innerHTML = authority.backlink_indexed_pages.map(p => {
					return `<tr><td>${window.Utils.makeUrlClickable(p.url || '')}</td><td>${fmtNumber(p.backlinks ?? 0)}</td><td>${fmtNumber(p.domains ?? 0)}</td></tr>`;
				}).join('');
			}
		}

		if (hasChannels) {
			const tbody = document.querySelector('#trafficChannelTable tbody');
			if (tbody) {
				const ch = traffic.traffic_by_channel || {};
				const getShare = (key) => {
					const v = ch[key];
					return v && typeof v === 'object' && typeof v.share === 'number' ? v.share : 0;
				};
				const grouped = [
					['Advertising', getShare('paid') + getShare('display_ad') + getShare('social_paid') + getShare('search_paid')],
					['Direct', getShare('direct')],
					['Referral', getShare('referral')],
					['Search', getShare('search')],
					['Social', getShare('social')],
					['Mail', getShare('mail')]
				];
				const rows = grouped
					.filter(([, share]) => share > 0)
					.sort((a, b) => b[1] - a[1])
					.map(([label, share]) => `<tr><td>${window.Utils.escapeHtml(label)}</td><td>${(share * 100).toFixed(1)}%</td></tr>`)
					.join('');
				tbody.innerHTML = rows || '<tr><td colspan="2">No channel data</td></tr>';
			}
		}

		if (Array.isArray(topCountries)) {
			const tbody = document.querySelector('#topCountriesTable tbody');
			if (tbody) {
				tbody.innerHTML = topCountries.map(c => `<tr><td>${window.Utils.escapeHtml(c.countryName || '')}</td><td>${((c.visitsShare ?? 0) * 100).toFixed(1)}%</td></tr>`).join('');
			}
		}

		// Charts
		let trafficChart = null;
		let backlinksChart = null;
		let organicMonthKeysForDomain = null;
		let organicLabelsForDomain = null;

		// Plugin to draw a vertical hover line at active x index
		const verticalHoverLine = {
			id: 'verticalHoverLine',
			afterDatasetsDraw(chart) {
				const idx = chart.$hoverIndex;
				if (idx == null) return;
				const meta = chart.getDatasetMeta(0);
				if (!meta || !meta.data || !meta.data[idx]) return;
				const x = meta.data[idx].x;
				const { top, bottom } = chart.chartArea || {};
				if (x == null || top == null || bottom == null) return;
				const ctx = chart.ctx;
				ctx.save();
				ctx.strokeStyle = 'rgba(255,255,255,0.15)';
				ctx.lineWidth = 1;
				ctx.beginPath();
				ctx.moveTo(x, top);
				ctx.lineTo(x, bottom);
				ctx.stroke();
				ctx.restore();
			}
		};
		if (Array.isArray(traffic?.search_traffic_history) && traffic.search_traffic_history.length && window.Chart) {
			const ctx = document.getElementById('trafficKeywordsChart');
			function toMonthLabel(d) {
				try {
					return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' }).format(d);
				} catch (_) {
					const yyyy = d.getFullYear();
					const mm = String(d.getMonth()+1).padStart(2,'0');
					return `${yyyy}-${mm}`;
				}
			}
			function toMonthKey(d) {
				const yyyy = d.getFullYear();
				const mm = String(d.getMonth()+1).padStart(2,'0');
				return `${yyyy}-${mm}`;
			}
			const sorted = traffic.search_traffic_history.sort((a,b)=> new Date(a.date) - new Date(b.date));
			const labels = sorted.map(i => toMonthLabel(new Date(i.date)));
			const monthKeys = sorted.map(i => toMonthKey(new Date(i.date)));
			const organic = sorted.map(i => i.organic_traffic ?? 0);
			const paid = sorted.map(i => i.paid_traffic ?? 0);
			const keywords = sorted.map(i => i.organic_keywords_value ?? 0);
			const labelIndices = new Set([0, Math.max(0, Math.floor((labels.length - 1) / 2)), Math.max(0, labels.length - 1)]);
			trafficChart = new Chart(ctx, {
				type: 'line',
				data: {
					labels,
					datasets: [
						{ label: 'Organic', data: organic, borderColor: '#7aa6d1', backgroundColor: 'rgba(122,166,209,0.18)', yAxisID: 'y', pointRadius: 3, pointStyle: 'circle', fill: false },
						{ label: 'Paid', data: paid, borderColor: '#88b39a', backgroundColor: 'rgba(136,179,154,0.18)', yAxisID: 'y', pointRadius: 3, pointStyle: 'circle', fill: false },
						{ label: 'Keywords', data: keywords, borderColor: '#cbb86b', backgroundColor: 'rgba(203,184,107,0.18)', yAxisID: 'y1', pointRadius: 3, pointStyle: 'circle', fill: false }
					]
				},
				options: {
					responsive: true,
					maintainAspectRatio: false,
					interaction: { mode: 'index', intersect: false },
					plugins: { legend: { display: false }, tooltip: { enabled: false } },
					layout: { padding: { right: 14, left: 2 } },
					scales: {
						y: { position: 'left', grid: { display: false, drawBorder: false }, ticks: { display: false } },
						y1: { position: 'right', grid: { display: false, drawOnChartArea: false, drawBorder: false }, ticks: { display: false } },
						x: { 
							offset: true,
							grid: { display: false, drawBorder: false }, 
							ticks: { 
								autoSkip: false,
								maxTicksLimit: 3,
								padding: 6,
								color: '#b0b0b0',
								callback: function(value, index) { return labelIndices.has(index) ? labels[index] : ''; }
							}
						}
					}
				},
				plugins: [verticalHoverLine]
			});
			trafficChart.$monthKeys = monthKeys;
			// Render custom legend with checkboxes (left-aligned under chart)
			try {
				const legend = document.createElement('div');
				legend.className = 'chart-legend';
				trafficChart.data.datasets.forEach((ds, idx) => {
					const item = document.createElement('label');
					item.className = 'legend-item';
					const cb = document.createElement('input');
					cb.type = 'checkbox';
					cb.className = 'legend-checkbox';
					cb.checked = trafficChart.isDatasetVisible ? trafficChart.isDatasetVisible(idx) : true;
					cb.style.setProperty('--legend-color', ds.borderColor || '#fff');
					cb.style.color = ds.borderColor || '#fff';
					cb.addEventListener('change', () => {
						const vis = cb.checked;
						trafficChart.setDatasetVisibility(idx, vis);
						trafficChart.update();
					});
					const label = document.createElement('span');
					label.className = 'legend-label';
					label.textContent = ds.label || `Series ${idx+1}`;
					item.appendChild(cb);
					item.appendChild(label);
					legend.appendChild(item);
				});
				const wrap = ctx.closest('.panel');
				if (wrap) wrap.appendChild(legend);
			} catch (e) { console.debug('Legend render failed', e); }
		}

		if ((hasBackHist || hasDomHist) && window.Chart) {
			const ctx = document.getElementById('backlinksDomainsChart');
			const backHist = (authority?.backlinks_history || []).slice().sort((a,b)=> new Date(a.date) - new Date(b.date));
			const domHist = (authority?.referral_domains_history || []).slice().sort((a,b)=> new Date(a.date) - new Date(b.date));
			let labels;
			let monthKeys2;
			let backData;
			let domData;
			if (organicMonthKeysForDomain && organicLabelsForDomain) {
				// Align to months from Organic Traffic & Keywords
				labels = organicLabelsForDomain.slice();
				monthKeys2 = organicMonthKeysForDomain.slice();
				const backMap = new Map(backHist.map(i => [toMonthKey(new Date(i.date)), i.value ?? null]));
				const domMap = new Map(domHist.map(i => [toMonthKey(new Date(i.date)), i.value ?? null]));
				backData = monthKeys2.map(k => backMap.has(k) ? backMap.get(k) : null);
				domData = monthKeys2.map(k => domMap.has(k) ? domMap.get(k) : null);
			} else {
				const baseSeries = backHist.length ? backHist : domHist;
				labels = baseSeries.map(i => toMonthLabel(new Date(i.date)));
				monthKeys2 = baseSeries.map(i => toMonthKey(new Date(i.date)));
				backData = backHist.map(i => i.value ?? 0);
				domData = domHist.map(i => i.value ?? 0);
			}
			const labelIndices = new Set([0, Math.max(0, Math.floor((labels.length - 1) / 2)), Math.max(0, labels.length - 1)]);
			backlinksChart = new Chart(ctx, {
				type: 'line',
				data: {
					labels,
					datasets: [
						{ label: 'Backlinks', data: backData, borderColor: '#7aa6d1', backgroundColor: 'rgba(122,166,209,0.18)', yAxisID: 'y', pointRadius: 3, pointStyle: 'circle', fill: false },
						{ label: 'Domains', data: domData, borderColor: '#cbb86b', backgroundColor: 'rgba(203,184,107,0.18)', yAxisID: 'y1', pointRadius: 3, pointStyle: 'circle', fill: false }
					]
				},
				options: {
					responsive: true,
					maintainAspectRatio: false,
					interaction: { mode: 'index', intersect: false },
					plugins: { legend: { display: false }, tooltip: { enabled: false } },
					layout: { padding: { right: 14, left: 2 } },
					scales: {
						y: { position: 'left', grid: { display: false, drawBorder: false }, ticks: { display: false } },
						y1: { position: 'right', grid: { display: false, drawOnChartArea: false, drawBorder: false }, ticks: { display: false } },
						x: { 
							offset: true,
							grid: { display: false, drawBorder: false }, 
							ticks: { 
								autoSkip: false,
								maxTicksLimit: 3,
								padding: 6,
								color: '#b0b0b0',
								callback: function(value, index) { return labelIndices.has(index) ? labels[index] : ''; }
							}
						}
					}
				},
				plugins: [verticalHoverLine]
			});
			backlinksChart.$monthKeys = monthKeys2;
			// Render custom legend with checkboxes under chart
			try {
				const legend = document.createElement('div');
				legend.className = 'chart-legend';
				backlinksChart.data.datasets.forEach((ds, idx) => {
					const item = document.createElement('label');
					item.className = 'legend-item';
					const cb = document.createElement('input');
					cb.type = 'checkbox';
					cb.className = 'legend-checkbox';
					cb.checked = backlinksChart.isDatasetVisible ? backlinksChart.isDatasetVisible(idx) : true;
					cb.style.setProperty('--legend-color', ds.borderColor || '#fff');
					cb.style.color = ds.borderColor || '#fff';
					cb.addEventListener('change', () => {
						const vis = cb.checked;
						backlinksChart.setDatasetVisibility(idx, vis);
						backlinksChart.update();
					});
					const label = document.createElement('span');
					label.className = 'legend-label';
					label.textContent = ds.label || `Series ${idx+1}`;
					item.appendChild(cb);
					item.appendChild(label);
					legend.appendChild(item);
				});
				const wrap = ctx.closest('.panel');
				if (wrap) wrap.appendChild(legend);
			} catch (e) { console.debug('Legend render failed', e); }

			// Helper functions for custom tooltip rendering
			function ensureTooltipEl(chart) {
				if (chart.$tt && chart.$tt.parentNode) return chart.$tt;
				const el = document.createElement('div');
				el.className = 'traffic-tooltip';
				document.body.appendChild(el);
				chart.$tt = el;
				return el;
			}
			function removeCustomTooltip(chart) {
				const el = chart && chart.$tt;
				if (el && el.parentNode) el.parentNode.removeChild(el);
				if (chart) chart.$tt = null;
			}
			function renderCustomTooltip(chart, idx) {
				try {
					chart.$hoverIndex = idx;
					const el = ensureTooltipEl(chart);
					const label = chart.data.labels[idx] || '';
					const rows = [];
					function deltaHtml(curr, prev) {
						if (prev == null || !Number.isFinite(prev) || prev === 0) return '';
						const d = ((Number(curr) - Number(prev)) / Number(prev)) * 100;
						const sign = d > 0 ? '+' : '';
						const color = d > 0 ? '#88b39a' : (d < 0 ? '#d78989' : '#b0b0b0');
						return ` <span class="tt-delta" style="color:${color}">${sign}${d.toFixed(1)}%</span>`;
					}
					for (let di = 0; di < chart.data.datasets.length; di++) {
						if (chart.isDatasetVisible && !chart.isDatasetVisible(di)) continue;
						const ds = chart.data.datasets[di];
						const val = ds.data && ds.data[idx] != null ? ds.data[idx] : null;
						const prev = (idx > 0 && ds.data) ? ds.data[idx - 1] : null;
						rows.push(`<div class="tt-row"><span class="tt-label">${window.Utils.escapeHtml(ds.label || '')}</span><span class="tt-value">${fmtNumber(Number(val))}${deltaHtml(val, prev)}</span></div>`);
					}
					el.innerHTML = `<div class="tt-title">${window.Utils.escapeHtml(label)}</div>${rows.join('')}`;
					// Position near first visible point
					let point = null;
					for (let di = 0; di < chart.data.datasets.length; di++) {
						const meta = chart.getDatasetMeta(di);
						if (meta && (!chart.isDatasetVisible || chart.isDatasetVisible(di)) && meta.data && meta.data[idx]) { point = meta.data[idx]; break; }
					}
					const rect = chart.canvas.getBoundingClientRect();
					const px = point ? rect.left + point.x + 12 : rect.left + rect.width / 2;
					const py = point ? rect.top + point.y + 12 : rect.top + 20;
					el.style.left = px + 'px';
					el.style.top = py + 'px';
				} catch (e) { /* noop */ }
			}

			// sync tooltips between the two charts by month key
			try {
				if (trafficChart && backlinksChart) {
					const charts = [trafficChart, backlinksChart];
					function monthsVal(key) { const [y,m] = key.split('-').map(Number); return y*12 + (m||0); }
					function findIndexByKeyOrNearest(chart, key) {
						const keys = chart.$monthKeys || [];
						const idx = keys.indexOf(key);
						if (idx >= 0) return idx;
						if (!keys.length) return -1;
						const target = monthsVal(key);
						let best = 0; let bestDiff = Infinity;
						for (let i = 0; i < keys.length; i++) {
							const diff = Math.abs(monthsVal(keys[i]) - target);
							if (diff < bestDiff) { bestDiff = diff; best = i; }
						}
						return best;
					}
					function setActiveByKey(chart, key) {
						if (!chart) return;
						const idx = findIndexByKeyOrNearest(chart, key);
						if (idx < 0) return;
						const active = Array.from({ length: chart.data.datasets.length }, (_, di) => ({ datasetIndex: di, index: idx }));
						chart.setActiveElements(active);
						renderCustomTooltip(chart, idx);
						chart.update();
					}
					function clearActive(chart) {
						if (!chart) return;
						chart.setActiveElements([]);
						removeCustomTooltip(chart);
						chart.$hoverIndex = null;
						chart.update();
					}
					charts.forEach((c) => {
						c.canvas.addEventListener('mousemove', (evt) => {
							const points = c.getElementsAtEventForMode(evt, 'index', { intersect: false }, true);
							if (points && points.length) {
								const index = points[0].index;
								const key = c.$monthKeys ? c.$monthKeys[index] : null;
								if (key) charts.forEach(ch => setActiveByKey(ch, key));
							}
						});
						c.canvas.addEventListener('mouseout', () => {
							charts.forEach(ch => clearActive(ch));
						});
					});
				}
			} catch (e) { console.warn('Chart sync tooltips failed', e); }
		}

		// colorize percents
		container.querySelectorAll('.pos').forEach(el => el.style.color = '#88b39a');
		container.querySelectorAll('.neg').forEach(el => el.style.color = '#d78989');
	}

	function card(label, valueHtml, deltaHtml) {
		return `<div class="metric-card"><div class="metric-label">${label}</div><div class="metric-value">${valueHtml} <span class="metric-delta">${deltaHtml}</span></div></div>`;
	}

	function pill(label, valueHtml) {
		return `<div class="metric-pill"><div class="pill-label">${label}</div><div class="pill-value">${valueHtml}</div></div>`;
	}

	async function fetchTrafficData({ isFresh = false } = {}) {
		const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
		const pageUrl = tab?.url || '';
		const domain = getDomainFromUrl(pageUrl);
		if (!domain) throw new Error('Invalid domain');
		const userId = await window.Utils.getUserId();

		// Reuse in-flight promise for the same domain instead of reissuing
		if (!isFresh && trafficRequestPromise && trafficInFlightDomain === domain) {
			return trafficRequestPromise;
		}

		// Use memory cache first
		if (!isFresh && trafficDataCache && trafficDataCache.domain === domain) {
			return trafficDataCache;
		}

		// Then persistent cache
		if (!isFresh) {
			const cached = await loadFromCache(domain);
			if (cached) {
				trafficDataCache = cached;
				return cached;
			}
		}

		window.Utils.logApiUsage('semrush/similarweb', userId);

		const semrushPayload = buildSemrushPayload(domain, pageUrl, userId, isFresh);
		const similarwebPayload = buildSimilarwebPayload(domain, userId, isFresh);

		trafficInFlightDomain = domain;
		trafficRequestPromise = (async () => {
			const [semrush, similarweb] = await Promise.all([
				postJson(SEMRUSH_ENDPOINT, semrushPayload).catch(() => null),
				postJson(SIMILARWEB_ENDPOINT, similarwebPayload).catch(() => null)
			]);

			const data = { domain, url: pageUrl, semrush, similarweb, last_updated: new Date().toISOString() };
			trafficDataCache = data;
			await saveToCache(domain, data);
			return data;
		})();
		try {
			const result = await trafficRequestPromise;
			return result;
		} finally {
			trafficRequestPromise = null;
			trafficInFlightDomain = '';
		}
	}

	async function fetchAhrefsDataForUrl({ isFresh = false } = {}) {
		const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
		const pageUrl = tab?.url || '';
		const userId = await window.Utils.getUserId();

		// If same-URL request is already in-flight, reuse it instead of issuing a new one
		if (!isFresh && ahrefsRequestPromise && ahrefsInFlightUrl === pageUrl) {
			return ahrefsRequestPromise;
		}

		if (!isFresh && ahrefsDataCache && ahrefsDataCache.url === pageUrl) {
			return ahrefsDataCache;
		}
		if (!isFresh) {
			const cached = await window.Utils.getFromStorage(getAhrefsStorageKey(pageUrl));
			if (cached) { ahrefsDataCache = cached; return cached; }
		}

		const body = {
			url: pageUrl,
			mode: 'exact',
			include_web_authority: true,
			include_traffic: true,
			include_keywords: true,
			include_keywords_difficulty: true,
			include_keywords_ranking: true,
			include_serp: true,
			include_backlinks: true,
			include_broken_links: true,
			include_competitors: true,
			include_top_websites: false,
			category_top_websites: 'all',
			country_top_websites: 'worldwide',
			user_id: userId,
			is_fresh: Boolean(isFresh)
		};

		ahrefsInFlightUrl = pageUrl;
		ahrefsRequestPromise = (async () => {
			const res = await fetch(AHREFS_ENDPOINT, {
				method: 'POST',
				headers: {
					'accept': 'application/json',
					'Content-Type': 'application/json',
					'X-Proxy-API-Key': API_KEY
				},
				body: JSON.stringify(body)
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = await res.json();
			const wrapped = { url: pageUrl, data, last_updated: new Date().toISOString() };
			ahrefsDataCache = wrapped;
			await chrome.storage.local.set({ [getAhrefsStorageKey(pageUrl)]: wrapped });
			return wrapped;
		})();
		try {
			const result = await ahrefsRequestPromise;
			return result;
		} finally {
			ahrefsRequestPromise = null;
			ahrefsInFlightUrl = '';
		}
	}

	function extractAhrefs(items) {
		const list = Array.isArray(items) ? items : [];
		const byType = (t) => list.find(x => x?.type === t) || null;
		return {
			backlinks: byType('backlinks'),
			traffic: byType('traffic'),
			authority: byType('authority'),
			broken_links: byType('broken_links')
		};
	}

	function renderAhrefsUrlView(rootEl, ahrefsWrapped) {
		if (!rootEl) return;
		rootEl.innerHTML = '';
		const items = ahrefsWrapped?.data?.items || [];
		const parts = extractAhrefs(items);

		// Primary metrics row
		const row = document.createElement('div');
		row.className = 'traffic-row primary';
		const auth = parts.authority?.website_authority || {};
		const trafficAvg = parts.traffic?.website_traffic?.trafficMonthlyAvg;
		function addMetric(label, value, tooltip) {
			if (value === undefined || value === null) return;
			const tip = tooltip ? ` data-tooltip="${window.Utils.escapeHtml(tooltip)}"` : '';
			row.innerHTML += `<div class="metric-card"${tip}><div class="metric-label">${label}</div><div class="metric-value">${fmtNumber(value)}</div></div>`;
		}
		addMetric('Domain Rating', auth.domainRating, 'Domain Rating (DR) — The strength of your target\'s backlink profile compared to other websites in our database on a 100-point logarithmic scale.');
		addMetric('URL Rating', auth.urlRating, 'URL Rating (UR) shows the strength of your target page\'s backlink profile on a 100-point logarithmic scale. If you analyze a domain, the homepage\'s UR is shown.');
		addMetric('Referring Domains', auth.refdomains, 'The total number of unique domains linking to your URL.');
		addMetric('Backlinks', auth.backlinks, 'The total number of links from other websites pointing to your URL.');
		addMetric('Organic Traffic', trafficAvg, 'The estimated number of AVG monthly visits that your target gets from organic search.');
		if (row.innerHTML) rootEl.appendChild(row);

		// Secondary compact metrics: Dofollow Domains, Dofollow Backlinks
		const secRow = document.createElement('div');
		secRow.className = 'traffic-row secondary';
		if (auth.dofollowRefdomains !== undefined && auth.dofollowRefdomains !== null) {
			secRow.innerHTML += pill('Dofollow Domains', fmtNumber(auth.dofollowRefdomains));
		}
		if (auth.dofollowBacklinks !== undefined && auth.dofollowBacklinks !== null) {
			secRow.innerHTML += pill('Dofollow Backlinks', fmtNumber(auth.dofollowBacklinks));
		}
		if (secRow.innerHTML) rootEl.appendChild(secRow);

		// Organic traffic (2) + Top keywords (1)
		const tr = parts.traffic;
		if (tr && Array.isArray(tr.website_traffic_history) && tr.website_traffic_history.length) {
			const row2 = document.createElement('div');
			row2.className = 'traffic-row split-2-1';
			const ahrefsIcon = 'https://static.ahrefs.com/apple-touch-icon-120x120.png?v=2';
			const ahrefsLink = `https://app.ahrefs.com/v2-site-explorer/overview?backlinksChartMode=metrics&target=${encodeURIComponent(ahrefsWrapped.url || '')}&mode=exact`;
			row2.innerHTML = `
				<div class="panel chart-panel">
					<div class="panel-title">Organic Traffic</div>
					<a class="panel-logo ahrefs" href="${ahrefsLink}" target="_blank" rel="noopener noreferrer" title="Open in Ahrefs" aria-label="Open in Ahrefs">
						<img src="${ahrefsIcon}" alt="Ahrefs"/>
					</a>
					<div class="canvas-wrap"><canvas id="ahrefsOrganicChart"></canvas></div>
				</div>
				<div class="panel">
					<div class="panel-title">Top keywords on page</div>
					<div class="table-container"><table class="compact-table" id="ahrefsTopKeywordsTable">
						<thead><tr><th>Keyword</th><th>Pos.</th><th>Traffic</th></tr></thead>
						<tbody></tbody>
					</table></div>
				</div>
			`;
			rootEl.appendChild(row2);
		}

		// Traffic by Countries (2) + Top Countries Pie (1)
		if (tr && Array.isArray(tr.website_traffic_by_country) && tr.website_traffic_by_country.length) {
			const row3 = document.createElement('div');
			row3.className = 'traffic-row split-2-1';
			const ahrefsIcon2 = 'https://static.ahrefs.com/apple-touch-icon-120x120.png?v=2';
			const ahrefsLink2 = `https://app.ahrefs.com/v2-site-explorer/overview?backlinksChartMode=metrics&target=${encodeURIComponent(ahrefsWrapped.url || '')}&mode=exact`;
			row3.innerHTML = `
				<div class="panel chart-panel">
					<div class="panel-title">Traffic by Countries</div>
					<a class="panel-logo ahrefs" href="${ahrefsLink2}" target="_blank" rel="noopener noreferrer" title="Open in Ahrefs" aria-label="Open in Ahrefs">
						<img src="${ahrefsIcon2}" alt="Ahrefs"/>
					</a>
					<div class="canvas-wrap"><canvas id="ahrefsTrafficByCountriesChart"></canvas></div>
				</div>
				<div class="panel">
					<div class="panel-title">Top Countries</div>
					<div class="canvas-wrap"><canvas id="ahrefsTopCountriesPie"></canvas></div>
				</div>
			`;
			rootEl.appendChild(row3);
		}

		// Top Backlinks table
		if (parts.backlinks && Array.isArray(parts.backlinks.top_backlinks) && parts.backlinks.top_backlinks.length) {
			const row4 = document.createElement('div');
			row4.className = 'traffic-row';
			row4.innerHTML = `
				<div class="panel">
					<div class="panel-title">Top Backlinks</div>
					<div class="table-container"><table class="compact-table" id="ahrefsTopBacklinksTable">
						<thead><tr><th>DR</th><th>URL</th><th>Anchor</th></tr></thead>
						<tbody></tbody>
					</table></div>
				</div>
			`;
			rootEl.appendChild(row4);
		}

		// Fill tables and build charts
		try {
			// Top keywords
			const kwTbody = rootEl.querySelector('#ahrefsTopKeywordsTable tbody');
			if (kwTbody && Array.isArray(parts.traffic?.website_traffic_top_keywords)) {
				kwTbody.innerHTML = parts.traffic.website_traffic_top_keywords.map(k => `<tr><td>${window.Utils.escapeHtml(k.keyword||'')}</td><td>${fmtNumber(k.position||0)}</td><td>${fmtNumber(k.traffic||0)}</td></tr>`).join('');
			}

			// Top backlinks
			const blTbody = rootEl.querySelector('#ahrefsTopBacklinksTable tbody');
			if (blTbody && Array.isArray(parts.backlinks?.top_backlinks)) {
				const sorted = parts.backlinks.top_backlinks.slice().sort((a,b)=> (b.domainRating||0) - (a.domainRating||0));
				blTbody.innerHTML = sorted.map(b => {
					let host = '';
					let pathRest = '';
					let href = b.urlFrom || '';
					try {
						const u = new URL(href);
						host = u.hostname;
						pathRest = u.pathname + (u.search || '') + (u.hash || '');
						if (!pathRest) pathRest = '/';
					} catch (_) {
						// if URL parsing fails, fall back to raw text
						host = '';
						pathRest = href;
					}
					const favicon = `https://www.google.com/s2/favicons?sz=16&domain=${encodeURIComponent(host||href)}`;
					const hostHtml = window.Utils.escapeHtml(host);
					const restHtml = window.Utils.escapeHtml(pathRest);
					const linkHtml = href ? `<a href="${window.Utils.escapeHtml(href)}" target="_blank" class="metadata-link"><span class="url-host">${hostHtml}</span><span class="url-rest">${restHtml}</span></a>` : window.Utils.escapeHtml(href);
					return `<tr>
						<td>${fmtNumber(b.domainRating||0)}</td>
						<td><img src="${favicon}" width="16" height="16" style="vertical-align:middle;margin-right:6px;"/><span class="url-ellipsis">${linkHtml}</span></td>
						<td>${window.Utils.escapeHtml(b.anchor||'')}</td>
					</tr>`;
				}).join('');
			}

			// Charts: Organic Traffic
			let ahrefsOrgChart = null;
			if (rootEl.querySelector('#ahrefsOrganicChart') && window.Chart && Array.isArray(parts.traffic?.website_traffic_history)) {
				const ctx = rootEl.querySelector('#ahrefsOrganicChart');
				const sorted = parts.traffic.website_traffic_history.slice().sort((a,b)=> new Date(a.date)-new Date(b.date));
				const labels = sorted.map(x=> new Intl.DateTimeFormat('en',{month:'short',year:'numeric'}).format(new Date(x.date)));
				const monthKeys = sorted.map(x=> new Date(x.date)).map(d=> `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
				const data = sorted.map(x=> x.organic||0);
				const labelIndices = new Set([0, Math.max(0, Math.floor((labels.length - 1)/2)), Math.max(0, labels.length - 1)]);
				ahrefsOrgChart = new Chart(ctx, { type:'line', data:{ labels, datasets:[{ label:'Organic', data, borderColor:'#7aa6d1', pointRadius:3, pointStyle:'circle', fill:false }]}, options:{ responsive:true, maintainAspectRatio:false, interaction:{mode:'index',intersect:false}, plugins:{ legend:{ display:false }, tooltip:{ enabled:false } }, layout:{ padding:{ right:14, left:2 } }, scales:{ y:{ ticks:{ display:false }, grid:{ display:false, drawBorder:false } }, x:{ offset:true, ticks:{ autoSkip:false, maxTicksLimit:3, padding:6, color:'#b0b0b0', callback:(v,i)=> labelIndices.has(i)?labels[i]:'' }, grid:{ display:false, drawBorder:false } } } } });
				ahrefsOrgChart.$monthKeys = monthKeys;
			}

			// Charts: Traffic by Countries (stacked lines per country)
			let ahrefsCountriesChart = null;
			if (rootEl.querySelector('#ahrefsTrafficByCountriesChart') && window.Chart && Array.isArray(parts.traffic?.website_traffic_by_country)) {
				const ctx = rootEl.querySelector('#ahrefsTrafficByCountriesChart');
				const countries = parts.traffic.website_traffic_by_country;
				const palette = ['#7aa6d1','#88b39a','#cbb86b','#d78989','#9aa3c0','#7fb6d8','#c9956d'];
				const labelSet = new Set();
				countries.forEach(c=> (c.monthly_traffic||[]).forEach(m=> labelSet.add(new Date(m.date).toISOString().slice(0,10))));
				const labelsIso = Array.from(labelSet).sort((a,b)=> new Date(a)-new Date(b));
				const labels = labelsIso.map(d=> new Intl.DateTimeFormat('en',{month:'short',year:'numeric'}).format(new Date(d)));
				const monthKeys2 = labelsIso.map(d=> { const dd=new Date(d); return `${dd.getFullYear()}-${String(dd.getMonth()+1).padStart(2,'0')}`; });
				const datasets = countries.map((c,idx)=> ({ label: (c.country||'').toUpperCase(), data: labelsIso.map(d=> { const m=(c.monthly_traffic||[]).find(x=> new Date(x.date).toISOString().slice(0,10)===d); return m? (m.organic||0):0; }), borderColor: palette[idx%palette.length], pointRadius:2, fill:false }));
				const labelIndices = new Set([0, Math.max(0, Math.floor((labels.length - 1)/2)), Math.max(0, labels.length - 1)]);
				ahrefsCountriesChart = new Chart(ctx, { type:'line', data:{ labels, datasets }, options:{ responsive:true, maintainAspectRatio:false, interaction:{mode:'index',intersect:false}, plugins:{ legend:{ display:false }, tooltip:{ enabled:false } }, layout:{ padding:{ right:14, left:2 } }, scales:{ y:{ ticks:{ display:false }, grid:{ display:false, drawBorder:false } }, x:{ offset:true, ticks:{ autoSkip:false, maxTicksLimit:3, padding:6, color:'#b0b0b0', callback:(v,i)=> labelIndices.has(i)?labels[i]:'' }, grid:{ display:false, drawBorder:false } } } } });
				ahrefsCountriesChart.$monthKeys = monthKeys2;
			}

			// Custom tooltips and sync (similar to domain charts)
			try {
				if (ahrefsOrgChart && ahrefsCountriesChart) {
					function ensureTooltipEl(chart) {
						if (chart.$tt && chart.$tt.parentNode) return chart.$tt;
						const el = document.createElement('div');
						el.className = 'traffic-tooltip';
						document.body.appendChild(el);
						chart.$tt = el; return el;
					}
					function removeCustomTooltip(chart) {
						const el = chart && chart.$tt; if (el && el.parentNode) el.parentNode.removeChild(el); if (chart) chart.$tt = null;
					}
					function renderCustomTooltip(chart, idx) {
						try {
							chart.$hoverIndex = idx;
							const el = ensureTooltipEl(chart);
							const label = chart.data.labels[idx] || '';
							const rows = [];
							function deltaHtml(curr, prev) {
								if (prev == null || !Number.isFinite(prev) || prev === 0) return '';
								const d = ((Number(curr) - Number(prev)) / Number(prev)) * 100;
								const sign = d > 0 ? '+' : '';
								const color = d > 0 ? '#88b39a' : (d < 0 ? '#d78989' : '#b0b0b0');
								return ` <span class="tt-delta" style="color:${color}">${sign}${d.toFixed(1)}%</span>`;
							}
							for (let di = 0; di < chart.data.datasets.length; di++) {
								if (chart.isDatasetVisible && !chart.isDatasetVisible(di)) continue;
								const ds = chart.data.datasets[di];
								const val = ds.data && ds.data[idx] != null ? ds.data[idx] : null;
								const prev = (idx > 0 && ds.data) ? ds.data[idx - 1] : null;
								rows.push(`<div class="tt-row"><span class="tt-label">${window.Utils.escapeHtml(ds.label||'')}</span><span class="tt-value">${fmtNumber(Number(val))}${deltaHtml(val, prev)}</span></div>`);
							}
							el.innerHTML = `<div class="tt-title">${window.Utils.escapeHtml(label)}</div>${rows.join('')}`;
							let point = null; const rect = chart.canvas.getBoundingClientRect();
							for (let di = 0; di < chart.data.datasets.length; di++) { const meta = chart.getDatasetMeta(di); if (meta && (!chart.isDatasetVisible || chart.isDatasetVisible(di)) && meta.data && meta.data[idx]) { point = meta.data[idx]; break; } }
							const px = point ? rect.left + point.x + 12 : rect.left + rect.width/2;
							const py = point ? rect.top + point.y + 12 : rect.top + 20;
							el.style.left = px + 'px'; el.style.top = py + 'px';
						} catch (e) {}
					}
					function monthsVal(key) { const [y,m] = key.split('-').map(Number); return y*12 + (m||0); }
					function findIndexByKeyOrNearest(chart, key) { const keys = chart.$monthKeys||[]; const idx = keys.indexOf(key); if (idx>=0) return idx; if (!keys.length) return -1; const target=monthsVal(key); let best=0,bd=1/0; for (let i=0;i<keys.length;i++){const d=Math.abs(monthsVal(keys[i])-target); if(d<bd){bd=d;best=i;}} return best; }
					function setActiveByKey(chart, key) { if(!chart) return; const idx=findIndexByKeyOrNearest(chart,key); if(idx<0) return; const active=Array.from({length:chart.data.datasets.length},(_,di)=>({datasetIndex:di,index:idx})); chart.setActiveElements(active); renderCustomTooltip(chart, idx); chart.update(); }
					function clearActive(chart) { if(!chart) return; chart.setActiveElements([]); removeCustomTooltip(chart); chart.$hoverIndex = null; chart.update(); }
					[ahrefsOrgChart, ahrefsCountriesChart].forEach(c=>{
						c.canvas.addEventListener('mousemove',(evt)=>{ const pts=c.getElementsAtEventForMode(evt,'index',{intersect:false},true); if(pts&&pts.length){ const index=pts[0].index; const key=c.$monthKeys?c.$monthKeys[index]:null; if(key) [ahrefsOrgChart,ahrefsCountriesChart].forEach(ch=> setActiveByKey(ch,key)); }});
						c.canvas.addEventListener('mouseout',()=>{ [ahrefsOrgChart,ahrefsCountriesChart].forEach(ch=> clearActive(ch)); });
					});
				}
			} catch (e) { console.debug('Ahrefs charts sync failed', e); }

			// Pie: Top Countries
			if (rootEl.querySelector('#ahrefsTopCountriesPie') && window.Chart && Array.isArray(parts.traffic?.website_traffic_by_country)) {
				const ctx = rootEl.querySelector('#ahrefsTopCountriesPie');
				const countries = parts.traffic.website_traffic_by_country.slice().sort((a,b)=> (b.share||0)-(a.share||0)).slice(0,8);
				const labels = countries.map(c=> (c.country||'').toUpperCase());
				const data = countries.map(c=> c.share || 0);
				const colors = ['#7aa6d1','#88b39a','#cbb86b','#d78989','#9aa3c0','#7fb6d8','#c9956d','#8fb4d6'];
				const pieLabelsPlugin = {
					id: 'pieLabels',
					afterDatasetsDraw(chart) {
						const { ctx } = chart;
						ctx.save();
						ctx.fillStyle = '#ffffff';
						ctx.textAlign = 'center';
						ctx.textBaseline = 'middle';
						ctx.font = '11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
						const meta = chart.getDatasetMeta(0);
						meta.data.forEach((arc, i) => {
							if (!arc) return;
							const pos = arc.tooltipPosition();
							const label = labels[i] || '';
							if (label) ctx.fillText(label, pos.x, pos.y);
						});
						ctx.restore();
					}
				};
				new Chart(ctx, {
					type: 'pie',
					data: { labels, datasets: [{ data, backgroundColor: colors }] },
					options: {
						responsive: true,
						maintainAspectRatio: false,
						plugins: {
							legend: { display: false },
							tooltip: {
								enabled: true,
								callbacks: {
									label: (context) => {
										const lab = context.label || '';
										const val = Number(context.parsed) || 0;
										return `${lab}: ${val.toFixed(1)}%`;
									}
								}
							}
						}
					},
					plugins: [pieLabelsPlugin]
				});
			}
		} catch (e) { console.error('Ahrefs render error:', e); }
	}

	async function initializeAhrefsUrlTab(urlView) {
		if (!urlView) return;
		urlView.innerHTML = '';
		// Inline loading message (same style as main Traffic loader)
		try {
			const message = document.createElement('div');
			message.className = 'loading-message';
			const smallLoader = window.Utils.createLoader('loader-small');
			const text = document.createElement('span');
			text.textContent = 'Loading traffic data... This may take a little while.';
			text.style.marginLeft = '6px';
			message.appendChild(smallLoader);
			message.appendChild(text);
			urlView.appendChild(message);
		} catch (_) {
			urlView.appendChild(window.Utils.createLoader('loader-small'));
		}
		try {
			const result = await fetchAhrefsDataForUrl({ isFresh: false });
			urlView.innerHTML = '';
			renderAhrefsUrlView(urlView, result);
		} catch (e) {
			urlView.innerHTML = '<div class="no-data">Failed to load Ahrefs URL data</div>';
		}
	}

	async function initializeTrafficTab({ forceRefresh = false } = {}) {
		try {
			renderLoader();
			const data = await fetchTrafficData({ isFresh: forceRefresh });
			renderTrafficUI(data);
		} catch (e) {
			const container = document.getElementById('trafficContainer');
			if (container) {
				container.innerHTML = `<div class="no-data">Failed to load traffic data</div>`;
			}
			console.error('Traffic tab error:', e);
		}
	}

	window.TrafficModule = {
		initializeTrafficTab,
		fetchTrafficData
	};
})();


