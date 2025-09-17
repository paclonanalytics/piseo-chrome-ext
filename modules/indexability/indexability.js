// Indexability Module - handles indexability, robots.txt and redirects functionality

// Module state variables
let indexabilityDataInitialized = false;

// Dependencies injected from main popup.js
let indexabilityMakeUrlClickable;

// Initialize the module with dependencies
function initIndexabilityModule(dependencies) {
    indexabilityMakeUrlClickable = dependencies.makeUrlClickable;
    console.log('Indexability module initialized');
}

// formatUrl function moved to modules/redirects/redirects.js

// Function to check if URL is disallowed by robots.txt
function isUrlDisallowedByRobotsTxt(urlString, robotsContent) {
    // Создаем объект URL из полного URL
    const url = new URL(urlString);
    // Получаем полный путь с GET-параметрами
    const fullPath = url.pathname + url.search;
    console.log('fullPath', fullPath);
    
    // Разбиваем содержимое robots.txt на строки и обрабатываем их
    const lines = robotsContent.split('\n')
        .map(line => line.trim().toLowerCase())
        .filter(line => line && !line.startsWith('#')); // Удаляем пустые строки и комментарии
    
    // Динамическая структура правил для всех объявленных User-agent
    const rules = { '*': { allow: [], disallow: [] } };
    let currentAgents = ['*'];
    let prevWasUserAgent = false;

    // Парсим правила, поддерживая группы из нескольких подряд идущих User-agent
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (line.startsWith('user-agent:')) {
            const agentName = line.substring('user-agent:'.length).trim().toLowerCase();
            if (prevWasUserAgent) {
                // Продолжаем текущую группу
                if (!rules[agentName]) rules[agentName] = { allow: [], disallow: [] };
                if (!currentAgents.includes(agentName)) currentAgents.push(agentName);
            } else {
                // Новая группа
                if (!rules[agentName]) rules[agentName] = { allow: [], disallow: [] };
                currentAgents = [agentName];
            }
            prevWasUserAgent = true;
            continue;
        }

        if (line.startsWith('allow:') || line.startsWith('disallow:')) {
            const isAllow = line.startsWith('allow:');
            const pattern = line.substring(isAllow ? 'allow:'.length : 'disallow:'.length).trim();
            if (pattern !== '') {
                currentAgents.forEach(ua => {
                    if (!rules[ua]) rules[ua] = { allow: [], disallow: [] };
                    rules[ua][isAllow ? 'allow' : 'disallow'].push(pattern);
                });
            }
            prevWasUserAgent = false;
            continue;
        }

        // Любая другая директива завершает серию User-agent
        prevWasUserAgent = false;
    }
    
    // Функция для проверки соответствия пути паттерну
    function matchesPattern(path, pattern) {
        // Обработка специальных символов в паттерне
        let regexPattern = pattern;
        
        // Обработка * в начале или конце паттерна
        if (regexPattern.startsWith('*')) {
            regexPattern = regexPattern.substring(1);
            // Если паттерн содержит только *, он соответствует любому пути
            if (regexPattern === '') return true;
        }
        
        if (regexPattern.endsWith('*')) {
            regexPattern = regexPattern.substring(0, regexPattern.length - 1);
            // Если паттерн содержит только *, он соответствует любому пути
            if (regexPattern === '') return true;
        }
        
        // Экранируем специальные символы для регулярных выражений
        regexPattern = regexPattern
            .replace(/\./g, '\\.') // Экранируем точки
            .replace(/\?/g, '\\?'); // Экранируем знаки вопроса
        
        // Заменяем * на .* для регулярных выражений
        regexPattern = regexPattern.replace(/\*/g, '.*');
        
        // Создаем регулярное выражение
        const regex = new RegExp(regexPattern);
        
        // Проверяем соответствие
        return regex.test(path);
    }
    
    // Вычисляем результат с учетом "самого длинного совпадения" между Allow/Disallow
    function evaluateAgent(userAgent) {
        const agentRules = rules[userAgent] || { allow: [], disallow: [] };

        let bestAllow = { pattern: null, len: -1 };
        for (const p of agentRules.allow) {
            if (matchesPattern(fullPath, p)) {
                const l = p.length;
                if (l > bestAllow.len) bestAllow = { pattern: p, len: l };
            }
        }

        let bestDisallow = { pattern: null, len: -1 };
        for (const p of agentRules.disallow) {
            if (matchesPattern(fullPath, p)) {
                const l = p.length;
                if (l > bestDisallow.len) bestDisallow = { pattern: p, len: l };
            }
        }

        if (bestDisallow.len < 0 && bestAllow.len < 0) {
            return { isDisallowed: false };
        }
        if (bestAllow.len >= bestDisallow.len) {
            return { isDisallowed: false };
        }
        return { isDisallowed: true, rule: `Disallow: ${bestDisallow.pattern}`, userAgent };
    }

    // Оцениваем всех явно указанных агентов (кроме *)
    const agentNames = Object.keys(rules).filter(a => a !== '*');
    const disallowedBy = [];
    agentNames.forEach(ua => {
        const res = evaluateAgent(ua);
        if (res.isDisallowed) disallowedBy.push(res);
    });

    if (disallowedBy.length > 0) {
        // Возвращаем агрегированный результат (список агентов)
        return {
            isDisallowed: true,
            rule: disallowedBy[0].rule,
            userAgent: disallowedBy[0].userAgent,
            userAgents: disallowedBy.map(r => r.userAgent)
        };
    }

    // Иначе применяем общие правила '*'
    const starRes = evaluateAgent('*');
    if (starRes.isDisallowed) {
        return { isDisallowed: true, rule: starRes.rule, userAgent: '*' };
    }
    return { isDisallowed: false };
}

