// Utility functions moved to modules/utils/utils.js

// At a higher scope in popup.js
let activeTabId = null; // To get current tab ID for sendMessage
let contentTabInitialized = false; // indicates whether heavy content tab data loaded
let metadataCache = null; // cache for page metadata





// toggleTextExpansion function moved to modules/utils/utils.js



document.addEventListener('DOMContentLoaded', function() {
    window.toggleTextExpansion = window.Utils.toggleTextExpansion;
    // analyzeBacklinksButton and backlinksResultsDiv moved to backlinks module
    const tabButtons = document.querySelectorAll('.tab-button');

    // Function to ensure content script is loaded
    async function ensureContentScriptLoaded(tabId) {
        try {
            // Получаем информацию о текущей вкладке
            const tab = await chrome.tabs.get(tabId);
            
            // Проверяем, можно ли загрузить content script на этой странице
            if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || 
                tab.url.startsWith('about:') || tab.url.startsWith('chrome-extension://') ||
                tab.url.startsWith('moz-extension://') || tab.url.startsWith('file://')) {
                console.debug('Cannot load content script on this URL:', tab.url);
                return false;
            }
            
            // Проверяем, загружен ли уже content script с таймаутом
            try {
                const [{ result: isScriptLoaded }] = await Promise.race([
                    chrome.scripting.executeScript({
                        target: { tabId: tabId },
                        func: () => !!window.getMetadata
                    }),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('Script check timeout')), 2000)
                    )
                ]);

                if (!isScriptLoaded) {
                    // Загружаем content script с таймаутом
                    await Promise.race([
                        chrome.scripting.executeScript({
                            target: { tabId: tabId },
                            files: ['content.js']
                        }),
                        new Promise((_, reject) => 
                            setTimeout(() => reject(new Error('Script injection timeout')), 3000)
                        )
                    ]);
                    console.debug('Content script loaded successfully');
                }
                
                return true;
            } catch (scriptError) {
                console.debug('Error checking/loading content script:', scriptError.message);
                return false;
            }
        } catch (error) {
            console.debug('Error in ensureContentScriptLoaded:', error.message);
            return false;
        }
    }

    // Initialize auth controls
    try { if (window.AuthModule && window.AuthModule.initialize) window.AuthModule.initialize(); } catch (e) { console.debug('Auth init failed:', e.message); }
    try {
        document.addEventListener('auth:changed', function() {
            try { if (window.AuthModule && window.AuthModule.initialize) window.AuthModule.initialize(); } catch (_) {}
        });
    } catch (_) {}

    // Initial loading of metadata
    async function initializeData() {
        try {
            // Initialize user ID on extension startup
            await window.Utils.getUserId();
            
            // Check storage usage and cleanup if needed
            console.log('EXTENSION STARTUP: Checking storage usage...');
            const storageInfo = await window.Utils.checkStorageUsage();
            console.log('EXTENSION STARTUP: Storage check completed', storageInfo);
            
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            // Проверяем, можно ли загрузить content script
            const canLoadScript = await ensureContentScriptLoaded(tab.id);
            
            // Инициализация модулей ПЕРЕД загрузкой данных
            // Инициализация модуля ключевых слов
            if (window.KeywordsModule) {
                try {
                window.KeywordsModule.initKeywordsModule({
                    metadataCache: () => metadataCache,
                        escapeHtml: window.Utils.escapeHtml,
                        getUserId: window.Utils.getUserId,
                        logApiUsage: window.Utils.logApiUsage
                });
                window.KeywordsModule.initializeKeywordsAccordion();
                    console.log('Keywords module initialized successfully');
        } catch (error) {
                    console.error('Error initializing Keywords module:', error);
                }
            }

            // Инициализация модуля уникальности (нужен на всех вкладках)
            if (window.UniquenessModule) {
                try {
                    window.UniquenessModule.initUniquenessModule({
                        metadataCache: () => metadataCache,
                        getUserId: window.Utils.getUserId,
                        logApiUsage: window.Utils.logApiUsage,
                        getFromStorage: window.Utils.getFromStorage,
                        addRefreshButton: window.Utils.addRefreshButton
                    });
                    window.UniquenessModule.initializeUniquenessAccordion();
                    console.log('Uniqueness module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Uniqueness module:', error);
                }
            }

            // Инициализация модуля ИИ-детекции (нужен на всех вкладках)
            if (window.AiDetectionModule) {
                try {
                    window.AiDetectionModule.initAiDetectionModule({
                        metadataCache: () => metadataCache,
                        getUserId: window.Utils.getUserId,
                        logApiUsage: window.Utils.logApiUsage,
                        getFromStorage: window.Utils.getFromStorage,
                        escapeHtml: window.Utils.escapeHtml
                    });
                    console.log('AI Detection module initialized successfully');
                } catch (error) {
                    console.error('Error initializing AI Detection module:', error);
                }
            }

            // Инициализация модуля структуры заголовков
            if (window.HeadingsModule) {
                try {
                    window.HeadingsModule.initHeadingsModule();
                    console.log('Headings module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Headings module:', error);
                }
            }

            // Инициализация модуля Open Graph
            if (window.OpenGraphModule) {
                try {
                    window.OpenGraphModule.initOpenGraphModule({
                        makeUrlClickable: window.Utils.makeUrlClickable
                    });
                    console.log('Open Graph module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Open Graph module:', error);
                }
            }

            // Инициализация модуля Twitter Card
            if (window.TwitterCardModule) {
                try {
                    window.TwitterCardModule.initTwitterCardModule({
                        makeUrlClickable: window.Utils.makeUrlClickable
                    });
                    console.log('Twitter Card module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Twitter Card module:', error);
                }
            }

            // Инициализация модуля структурированных данных
            if (window.StructuredDataModule) {
                try {
                    window.StructuredDataModule.initStructuredDataModule();
                    console.log('Structured Data module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Structured Data module:', error);
                }
            }

            // Инициализация модуля внешнего вида (favicon и настройки темы)
            if (window.AppearanceModule) {
                try {
                    window.AppearanceModule.initAppearanceModule({
                        makeUrlClickable: window.Utils.makeUrlClickable
                    });
                    console.log('Appearance module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Appearance module:', error);
                }
            }

            // Инициализация модуля основных метаданных
            if (window.BasicMetaModule) {
                try {
                    window.BasicMetaModule.initBasicMetaModule({
                        makeUrlClickable: window.Utils.makeUrlClickable,
                        isValidUrl: window.Utils.isValidUrl
                    });
                    console.log('Basic Meta module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Basic Meta module:', error);
                }
            }

            // Инициализация модуля статистики текста
            if (window.TextStatsModule) {
                try {
                    window.TextStatsModule.initTextStatsModule();
                    console.log('Text Stats module initialized successfully');
                                    } catch (error) {
                    console.error('Error initializing Text Stats module:', error);
                }
            }

            // Инициализация модуля индексации
            if (window.IndexabilityModule) {
                try {
                    window.IndexabilityModule.initIndexabilityModule({
                        makeUrlClickable: window.Utils.makeUrlClickable
                    });
                    window.IndexabilityModule.initializeIndexabilityEventHandlers();
                    console.log('Indexability module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Indexability module:', error);
                }
            }



            // Инициализация модуля редиректов
            if (window.RedirectsModule) {
                try {
                    window.RedirectsModule.initRedirectsModule();
                    window.RedirectsModule.initializeRedirectsEventHandlers();
                    console.log('Redirects module initialized successfully');
        } catch (error) {
                    console.error('Error initializing Redirects module:', error);
                }
            }

            // Инициализация модуля ссылок
            if (window.LinksModule) {
                try {
                    window.LinksModule.initLinksModule();
                    console.log('Links module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Links module:', error);
                }
            }

            // Инициализация модуля изображений
            if (window.ImagesModule) {
                try {
                    window.ImagesModule.initImagesModule();
                    console.log('Images module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Images module:', error);
                }
            }

            // Инициализация модуля PageSpeed
            if (window.PageSpeedModule) {
                try {
                    window.PageSpeedModule.initPageSpeedModule({
                        getUserId: window.Utils.getUserId,
                        getFromStorage: window.Utils.getFromStorage,
                        logApiUsage: window.Utils.logApiUsage
                    });
                    console.log('PageSpeed module initialized successfully');
                } catch (error) {
                    console.error('Error initializing PageSpeed module:', error);
                }
            }

            // Инициализация модуля Technologies (BuiltWith)
            if (window.TechnologiesModule) {
                try {
                    window.TechnologiesModule.initTechnologiesModule({
                        getUserId: window.Utils.getUserId,
                        getFromStorage: window.Utils.getFromStorage,
                        logApiUsage: window.Utils.logApiUsage,
                        getCurrentTabUrl: () => {
                            if (activeTabId) {
                                return chrome.tabs.get(activeTabId).then(tab => tab.url);
                            }
                            return chrome.tabs.query({ active: true, currentWindow: true })
                                .then(([tab]) => tab.url);
                        }
                    });
                    console.log('Technologies module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Technologies module:', error);
                }
            }

            // Инициализация модуля Whois
            if (window.WhoisModule) {
                try {
                    window.WhoisModule.initWhoisModule({
                        getCurrentTabUrl: () => {
                            if (activeTabId) {
                                return chrome.tabs.get(activeTabId).then(tab => tab.url);
                            }
                            return chrome.tabs.query({ active: true, currentWindow: true })
                                .then(([tab]) => tab.url);
                        },
                        getFromStorage: window.Utils.getFromStorage,
                        saveToStorage: (key, data) => {
                            chrome.storage.local.set({ [key]: data });
                        },
                        logApiUsage: window.Utils.logApiUsage
                    });
                    console.log('Whois module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Whois module:', error);
                }
            }
            
            if (canLoadScript) {
                await Promise.all([
                    loadMetadata(),
                                    window.IndexabilityModule ? window.IndexabilityModule.loadRobotsTxt() : Promise.resolve(),
                window.RedirectsModule ? window.RedirectsModule.loadRedirects() : Promise.resolve()
                ]);
            } else {
                // Если content script не может быть загружен, показываем сообщение об ошибке
                const metadataContent = document.getElementById('metadata');
                if (metadataContent) {
                    metadataContent.innerHTML = '<div class="no-data">Расширение не может работать на этой странице</div>';
                }
                
                // Также обновляем другие вкладки
                if (window.RedirectsModule) {
                    window.RedirectsModule.handleRedirectsError();
                }
                
                const robotsContent = document.getElementById('robotsContent');
                if (robotsContent) {
                    robotsContent.innerHTML = '<div class="no-data">Robots.txt не может быть загружен на этой странице</div>';
                }
                
                // Initialize indexability tab failure state
                if (window.IndexabilityModule) {
                    // Robots.txt cannot be loaded on this type of page
                    const robotsText = document.getElementById('robotsText');
                    if (robotsText) {
                        robotsText.innerHTML = '<div class="no-data">Robots.txt не может быть загружен на этой странице</div>';
                    }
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
            // Remove active class from all buttons and tabs (query fresh to include dynamic tabs)
            document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
            
            // Add active class to clicked button and corresponding tab
            button.classList.add('active');
            const tabId = button.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
            
            // Lazy-load heavy data when the Content tab is opened for the first time
            if (tabId === 'content' && !contentTabInitialized) {
                loadContentTabData();
            }
            
            // Load links data when Links tab is opened
            if (tabId === 'links') {
                loadLinksData();
            }
            
            // Load images data when Images tab is opened
            if (tabId === 'images') {
                loadImagesData();
            }

            // Load PageSpeed when PageSpeed tab is opened
            if (tabId === 'pagespeed') {
                if (window.PageSpeedModule) {
                    try {
                        window.PageSpeedModule.initializePageSpeedTab();
                    } catch (e) {
                        console.error('Error initializing PageSpeed tab:', e);
                    }
                }
            }

            // Load Technologies (BuiltWith) when Technologies tab is opened
            if (tabId === 'technologies') {
                if (window.TechnologiesModule) {
                    try {
                        window.TechnologiesModule.initializeTechnologiesTab();
                    } catch (e) {
                        console.error('Error initializing Technologies tab:', e);
                    }
                }
            }

            // Load Traffic when Traffic tab is opened
            if (tabId === 'traffic') {
                if (window.TrafficModule) {
                    try {
                        window.TrafficModule.initializeTrafficTab();
                    } catch (e) {
                        console.error('Error initializing Traffic tab:', e);
                    }
                }
            }

            // Load Whois data when redirects tab (Whois & Status) is opened
            if (tabId === 'redirects') {
                if (window.WhoisModule) {
                    try {
                        window.WhoisModule.initializeWhoisTab();
                        // Инициализируем аккордеон когда вкладка открыта и элементы точно в DOM
                        setTimeout(() => {
                            window.WhoisModule.initializeWhoisHistoryAccordion();
                        }, 100);
                    } catch (e) {
                        console.error('Error initializing Whois tab:', e);
                    }
                }
            }
        });
    });

    // Expose auth panel open from outside if needed
    window.showAuthPanel = function(mode) {
        if (window.AuthModule && window.AuthModule.showAuthPanel) {
            window.AuthModule.showAuthPanel(mode || 'signin');
        }
    };

    // getCharCountWithColor and getServerStatusClass functions moved to modules/basic-meta/basic-meta.js

    // isValidUrl and makeUrlClickable functions moved to modules/utils/utils.js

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
            
            // Display text statistics using module
            if (window.TextStatsModule) {
                window.TextStatsModule.displayMetadataTextStats(metadata);
            }

            // Display basic metadata using module
            if (window.BasicMetaModule) {
                window.BasicMetaModule.displayBasicMetadata(metadata);
            }

            // CSR/SSR section (append after basic metadata is rendered)
            if (window.SsrCsrModule) {
                try {
                    window.SsrCsrModule.initModule();
                    // Run initial analysis now
                    window.SsrCsrModule.runAnalysis();
                } catch (e) {
                    console.error('Error initializing CSR/SSR module:', e);
                }
            }
            
            // Display Open Graph metadata using module
            if (window.OpenGraphModule) {
                window.OpenGraphModule.displayOpenGraphMetadata(metadata);
            }

            // Display Twitter Card metadata using module
            if (window.TwitterCardModule) {
                window.TwitterCardModule.displayTwitterCardMetadata(metadata);
            }
            
            // Display structured data using module
            if (window.StructuredDataModule) {
                window.StructuredDataModule.displayStructuredData(metadata);
            }

            // Display appearance data using module
            if (window.AppearanceModule) {
                window.AppearanceModule.displayAppearanceData(metadata);
            }

            // Ensure CSR/SSR section is rendered before headings accordion
            if (window.SsrCsrModule) {
                try {
                    window.SsrCsrModule.initModule();
                    window.SsrCsrModule.runAnalysis();
                } catch (e) {
                    console.error('Error initializing CSR/SSR module:', e);
                }
            }

            // Render PageSpeed History history summary (LCP, CLS, INP, FCP) under CSR/SSR
            try {
                await renderPageVitalsSection();
            } catch (e) {
                console.debug('Failed to render PageSpeed history summary:', e.message);
            }

            // Display headings structure using module (accordion)
            if (window.HeadingsModule) {
                window.HeadingsModule.displayHeadingsStructure(metadata);
            }

            // Update content text statistics using module
            if (window.TextStatsModule) {
                window.TextStatsModule.updateContentTextStats(metadata.textStats);
            }

            // Load and display links statistics in metadata tab
            loadLinksDataForMetadata(tab.id);
            // Also load images data for Overview image stats
            loadImagesDataForMetadata(tab.id);
        } catch (error) {
            console.error('Error loading metadata:', error);
        }
    }

    // updateContentTextStats function moved to modules/text-stats/text-stats.js


    // AI Detection functions moved to modules/ai-detection/ai-detection.js



    // addRefreshButton function moved to modules/utils/utils.js

    // formatJsonLd and displayJsonLd functions moved to modules/structured-data/structured-data.js

    // loadRobotsTxt function moved to modules/indexability/indexability.js

    // isUrlDisallowedByRobotsTxt function moved to modules/indexability/indexability.js

    // loadBacklinks function moved to modules/backlinks/backlinks.js

    // loadRobotsButton event listener moved to indexability module
    
    // analyzeBacklinksButton event listener moved to backlinks module

    // highlightJsonLdLine function moved to modules/structured-data/structured-data.js

    // getHreflangDescription function moved to modules/basic-meta/basic-meta.js

    // Redirects functions moved to modules/redirects/redirects.js:
    // - loadRedirects()
    // - displayRedirectChain()  
    // - addUrlContainer()
    // - formatUrl()
    // - Event handlers for redirects tab




    // Lazy initialization for heavy Content tab data
    async function loadContentTabData() {
        if (contentTabInitialized) return;
        
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            activeTabId = tab.id;
            // Ensure content script is injected (should already be)
            await ensureContentScriptLoaded(tab.id);

            // 1) Load N-grams if not already loaded
            if (window.NgramsModule && !window.NgramsModule.hasNgramsData()) {
                const ngramsResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getNGrams' });
                if (ngramsResponse && ngramsResponse.ngramsStats) {
                    window.NgramsModule.updateNgramsDataCache(ngramsResponse.ngramsStats);
                }
            }
             // Инициализация модуля N-грамм
            if (window.NgramsModule) {
                try {
                    window.NgramsModule.initNgramsModule({
                        activeTabId: () => activeTabId
                    });
                    window.NgramsModule.initializeNGramsAccordion();
                    console.log('N-grams module initialized successfully');
                } catch (error) {
                    console.error('Error initializing N-grams module:', error);
                }
            }

            // 2) If metadata not cached yet, fetch it (needed for text stats)
            if (!metadataCache) {
                const response = await chrome.tabs.sendMessage(tab.id, { action: 'getMetadata' });
                metadataCache = response?.metadata || null;
            }

            // Update text statistics UI (if container exists and not populated yet)
            if (metadataCache && metadataCache.textStats && window.TextStatsModule) {
                window.TextStatsModule.updateContentTextStats(metadataCache.textStats);
            }

           

            // Инициализация модуля топиков
            if (window.TopicsModule) {
                try {
                window.TopicsModule.initTopicsModule({
                    metadataCache: () => metadataCache,
                    getUserId: window.Utils.getUserId,
                    logApiUsage: window.Utils.logApiUsage,
                    activeTabId: () => activeTabId,
                    getFromStorage: window.Utils.getFromStorage,
                    addRefreshButton: window.Utils.addRefreshButton
                });
                window.TopicsModule.initializeTopicsAccordion();
                    console.log('Topics module initialized successfully');
                } catch (error) {
                    console.error('Error initializing Topics module:', error);
                }
            }

            // Модуль уникальности уже инициализирован в initializeData()

            // Инициализация аккордеона ИИ-детекции
            if (window.AiDetectionModule) {
                try {
                    window.AiDetectionModule.initializeAiAccordion();
                    console.log('AI accordion initialized successfully');
                    } catch (error) {
                    console.error('Error initializing AI accordion:', error);
                }
            }

            contentTabInitialized = true;
                    } catch (error) {
            console.error('Error during lazy loading of Content tab:', error);
        }
    }



    // getFromStorage function moved to modules/utils/utils.js



    // initializeAiAccordion function moved to modules/ai-detection/ai-detection.js

    // Function to load links data for metadata tab
    async function loadLinksDataForMetadata(tabId) {
        try {
            // Check if we already have cached data
            if (window.LinksModule && window.LinksModule.hasLinksData()) {
                const cachedData = window.LinksModule.getLinksDataCache();
                window.LinksModule.displayLinksStatsInMetadata(cachedData);
                return;
            }

            // Ensure content script is loaded before sending message
            const canLoadScript = await ensureContentScriptLoaded(tabId);
            if (!canLoadScript) {
                console.debug('Cannot load content script for links data');
                return;
            }

            // Request links data from content script
            const response = await chrome.tabs.sendMessage(tabId, { action: 'getLinksData' });
            
            if (response && response.linksData && window.LinksModule) {
                // Cache the data
                window.LinksModule.setLinksDataCache(response.linksData);
                // Display stats in metadata tab
                window.LinksModule.displayLinksStatsInMetadata(response.linksData);
            }
        } catch (error) {
            console.debug('Error loading links data for metadata:', error.message);
            // Silently fail for links data in metadata tab as it's not critical
        }
    }

    // Load images data for Overview stats (without opening Images tab)
    async function loadImagesDataForMetadata(tabId) {
        try {
            // If cached, just refresh the Overview block
            if (window.ImagesModule && window.ImagesModule.hasImagesData && window.ImagesModule.hasImagesData()) {
                if (window.LinksModule && window.LinksModule.getLinksDataCache) {
                    const cachedLinks = window.LinksModule.getLinksDataCache();
                    if (cachedLinks) window.LinksModule.displayLinksStatsInMetadata(cachedLinks);
                }
                return;
            }

            // Ensure content script is loaded before sending message
            const canLoadScript = await ensureContentScriptLoaded(tabId);
            if (!canLoadScript) return;

            const response = await chrome.tabs.sendMessage(tabId, { action: 'getImagesData' });
            if (response && response.imagesData && window.ImagesModule && window.ImagesModule.setImagesDataCache) {
                window.ImagesModule.setImagesDataCache(response.imagesData);
                // Re-render Overview stats after images cache is ready
                if (window.LinksModule && window.LinksModule.getLinksDataCache) {
                    const cachedLinks = window.LinksModule.getLinksDataCache();
                    if (cachedLinks) window.LinksModule.displayLinksStatsInMetadata(cachedLinks);
                }
            }
        } catch (error) {
            console.debug('Error loading images data for metadata:', error.message);
        }
    }

    // Function to load images data
    async function loadImagesData() {
        try {
            // Check if we already have cached data
            if (window.ImagesModule && window.ImagesModule.hasImagesData()) {
                const cachedData = window.ImagesModule.getImagesDataCache();
                window.ImagesModule.displayImagesAnalysis(cachedData);
                return;
            }

            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            // Ensure content script is loaded
            const canLoadScript = await ensureContentScriptLoaded(tab.id);
            if (!canLoadScript) {
                const imagesContent = document.getElementById('images');
                if (imagesContent) {
                    imagesContent.innerHTML = '<div class="no-data">Расширение не может работать на этой странице</div>';
                }
                return;
            }

            // Request images data from content script
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getImagesData' });
            
            if (response && response.imagesData) {
                // Cache the data
                if (window.ImagesModule) {
                    window.ImagesModule.setImagesDataCache(response.imagesData);
                    window.ImagesModule.displayImagesAnalysis(response.imagesData);
                }
            } else {
                const imagesContent = document.getElementById('images');
                if (imagesContent) {
                    imagesContent.innerHTML = '<div class="no-data">Не удалось загрузить данные об изображениях</div>';
                }
            }
        } catch (error) {
            console.error('Error loading images data:', error);
            const imagesContent = document.getElementById('images');
            if (imagesContent) {
                imagesContent.innerHTML = '<div class="no-data">Ошибка при загрузке данных об изображениях</div>';
            }
        }
    }

    // Function to load links data
    async function loadLinksData() {
        try {
            // Check if we already have cached data
            if (window.LinksModule && window.LinksModule.hasLinksData()) {
                const cachedData = window.LinksModule.getLinksDataCache();
                window.LinksModule.displayLinksAnalysis(cachedData);
                return;
            }

            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            // Ensure content script is loaded
            const canLoadScript = await ensureContentScriptLoaded(tab.id);
            if (!canLoadScript) {
                const linksContent = document.getElementById('links');
                if (linksContent) {
                    linksContent.innerHTML = '<div class="no-data">Расширение не может работать на этой странице</div>';
                }
                return;
            }

            // Request links data from content script
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getLinksData' });
            
            if (response && response.linksData) {
                // Cache the data
                if (window.LinksModule) {
                    window.LinksModule.setLinksDataCache(response.linksData);
                    window.LinksModule.displayLinksAnalysis(response.linksData);
                    
                    // Also update metadata tab with links stats
                    window.LinksModule.displayLinksStatsInMetadata(response.linksData);
                }
            } else {
                const linksContent = document.getElementById('links');
                if (linksContent) {
                    linksContent.innerHTML = '<div class="no-data">Не удалось загрузить данные о ссылках</div>';
                }
            }
        } catch (error) {
            console.error('Error loading links data:', error);
            const linksContent = document.getElementById('links');
            if (linksContent) {
                linksContent.innerHTML = '<div class="no-data">Ошибка при загрузке данных о ссылках</div>';
            }
        }
    }



}); // Конец основной DOMContentLoaded функции

