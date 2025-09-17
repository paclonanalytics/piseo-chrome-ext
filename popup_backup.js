// At a higher scope in popup.js
let ngramsDataCache = {
    unigrams: { all: [], headings: null, currentFilter: 'all' },
    bigrams:  { all: [], headings: null, currentFilter: 'all' },
    trigrams: { all: [], headings: null, currentFilter: 'all' }
};
let entitiesCache = [];
let hasEntities = false;
let hasFacts = false;
let lastApiTextPayload = '';
let activeTabId = null; // To get current tab ID for sendMessage
let contentTabInitialized = false; // indicates whether heavy content tab data loaded
let metadataCache = null; // cache for page metadata
let isUniquenessCheckInProgress = false;
let isAiCheckInProgress = false;

document.addEventListener('DOMContentLoaded', function() {
    const analyzeBacklinksButton = document.getElementById('analyzeBacklinksButton');
    const loadRobotsButton = document.getElementById('loadRobotsButton');
    const backlinksResultsDiv = document.getElementById('backlinksResults');
    const robotsContentDiv = document.getElementById('robotsContent');
    const tabButtons = document.querySelectorAll('.tab-button');
    const tabContents = document.querySelectorAll('.tab-content');

    // Function to ensure content script is loaded
    async function ensureContentScriptLoaded(tabId) {
        try {
            // Получаем информацию о текущей вкладке
            const tab = await chrome.tabs.get(tabId);
            
            // Проверяем, можно ли загрузить content script на этой странице
            if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || 
                tab.url.startsWith('about:') || tab.url.startsWith('chrome-extension://')) {
                console.log('Cannot load content script on this URL:', tab.url);
                return false;
            }
            
            // Проверяем, загружен ли уже content script
            const [{ result: isScriptLoaded }] = await chrome.scripting.executeScript({
                target: { tabId: tabId },
                func: () => !!window.getMetadata
            });

            if (!isScriptLoaded) {
                // Загружаем content script
                await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    files: ['content.js']
                });
                console.log('Content script loaded successfully');
            }
            
            return true;
        } catch (error) {
            console.error('Error loading content script:', error);
            return false;
        }
    }

    // Initial loading of metadata
    async function initializeData() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            // Проверяем, можно ли загрузить content script
            const canLoadScript = await ensureContentScriptLoaded(tab.id);
            
            if (canLoadScript) {
                await Promise.all([
                    loadMetadata(),
                    loadRobotsTxt(),
                    loadRedirects()
                ]);
            } else {
                // Если content script не может быть загружен, показываем сообщение об ошибке
                const metadataContent = document.getElementById('metadata');
                if (metadataContent) {
                    metadataContent.innerHTML = '<div class="no-data">Расширение не может работать на этой странице</div>';
                }
                
                // Также обновляем другие вкладки
                const redirectsList = document.getElementById('redirectsList');
                if (redirectsList) {
                    redirectsList.innerHTML = '<div class="no-data">Редиректы не могут быть загружены на этой странице</div>';
                }
                
                const robotsContent = document.getElementById('robotsContent');
                if (robotsContent) {
                    robotsContent.innerHTML = '<div class="no-data">Robots.txt не может быть загружен на этой странице</div>';
                }
            }

            // Активируем таб "Метаданные" по умолчанию
            const metadataTab = document.querySelector('button[data-tab="metadata"]');
            const metadataContent = document.getElementById('metadata');
            if (metadataTab && metadataContent) {
                // Удаляем активный класс у всех табов и контента
                document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
                
                // Активируем таб "Метаданные"
                metadataTab.classList.add('active');
                metadataContent.classList.add('active');
            }
        } catch (error) {
            console.error('Error initializing data:', error);
        }
    }

    // Call initialization when popup opens
    initializeData();

    // Tab switching
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            // Remove active class from all buttons and tabs
            tabButtons.forEach(btn => btn.classList.remove('active'));
            tabContents.forEach(tab => tab.classList.remove('active'));
            
            // Add active class to clicked button and corresponding tab
            button.classList.add('active');
            const tabId = button.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
            
            // Lazy-load heavy data when the Content tab is opened for the first time
            if (tabId === 'content' && !contentTabInitialized) {
                loadContentTabData();
            }
        });
    });

    // Function to get character count with color
    function getCharCountWithColor(text, limit, warningLimit) {
        if (!text) return '';
        const count = text.length;
        let color = '#808080'; // default color
        
        if (count > limit) {
            color = '#ff6b6b'; // red for significant exceed
        } else if (count > warningLimit) {
            color = '#ffd93d'; // yellow for slight exceed
        }

        // Определяем правильное склонение Wordsа "символ"
        let word = 'Characters';
        if (count % 10 === 1 && count % 100 !== 11) {
            word = 'символ';
        } else if (count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 10 || count % 100 >= 20)) {
            word = 'символа';
        }
        
        return `<span class="char-count" style="color: ${color}">${count} ${word}</span>`;
    }

    // Function to get server status class based on status code
    function getServerStatusClass(status) {
        if (!status) return '';
        
        const statusCode = parseInt(status);
        
        if (statusCode === 200) {
            return 'status-success';
        } else if (statusCode >= 300 && statusCode < 400) {
            return 'status-redirect';
        } else if (statusCode >= 400 && statusCode < 500) {
            return 'status-client-error';
        } else if (statusCode >= 500) {
            return 'status-server-error';
        }
        
        return '';
    }

    // Function to check if string is a valid URL
    function isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    // Function to make URLs clickable
    function makeUrlClickable(value) {
        if (!value) return '';
        if (isValidUrl(value)) {
            // Проверяем, является ли URL изображением и не является favicon или иконкой
            const isImage = (/\.(jpg|jpeg|png|gif|webp)$/i.test(value) || 
                            value.includes('og:image') || 
                            value.includes('twitter:image')) &&
                            !value.includes('favicon') &&
                            !value.includes('icon') &&
                            !value.includes('apple-touch-icon') &&
                            !value.includes('mask-icon');
            
            if (isImage) {
                return `<a href="${value}" target="_blank" class="metadata-link" data-image="${value}" style="--image-url: url('${value}')">${value}</a>`;
            }
            return `<a href="${value}" target="_blank" class="metadata-link">${value}</a>`;
        }
        return value;
    }

    // Function to load metadata
    async function loadMetadata() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            activeTabId = tab.id; // Ensure activeTabId is set
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getMetadata' });
            
            if (response.error) {
                console.error('Error:', response.error);
                return;
            }
            
            const metadata = response.metadata;
            
            // Cache metadata for later use (text statistics will be displayed when Content tab is opened)
            metadataCache = metadata;
            // Heavy operations (text statistics UI update and N-gram calculation) will be performed lazily
            // when the user opens the "Контент" tab for the first time.
            
            // Display text statistics
            const textStatsContent = document.getElementById('textStatsContent');
            if (textStatsContent) {
                const stats = metadata.textStats || {};
                textStatsContent.innerHTML = `
                    <div class="text-stats">
                        <div class="meta-item">
                            <div class="meta-label">Text metrics</div>
                            <div class="meta-value">
                                <div class="stat-item">
                                    <div class="stat-value">${stats.charCount || 0}</div>
                                    <div class="stat-label">Characters</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value">${stats.wordCount || 0}</div>
                                    <div class="stat-label">Words</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value">${stats.sentenceCount || 0}</div>
                                    <div class="stat-label">Sentences</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value">${stats.htmlRatio || 0}%</div>
                                    <div class="stat-label">HTML Ratio</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value" id="uniquenessValueContainerMeta">
                                        <span class="refresh-icon" title="Plagiarism Check">&#x21bb;</span>
                                    </div>
                                    <div class="stat-label">Plagiarism</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value" id="humanScoreValueContainerMeta">
                                        <span class="refresh-icon" title="Проверить на ИИ">&#x21bb;</span>
                                    </div>
                                    <div class="stat-label">Human Score</div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
                checkInitialUniqueness();
                checkInitialAiScore();
                document.getElementById('uniquenessValueContainerMeta')?.querySelector('.refresh-icon').addEventListener('click', () => handleUniquenessCheck(true));
                document.getElementById('humanScoreValueContainerMeta')?.querySelector('.refresh-icon').addEventListener('click', () => handleAiCheck(true));
            }

            // Display basic metadata
            const basicMetaContent = document.getElementById('basicMetaContent');
            let basicMetaHtml = '';
            
            // Add current URL with page size and server response
            basicMetaHtml += `<div class="meta-item">
                <span class="meta-label">URL</span>
                <div class="meta-value">
                    <span>${metadata.currentUrl}</span>
                    <span class="meta-value-secondary">${metadata.pageSize}</span>
                    <span class="meta-value-secondary ${getServerStatusClass(metadata.serverResponse.status)}">${metadata.serverResponse.status}</span>
                </div>
            </div>`;

            // Add HTML Lang and Doctype right after URL
            basicMetaHtml += `<div class="meta-item">
                <span class="meta-label">HTML Lang</span>
                <span class="meta-value">${metadata.htmlLang || 'Не указан'}</span>
            </div>
            <div class="meta-item">
                <span class="meta-label">Doctype</span>
                <span class="meta-value">${metadata.doctype || 'Не указан'}</span>
            </div>`;

            if (metadata.title) {
                const titleLength = metadata.title.length;
                const titleCountClass = titleLength > 80 ? 'warning' : titleLength > 60 ? 'warning-yellow' : '';
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">title</span>
                    <span class="meta-value">${metadata.title}<span class="char-count ${titleCountClass}">${titleLength} симв.</span></span>
                </div>`;
            }
            
            if (metadata.description) {
                const descLength = metadata.description.length;
                const descCountClass = descLength > 160 ? 'warning' : descLength > 140 ? 'warning-yellow' : '';
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">description</span>
                    <span class="meta-value">${metadata.description}<span class="char-count ${descCountClass}">${descLength} симв.</span></span>
                </div>`;
            }
            
            if (metadata.keywords) {
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">keywords ${getCharCountWithColor(metadata.keywords, 200, 180)}</span>
                    <span class="meta-value">${metadata.keywords}</span>
                </div>`;
            }
            
            if (metadata.canonical) {
                const isCanonicalMismatch = metadata.canonical !== metadata.currentUrl;
                const canonicalValue = isCanonicalMismatch ? 
                    `${makeUrlClickable(metadata.canonical)} <span class="canonical-warning" title="URL страницы отличается от canonical">⚠️</span>` : 
                    makeUrlClickable(metadata.canonical);
                
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">canonical</span>
                    <span class="meta-value">${canonicalValue}</span>
                </div>`;
            } else {
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">canonical</span>
                    <span class="meta-value"><span class="canonical-warning" title="Тег canonical отсутствует на странице">⚠️</span> Тег отсутствует</span>
                </div>`;
            }
            
            if (metadata.robots) {
                const hasNoindex = metadata.robots.toLowerCase().includes('noindex');
                const robotsValue = hasNoindex ? 
                    metadata.robots.replace(/noindex/i, '<span class="canonical-warning" title="Страница закрыта от индексации">⚠️</span> noindex') : 
                    metadata.robots;
                
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">robots</span>
                    <span class="meta-value">${robotsValue}</span>
                </div>`;
            }
            
            // Add debug logging for AMP version
            console.log('AMP version from response:', metadata.amphtml);

            if (metadata.amphtml) {
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">amphtml</span>
                    <span class="meta-value">${makeUrlClickable(metadata.amphtml)}</span>
                </div>`;
            }

            // Display RSS feeds
            if (metadata.rssFeeds && metadata.rssFeeds.length > 0) {
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">RSS feeds</span>
                    <div class="meta-value">
                        ${metadata.rssFeeds.map(feed => {
                            const truncatedTitle = feed.title.length > 16 ? 
                                feed.title.substring(0, 16) + '...' : 
                                feed.title;
                            return `
                            <div class="rss-feed-item">
                                <span class="rss-feed-title" title="${feed.title}">${truncatedTitle}</span>
                                <a href="${feed.href}" target="_blank" class="metadata-link">${feed.href}</a>
                                <span class="rss-feed-type">${feed.type}</span>
                            </div>`;
                        }).join('')}
                    </div>
                </div>`;
            }

            // Display hreflang tags
            if (metadata.hreflangs && metadata.hreflangs.length > 0) {
                basicMetaHtml += `<div class="meta-item">
                    <span class="meta-label">hreflang</span>
                    <div class="meta-value">
                        ${metadata.hreflangs.map(h => `
                            <div class="hreflang-item">
                                <span class="hreflang-lang" title="${getHreflangDescription(h.lang)}">${h.lang}</span>
                                <span class="hreflang-url">${makeUrlClickable(h.href)}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>`;
            }
            
            basicMetaContent.innerHTML = basicMetaHtml || '<div class="no-data">Основные метаданные не найдены</div>';
            
            // Display Open Graph metadata
            const ogContent = document.getElementById('ogContent');
            let ogHtml = '';
            
            if (Object.keys(metadata.og).length > 0) {
                ogHtml += '<div class="meta-group">';
                
                // Формируем компактную информацию для заголовка
                const ogInfo = [];
                const ogTags = [];
                
                // TYPE
                if (metadata.og.type) {
                    ogTags.push(`<span class="og-info-tag">TYPE<span class="og-info-number">${metadata.og.type}</span></span>`);
                }
                
                // TITLE
                if (metadata.og.title) {
                    const titleClass = metadata.og.title.length > 60 ? 'warning' : '';
                    ogTags.push(`<span class="og-info-tag ${titleClass}">TITLE<span class="og-info-number">${metadata.og.title}</span></span>`);
                }
                
                // LOCALE
                if (metadata.og.locale) {
                    ogTags.push(`<span class="og-info-tag">LOCALE<span class="og-info-number">${metadata.og.locale}</span></span>`);
                }
                
                // IMAGE
                if (metadata.og.image) {
                    ogTags.push(`<span class="og-info-tag">IMAGE<span class="og-info-number">✓</span></span>`);
                }
                
                ogHtml += `<div class="meta-group-title accordion-header">
                    <span>Open Graph</span>
                    <div class="og-info-wrapper">${ogTags.join('')}</div>
                    <span class="accordion-icon">▼</span>
                </div>`;
                ogHtml += '<div class="accordion-content">';
                
                // Display Open Graph tags
                if (Object.keys(metadata.og).length > 0) {
                    ogHtml += '<div class="meta-section">';
                    Object.entries(metadata.og).forEach(([key, value]) => {
                        let charCount = '';
                        if (key === 'title') {
                            const countClass = value.length > 60 ? 'warning' : value.length > 55 ? 'warning-yellow' : '';
                            charCount = `<span class="char-count ${countClass}">${value.length} симв.</span>`;
                        } else if (key === 'description') {
                            const countClass = value.length > 160 ? 'warning' : value.length > 150 ? 'warning-yellow' : '';
                            charCount = `<span class="char-count ${countClass}">${value.length} симв.</span>`;
                        }
                        
                        ogHtml += `<div class="meta-item">
                            <span class="meta-label">${key}</span>
                            <span class="meta-value">${makeUrlClickable(value)}${charCount}</span>
                        </div>`;
                    });
                    ogHtml += '</div>';
                }

                // Display Article tags
                if (Object.keys(metadata.article).length > 0) {
                    ogHtml += '<div class="meta-section">';
                    Object.entries(metadata.article).forEach(([key, value]) => {
                        ogHtml += `<div class="meta-item">
                            <span class="meta-label">${key}</span>
                            <span class="meta-value">${makeUrlClickable(value)}</span>
                        </div>`;
                    });
                    ogHtml += '</div>';
                }

                // Display Facebook tags
                if (Object.keys(metadata.fb).length > 0) {
                    ogHtml += '<div class="meta-section">';
                    Object.entries(metadata.fb).forEach(([key, value]) => {
                        ogHtml += `<div class="meta-item">
                            <span class="meta-label">${key}</span>
                            <span class="meta-value">${makeUrlClickable(value)}</span>
                        </div>`;
                    });
                    ogHtml += '</div>';
                }
                
                ogHtml += '</div></div>';
            }
            
            ogContent.innerHTML = ogHtml || '<div class="no-data">Open Graph метаданные не найдены</div>';

            // Add accordion functionality
            const accordionHeader = ogContent.querySelector('.accordion-header');
            if (accordionHeader) {
                accordionHeader.addEventListener('click', () => {
                    const content = accordionHeader.nextElementSibling;
                    const icon = accordionHeader.querySelector('.accordion-icon');
                    
                    if (content.style.maxHeight) {
                        content.style.maxHeight = null;
                        icon.textContent = '▼';
                    } else {
                        content.style.maxHeight = content.scrollHeight + "px";
                        icon.textContent = '▲';
                    }
                });
            }
            
            // Display Twitter Card metadata
            const twitterContent = document.getElementById('twitterContent');
            let twitterHtml = '';
            
            if (Object.keys(metadata.twitter).length > 0) {
                twitterHtml += '<div class="meta-group">';
                
                // Формируем компактную информацию для заголовка
                const twitterTags = [];
                
                // CARD
                if (metadata.twitter.card) {
                    twitterTags.push(`<span class="og-info-tag">CARD<span class="og-info-number">${metadata.twitter.card}</span></span>`);
                }
                
                // TITLE
                if (metadata.twitter.title) {
                    const titleClass = metadata.twitter.title.length > 60 ? 'warning' : '';
                    twitterTags.push(`<span class="og-info-tag ${titleClass}">TITLE<span class="og-info-number">${metadata.twitter.title}</span></span>`);
                }
                
                twitterHtml += `<div class="meta-group-title accordion-header">
                    <span>Twitter Card</span>
                    <div class="og-info-wrapper">${twitterTags.join('')}</div>
                    <span class="accordion-icon">▼</span>
                </div>`;
                twitterHtml += '<div class="accordion-content">';
                
                Object.entries(metadata.twitter).forEach(([key, value]) => {
                    let charCount = '';
                    if (key === 'title') {
                        const countClass = value.length > 60 ? 'warning' : value.length > 55 ? 'warning-yellow' : '';
                        charCount = `<span class="char-count ${countClass}">${value.length} симв.</span>`;
                    } else if (key === 'description') {
                        const countClass = value.length > 160 ? 'warning' : value.length > 150 ? 'warning-yellow' : '';
                        charCount = `<span class="char-count ${countClass}">${value.length} симв.</span>`;
                    }
                    
                    // Проверяем, является ли значение изображением
                    const isImage = key === 'image' || value.includes('twitter:image');
                    const linkClass = isImage ? 'metadata-link' : '';
                    const imageAttr = isImage ? `data-image="${value}" style="--image-url: url('${value}')"` : '';
                    
                    twitterHtml += `<div class="meta-item">
                        <span class="meta-label">${key}</span>
                        <span class="meta-value">${isImage ? `<a href="${value}" target="_blank" class="${linkClass}" ${imageAttr}>${value}</a>` : makeUrlClickable(value)}${charCount}</span>
                    </div>`;
                });
                
                twitterHtml += '</div></div>';
            }
            
            twitterContent.innerHTML = twitterHtml || '<div class="no-data">Twitter Card метаданные не найдены</div>';

            // Add accordion functionality for Twitter Card
            const twitterAccordionHeader = twitterContent.querySelector('.accordion-header');
            if (twitterAccordionHeader) {
                twitterAccordionHeader.addEventListener('click', () => {
                    const content = twitterAccordionHeader.nextElementSibling;
                    const icon = twitterAccordionHeader.querySelector('.accordion-icon');
                    
                    if (content.style.maxHeight) {
                        content.style.maxHeight = null;
                        icon.textContent = '▼';
                    } else {
                        content.style.maxHeight = content.scrollHeight + "px";
                        icon.textContent = '▲';
                    }
                });
            }
            
            // Display schemas and JSON-LD in one accordion
            const structuredDataContent = document.getElementById('structuredDataContent');
            let structuredDataHtml = '';
            
            if ((metadata.schemas && metadata.schemas.length > 0) || (metadata.jsonld && metadata.jsonld.length > 0)) {
                structuredDataHtml += '<div class="meta-group">';
                
                // Формируем компактную информацию для заголовка
                const schemaTags = [];
                
                // Получаем основные типы схем из JSON-LD
                const mainTypes = new Set();
                const nestedTypes = new Set();
                
                if (metadata.jsonld && metadata.jsonld.length > 0) {
                    metadata.jsonld.forEach(data => {
                        if (data.raw) {
                            // Обрабатываем @graph если он есть
                            const items = data.raw['@graph'] || [data.raw];
                            items.forEach(item => {
                                // Функция для рекурсивного поиска типов
                                function extractTypes(obj, isMain = true) {
                                    if (!obj || typeof obj !== 'object') return;
                                    
                                    if (obj['@type']) {
                                        const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
                                        types.forEach(type => {
                                            if (isMain) {
                                                mainTypes.add(type);
                                            } else {
                                                nestedTypes.add(type);
                                            }
                                        });
                                    }
                                    
                                    // Рекурсивно проверяем все свойства объекта
                                    Object.values(obj).forEach(value => {
                                        if (typeof value === 'object' && value !== null) {
                                            if (Array.isArray(value)) {
                                                value.forEach(item => extractTypes(item, false));
                                            } else {
                                                extractTypes(value, false);
                                            }
                                        }
                                    });
                                }
                                
                                extractTypes(item);
                            });
                        }
                    });
                }
                
                // Добавляем типы из schemas, если они есть
                if (metadata.schemas && metadata.schemas.length > 0) {
                    metadata.schemas.forEach(schema => {
                        if (!mainTypes.has(schema)) {
                            mainTypes.add(schema);
                        }
                    });
                }

                // Объединяем все типы в один массив и сортируем
                const allTypes = Array.from(mainTypes);
                
                // Максимальное количество отображаемых типов
                const maxVisibleTypes = 3;
                
                // Если типов больше максимального количества
                if (allTypes.length > maxVisibleTypes) {
                    // Добавляем первые maxVisibleTypes типов
                    allTypes.slice(0, maxVisibleTypes).forEach(type => {
                        schemaTags.push(`<span class="og-info-tag">${type}</span>`);
                    });
                    
                    // Добавляем индикатор скрытых типов
                    const hiddenCount = allTypes.length - maxVisibleTypes;
                    const hiddenTypes = allTypes.slice(maxVisibleTypes).join(', ');
                    schemaTags.push(`<span class="og-info-tag" title="Скрытые типы: ${hiddenTypes}">+${hiddenCount}</span>`);
                } else {
                    // Если типов меньше или равно максимальному количеству, показываем все
                    allTypes.forEach(type => {
                        schemaTags.push(`<span class="og-info-tag">${type}</span>`);
                    });
                }
                
                structuredDataHtml += `<div class="meta-group-title accordion-header">
                    <span>Структурированные данные</span>
                    <div class="og-info-wrapper">${schemaTags.join('')}</div>
                    <span class="accordion-icon">▼</span>
                </div>`;
                structuredDataHtml += '<div class="accordion-content">';

                // Display schemas section
                if (metadata.schemas && metadata.schemas.length > 0) {
                    structuredDataHtml += '<div class="meta-section">';
                    structuredDataHtml += '<div class="meta-section-title">JSON-LD разметка</div>';
                    structuredDataHtml += '<div class="schemas-container">';
                    structuredDataHtml += metadata.schemas.map(schema => 
                        `<span class="schema-item" data-type="${schema}">${schema}</span>`
                    ).join('');
                    structuredDataHtml += '</div>';
                    structuredDataHtml += '</div>';
                }
                
                // Display JSON-LD section
                if (metadata.jsonld && metadata.jsonld.length > 0) {
                    structuredDataHtml += '<div class="meta-section">';
                    structuredDataHtml += '<div id="jsonLdContainer" class="jsonld-container"></div>';
                    structuredDataHtml += '</div>';
                }

                // Add validation button at the end
                structuredDataHtml += `
                    <div class="validation-actions">
                        <button class="action-button validate-schema">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M9 16.17L4.83 12L3.41 13.41L9 19L21 7L19.59 5.59L9 16.17Z" fill="currentColor"/>
                            </svg>
                            Проверить в Google Rich Results
                        </button>
                    </div>
                `;

                structuredDataHtml += '</div></div>';
            }
            
            // Add the structured data section to the content
            if (structuredDataContent) {
                structuredDataContent.innerHTML += structuredDataHtml;
            }

            // Add accordion functionality
            const structuredDataAccordionHeader = structuredDataContent.querySelector('.accordion-header');
            if (structuredDataAccordionHeader) {
                structuredDataAccordionHeader.addEventListener('click', () => {
                    const content = structuredDataAccordionHeader.nextElementSibling;
                    const icon = structuredDataAccordionHeader.querySelector('.accordion-icon');
                    
                    if (content.style.maxHeight) {
                        content.style.maxHeight = null;
                        icon.textContent = '▼';
                    } else {
                        content.style.maxHeight = content.scrollHeight + "px";
                        icon.textContent = '▲';
                        
                        // Add event listener for validation button when accordion is opened
                        setTimeout(() => {
                            const validateButton = document.querySelector('.validate-schema');
                            console.log('Validation button found:', validateButton);
                            if (validateButton) {
                                console.log('Adding click event listener to validation button');
                                validateButton.addEventListener('click', async () => {
                                    console.log('Validation button clicked');
                                    try {
                                        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                                        console.log('Current tab:', tab);
                                        const url = tab.url;
                                        console.log('Current URL:', url);
                                        const validatorUrl = `https://search.google.com/test/rich-results?url=${encodeURIComponent(url)}`;
                                        console.log('Opening validator URL:', validatorUrl);
                                        window.open(validatorUrl, '_blank');
                                    } catch (error) {
                                        console.error('Error opening validator:', error);
                                    }
                                });
                                console.log('Click event listener added to validation button');
                            } else {
                                console.error('Validation button not found in DOM');
                            }
                        }, 0);
                    }
                });
            }

            // Display JSON-LD data if exists
            if (metadata.jsonld && metadata.jsonld.length > 0) {
                displayJsonLd(metadata.jsonld);
            }

            // Add click handlers for schema items
            const schemaItems = structuredDataContent.querySelectorAll('.schema-item');
            schemaItems.forEach(item => {
                item.addEventListener('click', () => {
                    // Remove active class from all schema items
                    schemaItems.forEach(si => si.classList.remove('active'));
                    // Add active class to clicked item
                    item.classList.add('active');
                    
                    const selectedType = item.dataset.type;
                    
                    // Remove highlight from all lines
                    const allLines = document.querySelectorAll('.jsonld-line');
                    allLines.forEach(line => {
                        line.classList.remove('highlighted');
                    });
                    
                    // Find and highlight matching lines
                    const matchingLines = document.querySelectorAll(`.jsonld-line[data-type="${selectedType}"]`);
                    matchingLines.forEach(line => {
                        line.classList.add('highlighted');
                        
                        // Scroll to the first matching line
                        if (matchingLines[0] === line) {
                            const container = document.getElementById('jsonLdContainer');
                            const containerRect = container.getBoundingClientRect();
                            const lineRect = line.getBoundingClientRect();
                            const containerScrollTop = container.scrollTop;
                            
                            // Вычисляем позицию для скролла, чтобы строка была видна
                            const scrollTop = containerScrollTop + (lineRect.top - containerRect.top) - (containerRect.height / 3);
                            
                            container.scrollTo({
                                top: scrollTop,
                                behavior: 'smooth'
                            });
                        }
                    });
                });
            });

            // Display appearance section last
            const appearanceHtml = document.getElementById('appearanceHtml');
            let appearanceHtmlContent = '';

            // Appearance section
            appearanceHtmlContent += `<div class="appearance-section">
                <div class="meta-group">
                    <div class="meta-group-title accordion-header">favicon и настройки темы <span class="accordion-icon">▼</span></div>
                    <div class="accordion-content">
                        <div class="meta-section">`;

            // Icons
            if (metadata.icons && metadata.icons.length > 0) {
                metadata.icons.forEach(icon => {
                    const iconType = icon.rel === 'apple-touch-icon' ? 'Apple Touch Icon' :
                                    icon.rel === 'mask-icon' ? 'Safari Pinned Tab' :
                                    icon.rel === 'shortcut icon' ? 'Favicon' : 'Icon';
                    
                    appearanceHtmlContent += `
                        <div class="meta-item">
                            <span class="meta-label">${iconType}</span>
                            <span class="meta-value">
                                ${makeUrlClickable(icon.href)}
                                ${icon.sizes ? `<span class="meta-size">${icon.sizes}</span>` : ''}
                                <img src="${icon.href}" alt="${iconType}" class="meta-icon" onerror="this.style.display='none'">
                            </span>
                        </div>`;
                });
            } else {
                // Fallback to old favicon and apple-touch-icon if no icons array
                if (metadata.favicon) {
                    appearanceHtmlContent += `
                        <div class="meta-item">
                            <span class="meta-label">Favicon</span>
                            <span class="meta-value">
                                ${makeUrlClickable(metadata.favicon)}
                                <img src="${metadata.favicon}" alt="Favicon" class="meta-icon" onerror="this.style.display='none'">
                            </span>
                        </div>`;
                }

                if (metadata.appleTouchIcon) {
                    appearanceHtmlContent += `
                        <div class="meta-item">
                            <span class="meta-label">Apple Touch Icon</span>
                            <span class="meta-value">
                                ${makeUrlClickable(metadata.appleTouchIcon)}
                                <img src="${metadata.appleTouchIcon}" alt="Apple Touch Icon" class="meta-icon" onerror="this.style.display='none'">
                            </span>
                        </div>`;
                }
            }

            // Theme settings
            if (metadata.themeColor || metadata.colorScheme) {
                appearanceHtmlContent += `
                    <div class="meta-item">
                        <span class="meta-label">Theme</span>
                        <span class="meta-value">
                            <div class="theme-info">
                                ${metadata.themeColor ? `<div class="theme-color" style="background: ${metadata.themeColor};"></div>` : ''}
                                <span class="theme-text">${metadata.themeColor ? metadata.themeColor : ''} ${metadata.colorScheme ? `(${metadata.colorScheme})` : ''}</span>
                            </div>
                        </span>
                    </div>`;
            }

            // Manifest
            if (metadata.manifest) {
                appearanceHtmlContent += `
                    <div class="meta-item">
                        <span class="meta-label">Manifest</span>
                        <span class="meta-value">${makeUrlClickable(metadata.manifest)}</span>
                    </div>`;
            }

            appearanceHtmlContent += `</div></div></div></div>`;

            // Display appearance metadata
            appearanceHtml.innerHTML = appearanceHtmlContent;

            // Add accordion functionality for appearance section
            const appearanceAccordionHeader = appearanceHtml.querySelector('.accordion-header');
            if (appearanceAccordionHeader) {
                appearanceAccordionHeader.addEventListener('click', () => {
                    const content = appearanceAccordionHeader.nextElementSibling;
                    const icon = appearanceAccordionHeader.querySelector('.accordion-icon');
                    
                    if (content.style.maxHeight) {
                        content.style.maxHeight = null;
                        icon.textContent = '▼';
                    } else {
                        content.style.maxHeight = content.scrollHeight + "px";
                        icon.textContent = '▲';
                    }
                });
            }

            // Display headings structure
            const headingsContent = document.getElementById('headingsContent');
            let headingsHtml = '';
            
            if (metadata.headings && metadata.headings.length > 0) {
                headingsHtml += '<div class="meta-group">';
                
                // Создаем объект для подсчета заголовков каждого уровня
                const headingCounts = {
                    h1: 0,
                    h2: 0,
                    h3: 0,
                    h4: 0,
                    h5: 0,
                    h6: 0
                };
                
                // Подсчитываем количество заголовков каждого уровня
                metadata.headings.forEach(heading => {
                    headingCounts[heading.tag.toLowerCase()]++;
                });

                // Формируем строку с количеством заголовков
                const headingCountsStr = Object.entries(headingCounts)
                    .filter(([_, count]) => count > 0)
                    .map(([tag, count]) => {
                        // Для H1 добавляем текст заголовка
                        if (tag === 'h1') {
                            const h1Text = metadata.headings.find(h => h.tag === 'H1')?.text || '';
                            return `<span class="heading-count-tag">H1<span class="heading-count-number" title="${h1Text}">${count} • ${h1Text}</span></span>`;
                        }
                        return `<span class="heading-count-tag">${tag.toUpperCase()}<span class="heading-count-number">${count}</span></span>`;
                    })
                    .join('');

                headingsHtml += `<div class="meta-group-title accordion-header">
                    <span>Структура заголовков</span>
                    <div class="heading-counts-wrapper">${headingCountsStr}</div>
                    <span class="accordion-icon">▼</span>
                </div>`;
                headingsHtml += '<div class="accordion-content">';
                
                // Создаем дерево заголовков
                headingsHtml += '<div class="headings-tree">';
                
                // Отображаем заголовки с учетом иерархии
                let currentLevel = 1;
                let lastLevel = 1;
                
                metadata.headings.forEach((heading, index) => {
                    const level = parseInt(heading.tag[1]);
                    const headingClass = heading.tag.toLowerCase();
                    const headingLength = heading.text.length;
                    const countClass = headingLength > 60 ? 'heading-count warning' : 'heading-count';
                    
                    // Добавляем отступы в зависимости от уровня
                    const marginLeft = (level - 1) * 12;
                    
                    headingsHtml += `
                        <div class="heading-item ${headingClass}" style="margin-left: ${marginLeft}px">
                            <span class="heading-tag">${heading.tag}</span>
                            <span class="heading-text">${heading.text}</span>
                            <span class="${countClass}">${headingLength} симв.</span>
                        </div>`;
                    
                    currentLevel = level;
                    lastLevel = level;
                });
                
                headingsHtml += '</div>';

                // Добавляем кнопки для копирования и скачивания в конце аккордеона
                headingsHtml += `
                    <div class="headings-actions">
                        <button class="action-button copy-headings">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M20 9H11C9.89543 9 9 9.89543 9 11V20C9 21.1046 9.89543 22 11 22H20C21.1046 22 22 21.1046 22 20V11C22 9.89543 21.1046 9 20 9Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M5 15H4C3.46957 15 2.96086 14.7893 2.58579 14.4142C2.21071 14.0391 2 13.5304 2 13V4C2 3.46957 2.21071 2.96086 2.58579 2.58579C2.96086 2.21071 3.46957 2 4 2H13C13.5304 2 14.0391 2.21071 14.4142 2.58579C14.7893 2.96086 15 3.46957 15 4V5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            Копировать
                        </button>
                        <button class="action-button download-headings">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M7 10L12 15L17 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M12 15V3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            Скачать
                        </button>
                    </div>
                `;
                
                headingsHtml += '</div></div>';
            }
            
            headingsContent.innerHTML = headingsHtml || '<div class="no-data">Заголовки не найдены</div>';

            // Add accordion functionality for headings
            const headingsAccordionHeader = headingsContent.querySelector('.accordion-header');
            if (headingsAccordionHeader) {
                headingsAccordionHeader.addEventListener('click', () => {
                    const content = headingsAccordionHeader.nextElementSibling;
                    const icon = headingsAccordionHeader.querySelector('.accordion-icon');
                    
                    if (content.style.maxHeight) {
                        content.style.maxHeight = null;
                        icon.textContent = '▼';
                    } else {
                        content.style.maxHeight = content.scrollHeight + "px";
                        icon.textContent = '▲';
                        
                        // Add event handlers for copy and download buttons when accordion is opened
                        setTimeout(() => {
                            const copyButton = document.querySelector('.copy-headings');
                            const downloadButton = document.querySelector('.download-headings');

                            if (copyButton) {
                                copyButton.addEventListener('click', () => {
                                    const headingsText = metadata.headings
                                        .map(heading => `${'\t'.repeat(parseInt(heading.tag[1]) - 1)}${heading.tag} ${heading.text}`)
                                        .join('\n');
                                    
                                    navigator.clipboard.writeText(headingsText).then(() => {
                                        const originalText = copyButton.innerHTML;
                                        copyButton.innerHTML = `
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                                <path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                            </svg>
                                            Скопировано
                                        `;
                                        copyButton.classList.add('success');
                                        
                                        setTimeout(() => {
                                            copyButton.innerHTML = originalText;
                                            copyButton.classList.remove('success');
                                        }, 2000);
                                    });
                                });
                            }

                            if (downloadButton) {
                                downloadButton.addEventListener('click', () => {
                                    const headingsText = metadata.headings
                                        .map(heading => `${'\t'.repeat(parseInt(heading.tag[1]) - 1)}${heading.tag} ${heading.text}`)
                                        .join('\n');
                                    
                                    const blob = new Blob([headingsText], { type: 'text/plain' });
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = 'headings-structure.txt';
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                    URL.revokeObjectURL(url);

                                    const originalText = downloadButton.innerHTML;
                                    downloadButton.innerHTML = `
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                        </svg>
                                        Скачано
                                    `;
                                    downloadButton.classList.add('success');
                                    
                                    setTimeout(() => {
                                        downloadButton.innerHTML = originalText;
                                        downloadButton.classList.remove('success');
                                    }, 2000);
                                });
                            }
                        }, 0);
                    }
                });
            }

            // Update content text statistics
            updateContentTextStats(metadata.textStats);
        } catch (error) {
            console.error('Error loading metadata:', error);
        }
    }

    function updateContentTextStats(textStats) {
        const contentTextStats = document.getElementById('contentTextStats');
        if (!contentTextStats) return;

        const stats = textStats || {};
        const charCount = stats.charCount || 0;
        const wordCount = stats.wordCount || 0;
        const sentenceCount = stats.sentenceCount || 0;
        const htmlRatio = stats.htmlRatio || 0;

        const uniquenessValueHtml = isUniquenessCheckInProgress
            ? '<div class="loader-small"></div>'
            : '<span class="refresh-icon" title="Plagiarism Che">&#x21bb;</span>';
        
        const aiScoreValueHtml = isAiCheckInProgress
            ? '<div class="loader-small"></div>'
            : '<span class="refresh-icon" title="Проверить на ИИ">&#x21bb;</span>';

        contentTextStats.innerHTML = `
            <div class="meta-item">
                <div class="meta-label">Text metrics</div>
                <div class="meta-value">
                    <div class="stat-item">
                        <div class="stat-value">${charCount}</div>
                        <div class="stat-label">Characters</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${wordCount}</div>
                        <div class="stat-label">Words</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${sentenceCount}</div>
                        <div class="stat-label">Sentences</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${htmlRatio}%</div>
                        <div class="stat-label">HTML Ratio</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value" id="uniquenessValueContainerContent">
                            ${uniquenessValueHtml}
                        </div>
                        <div class="stat-label">Plagiarism</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value" id="humanScoreValueContainerContent">
                            ${aiScoreValueHtml}
                        </div>
                        <div class="stat-label">Human Score</div>
                    </div>
                </div>
            </div>
        `;

        if (!isUniquenessCheckInProgress) {
        checkInitialUniqueness();
            document.getElementById('uniquenessValueContainerContent')?.querySelector('.refresh-icon')?.addEventListener('click', () => handleUniquenessCheck(true));
        }

        if (!isAiCheckInProgress) {
            checkInitialAiScore();
            document.getElementById('humanScoreValueContainerContent')?.querySelector('.refresh-icon')?.addEventListener('click', () => handleAiCheck(true));
        }
    }

    async function checkInitialUniqueness() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.url) return;
        const cacheKey = `uniqueness_cache_${tab.url}`;
        const cachedData = await getFromStorage(cacheKey);
        if (cachedData) {
            updateUIAfterUniquenessCheck(cachedData);
        }
    }

    async function checkInitialAiScore() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.url) return;
        const cacheKey = `ai_cache_${tab.url}`;
        const cachedData = await getFromStorage(cacheKey);
        if (cachedData) {
            updateUIAfterAiCheck(cachedData);
        }
    }

    async function handleUniquenessCheck(forceRefresh = false) {
        if (isUniquenessCheckInProgress) {
            console.log('Uniqueness check already in progress. Skipping new request.');
            return;
        }
    
        isUniquenessCheckInProgress = true;
        const valueContainerMeta = document.getElementById('uniquenessValueContainerMeta');
        const valueContainerContent = document.getElementById('uniquenessValueContainerContent');
        const detailsContainer = document.getElementById('uniquenessDetailsContainer');
    
        if (valueContainerMeta) valueContainerMeta.innerHTML = '<div class="loader-small"></div>';
        if (valueContainerContent) valueContainerContent.innerHTML = '<div class="loader-small"></div>';
        detailsContainer.innerHTML = '<div class="loader">Проверка уникальности...</div>';
    
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const cacheKey = `uniqueness_cache_${tab.url}`;
    
        try {
            if (!forceRefresh) {
                const cachedData = await getFromStorage(cacheKey);
                if (cachedData) {
                    console.log('Loading uniqueness data from cache.');
                    updateUIAfterUniquenessCheck(cachedData);
                    isUniquenessCheckInProgress = false;
                    return;
                }
            }
    
            const textResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });
            const pageTitle = metadataCache ? metadataCache.title : '';
            const textPayload = pageTitle ? `${pageTitle}\n\n${textResponse.text}` : textResponse.text;
            const domain = new URL(tab.url).hostname;
    
            // 1. Detect language
            const langDetectResponse = await fetch('https://chrome-external-api.onrender.com/fasttext/detect-language', {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'X-Proxy-API-Key': 'BONUS300FREESPINS',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ text: textPayload })
            });
    
            if (!langDetectResponse.ok) {
                const errorBody = await langDetectResponse.text();
                console.error('Language detection API Error:', {
                    status: langDetectResponse.status,
                    statusText: langDetectResponse.statusText,
                    body: errorBody
                });
                throw new Error(`Language detection API Error: ${langDetectResponse.status} ${langDetectResponse.statusText}`);
            }
            
            const langData = await langDetectResponse.json();
            const languageCode = langData.language_code;
    
            let plagiarismApiUrl;
            let plagiarismRequestBody;
    
            // 2. Choose API based on language
            if (languageCode === 'ru') {
                console.log('Language is Russian, using Copyleaks API.');
                plagiarismApiUrl = 'https://chrome-external-api.onrender.com/copyleaks/submit-and-wait';
                plagiarismRequestBody = { text: textPayload };
            } else {
                console.log(`Language is ${languageCode}, using Winston API.`);
                plagiarismApiUrl = 'https://chrome-external-api.onrender.com/winston/plagiarism';
                plagiarismRequestBody = { text: textPayload, excluded_sources: [domain] };
            }
    
            // 3. Make the plagiarism check request
            const apiResponse = await fetch(plagiarismApiUrl, {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'X-Proxy-API-Key': 'BONUS300FREESPINS',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(plagiarismRequestBody)
            });
    
            if (!apiResponse.ok) {
                const errorBody = await apiResponse.text();
                console.error('Plagiarism API Error:', {
                    status: apiResponse.status,
                    statusText: apiResponse.statusText,
                    body: errorBody,
                    url: plagiarismApiUrl
                });
                throw new Error(`API Error: ${apiResponse.status} ${apiResponse.statusText}. Response: ${errorBody}`);
            }

            const data = await apiResponse.json();
            
            // Ensure the original text is part of the data object for the UI
            if (!data.text) {
                data.text = textPayload;
            }
            
            chrome.storage.local.set({ [cacheKey]: data });
            updateUIAfterUniquenessCheck(data);
    
        } catch (error) {
            console.error('Error checking uniqueness:', error);
            const errorHtml = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
            if (valueContainerMeta) valueContainerMeta.innerHTML = errorHtml;
            if (valueContainerContent) valueContainerContent.innerHTML = errorHtml;
            
            // Показываем более подробную информацию об ошибке
            let errorMessage = 'Не удалось Plagiarism Che.';
            if (error.message.includes('403')) {
                errorMessage = 'Доступ запрещен. Возможно, превышены лимиты API или проблемы с сервером.';
            } else if (error.message.includes('429')) {
                errorMessage = 'Слишком много запросов. Попробуйте позже.';
            } else if (error.message.includes('500')) {
                errorMessage = 'Внутренняя ошибка сервера. Попробуйте позже.';
            }
            
            detailsContainer.innerHTML = `<div class="no-data">${errorMessage}</div>`;
        } finally {
            isUniquenessCheckInProgress = false;
        }
    }

    function updateUIAfterUniquenessCheck(data) {
        const valueContainerMeta = document.getElementById('uniquenessValueContainerMeta');
        const valueContainerContent = document.getElementById('uniquenessValueContainerContent');

        // Update metric
        let uniquenessHtml = '<span class="error-icon" title="Ошибка">⚠️</span>';
        if (data && data.result && typeof data.result.score !== 'undefined') {
            const score = data.result.score; // This is the plagiarism score
            const isCopyleaks = data.scanInformation && data.scanInformation.scanId;
            // For Winston API, score is plagiarism percentage, so uniqueness = 100 - score
            // For Copyleaks API, score is already uniqueness percentage
            const uniquenessScore = isCopyleaks ? score : (100 - score);
            let colorClass = 'score-red';
            if (uniquenessScore >= 95) {
                colorClass = 'score-green';
            } else if (uniquenessScore >= 65) {
                colorClass = 'score-yellow';
            }
            uniquenessHtml = `<span class="${colorClass}">${uniquenessScore.toFixed(0)}%</span>`;
        }
        
        if (valueContainerMeta) valueContainerMeta.innerHTML = uniquenessHtml;
        if (valueContainerContent) valueContainerContent.innerHTML = uniquenessHtml;

        // Update accordion content by calling displayUniquenessDetails
        displayUniquenessDetails(data);

        // Ensure accordion height is recalculated
        const accordionContent = document.getElementById('uniquenessAccordionContent');
        if (accordionContent && accordionContent.style.maxHeight) {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }
    }

    function displayUniquenessDetails(data) {
        const detailsContainer = document.getElementById('uniquenessDetailsContainer');
        if (!data || !data.result) {
            detailsContainer.innerHTML = '<div class="no-data">Нет данных для отображения.</div>';
            return;
        }

        const { result, sources, text } = data;
        const isCopyleaks = data.scanInformation && data.scanInformation.scanId;
        // For Winston API, score is plagiarism percentage, so uniqueness = 100 - score
        // For Copyleaks API, score is already uniqueness percentage
        const uniquenessScore = isCopyleaks ? result.score : (100 - result.score);
        const displayableSources = sources ? sources.filter(s => s.plagiarismWords > 1) : [];

        // Clear the container first
        detailsContainer.innerHTML = '';

        // 1. Build and append the summary
        const summaryHtml = `
            <div class="text-stats">
                <div class="meta-item">
                    <div class="meta-label">Проверка уникальности</div>
                    <div class="meta-value">
                        <div class="stat-item">
                            <div class="stat-value">${uniquenessScore.toFixed(0)}%</div>
                            <div class="stat-label">Plagiarism</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${result.textWordCounts || 0}</div>
                            <div class="stat-label">Words</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${result.totalPlagiarismWords || 0}</div>
                            <div class="stat-label">Совпадений</div>
                        </div>
                    </div>
                        </div>
                    </div>
        `;
        detailsContainer.innerHTML += summaryHtml;

        // 2. Build and append the table
        if (displayableSources.length > 0) {
            const linkIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.72"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.72-1.72"></path></svg>`;
            const eyeIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" class="eye-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
            
            let tableHtml = `
                <table class="uniqueness-table facts-table">
                    <thead>
                        <tr>
                            <th>Найдены совпадения</th>
                            <th>% совпадений</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
            `;
            displayableSources.forEach((source, index) => {
                const originalSourceIndex = sources.indexOf(source);
                const domain = new URL(source.url).hostname;
                const faviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=16`;
                
                const scanIdAttr = isCopyleaks ? `data-scan-id="${data.scanInformation.scanId}"` : '';
                const sourceIdAttr = isCopyleaks ? `data-source-id="${source.id}"` : '';
                const sourceTypeAttr = isCopyleaks ? 'data-source-type="copyleaks"' : 'data-source-type="winston"';

                // УWordsное форматирование для % совпадений
                let scoreClass = '';
                const scoreValue = parseFloat(source.score);
                if (scoreValue > 10) {
                    scoreClass = 'score-high'; // красный цвет для > 10%
                } else if (scoreValue >= 3) {
                    scoreClass = 'score-medium'; // желтый цвет для 3-10%
                }

                tableHtml += `
                    <tr data-source-index="${originalSourceIndex}" ${scanIdAttr} ${sourceIdAttr} ${sourceTypeAttr} class="${index === 0 ? 'active' : ''}">
                        <td>
                            <img src="${faviconUrl}" class="source-favicon" alt="favicon" width="16" height="16">
                            <span class="source-url-text">${source.url}</span>
                            <button class="open-source-link-btn" data-url="${source.url}" title="Открыть источник">
                                ${linkIconSvg}
                            </button>
                        </td>
                        <td class="${scoreClass}">${source.score}%</td>
                        <td class="status-icon-cell">
                            ${index === 0 ? eyeIconSvg : ''}
                        </td>
                    </tr>
                `;
            });
            tableHtml += `
                    </tbody>
                </table>
            `;
            detailsContainer.innerHTML += tableHtml;
        }
        
        // 3. Add the snippet container
        detailsContainer.innerHTML += `<div id="source-snippet-container"></div>`;

        // 4. Add the original text container
        const textContainerHtml = `
            <div class="original-text-container">
                <h4>Проверенный текст</h4>
                <div class="original-text-content" id="uniqueness-original-text">${text}</div>
            </div>
        `;
        detailsContainer.innerHTML += textContainerHtml;

        const eyeIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" class="eye-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;

        const renderSourceSnippet = (source) => {
            const snippetContainer = document.getElementById('source-snippet-container');
            if (!snippetContainer || !source) {
                if(snippetContainer) snippetContainer.innerHTML = '';
                return;
            }
            
            let snippetHtml = '<div class="source-snippet">';
            const domain = new URL(source.url).hostname;
            const faviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=16`;

            snippetHtml += `<div class="snippet-url-line">
                <img src="${faviconUrl}" class="snippet-favicon" alt="favicon">
                <span class="snippet-url">${source.url}</span>
            </div>`;
            
            if (source.title && source.title.toLowerCase() !== 'unknown') {
                let linkUrl = source.url;
                if (source.plagiarismFound && source.plagiarismFound.length > 0) {
                    const firstMatch = source.plagiarismFound[0].sequence;
                    if (firstMatch) {
                        const textForFragment = firstMatch.split(' ').slice(0, 5).join(' ');
                        linkUrl += `#:~:text=${encodeURIComponent(textForFragment)}`;
                    }
                }
                snippetHtml += `<h3 class="snippet-title"><a href="${linkUrl}" target="_blank">${source.title}</a></h3>`;
            }
    
            if (source.description && source.description.toLowerCase() !== 'unknown') {
                snippetHtml += `<p class="snippet-description">${source.description}</p>`;
            }
    
            const metaItems = [];
            if (source.publishedDate && String(source.publishedDate).toLowerCase() !== 'unknown') {
                metaItems.push(`<span>${source.publishedDate}</span>`);
            }
            if (source.score) {
                metaItems.push(`<span>${source.score}% совпадений</span>`);
            }
            if (source.plagiarismWords) {
                metaItems.push(`<span>${source.plagiarismWords} совпало Words</span>`);
            }
    
            if (metaItems.length > 0) {
                snippetHtml += `<div class="snippet-meta">${metaItems.join(' &middot; ')}</div>`;
            }
    
            snippetHtml += '</div>';
            snippetContainer.innerHTML = snippetHtml;
        };

        const highlightTextForSource = (source, text) => {
            const originalTextContainer = document.getElementById('uniqueness-original-text');
            if (!originalTextContainer) return;
            
            let highlightedText = text;
            if (source && source.plagiarismFound && source.plagiarismFound.length > 0) {
                const highlights = source.plagiarismFound.slice().sort((a, b) => b.startIndex - a.startIndex);
                
                highlights.forEach(h => {
                    const before = highlightedText.substring(0, h.startIndex);
                    const toHighlight = highlightedText.substring(h.startIndex, h.endIndex);
                    const after = highlightedText.substring(h.endIndex);
                    highlightedText = `${before}<mark>${toHighlight}</mark>${after}`;
                });
            }
            
            originalTextContainer.innerHTML = highlightedText;

            const firstHighlight = originalTextContainer.querySelector('mark');
            if (firstHighlight) {
                const containerRect = originalTextContainer.getBoundingClientRect();
                const highlightRect = firstHighlight.getBoundingClientRect();
                const scrollTop = highlightRect.top - containerRect.top + originalTextContainer.scrollTop - 50; // 50px for padding
                originalTextContainer.scrollTo({ top: scrollTop, behavior: 'smooth' });
            }
        };

        if (displayableSources.length > 0) {
            highlightTextForSource(displayableSources[0], text);
            renderSourceSnippet(displayableSources[0]);
        }

        detailsContainer.querySelectorAll('.open-source-link-btn').forEach(button => {
            button.addEventListener('click', (e) => {
                e.stopPropagation();
                window.open(button.dataset.url, '_blank');
            });
        });

        const tableRows = detailsContainer.querySelectorAll('.uniqueness-table tbody tr');
        tableRows.forEach(row => {
            row.addEventListener('click', () => {
                handleSourceRowSelection(row, sources, text);
            });
        });

        const activeRow = detailsContainer.querySelector('.uniqueness-table tbody tr.active');
        if (activeRow) {
            handleSourceRowSelection(activeRow, sources, text);
        }
    }

    async function handleAiCheck(forceRefresh = false) {
        if (isAiCheckInProgress) {
            console.log('AI check already in progress. Skipping new request.');
            return;
        }

        isAiCheckInProgress = true;
        const valueContainerMeta = document.getElementById('humanScoreValueContainerMeta');
        const valueContainerContent = document.getElementById('humanScoreValueContainerContent');
        const detailsContainer = document.getElementById('aiDetectionDetailsContainer');
        
        if (valueContainerMeta) valueContainerMeta.innerHTML = '<div class="loader-small"></div>';
        if (valueContainerContent) valueContainerContent.innerHTML = '<div class="loader-small"></div>';
        detailsContainer.innerHTML = '<div class="loader">Проверка на ИИ...</div>';

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const cacheKey = `ai_cache_${tab.url}`;

        try {
            if (!forceRefresh) {
                const cachedData = await getFromStorage(cacheKey);
                if (cachedData) {
                    console.log('Loading AI data from cache.');
                    updateUIAfterAiCheck(cachedData);
                    return;
                }
            }
            
            const textResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });
            const pageTitle = metadataCache ? metadataCache.title : '';
            const textPayload = pageTitle ? `${pageTitle}\n\n${textResponse.text}` : textResponse.text;

            const requestBody = {
                text: textPayload,
                sandbox: false,
                explain: true,
                sensitivity: 2
            };

            const apiResponse = await fetch('https://chrome-external-api.onrender.com/copyleaks/writer-detector', {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'X-Proxy-API-Key': 'BONUS300FREESPINS',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            if (!apiResponse.ok) {
                const errorBody = await apiResponse.text();
                console.error('AI Detection API Error:', {
                    status: apiResponse.status,
                    statusText: apiResponse.statusText,
                    body: errorBody,
                    url: apiResponse.url
                });
                throw new Error(`API Error: ${apiResponse.status} ${apiResponse.statusText}. Response: ${errorBody}`);
            }

            const data = await apiResponse.json();
            
            // Сохраняем исходный текст в данных для использования в generateHighlightedText
            data.originalText = textPayload;
            
            chrome.storage.local.set({ [cacheKey]: data });
            updateUIAfterAiCheck(data);

        } catch (error) {
            console.error('Error checking AI content:', error);
            const errorHtml = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
            if (valueContainerMeta) valueContainerMeta.innerHTML = errorHtml;
            if (valueContainerContent) valueContainerContent.innerHTML = errorHtml;
            
            // Показываем более подробную информацию об ошибке
            let errorMessage = 'Не удалось проверить на ИИ.';
            if (error.message.includes('403')) {
                errorMessage = 'Доступ запрещен. Возможно, превышены лимиты API или проблемы с сервером.';
            } else if (error.message.includes('429')) {
                errorMessage = 'Слишком много запросов. Попробуйте позже.';
            } else if (error.message.includes('500')) {
                errorMessage = 'Внутренняя ошибка сервера. Попробуйте позже.';
            }
            
            detailsContainer.innerHTML = `<div class="no-data">${errorMessage}</div>`;
        } finally {
            isAiCheckInProgress = false;
        }
    }

    function updateUIAfterAiCheck(data) {
        const valueContainerMeta = document.getElementById('humanScoreValueContainerMeta');
        const valueContainerContent = document.getElementById('humanScoreValueContainerContent');

        let humanScoreHtml = '<span class="error-icon" title="Ошибка">⚠️</span>';
        if (data && data.summary) {
            const humanScore = Math.round(data.summary.human * 100);
            let colorClass = 'score-red';
            if (humanScore > 75) {
                colorClass = 'score-green';
            } else if (humanScore > 50) {
                colorClass = 'score-yellow';
            }
            humanScoreHtml = `<span class="${colorClass}">${humanScore}%</span>`;
        }
        
        if (valueContainerMeta) valueContainerMeta.innerHTML = humanScoreHtml;
        if (valueContainerContent) valueContainerContent.innerHTML = humanScoreHtml;

        displayAiDetectionDetails(data);

        const accordionContent = document.getElementById('aiAccordionContent');
        if (accordionContent && accordionContent.style.maxHeight) {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }
    }

    function displayAiDetectionDetails(data) {
        const detailsContainer = document.getElementById('aiDetectionDetailsContainer');
        if (!data) {
            detailsContainer.innerHTML = '<div class="no-data">Нет данных для отображения.</div>';
            return;
        }

        const { summary, results, explain, scannedDocument } = data;

        if (!summary || !results) {
            detailsContainer.innerHTML = '<div class="no-data">Неверный формат данных.</div>';
            return;
        }

        const humanScore = Math.round(summary.human * 100);
        const aiScore = Math.round(summary.ai * 100);
        const totalWords = scannedDocument?.totalWords || 0;
        const modelVersion = data.modelVersion || 'Unknown';

        let detailsHtml = `
            <div class="text-stats ai-summary">
                <div class="meta-item">
                    <div class="meta-label">Результаты анализа</div>
                    <div class="meta-value">
                        <div class="stat-item">
                            <div class="stat-value">${humanScore}%</div>
                            <div class="stat-label">Human Score</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${aiScore}%</div>
                            <div class="stat-label">AI Score</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${totalWords}</div>
                            <div class="stat-label">Words</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${modelVersion}</div>
                            <div class="stat-label">Модель</div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Добавляем анализированный текст с выделением AI частей
        if (results && results.length > 0) {
            detailsHtml += `
                <div class="ai-text-analysis">
                    <div class="ai-text-header">
                        <h4>Анализ текста</h4>
                        <div class="ai-legend">
                            <span class="ai-legend-item">
                                <span class="ai-legend-marker ai-text-high"></span>
                                Высокая вероятность AI (ratio > 20)
                            </span>
                            <span class="ai-legend-item">
                                <span class="ai-legend-marker ai-text-medium"></span>
                                Средняя вероятность AI (ratio 5-20)
                            </span>
                            <span class="ai-legend-item">
                                <span class="ai-legend-marker ai-text-low"></span>
                                Низкая вероятность AI (ratio < 5)
                            </span>
                        </div>
                    </div>
                    <div class="ai-text-content" id="aiTextContent">
                        ${generateHighlightedText(data)}
                    </div>
                </div>
            `;
        }

        detailsContainer.innerHTML = detailsHtml;

        // Добавляем обработчики событий для тултипов
        setupTooltips();
    }

    function generateHighlightedText(data) {
        const { results, explain } = data;
        
        // Получаем исходный текст из запроса
        const originalText = data.originalText || '';
        
        if (!originalText) {
            return '<div class="no-data">Текст не найден.</div>';
        }

        // Создаем массив для хранения выделений AI фраз из explain.patterns
        const aiPhrases = [];
        
        // Обрабатываем AI фразы из explain.patterns
        if (explain && explain.patterns && explain.patterns.text && explain.patterns.text.chars) {
            const { starts, lengths } = explain.patterns.text.chars;
            const { aiCount, humanCount, proportion } = explain.patterns.statistics;
            
            console.log('AI Patterns found:', {
                starts: starts?.length || 0,
                lengths: lengths?.length || 0,
                aiCount: aiCount?.length || 0,
                humanCount: humanCount?.length || 0,
                proportion: proportion?.length || 0
            });
            
            if (starts && lengths && aiCount && humanCount && proportion) {
                starts.forEach((start, index) => {
                    const length = lengths[index];
                    const aiFreq = aiCount[index] || 0;
                    const humanFreq = humanCount[index] || 0;
                    const proportionValue = proportion[index] || 0;
                    
                    // Пропускаем фразы с некорректными данными
                    if (start < 0 || length <= 0 || start + length > originalText.length) {
                        console.warn('Skipping invalid phrase:', { start, length, textLength: originalText.length });
                        return;
                    }
                    
                    // Определяем интенсивность на основе proportion (отношение AI к Human)
                    let intensityClass = 'ai-text-low';
                    if (proportionValue > 20) {
                        intensityClass = 'ai-text-high';
                    } else if (proportionValue > 5) {
                        intensityClass = 'ai-text-medium';
                    }
                    
                    const phraseText = originalText.substring(start, start + length);
                    
                    aiPhrases.push({
                        start: start,
                        end: start + length,
                        aiCount: aiFreq,
                        humanCount: humanFreq,
                        proportion: proportionValue,
                        intensityClass: intensityClass,
                        text: phraseText
                    });
                });
                
                console.log('Processed AI phrases:', aiPhrases.length);
            }
        } else {
            console.warn('No explain.patterns data found');
        }

        // Если нет AI фраз, возвращаем обычный текст
        if (aiPhrases.length === 0) {
            return escapeHtml(originalText);
        }

        // Сортируем фразы по позиции
        aiPhrases.sort((a, b) => a.start - b.start);
        
        // Создаем HTML с выделениями
        let highlightedText = '';
        let currentPos = 0;
        
        aiPhrases.forEach((phrase, index) => {
            // Добавляем текст до выделения
            if (phrase.start > currentPos) {
                highlightedText += escapeHtml(originalText.substring(currentPos, phrase.start));
            }
            
            // Пропускаем, если фраза перекрывается с предыдущей
            if (phrase.start < currentPos) {
                console.warn(`Skipping overlapping phrase at index ${index}:`, phrase);
                return;
            }
            
            // Создаем тултип с информацией о частоте встречаемости
            const tooltipContent = `AI частота: ${phrase.aiCount.toFixed(1)} | Human частота: ${phrase.humanCount.toFixed(1)} | Отношение: ${phrase.proportion.toFixed(1)}`;
            
            // Добавляем выделенный текст
            const highlightedContent = escapeHtml(phrase.text);
            highlightedText += `<span class="ai-highlight ${phrase.intensityClass}" data-tooltip="${tooltipContent}" title="${tooltipContent}">${highlightedContent}</span>`;
            
            currentPos = phrase.end;
        });
        
        // Добавляем оставшийся текст
        if (currentPos < originalText.length) {
            highlightedText += escapeHtml(originalText.substring(currentPos));
        }
        
        return highlightedText;
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function setupTooltips() {
        const tooltipElements = document.querySelectorAll('[data-tooltip]');
        
        tooltipElements.forEach(element => {
            // Удаляем старые обработчики, если они есть
            element.removeEventListener('mouseenter', showTooltip);
            element.removeEventListener('mouseleave', hideTooltip);
            
            // Добавляем новые обработчики
            element.addEventListener('mouseenter', showTooltip);
            element.addEventListener('mouseleave', hideTooltip);
        });
    }

    function showTooltip(event) {
        const element = event.target;
        const tooltipText = element.getAttribute('data-tooltip');
        
        if (!tooltipText) return;
        
        // Удаляем существующий тултип, если он есть
        hideTooltip(event);
        
        // Создаем тултип
        const tooltip = document.createElement('div');
        tooltip.className = 'ai-tooltip';
        tooltip.innerHTML = tooltipText.replace(/\|/g, '<br>'); // Разделяем строки
        
        // Добавляем тултип в документ
        document.body.appendChild(tooltip);
        
        // Позиционируем тултип
        const rect = element.getBoundingClientRect();
        const tooltipRect = tooltip.getBoundingClientRect();
        
        // Определяем позицию (сверху или снизу)
        let top = rect.top - tooltipRect.height - 10;
        if (top < 0) {
            top = rect.bottom + 10;
        }
        
        // Определяем горизонтальную позицию
        let left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
        if (left < 0) {
            left = 10;
        } else if (left + tooltipRect.width > window.innerWidth) {
            left = window.innerWidth - tooltipRect.width - 10;
        }
        
        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
        
        // Сохраняем ссылку на тултип
        element._tooltip = tooltip;
    }

    function hideTooltip(event) {
        const element = event.target;
        if (element._tooltip) {
            try {
                document.body.removeChild(element._tooltip);
            } catch (e) {
                // Игнорируем ошибки, если элемент уже удален
            }
            element._tooltip = null;
        }
    }

    let uniquenessDataInitialized = false;
    function initializeUniquenessAccordion() {
        const accordionHeader = document.querySelector('#uniquenessAccordionContent').previousElementSibling;
        const content = document.getElementById('uniquenessAccordionContent');
        const icon = accordionHeader.querySelector('.accordion-icon');

        accordionHeader.addEventListener('click', async () => {
            if (content.style.maxHeight) {
                content.style.maxHeight = null;
                icon.textContent = '▼';
            } else {
                icon.textContent = '▲';
                
                if (isUniquenessCheckInProgress) {
                    document.getElementById('uniquenessDetailsContainer').innerHTML = '<div class="loader">Идет проверка уникальности... Это может занять некоторое время</div>';
                    content.style.maxHeight = content.scrollHeight + "px";
                    return;
                }

                if (!uniquenessDataInitialized) {
                    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                    const cacheKey = `uniqueness_cache_${tab.url}`;
                    const cachedData = await getFromStorage(cacheKey);
                    const detailsContainer = document.getElementById('uniquenessDetailsContainer');

                    if (cachedData) {
                        displayUniquenessDetails(cachedData);
                        if (!accordionHeader.querySelector('#refreshUniquenessButton')) {
                            addRefreshButton(accordionHeader, 'uniqueness');
                        }
                    } else {
                        detailsContainer.innerHTML = '<div class="loader">Идет проверка уникальности... Это может занять некоторое время</div>';
                        content.style.maxHeight = '100px'; // Initial height for loader
                        await handleUniquenessCheck(false);
                    }
                    uniquenessDataInitialized = true;
                }
                content.style.maxHeight = content.scrollHeight + "px";
            }
        });
    }

    function addRefreshButton(header, type) {
        const buttonId = `refresh${type.charAt(0).toUpperCase() + type.slice(1)}Button`;
        const button = document.createElement('button');
        button.id = buttonId;
        button.className = 'action-button-header';
        button.title = 'Force refresh data from API';
        button.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M23 4v6h-6"></path>
                <path d="M1 20v-6h6"></path>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
        `;
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            if (type === 'uniqueness') {
                handleUniquenessCheck(true);
            } else if (type === 'topics') {
                fetchAndDisplayTopics(true);
            }
        });
        header.appendChild(button);
    }

    function formatJsonLd(jsonLd) {
        if (!jsonLd) return '';
        
        // Remove formatted property if it exists
        const cleanJsonLd = Array.isArray(jsonLd) 
            ? jsonLd.map(item => {
                const { formatted, ...rest } = item;
                return rest;
            })
            : (() => {
                const { formatted, ...rest } = jsonLd;
                return rest;
            })();

        return JSON.stringify(cleanJsonLd, null, 2);
    }

    function displayJsonLd(jsonLd) {
        const jsonLdContainer = document.getElementById('jsonLdContainer');
        if (!jsonLd || (Array.isArray(jsonLd) && jsonLd.length === 0)) {
            jsonLdContainer.innerHTML = '<div class="no-data">JSON-LD разметка отсутствует</div>';
            return;
        }

        const jsonLdArray = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
        
        // Create JSON-LD blocks
        const jsonLdBlocks = document.createElement('div');
        jsonLdArray.forEach((item, index) => {
            const block = document.createElement('div');
            block.className = 'jsonld-block';
            
            const data = document.createElement('pre');
            data.className = 'jsonld-data';
            
            // Форматируем JSON с подсветкой
            const formattedJson = formatJsonLd(item);
            const lines = formattedJson.split('\n');
            let currentType = null;
            let inTypeArray = false;
            
            const highlightedLines = lines.map((line, lineIndex) => {
                // Проверяем начало массива @type
                if (line.includes('"@type": [')) {
                    inTypeArray = true;
                    currentType = null;
                }
                // Проверяем конец массива @type
                else if (line.includes(']') && inTypeArray) {
                    inTypeArray = false;
                    currentType = null;
                }
                // Если мы внутри массива @type, извлекаем тип
                else if (inTypeArray) {
                    const typeMatch = line.match(/"([^"]+)"/);
                    if (typeMatch) {
                        currentType = typeMatch[1];
                    }
                }
                // Проверяем одиночное значение @type
                else if (line.includes('"@type":')) {
                    const typeMatch = line.match(/"@type":\s*"([^"]+)"/);
                    if (typeMatch) {
                        currentType = typeMatch[1];
                    }
                }
                
                // Подсветка ключей
                line = line.replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>');
                
                // Подсветка строковых значений
                line = line.replace(/: "([^"]*)"/g, ': <span class="json-string">"$1"</span>');
                
                // Подсветка чисел
                line = line.replace(/: (\d+)/g, ': <span class="json-number">$1</span>');
                
                // Подсветка булевых значений
                line = line.replace(/: (true|false)/g, ': <span class="json-boolean">$1</span>');
                
                // Подсветка null
                line = line.replace(/: null/g, ': <span class="json-null">null</span>');
                
                // Добавляем data-type если есть текущий тип
                if (currentType) {
                    return `<span class="jsonld-line" data-type="${currentType}">${line}</span>`;
                }
                
                return `<span class="jsonld-line">${line}</span>`;
            });
            
            data.innerHTML = highlightedLines.join('');
            block.appendChild(data);
            jsonLdBlocks.appendChild(block);
        });
        
        // Clear and update container
        jsonLdContainer.innerHTML = '';
        jsonLdContainer.appendChild(jsonLdBlocks);
    }

    // Функция для загрузки robots.txt и анализа индексации
    async function loadRobotsTxt() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const url = new URL(tab.url);
            const robotsUrl = `${url.protocol}//${url.hostname}/robots.txt`;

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
                const canonicalLink = makeUrlClickable(metadata.canonical);
                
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
                            if (disallowUserAgent && disallowUserAgent !== '*') {
                                ruleText += ` для ${disallowUserAgent}`;
                            }
                            ruleText += ')';
                        }
                        robotsTxtStatus.textContent = ruleText;
                    } else {
                        robotsTxtStatus.textContent = 'Страница разрешена к индексации в robots.txt';
                    }
                }
            } catch (error) {
                console.error('Error loading robots.txt:', error);
                const robotsText = document.getElementById('robotsText');
                robotsText.innerHTML = '<div class="no-data">Ошибка при загрузке robots.txt</div>';
                const robotsTxtStatus = document.getElementById('robotsTxtStatus');
                robotsTxtStatus.className = 'indexability-status warning';
                robotsTxtStatus.textContent = 'Не удалось загрузить robots.txt';
            }

            // Обновляем общий статус индексации
            const overallStatus = document.getElementById('overallIndexabilityStatus');
            if (hasNoindex || isDisallowed) {
                overallStatus.textContent = 'Страница недоступна для индексации';
                overallStatus.className = 'indexability-status not-indexable';
                
                // Добавляем иконку уведомления в название таба "Индексация"
                const indexabilityTab = document.querySelector('button[data-tab="indexability"]');
                if (indexabilityTab) {
                    // Проверяем, есть ли уже иконка
                    let notificationIcon = indexabilityTab.querySelector('.tab-notification');
                    if (!notificationIcon) {
                        notificationIcon = document.createElement('span');
                        notificationIcon.className = 'tab-notification';
                        notificationIcon.innerHTML = '!';
                        notificationIcon.title = 'Страница недоступна для индексации';
                        indexabilityTab.appendChild(notificationIcon);
                    }
                }
            } else {
                overallStatus.textContent = 'Страница доступна для индексации';
                overallStatus.className = 'indexability-status indexable';
                
                // Удаляем иконку уведомления из названия таба "Индексация", если она есть
                const indexabilityTab = document.querySelector('button[data-tab="indexability"]');
                if (indexabilityTab) {
                    const notificationIcon = indexabilityTab.querySelector('.tab-notification');
                    if (notificationIcon) {
                        notificationIcon.remove();
                    }
                }
            }

        } catch (error) {
            console.error('Error loading indexability data:', error);
            const robotsText = document.getElementById('robotsText');
            robotsText.innerHTML = '<div class="no-data">Ошибка при загрузке данных</div>';
        }
    }

    // Функция для проверки, запрещен ли URL правилами robots.txt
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
        
        // Структура для хранения правил
        const rules = {
            '*': { allow: [], disallow: [] }, // Правила для всех роботов
            'googlebot': { allow: [], disallow: [] }, // Правила для Google
            'yandexbot': { allow: [], disallow: [] }, // Правила для Yandex
            'bingbot': { allow: [], disallow: [] } // Правила для Bing
        };
        
        let currentUserAgent = '*';
        
        // Парсим правила
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            if (line.startsWith('user-agent:')) {
                const userAgent = line.substring('user-agent:'.length).trim();
                // Проверяем, является ли это одним из известных роботов
                if (userAgent === '*' || 
                    userAgent === 'googlebot' || 
                    userAgent === 'yandexbot' || 
                    userAgent === 'bingbot') {
                    currentUserAgent = userAgent;
                }
            } else if (line.startsWith('allow:')) {
                const pattern = line.substring('allow:'.length).trim();
                if (pattern) {
                    rules[currentUserAgent].allow.push(pattern);
                }
            } else if (line.startsWith('disallow:')) {
                const pattern = line.substring('disallow:'.length).trim();
                if (pattern) {
                    rules[currentUserAgent].disallow.push(pattern);
                }
            }
        }
        
        // Функция для проверки соответствия пути паттерну
        function matchesPattern(path, pattern) {
            // Обработка специальных Characters в паттерне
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
        
        // Проверяем правила для всех роботов
        const checkRules = (userAgent) => {
            const agentRules = rules[userAgent];
            
            // Сначала проверяем правила Allow (они имеют приоритет)
            for (const allowPattern of agentRules.allow) {
                if (matchesPattern(fullPath, allowPattern)) {
                    return { isDisallowed: false, rule: null }; // URL разрешен
                }
            }
            
            // Затем проверяем правила Disallow
            for (const disallowPattern of agentRules.disallow) {
                if (matchesPattern(fullPath, disallowPattern)) {
                    return { isDisallowed: true, rule: `Disallow: ${disallowPattern}`, userAgent: userAgent }; // URL запрещен
                }
            }
            
            return { isDisallowed: false, rule: null }; // По умолчанию URL разрешен
        };
        
        // Проверяем правила в порядке приоритета
        // 1. Сначала проверяем правила для конкретного робота
        const googlebotResult = checkRules('googlebot');
        if (googlebotResult.isDisallowed) return googlebotResult;
        
        const yandexbotResult = checkRules('yandexbot');
        if (yandexbotResult.isDisallowed) return yandexbotResult;
        
        const bingbotResult = checkRules('bingbot');
        if (bingbotResult.isDisallowed) return bingbotResult;
        
        // 2. Затем проверяем общие правила
        return checkRules('*');
    }

    // Function to load backlinks data
    async function loadBacklinks() {
        const backlinksButton = document.getElementById('analyzeBacklinksButton');
        if (!backlinksButton) {
            console.error('Backlinks button not found');
            return;
        }
        
        backlinksButton.disabled = true;
        backlinksButton.textContent = 'Загрузка...';

        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            await ensureContentScriptLoaded(tab.id);
            
            // Проверяем, были ли уже загружены скрипты
            try {
                const [{ result: isScriptLoaded }] = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: () => !!window.getBacklinksData
                });
                console.log('Script loaded check:', isScriptLoaded);

                if (!isScriptLoaded) {
                    console.log('Injecting scripts...');
                    await chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: ['dataforseo.js']
                    });
                    console.log('Scripts injected successfully');
                }
            } catch (scriptError) {
                console.error('Error checking/injecting scripts:', scriptError);
                throw new Error('Ошибка при загрузке скриптов: ' + scriptError.message);
            }

            console.log('Sending message to content script...');
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getBacklinks' });
            console.log('Response received:', response);

            if (!response) {
                throw new Error('Не получен ответ от скрипта');
            }

            if (response.error) {
                throw new Error(response.error);
            }

            const backlinks = response.backlinks;
            if (!backlinks) {
                throw new Error('Не удалось получить данные о ссылках');
            }

            // Показываем результаты
            backlinksResultsDiv.classList.remove('hidden');

            // Обновляем статистику
            const statsElements = {
                totalBacklinks: document.getElementById('totalBacklinks'),
                uniqueDomains: document.getElementById('uniqueDomains'),
                dofollowCount: document.getElementById('dofollowCount'),
                nofollowCount: document.getElementById('nofollowCount'),
                rankValue: document.getElementById('rankValue'),
                spamScoreValue: document.getElementById('spamScoreValue'),
                firstSeenValue: document.getElementById('firstSeenValue'),
                referringPagesValue: document.getElementById('referringPagesValue'),
                brokenBacklinksValue: document.getElementById('brokenBacklinksValue'),
                internalLinksValue: document.getElementById('internalLinksValue'),
                externalLinksValue: document.getElementById('externalLinksValue')
            };

            // Проверяем наличие всех элементов перед обновлением
            Object.entries(statsElements).forEach(([key, element]) => {
                if (element) {
                    console.log(`Updating ${key} with value:`, backlinks[key]);
                    switch (key) {
                        case 'totalBacklinks':
                            element.textContent = backlinks.total || 0;
                            break;
                        case 'uniqueDomains':
                            element.textContent = backlinks.uniqueDomains || 0;
                            break;
                        case 'dofollowCount':
                            element.textContent = backlinks.dofollow || 0;
                            break;
                        case 'nofollowCount':
                            element.textContent = backlinks.nofollow || 0;
                            break;
                        case 'rankValue':
                            element.textContent = backlinks.rank || 0;
                            break;
                        case 'spamScoreValue':
                            element.textContent = backlinks.spamScore || 0;
                            break;
                        case 'firstSeenValue':
                            element.textContent = backlinks.firstSeen || 'Н/Д';
                            break;
                        case 'referringPagesValue':
                            element.textContent = backlinks.referringPages || 0;
                            break;
                        case 'brokenBacklinksValue':
                            element.textContent = backlinks.brokenBacklinks || 0;
                            break;
                        case 'internalLinksValue':
                            element.textContent = backlinks.internalLinks || 0;
                            break;
                        case 'externalLinksValue':
                            element.textContent = backlinks.externalLinks || 0;
                            break;
                    }
                } else {
                    console.error(`Element not found: ${key}`);
                }
            });

            // Обновляем платформы
            const platformTypesContainer = document.getElementById('platformTypesContent');
            if (platformTypesContainer) {
                platformTypesContainer.innerHTML = '';
                console.log('Updating platform types:', backlinks.platformTypes);
                Object.entries(backlinks.platformTypes || {}).forEach(([platform, count]) => {
                    const platformItem = document.createElement('div');
                    platformItem.className = 'platform-item';
                    platformItem.innerHTML = `
                        <span class="platform-name">${platform}</span>
                        <span class="platform-count">${count}</span>
                    `;
                    platformTypesContainer.appendChild(platformItem);
                });
            }

            // Обновляем семантическое расположение
            const semanticLocationsContainer = document.getElementById('semanticLocationsContent');
            if (semanticLocationsContainer) {
                semanticLocationsContainer.innerHTML = '';
                console.log('Updating semantic locations:', backlinks.semanticLocations);
                Object.entries(backlinks.semanticLocations || {}).forEach(([location, count]) => {
                    const locationItem = document.createElement('div');
                    locationItem.className = 'location-item';
                    locationItem.innerHTML = `
                        <span class="location-name">${location}</span>
                        <span class="location-count">${count}</span>
                    `;
                    semanticLocationsContainer.appendChild(locationItem);
                });
            }

            // Обновляем географическое распределение
            const countriesContainer = document.getElementById('countriesContent');
            if (countriesContainer) {
                countriesContainer.innerHTML = '';
                console.log('Updating countries:', backlinks.countries);
                Object.entries(backlinks.countries || {}).forEach(([country, count]) => {
                    const countryItem = document.createElement('div');
                    countryItem.className = 'country-item';
                    countryItem.innerHTML = `
                        <span class="country-name">${country}</span>
                        <span class="country-count">${count}</span>
                    `;
                    countriesContainer.appendChild(countryItem);
                });
            }

        } catch (error) {
            console.error('Error loading backlinks:', error);
            alert('Ошибка при загрузке ссылок: ' + error.message);
        } finally {
            backlinksButton.disabled = false;
            backlinksButton.textContent = 'Анализ ссылок';
        }
    }

    // Add event listeners
    if (loadRobotsButton) {
        loadRobotsButton.addEventListener('click', loadRobotsTxt);
    }
    
    if (analyzeBacklinksButton) {
        analyzeBacklinksButton.addEventListener('click', loadBacklinks);
    }

    function highlightJsonLdLine(schemaType) {
        const jsonLdBlocks = document.querySelectorAll('.jsonld-block');
        jsonLdBlocks.forEach(block => {
            const lines = block.querySelectorAll('.jsonld-line');
            lines.forEach(line => {
                // Проверяем, содержит ли строка @type и искомый тип
                const lineText = line.textContent.trim();
                if (lineText.includes('"@type"') && lineText.includes(schemaType)) {
                    // Проверяем, является ли значение массивом
                    const typeValueMatch = lineText.match(/"@type"\s*:\s*\[([^\]]+)\]/);
                    if (typeValueMatch) {
                        const types = typeValueMatch[1].split(',').map(t => t.trim().replace(/"/g, ''));
                        if (types.includes(schemaType)) {
                            line.classList.add('highlighted');
                        } else {
                            line.classList.remove('highlighted');
                        }
                    } else {
                        // Если это не массив, проверяем точное совпадение
                        if (lineText.includes(`"${schemaType}"`)) {
                            line.classList.add('highlighted');
                        } else {
                            line.classList.remove('highlighted');
                        }
                    }
                } else {
                    line.classList.remove('highlighted');
                }
            });
        });
    }

    function getHreflangDescription(lang) {
        const langMap = {
            'en': 'English',
            'ru': 'Russian',
            'de': 'German',
            'fr': 'French',
            'es': 'Spanish',
            'it': 'Italian',
            'pt': 'Portuguese',
            'nl': 'Dutch',
            'pl': 'Polish',
            'uk': 'Ukrainian',
            'tr': 'Turkish',
            'ar': 'Arabic',
            'ja': 'Japanese',
            'zh': 'Chinese',
            'ko': 'Korean',
            'vi': 'Vietnamese',
            'th': 'Thai',
            'id': 'Indonesian',
            'ms': 'Malay',
            'hi': 'Hindi',
            'bn': 'Bengali',
            'fa': 'Persian',
            'he': 'Hebrew',
            'sv': 'Swedish',
            'da': 'Danish',
            'fi': 'Finnish',
            'no': 'Norwegian',
            'cs': 'Czech',
            'sk': 'Slovak',
            'hu': 'Hungarian',
            'ro': 'Romanian',
            'bg': 'Bulgarian',
            'el': 'Greek',
            'ca': 'Catalan'
        };

        const countryMap = {
            'GB': 'United Kingdom',
            'US': 'United States',
            'RU': 'Russia',
            'DE': 'Germany',
            'FR': 'France',
            'ES': 'Spain',
            'IT': 'Italy',
            'PT': 'Portugal',
            'NL': 'Netherlands',
            'PL': 'Poland',
            'UA': 'Ukraine',
            'TR': 'Turkey',
            'SA': 'Saudi Arabia',
            'JP': 'Japan',
            'CN': 'China',
            'KR': 'South Korea',
            'SG': 'Singapore',
            'MY': 'Malaysia',
            'ID': 'Indonesia',
            'TH': 'Thailand',
            'VN': 'Vietnam',
            'IN': 'India',
            'PH': 'Philippines',
            'AU': 'Australia',
            'NZ': 'New Zealand',
            'CA': 'Canada',
            'MX': 'Mexico',
            'BR': 'Brazil',
            'AR': 'Argentina',
            'CL': 'Chile',
            'CO': 'Colombia',
            'PE': 'Peru',
            'VE': 'Venezuela',
            'AE': 'United Arab Emirates',
            'EG': 'Egypt',
            'ZA': 'South Africa',
            'IL': 'Israel',
            'SE': 'Sweden',
            'NO': 'Norway',
            'DK': 'Denmark',
            'FI': 'Finland',
            'IE': 'Ireland',
            'BE': 'Belgium',
            'CH': 'Switzerland',
            'AT': 'Austria',
            'CZ': 'Czech Republic',
            'HU': 'Hungary',
            'GR': 'Greece',
            'RO': 'Romania',
            'BG': 'Bulgaria',
            'HR': 'Croatia',
            'RS': 'Serbia',
            'SK': 'Slovakia',
            'SI': 'Slovenia',
            'EE': 'Estonia',
            'LV': 'Latvia',
            'LT': 'Lithuania',
            'BY': 'Belarus',
            'MD': 'Moldova',
            'AM': 'Armenia',
            'AZ': 'Azerbaijan',
            'GE': 'Georgia',
            'KZ': 'Kazakhstan',
            'UZ': 'Uzbekistan',
            'TW': 'Taiwan',
            'HK': 'Hong Kong',
            'MO': 'Macau',
            'BD': 'Bangladesh',
            'PK': 'Pakistan',
            'LK': 'Sri Lanka',
            'MM': 'Myanmar',
            'KH': 'Cambodia',
            'LA': 'Laos',
            'BN': 'Brunei',
            'TL': 'East Timor',
            'NP': 'Nepal',
            'BT': 'Bhutan',
            'MV': 'Maldives'
        };

        const parts = lang.split('-');
        const language = parts[0].toLowerCase();
        const country = parts[1] ? parts[1].toUpperCase() : null;

        const languageName = langMap[language] || language;
        const countryName = country ? countryMap[country] || country : null;

        if (countryName) {
            return `URL для ${languageName} версии страницы в ${countryName}`;
        } else {
            return `URL для ${languageName} версии страницы`;
        }
    }

    // Функция для загрузки информации о редиректах
    function loadRedirects() {
        console.log('Loading redirects...');
        chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
            if (!tabs || !tabs[0]) {
                console.error('No active tab found');
                return;
            }
            
            const activeTab = tabs[0];
            console.log('Current tab:', activeTab);
            
            chrome.runtime.sendMessage({ 
                type: 'getRedirects',
                tabId: activeTab.id 
            }, function(response) {
                console.log('Redirects response:', response);
                const redirectsList = document.getElementById('redirectsList');
                const totalRedirectsValue = document.getElementById('totalRedirectsValue');
                const redirectChainValue = document.getElementById('redirectChainValue');
                const statusTab = document.querySelector('button[data-tab="redirects"]');

                if (!redirectsList || !totalRedirectsValue || !redirectChainValue || !statusTab) {
                    console.error('Required elements not found in DOM');
                    return;
                }

                // Проверяем, есть ли редиректы
                const hasRedirects = response && 
                                   response.redirects && 
                                   Array.isArray(response.redirects) && 
                                   response.redirects.length > 0;

                // Если нет редиректов, показываем информацию о текущем URL
                if (!hasRedirects) {
                    // Создаем контейнер для информации о текущем URL
                    const currentUrlContainer = document.createElement('div');
                    currentUrlContainer.className = 'redirect-chain';
                    
                    // Добавляем заголовок
                    const chainHeader = document.createElement('div');
                    chainHeader.className = 'redirect-chain-header';
                    
                    const chainTitle = document.createElement('div');
                    chainTitle.className = 'redirect-chain-title';
                    chainTitle.textContent = 'Текущий URL';
                    
                    const chainStats = document.createElement('div');
                    chainStats.className = 'redirect-chain-stats';
                    chainStats.textContent = `Статус: ${response.currentUrlStatus || '200'} • ${new Date().toLocaleTimeString()}`;
                    
                    chainHeader.appendChild(chainTitle);
                    chainHeader.appendChild(chainStats);
                    currentUrlContainer.appendChild(chainHeader);

                    // Создаем элемент для текущего URL
                    const redirectItem = document.createElement('div');
                    redirectItem.className = 'redirect-item vertical';
                    
                    // Добавляем контейнер для текущего URL
                    addUrlContainer(
                        redirectItem, 
                        activeTab.url, 
                        response.currentUrlStatus || '200', 
                        response.currentUrlHeaders || [], 
                        0
                    );
                    
                    // Добавляем класс для текущего URL
                    redirectItem.classList.add('final-url');
                    
                    currentUrlContainer.appendChild(redirectItem);
                    redirectsList.innerHTML = '';
                    redirectsList.appendChild(currentUrlContainer);
                    
                    // Обновляем статистику
                    totalRedirectsValue.textContent = '0';
                    redirectChainValue.textContent = '0';
                    
                    // Обновляем название таба
                    statusTab.innerHTML = `Whios & Status <span class="status-code" data-code="${response.currentUrlStatus || '200'}">${response.currentUrlStatus || '200'}</span>`;
                    return;
                }

                // Если есть редиректы, отображаем их как обычно
                // Обновляем статистику
                totalRedirectsValue.textContent = response.redirects.length.toString();
                redirectChainValue.textContent = response.redirects.length.toString();

                // Обновляем название таба с информацией о статусе первого редиректа
                const firstRedirect = response.redirects[0];
                statusTab.innerHTML = `Whios & Status <span class="status-code" data-code="${firstRedirect.statusCode}">${firstRedirect.statusCode}</span>`;

                // Отображаем цепочку редиректов
                displayRedirectChain(response.redirects, activeTab);
            });
        });
    }

    // Функция для отображения цепочки редиректов
    function displayRedirectChain(redirects, activeTab) {
        const redirectsList = document.getElementById('redirectsList');
        
        // Создаем контейнер для цепочки редиректов
        const chainContainer = document.createElement('div');
        chainContainer.className = 'redirect-chain';
        
        // Добавляем заголовок цепочки
        const chainHeader = document.createElement('div');
        chainHeader.className = 'redirect-chain-header';
        
        const chainTitle = document.createElement('div');
        chainTitle.className = 'redirect-chain-title';
        chainTitle.textContent = 'Цепочка редиректов';
        
        const chainStats = document.createElement('div');
        chainStats.className = 'redirect-chain-stats';
        chainStats.textContent = `${redirects.length} редиректов • ${new Date().toLocaleTimeString()}`;
        
        chainHeader.appendChild(chainTitle);
        chainHeader.appendChild(chainStats);
        chainContainer.appendChild(chainHeader);

        // Создаем элемент для всех редиректов
        const redirectItem = document.createElement('div');
        redirectItem.className = 'redirect-item vertical';
        
        // Отображаем каждый редирект
        redirects.forEach((redirect, index) => {
            addUrlContainer(
                redirectItem, 
                redirect.url, 
                redirect.statusCode, 
                redirect.responseHeaders, 
                index
            );
        });
        
        // Добавляем класс для конечного URL
        redirectItem.classList.add('final-url');
        
        chainContainer.appendChild(redirectItem);
        redirectsList.innerHTML = '';
        redirectsList.appendChild(chainContainer);
    }

    // Функция для добавления контейнера URL
    function addUrlContainer(parentElement, url, statusCode, headers, index) {
        console.log(`Adding URL container for ${url} with status ${statusCode} and index ${index}`);
        console.log('Headers:', headers);
        
        const urlContainer = document.createElement('div');
        urlContainer.className = 'redirect-url-container source';
        urlContainer.dataset.index = index !== undefined ? index.toString() : '0';
        
        const urlElement = document.createElement('div');
        urlElement.className = 'redirect-url source';
        urlElement.textContent = formatUrl(url);
        
        const statusElement = document.createElement('div');
        statusElement.className = 'redirect-status';
        statusElement.textContent = statusCode || 'N/A';
        if (statusCode) {
            statusElement.dataset.code = statusCode;
        }
        
        urlContainer.appendChild(urlElement);
        urlContainer.appendChild(statusElement);
        parentElement.appendChild(urlContainer);
        
        // Добавляем обработчик клика для показа заголовков
        urlContainer.addEventListener('click', function() {
            // Проверяем, есть ли уже развернутые детали для этого URL
            const existingDetails = this.nextElementSibling;
            const isDetailsExpanded = existingDetails && existingDetails.classList.contains('redirect-details');
            
            if (isDetailsExpanded) {
                // Если детали уже развернуты, скрываем их
                existingDetails.classList.remove('expanded');
                this.classList.remove('has-details');
                existingDetails.remove();
            } else {
                // Создаем блок с деталями
                this.classList.add('has-details');
                
                const detailsElement = document.createElement('div');
                detailsElement.className = 'redirect-details expanded';
                
                const detailsContent = document.createElement('div');
                detailsContent.className = 'redirect-details-content';
                
                // Добавляем заголовки
                const headersItem = document.createElement('div');
                headersItem.className = 'redirect-details-item';
                
                const headersValue = document.createElement('div');
                headersValue.className = 'redirect-details-value';
                
                try {
                    // Проверяем наличие заголовков и корректно их обрабатываем
                    if (headers && headers.length > 0) {
                        const headersTable = document.createElement('table');
                        headersTable.className = 'redirect-headers-table';
                        
                        const tableHeader = document.createElement('thead');
                        const headerRow = document.createElement('tr');
                        
                        const nameHeader = document.createElement('th');
                        nameHeader.textContent = 'Параметр';
                        
                        const valueHeader = document.createElement('th');
                        valueHeader.textContent = 'Значение';
                        
                        headerRow.appendChild(nameHeader);
                        headerRow.appendChild(valueHeader);
                        tableHeader.appendChild(headerRow);
                        headersTable.appendChild(tableHeader);
                        
                        const tableBody = document.createElement('tbody');
                        
                        // Сортируем заголовки по алфавиту для лучшей читаемости
                        headers.sort((a, b) => a.name.localeCompare(b.name));
                        
                        // Добавляем все заголовки
                        headers.forEach(header => {
                            const row = document.createElement('tr');
                            
                            const nameCell = document.createElement('td');
                            nameCell.textContent = header.name;
                            
                            const valueCell = document.createElement('td');
                            // Если значение - массив, объединяем его элементы
                            valueCell.textContent = Array.isArray(header.value) ? header.value.join(', ') : header.value;
                            
                            row.appendChild(nameCell);
                            row.appendChild(valueCell);
                            tableBody.appendChild(row);
                        });
                        
                        headersTable.appendChild(tableBody);
                        headersValue.appendChild(headersTable);
                    } else {
                        headersValue.textContent = 'Нет данных о заголовках';
                    }
                } catch (error) {
                    console.error('Error displaying headers:', error);
                    headersValue.textContent = 'Ошибка при отображении заголовков';
                }
                
                headersItem.appendChild(headersValue);
                detailsContent.appendChild(headersItem);
                detailsElement.appendChild(detailsContent);
                
                // Вставляем блок с деталями после контейнера
                this.parentNode.insertBefore(detailsElement, this.nextSibling);
            }
        });
    }

    // Добавляем обработчик клика на таб "Статус"
    const redirectsTab = document.querySelector('button[data-tab="redirects"]');
    if (redirectsTab) {
        redirectsTab.addEventListener('click', function() {
            loadRedirects();
        });
    }

    // Функция для форматирования URL для отображения
    function formatUrl(url) {
        try {
            // Если URL слишком длинный, сокращаем его для лучшего отображения
            if (url.length > 80) {
                // Пытаемся создать объект URL для структурирования
                const urlObj = new URL(url);
                
                // Выделяем основные компоненты
                const protocol = urlObj.protocol;
                const hostname = urlObj.hostname;
                
                // Сокращаем путь, если он длинный
                let pathname = urlObj.pathname;
                if (pathname.length > 30) {
                    // Оставляем начало и конец пути
                    pathname = pathname.substring(0, 15) + '...' + pathname.substring(pathname.length - 15);
                }
                
                // Сокращаем параметры запроса, если они длинные
                let search = urlObj.search;
                if (search.length > 20) {
                    search = search.substring(0, 15) + '...';
                }
                
                // Собираем сокращенный URL
                return `${protocol}//${hostname}${pathname}${search}`;
            }
            
            // Если URL не слишком длинный, возвращаем как есть
            return url;
        } catch (e) {
            console.error('Error formatting URL:', e);
            return url;
        }
    }

    // Function to create N-grams table
    function createNGramsTable(ngrams, type) {
        const table = document.createElement('table');
        table.className = 'ngrams-table';
        
        // Create header
        const thead = document.createElement('thead');
        thead.innerHTML = `
            <tr>
                <th>${type}</th>
                <th>Частота</th>
                <th>Процент</th>
            </tr>
        `;
        table.appendChild(thead);
        
        // Create body
        const tbody = document.createElement('tbody');
        ngrams.forEach(({ phrase, frequency, percentage }) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${phrase}</td>
                <td>${frequency}</td>
                <td>${percentage}%</td>
            `;
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        
        return table;
    }

    // Function to update N-grams content
    function updateNGramsContent() {
        const ngramsContainer = document.getElementById('ngramsContainer');
        if (!ngramsContainer) return;

        const tabsContainer = document.createElement('div');
        tabsContainer.className = 'ngrams-tabs';
        
        const nGramTypes = ['unigrams', 'bigrams', 'trigrams'];
        const tabLabels = {
            unigrams: 'Однограммы',
            bigrams: 'Биграммы',
            trigrams: 'Триграммы'
        };
        
        const mainTabButtons = document.createElement('div');
        mainTabButtons.className = 'ngrams-tab-buttons';
        nGramTypes.forEach(type => {
            const button = document.createElement('button');
            button.className = 'ngrams-tab-button';
            button.textContent = tabLabels[type];
            button.onclick = () => switchNGramsTab(type);
            mainTabButtons.appendChild(button);
        });
        tabsContainer.appendChild(mainTabButtons);
        
        const contentContainer = document.createElement('div');
        contentContainer.className = 'ngrams-content';
        nGramTypes.forEach(type => {
            const tabContent = document.createElement('div');
            tabContent.id = `${type}Content`;
            tabContent.className = 'ngrams-tab-content';

            // Create Filter Tabs
            const filterTabsDiv = document.createElement('div');
            filterTabsDiv.className = 'ngrams-filter-tabs';

            // Filter buttons container (left side)
            const filterButtonsContainer = document.createElement('div');
            filterButtonsContainer.className = 'filter-buttons-container';
            
            const filterAllButton = document.createElement('button');
            filterAllButton.className = 'ngrams-filter-button'; // Will be set active by default later
            filterAllButton.textContent = 'Весь контент';
            filterAllButton.dataset.filter = 'all';
            filterAllButton.dataset.ngramType = type;
            filterAllButton.addEventListener('click', handleNgramFilterClick);
            filterButtonsContainer.appendChild(filterAllButton);

            const filterHeadingsButton = document.createElement('button');
            filterHeadingsButton.className = 'ngrams-filter-button';
            filterHeadingsButton.textContent = 'В Заголовках';
            filterHeadingsButton.dataset.filter = 'headings';
            filterHeadingsButton.dataset.ngramType = type;
            filterHeadingsButton.addEventListener('click', handleNgramFilterClick);
            filterButtonsContainer.appendChild(filterHeadingsButton);
            
            filterTabsDiv.appendChild(filterButtonsContainer);
            
            // Download button container (right side)
            const downloadButtonContainer = document.createElement('div');
            downloadButtonContainer.className = 'download-button-container';
            downloadButtonContainer.style.float = 'right'; // Ensure right positioning
            
            // Download button
            const downloadButton = document.createElement('button');
            downloadButton.className = 'ngrams-download-button';
            downloadButton.innerHTML = `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M7 10L12 15L17 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M12 15V3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                CSV
            `;
            downloadButton.title = 'Скачать таблицу в формате CSV';
            downloadButton.dataset.ngramType = type;
            downloadButton.addEventListener('click', handleNgramDownload);
            downloadButtonContainer.appendChild(downloadButton);
            
            filterTabsDiv.appendChild(downloadButtonContainer);
            
            tabContent.appendChild(filterTabsDiv);
            
            const table = document.createElement('table');
            table.className = 'ngrams-table';
            table.innerHTML = `
                <thead>
                    <tr>
                        <th>Фраза</th>
                        <th>Частота</th>
                        <th>Процент</th>
                    </tr>
                </thead>
                <tbody id="${type}-body"></tbody>
            `;
            tabContent.appendChild(table);
            
            const paginationContainer = document.createElement('div');
            paginationContainer.className = 'ngrams-pagination';
            paginationContainer.id = `${type}-pagination`;
            tabContent.appendChild(paginationContainer);
            
            contentContainer.appendChild(tabContent);
        });
        tabsContainer.appendChild(contentContainer);
        
        ngramsContainer.innerHTML = '';
        ngramsContainer.appendChild(tabsContainer);
        
        switchNGramsTab('unigrams'); // Activate first tab and render its data
    }

    // Function to handle downloading N-gram data as CSV
    function handleNgramDownload(event) {
        const button = event.currentTarget;
        const ngramType = button.dataset.ngramType;
        const cacheEntry = ngramsDataCache[ngramType];
        const filterType = cacheEntry.currentFilter;
        
        // Show loading state on button
        const originalButtonContent = button.innerHTML;
        button.innerHTML = 'Подготовка...';
        button.disabled = true;
        
        setTimeout(() => {
            try {
                let dataToDownload = [];
                
                // Get data based on current filter
                if (filterType === 'all') {
                    dataToDownload = cacheEntry.all || [];
                } else if (filterType === 'headings') {
                    dataToDownload = cacheEntry.headings || [];
                }
                
                if (dataToDownload.length === 0) {
                    alert('Нет данных для скачивания');
                    button.innerHTML = originalButtonContent;
                    button.disabled = false;
                    return;
                }
                
                // Convert data to CSV format
                let csvContent = 'Фраза,Частота,Процент\n';
                
                // Add data rows
                dataToDownload.forEach(item => {
                    // Properly escape CSV fields (especially phrases that might contain commas)
                    const escapedPhrase = `"${item.phrase.replace(/"/g, '""')}"`;
                    csvContent += `${escapedPhrase},${item.frequency},${item.percentage}\n`;
                });
                
                // Create blob and download link
                const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                
                // Determine file name based on type and filter
                const typeLabels = {
                    'unigrams': 'однограммы',
                    'bigrams': 'биграммы', 
                    'trigrams': 'триграммы'
                };
                const filterLabels = {
                    'all': 'весь_контент',
                    'headings': 'заголовки'
                };
                
                const fileName = `${typeLabels[ngramType]}_${filterLabels[filterType]}_${new Date().toISOString().slice(0,10)}.csv`;
                
                // Create and click download link
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                
                // Reset button state with success indication
                button.innerHTML = `
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    Скачано
                `;
                button.classList.add('success');
                
                // Reset button after 2 seconds
                setTimeout(() => {
                    button.innerHTML = originalButtonContent;
                    button.classList.remove('success');
                    button.disabled = false;
                }, 2000);
                
            } catch (error) {
                console.error('Error downloading N-gram data:', error);
                alert('Ошибка при скачивании: ' + error.message);
                button.innerHTML = originalButtonContent;
                button.disabled = false;
            }
        }, 100); // Small delay to allow UI to update
    }

    function updateNgramView(ngramType, filterType) {
        // Update filter button UI state first
        const activeContent = document.getElementById(`${ngramType}Content`);
        if (activeContent) {
            activeContent.querySelectorAll('.ngrams-filter-button').forEach(btn => {
                btn.classList.remove('active');
                if (btn.dataset.filter === filterType) {
                    btn.classList.add('active');
                }
            });
        }
    
        const tbody = document.getElementById(`${ngramType}-body`);
        const paginationContainer = document.getElementById(`${ngramType}-pagination`);
        if (!tbody || !paginationContainer) {
            console.error(`[updateNgramView] UI elements for ${ngramType} not found.`);
            return;
        }
    
        tbody.innerHTML = '';
        paginationContainer.innerHTML = '';
    
        const displayData = (data) => {
            initializePagination(ngramType, data || []);
        };
    
        const cacheEntry = ngramsDataCache[ngramType];
        cacheEntry.currentFilter = filterType; // Update state
    
        if (filterType === 'all') {
            displayData(cacheEntry.all);
        } else if (filterType === 'headings') {
            if (cacheEntry.headings) {
                displayData(cacheEntry.headings);
            } else {
                tbody.innerHTML = '<tr><td colspan="3">Загрузка N-грамм из заголовков...</td></tr>';
                chrome.tabs.sendMessage(activeTabId, { action: 'getNGrams', scope: 'headings' }, (response) => {
                    if (chrome.runtime.lastError || !response || !response.ngramsStats) {
                        tbody.innerHTML = '<tr><td colspan="3">Ошибка загрузки данных.</td></tr>';
                        console.error('Failed to fetch headings n-grams:', chrome.runtime.lastError?.message, response);
                        return;
                    }
                    
                    ngramsDataCache.unigrams.headings = response.ngramsStats.unigrams || [];
                    ngramsDataCache.bigrams.headings  = response.ngramsStats.bigrams || [];
                    ngramsDataCache.trigrams.headings = response.ngramsStats.trigrams || [];
                    
                    displayData(ngramsDataCache[ngramType].headings);
                });
            }
        }
    }

    function handleNgramFilterClick(event) {
        const button = event.currentTarget;
        const ngramType = button.dataset.ngramType;
        const filterType = button.dataset.filter;
        updateNgramView(ngramType, filterType);
    }

    function switchNGramsTab(tabName) {
        console.log(`[switchNGramsTab] Switching to tab: ${tabName}`);
        document.querySelectorAll('.ngrams-tab-button').forEach(button => {
            button.classList.remove('active');
            if (button.textContent === (tabName === 'unigrams' ? 'Однограммы' : tabName === 'bigrams' ? 'Биграммы' : 'Триграммы')) {
                button.classList.add('active');
            }
        });
        
        document.querySelectorAll('.ngrams-tab-content').forEach(content => {
            content.style.display = 'none';
        });
        const activeContent = document.getElementById(`${tabName}Content`);
        if (activeContent) {
             activeContent.style.display = 'block';
        }

        // Render the view for the new tab with its current filter state
        const currentFilter = ngramsDataCache[tabName].currentFilter;
        updateNgramView(tabName, currentFilter);
    }

    function initializePagination(type, data) {
        const actualData = data || [];
        console.log(`[initializePagination] Initializing for type=${type}, data count=${actualData.length}`);
        const itemsPerPage = 12;
        const totalPages = actualData.length > 0 ? Math.ceil(actualData.length / itemsPerPage) : 0;
        let currentPage = 1;

        const tbody = document.getElementById(`${type}-body`);
        const paginationContainer = document.getElementById(`${type}-pagination`);

        if (!tbody || !paginationContainer) {
            console.error(`Pagination elements not found for type: ${type}`);
            return;
        }

        function renderPage(page) {
            const start = (page - 1) * itemsPerPage;
            const end = start + itemsPerPage;
            const pageData = actualData.slice(start, end);
            console.log(`[initializePagination > renderPage] Rendering page ${page} for ${type}, items: ${pageData.length}`);
            
            if (tbody) {
                 tbody.innerHTML = pageData.map(item => {
                    const phrase = item.phrase;
                    const frequency = item.frequency;
                    const percentage = item.percentage;
                    
                    return `
                        <tr class="ngram-row" data-phrase="${phrase.replace(/"/g, '&quot;')}">
                            <td>${phrase}</td>
                            <td class="frequency-cell" data-frequency="${frequency}">${frequency}</td>
                            <td>${percentage}%</td>
                        </tr>
                    `;
                 }).join('');
                 
                 // Add click handler to frequency cells
                 tbody.querySelectorAll('.ngram-row').forEach(row => {
                     row.addEventListener('click', function() {
                         const phrase = this.dataset.phrase;
                         // Pass the current filter type to the search function
                         const currentFilter = ngramsDataCache[type].currentFilter;
                         showSentencesWithPhrase(phrase, type, currentFilter);
                     });
                     
                     // Add a pointer cursor style to show it's clickable
                     row.style.cursor = 'pointer';
                 });
                 
                 if (pageData.length === 0 && actualData.length > 0) { // Data exists but this page is empty (should not happen with correct totalPages)
                     tbody.innerHTML = '<tr><td colspan="3">Нет данных для этой страницы.</td></tr>';
                 } else if (actualData.length === 0) {
                     tbody.innerHTML = '<tr><td colspan="3">Нет данных для отображения.</td></tr>';
                 }
            }
        }

        function updatePaginationUI() {
            console.log(`[initializePagination > updatePaginationUI] Updating UI for ${type}, total pages: ${totalPages}, current: ${currentPage}`);
            if (!paginationContainer) return;
            paginationContainer.innerHTML = '';
            if (totalPages === 0) return; // No pagination if no pages

            // Previous button
            const prevButton = document.createElement('button');
            prevButton.className = 'ngrams-pagination-button';
            prevButton.textContent = '←';
            prevButton.disabled = currentPage === 1;
            prevButton.addEventListener('click', () => {
                if (currentPage > 1) {
                    currentPage--;
                    renderPage(currentPage);
                    updatePaginationUI();
                }
            });
            paginationContainer.appendChild(prevButton);

            const maxVisiblePages = 5;
            let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
            let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
            if (endPage - startPage + 1 < maxVisiblePages) {
                startPage = Math.max(1, endPage - maxVisiblePages + 1);
            }

            if (startPage > 1) {
                const firstPageButton = createPageButton(1);
                paginationContainer.appendChild(firstPageButton);
                if (startPage > 2) {
                    const ellipsis = document.createElement('span');
                    ellipsis.className = 'ngrams-pagination-ellipsis';
                    ellipsis.textContent = '...';
                    paginationContainer.appendChild(ellipsis);
                }
            }

            for (let i = startPage; i <= endPage; i++) {
                const pageButton = createPageButton(i);
                paginationContainer.appendChild(pageButton);
            }

            if (endPage < totalPages) {
                if (endPage < totalPages - 1) {
                    const ellipsis = document.createElement('span');
                    ellipsis.className = 'ngrams-pagination-ellipsis';
                    ellipsis.textContent = '...';
                    paginationContainer.appendChild(ellipsis);
                }
                const lastPageButton = createPageButton(totalPages);
                paginationContainer.appendChild(lastPageButton);
            }

            const nextButton = document.createElement('button');
            nextButton.className = 'ngrams-pagination-button';
            nextButton.textContent = '→';
            nextButton.disabled = currentPage === totalPages;
            nextButton.addEventListener('click', () => {
                if (currentPage < totalPages) {
                    currentPage++;
                    renderPage(currentPage);
                    updatePaginationUI();
                }
            });
            paginationContainer.appendChild(nextButton);

            const pageInfo = document.createElement('span');
            pageInfo.className = 'ngrams-pagination-info';
            pageInfo.textContent = `Страница ${currentPage} из ${totalPages}`;
            paginationContainer.appendChild(pageInfo);
        }
        
        function createPageButton(pageNumber) {
            const pageButton = document.createElement('button');
            pageButton.className = `ngrams-pagination-button ${pageNumber === currentPage ? 'active' : ''}`;
            pageButton.textContent = pageNumber;
            pageButton.addEventListener('click', () => {
                currentPage = pageNumber;
                renderPage(currentPage);
                updatePaginationUI();
            });
            return pageButton;
        }
        
        if (totalPages > 0) {
             renderPage(currentPage); // Initial render of the first page's content
             updatePaginationUI(); // Initial render of pagination controls
        } else {
            if (tbody) tbody.innerHTML = '<tr><td colspan="3">Нет данных для отображения.</td></tr>';
            if (paginationContainer) paginationContainer.innerHTML = ''; // Clear pagination if no data
        }
    }

    // ... (rest of the file, ensure no duplicate function definitions for initializePagination etc.)

    // Function to show sentences containing the phrase when clicking on frequency
    function showSentencesWithPhrase(phrase, ngramType, filter) {
        // Find the clicked cell and its row
        const row = document.querySelector(`.ngram-row[data-phrase="${phrase.replace(/"/g, '&quot;')}"]`);
        if (!row) return;
        
        const phraseCell = row.querySelector('td:first-child'); // Get the cell containing the N-gram phrase
        
        // Check if sentences are already displayed for this row
        const existingSentences = row.nextElementSibling?.classList.contains('sentences-row');
        
        // If sentences are already shown, remove them (toggle behavior)
        if (existingSentences) {
            row.nextElementSibling.remove();
            row.classList.remove('expanded');
            if (phraseCell) phraseCell.classList.remove('active-phrase-cell'); // Remove bold class
            return;
        }
        
        // Mark the row as expanded and the phrase cell as active
        row.classList.add('expanded');
        if (phraseCell) phraseCell.classList.add('active-phrase-cell'); // Add bold class
        
        // Create a new row for sentences
        const sentencesRow = document.createElement('tr');
        sentencesRow.className = 'sentences-row';
        
        // Create a cell that spans all columns
        const sentencesCell = document.createElement('td');
        sentencesCell.colSpan = 3;
        sentencesCell.className = 'sentences-cell';
        
        // Create a loading indicator
        const loadingIndicator = document.createElement('div');
        loadingIndicator.className = 'sentences-loading';
        loadingIndicator.textContent = 'Поиск Sentences...';
        sentencesCell.appendChild(loadingIndicator);
        
        // Add the cell to the row
        sentencesRow.appendChild(sentencesCell);
        
        // Insert the sentences row after the clicked row
        row.insertAdjacentElement('afterend', sentencesRow);
        
        // Get sentences containing the phrase
        chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
            if (!tabs || !tabs[0]) {
                loadingIndicator.textContent = 'Ошибка: не удалось получить доступ к активной вкладке';
                return;
            }
            
            chrome.tabs.sendMessage(tabs[0].id, { 
                action: 'findSentencesWithPhrase', 
                phrase: phrase,
                scope: filter // Pass the filter scope to the content script
            }, function(response) {
                // Remove loading indicator
                loadingIndicator.remove();
                
                // Create sentences container
                const sentencesContainer = document.createElement('div');
                sentencesContainer.className = 'sentences-container';
                
                if (!response || response.error || !response.sentences || response.sentences.length === 0) {
                    sentencesContainer.innerHTML = '<div class="no-sentences">Предложения не найдены</div>';
                } else {
                    // Filter sentences based on the selected scope ('all' or 'headings')
                    const filteredSentences = filter === 'headings' 
                        ? response.sentences.filter(s => /^h[1-6]$/i.test(s.parentTag)) 
                        : response.sentences;

                    if (filteredSentences.length === 0) {
                        sentencesContainer.innerHTML = '<div class="no-sentences">Предложения в заголовках не найдены</div>';
                    } else {
                        // Add sentences to the container
                        filteredSentences.forEach((sentenceData, index) => {
                            const sentenceElement = document.createElement('div');
                            sentenceElement.className = 'sentence-item';
                            
                            // Get the sentence text and parent tag
                            const sentence = sentenceData.text;
                            const parentTag = sentenceData.parentTag || 'unknown';
                            const elementId = sentenceData.elementId;
                            
                            // Prepare a more flexible phrase search that accounts for spacing and hyphen variations
                            // First normalize the phrase by replacing hyphens with optional patterns
                            let searchPattern = phrase.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'); // Escape special chars first
                            
                            // Make spaces and hyphens flexible for matching
                            searchPattern = searchPattern.replace(/\s+/g, '[\\s-]*'); // Spaces can match spaces or hyphens
                            searchPattern = searchPattern.replace(/\\-/g, '[\\s-]*'); // Escaped hyphens can match spaces or hyphens
                            
                            // Extract context: phrase with 5 words before and after
                            let contextText = sentence;
                            const phraseRegex = new RegExp(`(${searchPattern})`, 'gi');
                            const match = phraseRegex.exec(sentence);
                            
                            if (match) {
                                // Found the phrase in the sentence
                                const matchText = match[0];
                                const matchIndex = match.index;
                                
                                // Get words before the match
                                const textBefore = sentence.substring(0, matchIndex);
                                const wordsBefore = textBefore.split(/\s+/).filter(w => w.length > 0);
                                const context5WordsBefore = wordsBefore.slice(Math.max(0, wordsBefore.length - 5)).join(' ');
                                
                                // Get words after the match
                                const textAfter = sentence.substring(matchIndex + matchText.length);
                                const wordsAfter = textAfter.split(/\s+/).filter(w => w.length > 0);
                                const context5WordsAfter = wordsAfter.slice(0, 5).join(' ');
                                
                                // Create the context text with ellipses if needed
                                const beforeEllipsis = wordsBefore.length > 5 ? '... ' : '';
                                const afterEllipsis = wordsAfter.length > 5 ? ' ...' : '';
                                
                                contextText = `${beforeEllipsis}${context5WordsBefore} <span class="highlight-phrase">${matchText}</span> ${context5WordsAfter}${afterEllipsis}`;
                            } else {
                                // If no match found (shouldn't happen, but just in case)
                                contextText = sentence.replace(phraseRegex, '<span class="highlight-phrase">$1</span>');
                            }
                            
                            sentenceElement.innerHTML = `
                                <span class="parent-tag">
                                    <span class="tag-bracket">&lt;</span><span class="tag-name">${parentTag}</span><span class="tag-bracket">&gt;</span>
                                </span>
                                <span class="sentence-text">${contextText}</span>
                                ${sentenceData.isHidden ? '<span class="hidden-indicator" title="Этот элемент скрыт на странице">Hidden</span>' : ''}
                            `;
                            
                            // Add data attribute and click listener for scrolling
                            if (elementId) {
                                sentenceElement.dataset.elementId = elementId;
                                sentenceElement.addEventListener('click', () => {
                                    if (sentenceData.isHidden) {
                                        // Optional: Alert user or handle click on hidden element differently
                                        console.warn('Attempted to scroll to a hidden element:', elementId);
                                        // You might want to show a small notification to the user here.
                                        return; // Prevent scrolling
                                    }
                                    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
                                        if (tabs[0]) {
                                            chrome.tabs.sendMessage(tabs[0].id, {
                                                action: 'scrollToSentence',
                                                elementId: elementId
                                            });
                                        }
                                    });
                                });
                            }
                            
                            sentencesContainer.appendChild(sentenceElement);
                        });
                    }
                }
                
                // Add close button at the bottom
                const closeButton = document.createElement('button');
                closeButton.className = 'sentences-close-button';
                closeButton.textContent = 'Свернуть';
                closeButton.addEventListener('click', () => {
                    sentencesRow.remove();
                    row.classList.remove('expanded');
                    if (phraseCell) phraseCell.classList.remove('active-phrase-cell'); // Remove bold class
                });
                
                sentencesContainer.appendChild(closeButton);
                sentencesCell.appendChild(sentencesContainer);
            });
        });
    }

    // Lazy initialization for heavy Content tab data
    async function loadContentTabData() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            activeTabId = tab.id;
            // Ensure content script is injected (should already be)
            await ensureContentScriptLoaded(tab.id);

            // 1) Load N-grams if not already loaded
            if (!ngramsDataCache.unigrams.all.length) {
                const ngramsResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getNGrams' });
                if (ngramsResponse && ngramsResponse.ngramsStats) {
                    ngramsDataCache.unigrams.all = ngramsResponse.ngramsStats.unigrams || [];
                    ngramsDataCache.bigrams.all  = ngramsResponse.ngramsStats.bigrams || [];
                    ngramsDataCache.trigrams.all = ngramsResponse.ngramsStats.trigrams || [];

                    // Reset headings cache because fresh page
                    ngramsDataCache.unigrams.headings = null;
                    ngramsDataCache.bigrams.headings = null;
                    ngramsDataCache.trigrams.headings = null;
                }
            }

            // 2) If metadata not cached yet, fetch it (needed for text stats)
            if (!metadataCache) {
                const response = await chrome.tabs.sendMessage(tab.id, { action: 'getMetadata' });
                metadataCache = response?.metadata || null;
            }

            // Update text statistics UI (if container exists and not populated yet)
            if (metadataCache && metadataCache.textStats) {
                updateContentTextStats(metadataCache.textStats);
            }

            // Finally, render N-grams section
            initializeNGramsAccordion();
            initializeTopicsAccordion();
            initializeUniquenessAccordion();
            initializeAiAccordion();

            contentTabInitialized = true;
        } catch (error) {
            console.error('Error during lazy loading of Content tab:', error);
        }
    }

    // Function to initialize the N-grams accordion
    let ngramsDataInitialized = false;
    function initializeNGramsAccordion() {
        const accordionHeader = document.querySelector('#ngramsAccordionContent').previousElementSibling;
        const content = document.getElementById('ngramsAccordionContent');
        const icon = accordionHeader.querySelector('.accordion-icon');

        accordionHeader.addEventListener('click', async () => {
            if (content.style.maxHeight) {
                content.style.maxHeight = null;
                icon.textContent = '▼';
            } else {
                content.style.maxHeight = content.scrollHeight + "px";
                icon.textContent = '▲';

                if (!ngramsDataInitialized) {
                    try {
                        const ngramsContainer = document.getElementById('ngramsContainer');
                        ngramsContainer.innerHTML = '<div class="loader">Загрузка N-грамм...</div>';
                        
                        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                        const ngramsResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getNGrams' });
                        
                        if (ngramsResponse && ngramsResponse.ngramsStats) {
                            ngramsDataCache.unigrams.all = ngramsResponse.ngramsStats.unigrams || [];
                            ngramsDataCache.bigrams.all  = ngramsResponse.ngramsStats.bigrams || [];
                            ngramsDataCache.trigrams.all = ngramsResponse.ngramsStats.trigrams || [];

                            ngramsDataCache.unigrams.headings = null;
                            ngramsDataCache.bigrams.headings = null;
                            ngramsDataCache.trigrams.headings = null;
                        }
                        
                        updateNGramsContent();
                        
                        // Recalculate maxHeight after content is loaded
                        content.style.maxHeight = content.scrollHeight + "px";

                        ngramsDataInitialized = true;

                    } catch (error) {
                        console.error('Error loading N-grams data:', error);
                        const ngramsContainer = document.getElementById('ngramsContainer');
                        ngramsContainer.innerHTML = '<div class="no-data">Ошибка при загрузке N-грамм.</div>';
                    }
                }
            }
        });
    }

    let topicsDataInitialized = false;
    function initializeTopicsAccordion() {
        const accordionHeader = document.querySelector('#topicsOfInterestAccordionContent').previousElementSibling;
        const content = document.getElementById('topicsOfInterestAccordionContent');
        const icon = accordionHeader.querySelector('.accordion-icon');

        accordionHeader.addEventListener('click', async () => {
            if (content.style.maxHeight) {
                content.style.maxHeight = null;
                icon.textContent = '▼';
            } else {
                icon.textContent = '▲';
                if (!topicsDataInitialized) {
                    await loadTopicsData();
                    topicsDataInitialized = true;
                    if (!accordionHeader.querySelector('#refreshTopicsButton')) {
                       addRefreshButton(accordionHeader, 'topics');
                    }
                }
                content.style.maxHeight = content.scrollHeight + "px";
            }
        });
    }

    async function getFromStorage(key) {
        return new Promise((resolve) => {
            chrome.storage.local.get([key], (result) => {
                resolve(result[key]);
            });
        });
    }

    async function loadTopicsData() {
        const container = document.getElementById('topicsOfInterestContainer');
        const content = document.getElementById('topicsOfInterestAccordionContent');
        container.innerHTML = '<div class="loader">Проверка кеша...</div>';
        if (content) content.style.maxHeight = content.scrollHeight + "px";

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const cacheKey = `topics_cache_${tab.url}`;
        
        const cachedData = await getFromStorage(cacheKey);

        if (cachedData) {
            console.log('Loading topics from cache for', tab.url);
            displayTopicsOfInterest(cachedData, false);
        } else {
            console.log('No cached topics, fetching from API for', tab.url);
            await fetchAndDisplayTopics(true);
        }
    }

    async function fetchAndDisplayTopics(isInitialLoad) {
        const container = document.getElementById('topicsOfInterestContainer');
        const content = document.getElementById('topicsOfInterestAccordionContent');
        
        if (isInitialLoad) {
            container.innerHTML = `
                <div class="loader">Анализ топиков...</div>
            `;
            if (content) content.style.maxHeight = content.scrollHeight + "px";
        }

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const cacheKey = `topics_cache_${tab.url}`;

        try {
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });
            
            const pageTitle = metadataCache ? metadataCache.title : '';
            const textPayload = pageTitle ? `${pageTitle}\n\n${response.text}` : response.text;
            lastApiTextPayload = textPayload;

            const requestBody = { text: textPayload, lang: 'auto' };
            console.log('Sending request to Diffbot API:', JSON.stringify(requestBody, null, 2));

            const apiResponse = await fetch('https://chrome-external-api.onrender.com/diffbot/natural-language/analyze', {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'X-Proxy-API-Key': 'BONUS300FREESPINS',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            if (!apiResponse.ok) {
                const errorBody = await apiResponse.text();
                throw new Error(`API Error: ${apiResponse.status} ${apiResponse.statusText}. Body: ${errorBody}`);
            }

            const data = await apiResponse.json();
            chrome.storage.local.set({ [cacheKey]: data }, () => {
                console.log('Topics data saved to cache for', tab.url);
            });
            displayTopicsOfInterest(data, false);

        } catch (error) {
            console.error('Error fetching or displaying topics of interest:', error);
            
            // Показываем более подробную информацию об ошибке
            let errorMessage = 'Не удалось загрузить топики.';
            if (error.message.includes('403')) {
                errorMessage = 'Доступ запрещен. Возможно, превышены лимиты API или проблемы с сервером.';
            } else if (error.message.includes('429')) {
                errorMessage = 'Слишком много запросов. Попробуйте позже.';
            } else if (error.message.includes('500')) {
                errorMessage = 'Внутренняя ошибка сервера. Попробуйте позже.';
            }
            
            container.innerHTML = `<div class="no-data">${errorMessage}</div>`;
        }
    }

    function displayTopicsOfInterest(data, fromRefresh) {
        const container = document.getElementById('topicsOfInterestContainer');
        const content = document.getElementById('topicsOfInterestAccordionContent');
        
        if (!data) {
            container.innerHTML = '<div class="no-data">Данные о топиках отсутствуют.</div>';
            return;
        }

        let finalHtml = '';
        hasEntities = data.entities && data.entities.length > 0;
        hasFacts = data.facts && data.facts.length > 0;

        // Categories
        if (data.categories && data.categories.iabv2) {
            finalHtml += `
                <div class="meta-section">
                    <div class="meta-section-title">Категории</div>
                    <div class="topics-list">
                        ${data.categories.iabv2.map(cat => `
                            <div class="topic-item">
                                <span class="topic-name">${cat.name}</span>
                                <span class="topic-confidence">${(cat.confidence * 100).toFixed(1)}%</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        // Tabs container
        if (hasEntities || hasFacts) {
            finalHtml += '<div class="topics-tabs-container">';
            
            // Tab Buttons
            finalHtml += '<div class="topics-tab-buttons">';
            if (hasEntities) {
                finalHtml += `<button class="topics-tab-button active" data-tab="entities-tab">Сущности</button>`;
            }
            if (hasFacts) {
                finalHtml += `<button class="topics-tab-button ${!hasEntities ? 'active' : ''}" data-tab="facts-tab">Факты</button>`;
            }
            finalHtml += '</div>';

            // Tab Content Container
            finalHtml += '<div class="topics-tab-content-container">';
            
            // Entities Tab
            if (hasEntities) {
                entitiesCache = data.entities || [];
                const allTypes = new Set(entitiesCache.flatMap(ent => ent.allTypes ? ent.allTypes.map(t => t.name) : []));
                const uniqueTypes = ['All', ...allTypes];
                const filterButtonsHtml = uniqueTypes.map(type => `<button class="entity-filter-button" data-filter="${type}">${type}</button>`).join('');

                finalHtml += `
                    <div id="entities-tab" class="topics-tab-content active">
                        <div class="entities-filter-container">${filterButtonsHtml}</div>
                        <div class="entities-table-container">
                            <table class="entities-table">
                                <thead>
                                    <tr>
                                        <th>Entity</th><th>Types</th><th>Mentions</th><th>Confidence</th><th>Salience</th><th>Link</th>
                                    </tr>
                                </thead>
                                <tbody id="entities-table-body"></tbody>
                            </table>
                        </div>
                    </div>
                `;
            }

            // Facts Tab
            if (hasFacts) {
                const factsTableRows = data.facts.map((fact, index) => {
                    const entityType = (fact.entity && fact.entity.allTypes && fact.entity.allTypes.length > 0)
                        ? fact.entity.allTypes.map(t => t.name).join(', ')
                        : '';
                    const valueType = (fact.value && fact.value.allTypes && fact.value.allTypes.length > 0)
                        ? fact.value.allTypes.map(t => t.name).join(', ')
                        : '';

                    let qualifiersHtml = '';
                    if (fact.qualifiers) {
                        const filteredQualifiers = fact.qualifiers.filter(q => q.property.name !== 'rounded down');
                        qualifiersHtml = filteredQualifiers.map(q => {
                            if (q.property.name === 'is not current' && q.value.name === 'true') {
                                return `<span class="qualifier-incorrect">It is not correct</span>`;
                            }
                            if (q.property.name === 'is current' && q.value.name === 'true') {
                                return `<span class="qualifier-correct">It is correct</span>`;
                            }
                            return `${q.property.name}: ${q.value.name}`;
                        }).join('<br>');
                    }
                    
                    const evidenceJson = JSON.stringify(fact.evidence || []).replace(/"/g, '&quot;');
                    return `
                        <tr class="fact-row" data-evidence='${evidenceJson}'>
                            <td title="Type: ${entityType}">${fact.entity.name}</td>
                            <td>${fact.property.name}</td>
                            <td title="Type: ${valueType}">${fact.value.name}</td>
                            <td>${qualifiersHtml}</td>
                        </tr>
                    `;
                }).join('');

                finalHtml += `
                    <div id="facts-tab" class="topics-tab-content ${!hasEntities ? 'active' : ''}">
                        <div class="facts-table-container">
                            <table class="facts-table">
                                <thead>
                                    <tr>
                                        <th>Entity</th><th>Property</th><th>Value</th><th>Qualifiers</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${factsTableRows}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
            }

            finalHtml += '</div></div>'; // Close tab containers
        }

        // Render the final HTML
        if (finalHtml === '') {
            container.innerHTML = '<div class="no-data">Не найдено топиков, сущностей или фактов.</div>';
        } else {
            container.innerHTML = finalHtml;
        }

        // *** Attach all event listeners now that the HTML is in the DOM ***
        if (hasEntities) {
            document.querySelectorAll('.entity-filter-button').forEach(button => {
                button.addEventListener('click', (event) => {
                    const filter = event.currentTarget.dataset.filter;
                    updateEntitiesTable(filter);
                });
            });
            updateEntitiesTable('All');
        }
        
        if (hasFacts) {
            document.querySelectorAll('.fact-row').forEach(row => {
                row.style.cursor = 'pointer';
                row.addEventListener('click', () => {
                    const existingEvidenceRow = row.nextElementSibling;
                    if (existingEvidenceRow && existingEvidenceRow.classList.contains('evidence-row')) {
                        existingEvidenceRow.remove();
                        row.classList.remove('expanded');
                        return;
                    }
                    
                    const evidenceData = JSON.parse(row.dataset.evidence.replace(/&quot;/g, '"'));
                    if (evidenceData && evidenceData.length > 0) {
                        document.querySelectorAll('.fact-row.expanded').forEach(r => {
                            r.classList.remove('expanded');
                            if(r.nextElementSibling && r.nextElementSibling.classList.contains('evidence-row')) {
                                r.nextElementSibling.remove();
                            }
                        });

                        const evidenceHtml = evidenceData.map(ev => {
                            let passage = ev.passage;
                            if (ev.entityMentions) {
                                ev.entityMentions.forEach(mention => {
                                    const regex = new RegExp(`\\b${mention.text.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'g');
                                    passage = passage.replace(regex, `<strong>$&</strong>`);
                                });
                            }
                            if (ev.valueMentions) {
                                ev.valueMentions.forEach(mention => {
                                    const regex = new RegExp(`\\b${mention.text.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'g');
                                    passage = passage.replace(regex, `<strong>$&</strong>`);
                                });
                            }
                            return `<p class="evidence-passage">${passage}</p>`;
                        }).join('');
                        
                        const evidenceRow = document.createElement('tr');
                        evidenceRow.className = 'evidence-row';
                        evidenceRow.innerHTML = `<td colspan="4" class="evidence-cell">${evidenceHtml}</td>`;
                        row.insertAdjacentElement('afterend', evidenceRow);
                        row.classList.add('expanded');
                    }
                });
            });
        }
        
        if (hasEntities || hasFacts) {
            document.querySelectorAll('.topics-tab-button').forEach(button => {
                button.addEventListener('click', () => {
                    const tabId = button.dataset.tab;
                    document.querySelectorAll('.topics-tab-button').forEach(btn => btn.classList.remove('active'));
                    button.classList.add('active');
                    document.querySelectorAll('.topics-tab-content').forEach(content => content.classList.remove('active'));
                    document.getElementById(tabId).classList.add('active');
                });
            });
        }

        if (content) {
            content.style.maxHeight = content.scrollHeight + "px";
        }
    }

    function updateEntitiesTable(filter) {
        document.querySelectorAll('.entity-filter-button').forEach(button => {
            button.classList.toggle('active', button.dataset.filter === filter);
        });
    
        const filteredEntities = filter === 'All'
            ? entitiesCache
            : entitiesCache.filter(ent =>
                ent.allTypes && ent.allTypes.some(t => t.name === filter)
            );
    
        const tableBody = document.getElementById('entities-table-body');
        if (!tableBody) return;
    
        const tableRows = filteredEntities.map(ent => {
            const fullTypesHtml = ent.allTypes && ent.allTypes.length > 0 
                ? ent.allTypes.map(t => t.name).join('<br>') 
                : 'N/A';
            
            let truncatedTypesHtml = 'N/A';
            if (ent.allTypes && ent.allTypes.length > 0) {
                const firstType = ent.allTypes[0].name;
                const hiddenCount = ent.allTypes.length - 1;
                truncatedTypesHtml = `<span>${firstType}</span>`;
        
                if (hiddenCount > 0) {
                    const hiddenTypesTitle = ent.allTypes.slice(1).map(t => t.name).join(', ');
                    truncatedTypesHtml += ` <span class="hidden-types-badge" title="Also: ${hiddenTypesTitle}">+${hiddenCount}</span>`;
                }
            }
    
            const mentionCounts = ent.mentions.reduce((acc, mention) => {
                acc[mention.text] = (acc[mention.text] || 0) + 1;
                return acc;
            }, {});
            const mentionEntries = Object.entries(mentionCounts);
            
            const fullMentionsHtml = mentionEntries.length > 0
                ? mentionEntries.map(([text, count]) => `${text} (${count})`).join('<br>')
                : 'N/A';

            let truncatedMentionsHtml = 'N/A';
            if (mentionEntries.length > 0) {
                const [firstText] = mentionEntries[0];
                const totalMentions = mentionEntries.reduce((sum, [, count]) => sum + count, 0);
                truncatedMentionsHtml = `<span>${firstText} (${totalMentions})</span>`;

                const hiddenCount = mentionEntries.length - 1;
                if (hiddenCount > 0) {
                    const hiddenMentionsTitle = mentionEntries.slice(1).map(([text, count]) => `${text} (${count})`).join(', ');
                    truncatedMentionsHtml += ` <span class="hidden-types-badge" title="Also: ${hiddenMentionsTitle}">+${hiddenCount}</span>`;
                }
            }
    
            const confidence = `${(ent.confidence * 100).toFixed(2)}%`;
            const salience = ent.salience ? ent.salience.toFixed(4) : 'N/A';
    
            const wikidataUri = ent.allUris ? ent.allUris.find(uri => uri.includes('wikidata.org')) : null;
            const linkIcon = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
            `;
            const link = wikidataUri
                ? `<a href="${wikidataUri}" target="_blank" title="${wikidataUri}" class="external-link-icon">${linkIcon}</a>`
                : '';

            const mentionsJson = JSON.stringify(ent.mentions || []).replace(/"/g, '&quot;');

            return `
                <tr class="entity-row" 
                    data-full-types="${fullTypesHtml.replace(/"/g, '&quot;')}" 
                    data-truncated-types="${truncatedTypesHtml.replace(/"/g, '&quot;')}" 
                    data-full-mentions="${fullMentionsHtml.replace(/"/g, '&quot;')}"
                    data-truncated-mentions="${truncatedMentionsHtml.replace(/"/g, '&quot;')}"
                    data-mentions='${mentionsJson}'>
                    <td>${ent.name}</td>
                    <td class="types-cell">${truncatedTypesHtml}</td>
                    <td class="mentions-cell">${truncatedMentionsHtml}</td>
                    <td>${confidence}</td>
                    <td>${salience}</td>
                    <td style="text-align: center;">${link}</td>
                </tr>
            `;
        }).join('');
    
        tableBody.innerHTML = tableRows;

        document.querySelectorAll('.entity-row').forEach(row => {
            row.style.cursor = 'pointer';
            row.addEventListener('click', (event) => {
                if (event.target.closest('a')) {
                    return;
                }

                const existingDetailsRow = row.nextElementSibling;
                if (existingDetailsRow && existingDetailsRow.classList.contains('entity-details-row')) {
                    existingDetailsRow.remove();
                    row.classList.remove('expanded');
                    return;
                }

                document.querySelectorAll('.entity-row.expanded').forEach(r => {
                    r.classList.remove('expanded');
                    if(r.nextElementSibling && r.nextElementSibling.classList.contains('entity-details-row')) {
                        r.nextElementSibling.remove();
                    }
                });

                const mentionsData = JSON.parse(row.dataset.mentions.replace(/&quot;/g, '"'));
                if (mentionsData && mentionsData.length > 0) {
                    const detailsHtml = mentionsData.map(mention => {
                        const start = Math.max(0, mention.beginOffset - 80);
                        const end = Math.min(lastApiTextPayload.length, mention.endOffset + 80);
                        
                        let context = lastApiTextPayload.substring(start, end);
                        const mentionInContext = lastApiTextPayload.substring(mention.beginOffset, mention.endOffset);
                        
                        const confidenceScore = mention.confidence ? ` <span class="mention-confidence">(${(mention.confidence * 100).toFixed(1)}%)</span>` : '';
                        
                        const regex = new RegExp(mentionInContext.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g');
                        context = context.replace(regex, `<strong>${mentionInContext}</strong>${confidenceScore}`);
                        
                        const ellipsisStart = start > 0 ? '... ' : '';
                        const ellipsisEnd = end < lastApiTextPayload.length ? ' ...' : '';

                        return `<div class="context-passage">${ellipsisStart}${context}${ellipsisEnd}</div>`;
                    }).join('');
                    
                    const detailsRow = document.createElement('tr');
                    detailsRow.className = 'entity-details-row';
                    detailsRow.innerHTML = `<td colspan="6" class="evidence-cell">${detailsHtml}</td>`;
                    row.insertAdjacentElement('afterend', detailsRow);
                    row.classList.add('expanded');
                }
            });
        });
    }

    if (hasFacts) {
        document.querySelectorAll('.fact-row').forEach(row => {
            row.style.cursor = 'pointer';
            row.addEventListener('click', () => {
                const existingEvidenceRow = row.nextElementSibling;
                if (existingEvidenceRow && existingEvidenceRow.classList.contains('evidence-row')) {
                    existingEvidenceRow.remove();
                    row.classList.remove('expanded');
                    return;
                }
                
                const evidenceData = JSON.parse(row.dataset.evidence.replace(/&quot;/g, '"'));
                if (evidenceData && evidenceData.length > 0) {
                    document.querySelectorAll('.fact-row.expanded').forEach(r => {
                        r.classList.remove('expanded');
                        if(r.nextElementSibling && r.nextElementSibling.classList.contains('evidence-row')) {
                            r.nextElementSibling.remove();
                        }
                    });

                    const evidenceHtml = evidenceData.map(ev => {
                        let passage = ev.passage;
                        const mentionHighlights = [];
                        // Collect all mentions to highlight
                        if (ev.entityMentions) {
                            ev.entityMentions.forEach(mention => mentionHighlights.push(mention));
                        }
                        if (ev.valueMentions) {
                            ev.valueMentions.forEach(mention => mentionHighlights.push(mention));
                        }
                        // Sort by position to avoid replacement issues
                        mentionHighlights.sort((a, b) => b.beginOffset - a.beginOffset);

                        mentionHighlights.forEach(mention => {
                            const confidenceScore = mention.confidence ? ` <span class="mention-confidence">(${(mention.confidence * 100).toFixed(1)}%)</span>` : '';
                            const highlightedText = `<strong>${mention.text}</strong>${confidenceScore}`;
                            passage = passage.substring(0, mention.beginOffset) + highlightedText + passage.substring(mention.endOffset);
                        });

                        return `<div class="context-passage">${passage}</div>`;
                    }).join('');
                    
                    const evidenceRow = document.createElement('tr');
                    evidenceRow.className = 'evidence-row';
                    evidenceRow.innerHTML = `<td colspan="4" class="evidence-cell">${evidenceHtml}</td>`;
                    row.insertAdjacentElement('afterend', evidenceRow);
                    row.classList.add('expanded');
                }
            });
        });
    }
    
    if (hasEntities || hasFacts) {
        document.querySelectorAll('.topics-tab-button').forEach(button => {
            button.addEventListener('click', () => {
                const tabId = button.dataset.tab;
                document.querySelectorAll('.topics-tab-button').forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                document.querySelectorAll('.topics-tab-content').forEach(content => content.classList.remove('active'));
                document.getElementById(tabId).classList.add('active');
            });
        });
    }

    let aiDataInitialized = false;
    function initializeAiAccordion() {
        const accordionHeader = document.querySelector('#aiAccordionContent').previousElementSibling;
        const content = document.getElementById('aiAccordionContent');
        const icon = accordionHeader.querySelector('.accordion-icon');

        accordionHeader.addEventListener('click', async () => {
            if (content.style.maxHeight) {
                content.style.maxHeight = null;
                icon.textContent = '▼';
            } else {
                icon.textContent = '▲';
                
                if (isAiCheckInProgress) {
                    document.getElementById('aiDetectionDetailsContainer').innerHTML = '<div class="loader">Идет проверка на ИИ... Это может занять некоторое время</div>';
                    content.style.maxHeight = content.scrollHeight + "px";
                    return;
                }

                if (!aiDataInitialized) {
                    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                    const cacheKey = `ai_cache_${tab.url}`;
                    const cachedData = await getFromStorage(cacheKey);
                    const detailsContainer = document.getElementById('aiDetectionDetailsContainer');

                    if (cachedData) {
                        displayAiDetectionDetails(cachedData);
                    } else {
                        detailsContainer.innerHTML = '<div class="loader">Идет проверка на ИИ... Это может занять некоторое время</div>';
                        content.style.maxHeight = '100px';
                        await handleAiCheck(false);
                    }
                    aiDataInitialized = true;
                }
                content.style.maxHeight = content.scrollHeight + "px";
            }
        });
    }

    function addRefreshButton(header, type) {
        const buttonId = `refresh${type.charAt(0).toUpperCase() + type.slice(1)}Button`;
        const button = document.createElement('button');
        button.id = buttonId;
        button.className = 'action-button-header';
        button.title = 'Force refresh data from API';
        button.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M23 4v6h-6"></path>
                <path d="M1 20v-6h6"></path>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
        `;
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            if (type === 'uniqueness') {
                handleUniquenessCheck(true);
            } else if (type === 'topics') {
                fetchAndDisplayTopics(true);
            }
        });
        header.appendChild(button);
    }

    async function handleSourceRowSelection(row, sources, text) {
        const tableRows = row.parentElement.children;
        const eyeIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" class="eye-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
    
        for (const r of tableRows) {
            r.classList.remove('active');
            const iconCell = r.querySelector('.status-icon-cell');
            if (iconCell) iconCell.innerHTML = '';
        }
        row.classList.add('active');
        const iconCell = row.querySelector('.status-icon-cell');
        if (iconCell) iconCell.innerHTML = eyeIconSvg;
    
        const sourceType = row.dataset.sourceType;
        const sourceIndex = parseInt(row.dataset.sourceIndex);
        let source = sources[sourceIndex];
    
        const snippetContainer = document.getElementById('source-snippet-container');
        if (snippetContainer && source) {
            let snippetHtml = '<div class="source-snippet">';
            const domain = new URL(source.url).hostname;
            const faviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=16`;

            snippetHtml += `<div class="snippet-url-line"><img src="${faviconUrl}" class="snippet-favicon" alt="favicon"><span class="snippet-url">${source.url}</span></div>`;
            
            if (source.title && source.title.toLowerCase() !== 'unknown') {
                let linkUrl = source.url;
                if (source.plagiarismFound && source.plagiarismFound.length > 0) {
                    const firstMatch = source.plagiarismFound[0].sequence;
                    if (firstMatch) {
                        const textForFragment = firstMatch.split(' ').slice(0, 5).join(' ');
                        linkUrl += `#:~:text=${encodeURIComponent(textForFragment)}`;
                    }
                }
                snippetHtml += `<h3 class="snippet-title"><a href="${linkUrl}" target="_blank">${source.title}</a></h3>`;
            }
    
            if (source.description && source.description.toLowerCase() !== 'unknown') {
                snippetHtml += `<p class="snippet-description">${source.description}</p>`;
            }
    
            const metaItems = [];
            if (source.publishedDate && String(source.publishedDate).toLowerCase() !== 'unknown') metaItems.push(`<span>${source.publishedDate}</span>`);
            if (source.score) metaItems.push(`<span>${source.score}% совпадений</span>`);
            if (source.plagiarismWords) metaItems.push(`<span>${source.plagiarismWords} совпало Words</span>`);
    
            if (metaItems.length > 0) {
                snippetHtml += `<div class="snippet-meta">${metaItems.join(' &middot; ')}</div>`;
            }
    
            snippetHtml += '</div>';
            snippetContainer.innerHTML = snippetHtml;
        } else if (snippetContainer) {
            snippetContainer.innerHTML = '';
        }
    
        const originalTextContainer = document.getElementById('uniqueness-original-text');

        const highlightLogic = (sourceToHighlight, textToHighlight) => {
            if (!originalTextContainer) return;
            let highlightedText = textToHighlight;
            if (sourceToHighlight && sourceToHighlight.plagiarismFound && sourceToHighlight.plagiarismFound.length > 0) {
                const highlights = sourceToHighlight.plagiarismFound.slice().sort((a, b) => b.startIndex - a.startIndex);
                highlights.forEach(h => {
                    highlightedText = `${highlightedText.substring(0, h.startIndex)}<mark>${highlightedText.substring(h.startIndex, h.endIndex)}</mark>${highlightedText.substring(h.endIndex)}`;
                });
            }
            originalTextContainer.innerHTML = highlightedText;

            const firstHighlight = originalTextContainer.querySelector('mark');
            if (firstHighlight) {
                const containerRect = originalTextContainer.getBoundingClientRect();
                const highlightRect = firstHighlight.getBoundingClientRect();
                const scrollTop = highlightRect.top - containerRect.top + originalTextContainer.scrollTop - 50;
                originalTextContainer.scrollTo({ top: scrollTop, behavior: 'smooth' });
            }
        };

        if (sourceType === 'copyleaks') {
            if (source.plagiarismFound && source.plagiarismFound.length > 0) {
                highlightLogic(source, text);
                return;
            }
    
            if (originalTextContainer) originalTextContainer.innerHTML = '<div class="loader">Загрузка данных для выделения...</div>';
    
            const scanId = row.dataset.scanId;
            const sourceId = row.dataset.sourceId;
            
            try {
                const exportResponse = await fetch('https://chrome-external-api.onrender.com/copyleaks/export', {
                    method: 'POST', headers: {'accept': 'application/json', 'X-Proxy-API-Key': 'BONUS300FREESPINS', 'Content-Type': 'application/json'},
                    body: JSON.stringify({ scan_id: scanId, results: [{ id: sourceId }] })
                });
    
                if(!exportResponse.ok) throw new Error('Copyleaks export API failed');
                const exportData = await exportResponse.json();
    
                const comparison = exportData[0]?.text?.comparison;
                const highlights = [];
                const processChars = (charData) => {
                    if (charData?.source?.chars) {
                        const starts = charData.source.chars.starts || [];
                        const lengths = charData.source.chars.lengths || [];
                        for (let i = 0; i < starts.length; i++) highlights.push({ startIndex: starts[i], endIndex: starts[i] + lengths[i] });
                    }
                };
                processChars(comparison?.identical);
                processChars(comparison?.minorChanges);
    
                source.plagiarismFound = highlights;
    
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                const cacheKey = `uniqueness_cache_${tab.url}`;
                const fullCachedData = await getFromStorage(cacheKey);
                if (fullCachedData?.sources) {
                    const sourceToUpdate = fullCachedData.sources.find(s => s.id === sourceId);
                    if (sourceToUpdate) sourceToUpdate.plagiarismFound = highlights;
                    await chrome.storage.local.set({ [cacheKey]: fullCachedData });
                }
                
                highlightLogic(source, text);
            } catch (error) {
                console.error('Error fetching Copyleaks export:', error);
                highlightLogic(source, text);
            }
        } else { // Winston
            highlightLogic(source, text);
        }
    }
    


   

});

// Ensure displayNGrams is removed if it exists and updateNGramsContent is used as the primary.
// The provided file already seems to use updateNGramsContent and initializePagination correctly for the main pagination.
// The changes above integrate the filtering logic into this existing structure.