// addUrlContainer function moved to modules/redirects/redirects.js

// displayRedirectChain function moved to modules/redirects/redirects.js

// Main function to load robots.txt and analyze indexability
async function loadRobotsTxt() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const url = new URL(tab.url);
        const robotsUrl = `${url.protocol}//${url.hostname}/robots.txt`;

        // Превращаем label "Robots.txt" в ссылку на файл robots.txt
        try {
            const robotsTextEl = document.getElementById('robotsText');
            if (robotsTextEl) {
                const item = robotsTextEl.closest('.indexability-item');
                const labelEl = item ? item.querySelector('.indexability-label') : null;
                if (labelEl) {
                    labelEl.innerHTML = `<a href="${robotsUrl}" target="_blank" class="metadata-link">Robots.txt</a>`;
                }
            }
        } catch (e) {}

        // Загружаем метаданные страницы
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'getMetadata' });
        if (!response || !response.metadata) {
            throw new Error('Failed to get metadata');
        }
        const metadata = response.metadata;

        // Обновляем Canonical блок
        const canonicalUrl = document.getElementById('indexabilityCanonicalUrl');
        
        if (metadata.canonical) {
            const isCanonicalMatch = metadata.canonical === metadata.currentUrl;
            const canonicalLink = indexabilityMakeUrlClickable(metadata.canonical);
            
            canonicalUrl.innerHTML = isCanonicalMatch ? 
                `${canonicalLink}<span class="canonical-success" title="Canonical URL соответствует текущему URL">✓</span>` : 
                `${canonicalLink}<span class="canonical-warning" title="Canonical URL не соответствует текущему URL">⚠️</span>`;
        } else {
            canonicalUrl.innerHTML = 'Не указан<span class="canonical-warning" title="Canonical URL не указан">⚠️</span>';
        }

        // Обновляем Meta Robots блок
        const metaRobots = document.getElementById('metaRobots');
        const xRobots = document.getElementById('xRobots');
        
        // Проверяем наличие noindex в meta robots
        const hasNoindex = (metadata.robots && metadata.robots.toLowerCase().includes('noindex')) ||
                          (metadata.serverResponse['x-robots-tag'] && metadata.serverResponse['x-robots-tag'].toLowerCase().includes('noindex'));
        
        // Добавляем индикатор индексации
        const metaRobotsValue = metadata.robots || 'Не указан';
        metaRobots.innerHTML = `${metaRobotsValue} <span class="meta-robots-indicator ${hasNoindex ? 'meta-robots-not-indexable' : 'meta-robots-indexable'}" 
            title="${hasNoindex ? 'Страница закрыта от индексации (meta robots: noindex)' : 'Страница открыта для индексации'}">${hasNoindex ? '!' : '✓'}</span>`;
        
        xRobots.textContent = metadata.serverResponse['x-robots-tag'] || 'Не указан';

        // Загружаем и анализируем robots.txt
        let isDisallowed = false;
        let disallowRule = null;
        let disallowUserAgent = null;
        
        try {
            const robotsResponse = await fetch(robotsUrl);
            if (!robotsResponse.ok) {
                throw new Error('Failed to fetch robots.txt');
            }
            const robotsContent = await robotsResponse.text();
            
            const robotsText = document.getElementById('robotsText');
            const robotsTxtStatus = document.getElementById('robotsTxtStatus');
            
            if (robotsContent.trim() === '') {
                robotsText.textContent = 'Файл robots.txt пуст или не найден';
                robotsTxtStatus.className = 'indexability-status warning';
                robotsTxtStatus.textContent = 'Не удалось определить правила индексации';
            } else {
                // Экранируем специальные символы для безопасного отображения
                const escapedContent = robotsContent
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#039;');
                
                robotsText.textContent = escapedContent;
                
                // Анализируем правила robots.txt
                const result = isUrlDisallowedByRobotsTxt(tab.url, robotsContent);
                isDisallowed = result.isDisallowed;
                disallowRule = result.rule;
                disallowUserAgent = result.userAgent;
                
                robotsTxtStatus.className = `indexability-status ${isDisallowed ? 'not-indexable' : 'indexable'}`;
                
                if (isDisallowed) {
                    // Формируем текст с информацией о правиле
                    let ruleText = 'Страница запрещена к индексации в robots.txt';
                    if (disallowRule) {
                        ruleText += ` (${disallowRule}`;
                        if (result.userAgents && Array.isArray(result.userAgents) && result.userAgents.length > 1) {
                            ruleText += ` для ${result.userAgents.join(', ')}`;
                        } else if (disallowUserAgent && disallowUserAgent !== '*') {
                            ruleText += ` для ${disallowUserAgent}`;
                        }
                        ruleText += ')';
                    }
                    robotsTxtStatus.textContent = ruleText;
                } else {
                    robotsTxtStatus.textContent = 'Страница разрешена к индексации в robots.txt';
                }

                // Извлекаем и отображаем ссылки на Sitemap из robots.txt
                try {
                    const linesRaw = robotsContent.split('\n');
                    const sitemapUrls = [];
                    for (let raw of linesRaw) {
                        const line = raw.trim();
                        if (!line || line.startsWith('#')) continue;
                        const lower = line.toLowerCase();
                        if (lower.startsWith('sitemap:')) {
                            let href = line.substring(line.indexOf(':') + 1).trim();
                            // Декодируем HTML сущности типа &amp;
                            href = href.replace(/&amp;/g, '&');
                            try {
                                // Приводим к абсолютному URL при необходимости
                                const abs = new URL(href, `${url.protocol}//${url.hostname}`).href;
                                sitemapUrls.push(abs);
                            } catch (_) {
                                sitemapUrls.push(href);
                            }
                        }
                    }

                    // Обновляем/создаем блок Sitemaps
                    const block = document.querySelector('#indexability .indexability-block');
                    if (block) {
                        // Удаляем предыдущий блок, если есть
                        const old = document.getElementById('indexabilitySitemapsItem');
                        if (old && old.parentNode) old.parentNode.removeChild(old);

                        const item = document.createElement('div');
                        item.className = 'indexability-item';
                        item.id = 'indexabilitySitemapsItem';

                        const label = document.createElement('div');
                        label.className = 'indexability-label';
                        label.textContent = 'sitemaps';
                        const value = document.createElement('div');
                        value.className = 'indexability-value';

                        if (sitemapUrls.length) {
                            sitemapUrls.forEach(href => {
                                const a = document.createElement('a');
                                a.href = href;
                                a.target = '_blank';
                                a.className = 'metadata-link';
                                a.textContent = href;
                                const wrap = document.createElement('div');
                                wrap.appendChild(a);
                                value.appendChild(wrap);
                            });
                        } else {
                            const div = document.createElement('div');
                            div.className = 'no-data';
                            div.textContent = 'Sitemap не указан в robots.txt';
                            value.appendChild(div);
                        }

                        item.appendChild(label);
                        item.appendChild(value);

                        // Вставляем сразу после блока Robots.txt, если он найден; иначе в конец
                        const robotsItem = robotsText ? robotsText.closest('.indexability-item') : null;
                        if (robotsItem && robotsItem.parentNode) {
                            robotsItem.parentNode.insertBefore(item, robotsItem.nextSibling);
                        } else {
                            block.appendChild(item);
                        }
                    }
                } catch (e) {
                    // Тихо игнорируем ошибки извлечения сайтмапов
                }

                // Добавляем пункт: Check Search Index (ссылки на поисковые системы)
                try {
                    const block = document.querySelector('#indexability .indexability-block');
                    if (block) {
                        const old = document.getElementById('indexabilitySearchCheckItem');
                        if (old && old.parentNode) old.parentNode.removeChild(old);

                        const item = document.createElement('div');
                        item.className = 'indexability-item';
                        item.id = 'indexabilitySearchCheckItem';

                        const label = document.createElement('div');
                        label.className = 'indexability-label';
                        label.textContent = 'Check Search Index';

                        const value = document.createElement('div');
                        value.className = 'indexability-value';

                        const q = encodeURIComponent('site:' + tab.url);
                        const links = [
                            { name: 'Google', href: `https://www.google.com/search?q=${q}&num=10&newwindow=1` },
                            { name: 'Bing', href: `https://www.bing.com/search?q=${q}&count=10` },
                            { name: 'Yandex', href: `https://yandex.ru/search/?text=${q}` }
                        ];

                        links.forEach((lnk, idx) => {
                            const a = document.createElement('a');
                            a.href = lnk.href;
                            a.target = '_blank';
                            a.className = 'metadata-link';
                            a.textContent = lnk.name;
                            value.appendChild(a);
                            if (idx < links.length - 1) {
                                const sep = document.createElement('span');
                                sep.textContent = ' • ';
                                sep.style.margin = '0 6px';
                                value.appendChild(sep);
                            }
                        });

                        item.appendChild(label);
                        item.appendChild(value);
                        block.appendChild(item);
                    }
                } catch (e) {}
            }
        } catch (error) {
            console.error('Error loading robots.txt:', error);
            const robotsText = document.getElementById('robotsText');
            robotsText.innerHTML = '<div class="no-data">Ошибка при загрузке robots.txt</div>';
            const robotsTxtStatus = document.getElementById('robotsTxtStatus');
            robotsTxtStatus.className = 'indexability-status warning';
            robotsTxtStatus.textContent = 'Не удалось загрузить robots.txt';
        }

        // Скрываем общий статус индексации и не показываем уведомления на табе
        const overallStatus = document.getElementById('overallIndexabilityStatus');
        if (overallStatus) {
            overallStatus.textContent = '';
            overallStatus.className = 'indexability-status';
            overallStatus.style.display = 'none';
        }
        const indexabilityTab = document.querySelector('button[data-tab="indexability"]');
        if (indexabilityTab) {
            const notificationIcon = indexabilityTab.querySelector('.tab-notification');
            if (notificationIcon) notificationIcon.remove();
        }

    } catch (error) {
        console.error('Error loading indexability data:', error);
        const robotsText = document.getElementById('robotsText');
        robotsText.innerHTML = '<div class="no-data">Ошибка при загрузке данных</div>';
    }
}

// loadRedirects function moved to modules/redirects/redirects.js

// Initialize event handlers for indexability tab
function initializeIndexabilityEventHandlers() {
    // Добавляем обработчик клика на кнопку загрузки robots.txt
    const loadRobotsButton = document.getElementById('loadRobotsButton');
    if (loadRobotsButton) {
        loadRobotsButton.addEventListener('click', loadRobotsTxt);
    }

    // redirectsTab event handler moved to modules/redirects/redirects.js
}

// Export module API
window.IndexabilityModule = {
    initIndexabilityModule: initIndexabilityModule,
    loadRobotsTxt: loadRobotsTxt,
    isUrlDisallowedByRobotsTxt: isUrlDisallowedByRobotsTxt,
    initializeIndexabilityEventHandlers: initializeIndexabilityEventHandlers
}; 