// Render PageSpeed History summary (History cache) under CSR/SSR
async function renderPageVitalsSection() {
    const API_BASE = 'https://chrome-external-api.onrender.com';
    const API_KEY = 'BONUS300FREESPINS';
    try {
        const metadataTab = document.getElementById('metadata');
        if (!metadataTab) return;

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const url = tab?.url || '';
        const origin = (() => { try { return new URL(url).origin; } catch (_) { return ''; } })();
        const device = 'PHONE';
        const historyKey = `pagespeed_history_cache::origin::${device}::${origin}`;
        const metricsKey = `pagespeed_cache::origin::${device}::${origin}`;

        const csrContainer = document.getElementById('ssrCsrContainer');
        const csrGroup = csrContainer ? csrContainer.closest('.meta-group') : null;

        let section = document.getElementById('pagespeedLastLoadSection');
        if (!section) {
            section = document.createElement('div');
            section.className = 'metadata-section';
            section.id = 'pagespeedLastLoadSection';
            if (csrGroup && csrGroup.parentNode) {
                csrGroup.parentNode.insertBefore(section, csrGroup.nextSibling);
            } else {
                // Place at the end by default; we'll move it after CSR/SSR when it appears
                metadataTab.appendChild(section);
            }
        }

        // Ensure the section is between CSR/SSR and Headings: as a separate metadata-section before Headings
        function placeBetweenCsrAndHeadings() {
            const headings = document.getElementById('headingsContent');
            const headingsSection = headings ? headings.closest('.metadata-section') : null;
            const csrCont = document.getElementById('ssrCsrContainer');
            const csrSection = csrCont ? csrCont.closest('.metadata-section') : null;
            if (headingsSection && headingsSection.parentNode && section) {
                // Insert our section as a sibling before the Headings metadata-section
                headingsSection.parentNode.insertBefore(section, headingsSection);
                return true;
            }
            if (csrSection && csrSection.parentNode && section) {
                // If Headings not yet available, place after the CSR/SSR metadata-section
                csrSection.parentNode.insertBefore(section, csrSection.nextSibling);
                return true;
            }
            return false;
        }
        try {
            const placed = placeBetweenCsrAndHeadings();
            if (!placed) {
                const mo = new MutationObserver(() => {
                    if (placeBetweenCsrAndHeadings()) {
                        mo.disconnect();
                    }
                });
                mo.observe(metadataTab, { childList: true, subtree: true });
            }
        } catch (_) {}

        function classify(metric, value) {
            // value in ms for LCP/FCP/INP/TTFB; raw number for CLS
            if (metric === 'LCP') {
                const sec = value / 1000; if (sec <= 2.5) return 'metric-good'; if (sec <= 4.0) return 'metric-warn'; return 'metric-bad';
            }
            if (metric === 'CLS') {
                const v = value; if (v <= 0.1) return 'metric-good'; if (v <= 0.25) return 'metric-warn'; return 'metric-bad';
            }
            if (metric === 'INP') {
                const ms = value; if (ms <= 200) return 'metric-good'; if (ms <= 500) return 'metric-warn'; return 'metric-bad';
            }
            if (metric === 'FCP') {
                const sec = value / 1000; if (sec <= 1.8) return 'metric-good'; if (sec <= 3.0) return 'metric-warn'; return 'metric-bad';
            }
            if (metric === 'TTFB') {
                const ms = value; if (ms <= 800) return 'metric-good'; if (ms <= 1800) return 'metric-warn'; return 'metric-bad';
            }
            return '';
        }

        function fmt(metric, value) {
            if (value == null) return '—';
            if (metric === 'CLS') return Number(value).toFixed(2);
            if (metric === 'LCP' || metric === 'FCP') return (value/1000).toFixed(2) + 's';
            if (metric === 'INP' || metric === 'TTFB') return Math.round(value) + 'ms';
            return String(value);
        }

        function renderValues(vals) {
            const group = document.createElement('div');
            group.className = 'meta-group';
            const content = document.createElement('div');
            content.className = 'meta-section';
            const wrap = document.createElement('div');
            wrap.className = 'text-stats';
            const item = document.createElement('div');
            item.className = 'meta-item';
            const label = document.createElement('div');
            label.className = 'meta-label';
            label.textContent = 'PageSpeed History';
            const value = document.createElement('div');
            value.className = 'meta-value';
            const lcpStr = fmt('LCP', vals.lcpMs); const lcpCls = vals.lcpMs!=null ? classify('LCP', vals.lcpMs) : '';
            const clsStr = fmt('CLS', vals.cls);
            const clsCls = vals.cls!=null ? classify('CLS', vals.cls) : '';
            const inpStr = fmt('INP', vals.inpMs); const inpCls = vals.inpMs!=null ? classify('INP', vals.inpMs) : '';
            const fcpStr = fmt('FCP', vals.fcpMs); const fcpCls = vals.fcpMs!=null ? classify('FCP', vals.fcpMs) : '';
            const ttfbStr = fmt('TTFB', vals.ttfbMs); const ttfbCls = vals.ttfbMs!=null ? classify('TTFB', vals.ttfbMs) : '';
            value.innerHTML = `
                <div class="stat-item" data-tooltip="LCP — время от начала загрузки до отрисовки самого большого элемента на первом экране."><div class="stat-value ${lcpCls}">${lcpStr}</div><div class="stat-label">LCP</div></div>
                <div class="stat-item" data-tooltip="CLS — суммарный сдвиг макета во время просмотра страницы."><div class="stat-value ${clsCls}">${clsStr}</div><div class="stat-label">CLS</div></div>
                <div class="stat-item" data-tooltip="INP — общая отзывчивость на действия пользователя за всё время сессии."><div class="stat-value ${inpCls}">${inpStr}</div><div class="stat-label">INP</div></div>
                <div class="stat-item" data-tooltip="FCP — время до появления первого содержимого на экране."><div class="stat-value ${fcpCls}">${fcpStr}</div><div class="stat-label">FCP</div></div>
                <div class="stat-item" data-tooltip="TTFB — время до получения первого байта ответа от сервера."><div class="stat-value ${ttfbCls}">${ttfbStr}</div><div class="stat-label">TTFB</div></div>
            `;
            item.appendChild(label); item.appendChild(value);
            wrap.appendChild(item); content.appendChild(wrap); group.appendChild(content);
            section.innerHTML = ''; section.appendChild(group);

            // Floating HTML tooltips for Overview PageSpeed History
            const targets = section.querySelectorAll('.stat-item[data-tooltip]');
            let tt = document.getElementById('psOverviewFloatTooltip');
            function showTooltip(text, x, y) {
                if (!tt) {
                    tt = document.createElement('div');
                    tt.id = 'psOverviewFloatTooltip';
                    tt.className = 'pagespeed-float-tooltip';
                    document.body.appendChild(tt);
                }
                tt.textContent = text;
                const padding = 8;
                const vw = window.innerWidth;
                const vh = window.innerHeight;
                tt.style.left = '0px';
                tt.style.top = '0px';
                tt.style.display = 'block';
                const rect = tt.getBoundingClientRect();
                let tx = Math.min(Math.max(padding, x + 12), vw - rect.width - padding);
                let ty = Math.min(Math.max(padding, y + 12), vh - rect.height - padding);
                tt.style.left = tx + 'px';
                tt.style.top = ty + 'px';
            }
            function hideTooltip() { if (tt) tt.style.display = 'none'; }
            targets.forEach(el => {
                el.addEventListener('mouseenter', (e) => { showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY); });
                el.addEventListener('mousemove', (e) => { showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY); });
                el.addEventListener('mouseleave', hideTooltip);
            });
        }

        function renderRefresh() {
            const group = document.createElement('div');
            group.className = 'meta-group';
            const content = document.createElement('div');
            content.className = 'meta-section';
            const wrap = document.createElement('div');
            wrap.className = 'text-stats';
            const item = document.createElement('div');
            item.className = 'meta-item';
            const label = document.createElement('div');
            label.className = 'meta-label';
            label.textContent = 'PageSpeed History';
            const value = document.createElement('div');
            value.className = 'meta-value';
            value.innerHTML = `
                <button id="psHistoryOverviewRefresh" class="icon-btn" title="Fetch Similar URLs metrics" aria-label="Fetch Similar URLs metrics">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
                        <path d="M23 4v6h-6"></path>
                        <path d="M1 20v-6h6"></path>
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                    </svg>
                </button>
                <span id="psHistoryOverviewSpinner" class="loader-small" style="display:none; margin-left:6px;"></span>
            `;
            item.appendChild(label); item.appendChild(value);
            wrap.appendChild(item); content.appendChild(wrap); group.appendChild(content);
            section.innerHTML = ''; section.appendChild(group);

            const btn = group.querySelector('#psHistoryOverviewRefresh');
            const spinner = group.querySelector('#psHistoryOverviewSpinner');
            if (btn) {
                btn.addEventListener('click', async () => {
                    try {
                        // Show loading state
                        btn.disabled = true;
                        btn.classList.add('loading');
                        btn.setAttribute('aria-busy', 'true');
                        if (spinner) spinner.style.display = 'inline-block';

                        const userId = await window.Utils.getUserId();
                        const payload = {
                            formFactor: device,
                            metrics: [
                                'cumulative_layout_shift',
                                'first_contentful_paint',
                                'interaction_to_next_paint',
                                'largest_contentful_paint',
                                'experimental_time_to_first_byte'
                            ],
                            request_url: url,
                            user_id: userId,
                            is_fresh: false,
                            origin: origin
                        };
                        const res = await fetch(`${API_BASE}/google/crux/api`, {
                            method: 'POST',
                            headers: { 'accept': 'application/json', 'Content-Type': 'application/json', 'X-Proxy-API-Key': API_KEY },
                            body: JSON.stringify(payload)
                        });
                        const data = await res.json();
                        if (data && data.record) {
                            // Save current metrics into metrics cache (not history cache)
                            const toSaveMetrics = {}; toSaveMetrics[metricsKey] = { data, record: data.record, last_updated: new Date().toISOString() };
                            chrome.storage.local.set(toSaveMetrics);
                            const m = data.record.metrics || {};
                            const getMs = (k) => (m[k]?.percentiles?.p75 != null ? Number(m[k].percentiles.p75) : null);
                            renderValues({
                                lcpMs: getMs('largest_contentful_paint'),
                                cls: m.cumulative_layout_shift?.percentiles?.p75 != null ? Number(m.cumulative_layout_shift.percentiles.p75) : null,
                                inpMs: getMs('interaction_to_next_paint'),
                                fcpMs: getMs('first_contentful_paint'),
                                ttfbMs: getMs('experimental_time_to_first_byte')
                            });

                            // Also fetch and cache history (timeseries) for Similar URLs charts
                            try {
                                const resHist = await fetch(`${API_BASE}/google/crux/history-api`, {
                                    method: 'POST',
                                    headers: { 'accept': 'application/json', 'Content-Type': 'application/json', 'X-Proxy-API-Key': API_KEY },
                                    body: JSON.stringify(payload)
                                });
                                const dataHist = await resHist.json();
                                if (dataHist && dataHist.record) {
                                    const toSaveHist = {}; toSaveHist[historyKey] = { data: dataHist, record: dataHist.record, last_updated: new Date().toISOString() };
                                    chrome.storage.local.set(toSaveHist);
                                }
                            } catch (e) {
                                console.debug('History fetch (post-metrics) failed:', e.message);
                            }
                        }
                    } catch (e) { console.debug('History fetch failed:', e.message); }
                    finally {
                        // Hide loading state only if the refresh UI is still present
                        try {
                            if (spinner) spinner.style.display = 'none';
                            btn.disabled = false;
                            btn.classList.remove('loading');
                            btn.removeAttribute('aria-busy');
                        } catch (_) {}
                    }
                });
            }
        }

        // Check cache strictly for PHONE device (must match PageSpeed tab settings)
        let cached = null;
        try { cached = await window.Utils.getFromStorage(historyKey); } catch (_) {}
        if (cached && cached.record) {
            const m = cached.record.metrics || {};
            function lastFromTimeseries(key) {
                try {
                    const arr = m[key]?.percentilesTimeseries?.p75s || [];
                    if (Array.isArray(arr) && arr.length) return Number(arr[arr.length - 1]);
                } catch (_) {}
                return null;
            }
            function extractMs(key) {
                let v = m[key]?.percentiles?.p75;
                if (v == null) v = lastFromTimeseries(key);
                return v != null ? Number(v) : null;
            }
            function extractNumber(key) {
                let v = m[key]?.percentiles?.p75;
                if (v == null) v = lastFromTimeseries(key);
                return v != null ? Number(v) : null;
            }
            const lcpMs = extractMs('largest_contentful_paint');
            const clsNum = extractNumber('cumulative_layout_shift');
            const inpMs = extractNumber('interaction_to_next_paint');
            const fcpMs = extractMs('first_contentful_paint');
            const ttfbMs = extractMs('experimental_time_to_first_byte');
            renderValues({ lcpMs, cls: clsNum, inpMs, fcpMs, ttfbMs });
        } else {
            renderRefresh();
        }
    } catch (e) {
        console.debug('Failed to render PageSpeed section:', e.message);
    }
}

// Check if Chart.js is loaded
document.addEventListener('DOMContentLoaded', function() {
    console.log('Chart.js available:', typeof window.Chart !== 'undefined');
    if (typeof window.Chart === 'undefined') {
        console.error('Chart.js library is not loaded!');
    }
});