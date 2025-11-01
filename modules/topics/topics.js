// Topics of Interest Module for LSI Analyzer

let topicsDataInitialized = false;
let topicsIsExtractingEntities = false;
let topicsCurrentExtractedData = null;
let topicsUserExtractedData = null;
let topicsUserCacheLoaded = false;
let topicsLastApiTextPayload = '';

// Cache for extracted entities
let topicsEntitiesCache = [];

// Trends functionality
let topicsSelectedCountry = 'us';
let topicsTrendsCache = new Map();
let topicsSimilarityCache = new Map();
let topicsSpoAnalysisCache = new Map();
let topicsIsDragging = false;

// Countries list for trends
const topicsCountries = [
    { code: 'us', name: 'United States', flag: '🇺🇸' },
    { code: 'gb', name: 'United Kingdom', flag: '🇬🇧' },
    { code: 'ca', name: 'Canada', flag: '🇨🇦' },
    { code: 'au', name: 'Australia', flag: '🇦🇺' },
    { code: 'de', name: 'Germany', flag: '🇩🇪' },
    { code: 'fr', name: 'France', flag: '🇫🇷' },
    { code: 'it', name: 'Italy', flag: '🇮🇹' },
    { code: 'es', name: 'Spain', flag: '🇪🇸' },
    { code: 'nl', name: 'Netherlands', flag: '🇳🇱' },
    { code: 'br', name: 'Brazil', flag: '🇧🇷' },
    { code: 'mx', name: 'Mexico', flag: '🇲🇽' },
    { code: 'jp', name: 'Japan', flag: '🇯🇵' },
    { code: 'kr', name: 'South Korea', flag: '🇰🇷' },
    { code: 'cn', name: 'China', flag: '🇨🇳' },
    { code: 'in', name: 'India', flag: '🇮🇳' },
    { code: 'ru', name: 'Russia', flag: '🇷🇺' },
    { code: 'sg', name: 'Singapore', flag: '🇸🇬' }
];

// Map to store mention data by unique ID (to avoid JSON in HTML)
let topicsMentionDataMap = new Map();

// User cache for edited field values and extracted entities
let topicsUserFieldsCache = {
    title: null,
    h1: null, 
    description: null,
    first1000: null
};



// Module dependencies
let topicsGetFromStorage;
let topicsGetUserId;
let topicsLogApiUsage;
let topicsMetadataCache;
let topicsActiveTabId;
let topicsAddRefreshButton;

function topicsEscapeHtml(unsafe) {
    if (!unsafe) return '';
    // Convert to string if it's not already a string
    const str = typeof unsafe === 'string' ? unsafe : String(unsafe);
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function initTopicsModule(dependencies) {
    topicsGetFromStorage = dependencies.getFromStorage;
    topicsGetUserId = dependencies.getUserId;
    topicsLogApiUsage = dependencies.logApiUsage;
    topicsMetadataCache = dependencies.metadataCache;
    topicsActiveTabId = dependencies.activeTabId;
    topicsAddRefreshButton = dependencies.addRefreshButton;
    
    // Load trends cache
    loadTrendsCache();
    
    // Load similarity cache
    loadSimilarityCache();
    
    // Load SPO analysis cache
    loadSpoAnalysisCache();
}

// User cache management
async function loadUserCache() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const userCacheKey = `topics_user_cache_${tab.url}`;
        
        console.log('Loading user cache with key:', userCacheKey);
        
        const cachedUserData = await topicsGetFromStorage(userCacheKey);
        
        // Always set cache loaded to true after attempting to load
        topicsUserCacheLoaded = true;
        
        if (cachedUserData) {
            console.log('Found cached user data:', cachedUserData);
            
            // Load field values
            if (cachedUserData.fieldValues) {
                console.log('Loading field values from cache:', cachedUserData.fieldValues);
                topicsUserFieldsCache = { ...topicsUserFieldsCache, ...cachedUserData.fieldValues };
            }
            
            // Load extracted entities data
            if (cachedUserData.extractedData) {
                console.log('Loading extracted data from cache, entities count:', cachedUserData.extractedData.entities?.length || 0);
                topicsUserExtractedData = cachedUserData.extractedData;
                topicsCurrentExtractedData = cachedUserData.extractedData;
                // Initialize entities cache
                topicsEntitiesCache = cachedUserData.extractedData.entities || [];
                
                // Show refresh button since data is available
                const refreshButton = document.getElementById('topicsRefreshIcon');
                if (refreshButton) {
                    refreshButton.classList.remove('hidden');
                }
                
                // Update accordion header with cached entity data
                updateTopicsEntityCount(cachedUserData.extractedData.entities || []);
            }
        
            // Load last API text payload
            if (cachedUserData.lastApiTextPayload) {
                console.log('Loading last API text payload from cache, length:', cachedUserData.lastApiTextPayload.length);
                topicsLastApiTextPayload = cachedUserData.lastApiTextPayload;
            }
        } else {
            console.log('No cached user data found for key:', userCacheKey);
        }
}

async function saveUserCache() {
    if (!topicsUserCacheLoaded) {
        console.log('User cache not loaded, skipping save');
        return;
    }
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const userCacheKey = `topics_user_cache_${tab.url}`;
    
    const cacheData = {
        fieldValues: topicsUserFieldsCache,
        extractedData: topicsUserExtractedData,
        lastApiTextPayload: topicsLastApiTextPayload,
        timestamp: new Date().toISOString()
    };
    
    console.log('Saving user cache with key:', userCacheKey);
    console.log('Cache data being saved:', {
        hasFieldValues: !!cacheData.fieldValues,
        hasExtractedData: !!cacheData.extractedData,
        entitiesCount: cacheData.extractedData?.entities?.length || 0,
        textPayloadLength: cacheData.lastApiTextPayload?.length || 0,
        timestamp: cacheData.timestamp
    });
    
    chrome.storage.local.set({ [userCacheKey]: cacheData }, () => {
        console.log('User cache saved successfully');
    });
}

function clearUserCache() {
    topicsUserFieldsCache = {
        title: null,
        h1: null,
        description: null,
        first1000: null
    };
    topicsUserExtractedData = null;
    topicsCurrentExtractedData = null;
    topicsLastApiTextPayload = '';
    topicsUserCacheLoaded = false;
    // Clear entities cache
    topicsEntitiesCache = [];
    // Clear mention data map
    topicsMentionDataMap.clear();
}

function updateFieldDisplay(fieldName, value) {
    const displayElement = document.getElementById(`${fieldName}Display`);
    const editElement = document.getElementById(`${fieldName}Edit`);
    
    if (displayElement && value !== null) {
        displayElement.innerHTML = topicsEscapeHtml(value);
    }
    if (editElement && value !== null) {
        editElement.value = value;
    }
}

async function getFirst1000CharsFromPage() {
    try {
        // Get current tab to send message to content script
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        // Get text from the page via content script
        const textResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });
        
        if (!textResponse || !textResponse.text) {
            console.warn('Failed to get page text from content script');
            return '';
        }
        
        const pageText = textResponse.text;
        
        // Remove title and description if present at the beginning
    const metadataCache = topicsMetadataCache();
    const pageTitle = metadataCache ? metadataCache.title || '' : '';
        const pageDescription = metadataCache ? metadataCache.description || '' : '';
        
        let processedText = pageText;
        
        // Remove title from the beginning if it matches
        if (pageTitle && processedText.toLowerCase().startsWith(pageTitle.toLowerCase())) {
            processedText = processedText.substring(pageTitle.length).replace(/^\s+/, '');
        }
        
        // Remove description from the beginning if it matches
        if (pageDescription && processedText.toLowerCase().startsWith(pageDescription.toLowerCase())) {
            processedText = processedText.substring(pageDescription.length).replace(/^\s+/, '');
        }
        
        return processedText.substring(0, 1000);
    } catch (error) {
        console.error('Error getting page text:', error);
        return '';
    }
}

function initializeTopicsAccordion() {
    const accordionHeader = document.querySelector('#topicsOfInterestAccordionContent').previousElementSibling;
    const content = document.getElementById('topicsOfInterestAccordionContent');
    const icon = accordionHeader.querySelector('.accordion-icon');

    accordionHeader.addEventListener('click', async (e) => {
        // Prevent event if clicking on a button inside the header
        if (e.target.closest('button')) {
            return;
        }
        
        if (content.style.maxHeight) {
            content.style.maxHeight = null;
            icon.textContent = '▼';
        } else {
            icon.textContent = '▲';
            if (!topicsDataInitialized) {
                // Initialize only the entity extraction interface
                await initializeEntityExtractionInterface();
                topicsDataInitialized = true;
            }
            content.style.maxHeight = content.scrollHeight + "px";
        }
    });
    
    // Add refresh button event listener
    const refreshButton = document.getElementById('topicsRefreshIcon');
    if (refreshButton) {
        refreshButton.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent accordion toggle
            handleTopicsRefresh();
        });
    }
    
    // Check for cached data and update header immediately
    checkAndUpdateTopicsHeader();
}

async function checkAndUpdateTopicsHeader() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const userCacheKey = `topics_user_cache_${tab.url}`;
        const cachedUserData = await topicsGetFromStorage(userCacheKey);
        
        if (cachedUserData && cachedUserData.extractedData && cachedUserData.extractedData.entities) {
            console.log('Updating topics header with cached entities:', cachedUserData.extractedData.entities.length);
            updateTopicsEntityCount(cachedUserData.extractedData.entities);
            
            // Also show refresh button since data is available
            const refreshButton = document.getElementById('topicsRefreshIcon');
            if (refreshButton) {
                refreshButton.classList.remove('hidden');
            }
        } else {
            console.log('No cached entity data found for header update');
            updateTopicsEntityCount([]);
        }
    } catch (error) {
        console.error('Error checking cached data for header update:', error);
        updateTopicsEntityCount([]);
    }
}

async function handleTopicsRefresh() {
    // Force refresh topics data from API and overwrite local storage
    // Show loading state
    const refreshButton = document.getElementById('topicsRefreshIcon');
    if (refreshButton) {
        refreshButton.style.animation = 'spin 1s linear infinite';
        refreshButton.title = 'Обновление...';
    }

    try {
        // Clear cache to force refresh
        topicsEntitiesCache = [];
        clearUserCache();
        
        // Re-extract entities with fresh data
        const extractBtn = document.getElementById('extractEntitiesBtn');
        if (extractBtn) {
            // Trigger entity extraction
            await handleExtractEntities();
        }
        
        // Update refresh button title
        if (refreshButton) {
            refreshButton.title = 'Обновить топики интересов';
        }
        
    } catch (error) {
        console.error('Topics refresh failed:', error);
        showNotificationPopup(`Ошибка при обновлении топиков интересов: ${error.message}`, 'error');
        
        // Reset button state on error
        if (refreshButton) {
            refreshButton.title = 'Обновить топики интересов';
        }
    } finally {
        // Stop animation
        if (refreshButton) {
            refreshButton.style.animation = '';
        }
    }
}

async function initializeEntityExtractionInterface() {
    const container = document.getElementById('topicsOfInterestContainer');
    const content = document.getElementById('topicsOfInterestAccordionContent');

    console.log('Initializing entity extraction interface');
    
    // Load user cache for field edits and extracted entities
    await loadUserCache();
    
    // Initialize the entity extraction interface without API call
    await displayEntityExtractionInterface();
    
    console.log('Checking for cached data:', {
        userCacheLoaded: topicsUserCacheLoaded,
        hasExtractedData: !!topicsUserExtractedData
    });
    
        // If we have cached user extracted data, restore it
        if (topicsUserCacheLoaded && topicsUserExtractedData) {
            console.log('Restoring cached user entity extractions');
        // Add small delay to ensure DOM is ready
        setTimeout(() => {
            restoreUserEntityExtractions();
            // Update accordion height after restoration
            updateTopicsAccordionHeight(50);
            
            // Scroll to analysis results if they exist
            const analysisResults = document.querySelector('.analysis-results-section');
            if (analysisResults) {
                setTimeout(() => {
                    analysisResults.scrollIntoView({ 
                        behavior: 'smooth', 
                        block: 'nearest',
                        inline: 'nearest'
                    });
                }, 200);
            }
        }, 100);
    } else {
        console.log('No cached extracted data to restore');
        // Set initial height for empty content
        updateTopicsAccordionHeight(10);
    }
    
    console.log('Entity extraction interface initialized');
}

async function displayEntityExtractionInterface() {
    const container = document.getElementById('topicsOfInterestContainer');

    // Get page data for editable fields - use cached values if available
    const metadataCache = topicsMetadataCache();
    const pageTitle = topicsUserFieldsCache.title !== null 
        ? topicsUserFieldsCache.title 
        : (metadataCache ? metadataCache.title || '' : '');
    const pageH1 = topicsUserFieldsCache.h1 !== null 
        ? topicsUserFieldsCache.h1 
        : (metadataCache?.headings?.find(h => h.tag === 'H1')?.text || '');
    const pageDescription = topicsUserFieldsCache.description !== null 
        ? topicsUserFieldsCache.description 
        : (metadataCache?.description || '');
    
    // Get first 1000 characters - use cached value if available
    let pageFirst1000 = '';
    if (topicsUserFieldsCache.first1000 !== null) {
        pageFirst1000 = topicsUserFieldsCache.first1000;
    } else {
        pageFirst1000 = await getFirst1000CharsFromPage();
    }

    // Store field values in cache if they were loaded from metadata
    if (topicsUserFieldsCache.title === null && pageTitle) {
        topicsUserFieldsCache.title = pageTitle;
    }
    if (topicsUserFieldsCache.h1 === null && pageH1) {
        topicsUserFieldsCache.h1 = pageH1;
    }
    if (topicsUserFieldsCache.description === null && pageDescription) {
        topicsUserFieldsCache.description = pageDescription;
    }
    if (topicsUserFieldsCache.first1000 === null && pageFirst1000) {
        topicsUserFieldsCache.first1000 = pageFirst1000;
    }
    
    console.log('Field values for interface:', {
        title: pageTitle.substring(0, 50) + '...',
        h1: pageH1.substring(0, 50) + '...',
        description: pageDescription.substring(0, 50) + '...',
        first1000: pageFirst1000.substring(0, 50) + '...'
    });

    // Create HTML for entity extraction interface only
    container.innerHTML = createEntityExtractionHTML(pageTitle, pageH1, pageDescription, pageFirst1000);

    // Add event listeners
    addEntityExtractionEventListeners();
    
    // Note: SPO Analysis buttons are already shown by addEntityExtractionEventListeners()
    // for fields with content. No need to hide them as they work with any text.
    
    // Save field values to cache
    await saveUserCache();
}

function createEntityExtractionHTML(pageTitle, pageH1, pageDescription, pageFirst1000) {
    return `
        <div class="meta-section entity-extraction-section">
            <div class="meta-section-title">
                <div class="entities-color-legend">
                    <div class="legend-item">
                        <div class="legend-color key-entities"></div>
                        <span>Ключевые сущности</span>
                    </div>
                    <div class="legend-item">
                        <div class="legend-color additional-entities"></div>
                        <span>Дополнительные сущности</span>
                    </div>
                </div>
                <div class="topics-header-controls">
                    <button class="close-all-popups-btn" title="Закрыть все popup" style="display: none;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                        Закрыть все
                    </button>
                    <div class="topics-country-selector-wrapper">
                    <div class="custom-selector" id="topicsCountrySelectorWrapper">
                        <div class="selector-display">
                            <span class="selector-flag">${topicsCountries.find(c => c.code === topicsSelectedCountry)?.flag || '🇺🇸'}</span> 
                            <span>${topicsCountries.find(c => c.code === topicsSelectedCountry)?.name || 'United States'}</span> 
                            <span class="selector-arrow">▼</span>
                        </div>
                        <ul class="selector-dropdown">
                            ${topicsCountries.map(c => `
                                <li class="selector-option" data-value="${c.code}">
                                    <span class="selector-flag">${c.flag}</span> <span>${c.name}</span>
                                </li>`).join('')}
                        </ul>
                    </div>
                    </div>
                </div>
            </div>
            
            <div class="editable-field-group">
                <div class="editable-field">
                    <div class="field-row">
                        <label class="field-label">Title</label>
                        <div class="field-content">
                            <div class="field-display" id="titleDisplay">${topicsEscapeHtml(pageTitle)}</div>
                            <textarea class="field-edit" id="titleEdit" style="display: none;">${pageTitle}</textarea>
                            <div class="field-buttons">
                                <button class="edit-btn" data-field="title" title="Редактировать">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                    </svg>
                                </button>

                            </div>
                        </div>
                    </div>
                    <button class="facts-btn" data-field="title" title="Показать факты" style="display: none;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="m12 1 0 6"></path>
                            <path d="m12 17 0 6"></path>
                            <path d="m4.22 4.22 4.24 4.24"></path>
                            <path d="m15.54 15.54 4.24 4.24"></path>
                            <path d="m1 12 6 0"></path>
                            <path d="m17 12 6 0"></path>
                            <path d="m4.22 19.78 4.24-4.24"></path>
                            <path d="m15.54 8.46 4.24-4.24"></path>
                        </svg>
                        <span class="facts-count">Найдено фактов 0</span>
                    </button>
                    <div class="field-analysis-buttons" data-field="title">
                        <button class="analysis-btn spo-analysis-btn" data-field="title" data-analysis="spo" title="SPO Analysis">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="3"></circle>
                                <circle cx="12" cy="5" r="1"></circle>
                                <circle cx="12" cy="19" r="1"></circle>
                                <circle cx="5" cy="12" r="1"></circle>
                                <circle cx="19" cy="12" r="1"></circle>
                            </svg>
                            SPO Analysis
                        </button>

                    </div>
                </div>

                <div class="editable-field">
                    <div class="field-row">
                        <label class="field-label">H1</label>
                        <div class="field-content">
                            <div class="field-display" id="h1Display">${topicsEscapeHtml(pageH1)}</div>
                            <textarea class="field-edit" id="h1Edit" style="display: none;">${pageH1}</textarea>
                            <div class="field-buttons">
                                <button class="edit-btn" data-field="h1" title="Редактировать">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                    </svg>
                                </button>

                            </div>
                        </div>
                    </div>
                    <button class="facts-btn" data-field="h1" title="Показать факты" style="display: none;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="m12 1 0 6"></path>
                            <path d="m12 17 0 6"></path>
                            <path d="m4.22 4.22 4.24 4.24"></path>
                            <path d="m15.54 15.54 4.24 4.24"></path>
                            <path d="m1 12 6 0"></path>
                            <path d="m17 12 6 0"></path>
                            <path d="m4.22 19.78 4.24-4.24"></path>
                            <path d="m15.54 8.46 4.24-4.24"></path>
                        </svg>
                        <span class="facts-count">Найдено фактов 0</span>
                    </button>
                    <div class="field-analysis-buttons" data-field="h1">
                        <button class="analysis-btn spo-analysis-btn" data-field="h1" data-analysis="spo" title="SPO Analysis">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="3"></circle>
                                <circle cx="12" cy="5" r="1"></circle>
                                <circle cx="12" cy="19" r="1"></circle>
                                <circle cx="5" cy="12" r="1"></circle>
                                <circle cx="19" cy="12" r="1"></circle>
                            </svg>
                            SPO Analysis
                        </button>

                    </div>
                </div>

                <div class="editable-field">
                    <div class="field-row">
                        <label class="field-label">Description</label>
                        <div class="field-content">
                            <div class="field-display" id="descriptionDisplay">${topicsEscapeHtml(pageDescription)}</div>
                            <textarea class="field-edit" id="descriptionEdit" style="display: none;">${pageDescription}</textarea>
                            <div class="field-buttons">

                                <button class="edit-btn" data-field="description" title="Редактировать">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                    </svg>
                                </button>

                            </div>
                        </div>
                    </div>
                    <button class="facts-btn" data-field="description" title="Показать факты" style="display: none;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="m12 1 0 6"></path>
                            <path d="m12 17 0 6"></path>
                            <path d="m4.22 4.22 4.24 4.24"></path>
                            <path d="m15.54 15.54 4.24 4.24"></path>
                            <path d="m1 12 6 0"></path>
                            <path d="m17 12 6 0"></path>
                            <path d="m4.22 19.78 4.24-4.24"></path>
                            <path d="m15.54 8.46 4.24-4.24"></path>
                        </svg>
                        <span class="facts-count">Найдено фактов 0</span>
                    </button>
                    <div class="field-analysis-buttons" data-field="description">
                        <button class="analysis-btn spo-analysis-btn" data-field="description" data-analysis="spo" title="SPO Analysis">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="3"></circle>
                                <circle cx="12" cy="5" r="1"></circle>
                                <circle cx="12" cy="19" r="1"></circle>
                                <circle cx="5" cy="12" r="1"></circle>
                                <circle cx="19" cy="12" r="1"></circle>
                            </svg>
                            SPO Analysis
                        </button>

                    </div>
                </div>

                <div class="editable-field">
                    <div class="field-row">
                        <label class="field-label">Первые 1000 символов</label>
                        <div class="field-content">
                            <div class="field-display" id="first1000Display">${topicsEscapeHtml(pageFirst1000)}</div>
                            <textarea class="field-edit" id="first1000Edit" style="display: none;">${pageFirst1000}</textarea>
                            <div class="field-buttons">
                            <button class="edit-btn" data-field="first1000" title="Редактировать">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2-2v-7"></path>
                                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                </svg>
                            </button>

                            </div>
                        </div>
                    </div>
                    <button class="facts-btn" data-field="first1000" title="Показать факты" style="display: none;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="m12 1 0 6"></path>
                            <path d="m12 17 0 6"></path>
                            <path d="m4.22 4.22 4.24 4.24"></path>
                            <path d="m15.54 15.54 4.24 4.24"></path>
                            <path d="m1 12 6 0"></path>
                            <path d="m17 12 6 0"></path>
                            <path d="m4.22 19.78 4.24-4.24"></path>
                            <path d="m15.54 8.46 4.24-4.24"></path>
                        </svg>
                        <span class="facts-count">Найдено фактов 0</span>
                    </button>
                    <div class="field-analysis-buttons" data-field="first1000">
                        <button class="analysis-btn spo-analysis-btn" data-field="first1000" data-analysis="spo" title="SPO Analysis">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="3"></circle>
                                <circle cx="12" cy="5" r="1"></circle>
                                <circle cx="12" cy="19" r="1"></circle>
                                <circle cx="5" cy="12" r="1"></circle>
                                <circle cx="19" cy="12" r="1"></circle>
                            </svg>
                            SPO Analysis
                        </button>

                    </div>
                </div>

                <div class="extract-entities-section">
                    <button class="extract-entities-btn" id="extractEntitiesBtn">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="11" cy="11" r="8"></circle>
                            <path d="m21 21-4.35-4.35"></path>
                        </svg>
                        Извлечь сущности
                        </button>
                </div>
                    </div>
                </div>
            `;
        }

function addEntityExtractionEventListeners() {
    // Add event listeners for editable fields
    document.querySelectorAll('.edit-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const field = e.currentTarget.dataset.field;
            toggleFieldEdit(field);
        });
    });

    // Add event listener for extract entities button
    const extractBtn = document.getElementById('extractEntitiesBtn');
    if (extractBtn) {
        // Check if entities were already extracted
        const hasEntities = topicsEntitiesCache && topicsEntitiesCache.length > 0;
        
        // Initialize button state
        updateExtractButton(hasEntities);
        
        extractBtn.addEventListener('click', () => {
            // If entities already exist, this becomes a refresh button
            const isRefresh = hasEntities || extractBtn.classList.contains('refresh-mode');
            handleExtractEntities(isRefresh);
        });
    }
    

    // Add event listener for country selector
    const countrySelectorWrapper = document.getElementById('topicsCountrySelectorWrapper');
    if (countrySelectorWrapper) {
        const selectorDisplay = countrySelectorWrapper.querySelector('.selector-display');
        const dropdown = countrySelectorWrapper.querySelector('.selector-dropdown');
        
        selectorDisplay.addEventListener('click', (e) => {
            e.stopPropagation();
            dropdown.style.display = dropdown.style.display === 'block' ? 'none' : 'block';
        });
        
        dropdown.addEventListener('click', (e) => {
            if (e.target.closest('.selector-option')) {
                const option = e.target.closest('.selector-option');
                const countryCode = option.dataset.value;
                const country = topicsCountries.find(c => c.code === countryCode);
                
                if (country) {
                    topicsSelectedCountry = countryCode;
                    
                    // Update selector display
                    selectorDisplay.innerHTML = `
                        <span class="selector-flag">${country.flag}</span> 
                        <span>${country.name}</span> 
                        <span class="selector-arrow">▼</span>
                    `;
                    
                    dropdown.style.display = 'none';
                }
            }
        });
        
        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!countrySelectorWrapper.contains(e.target)) {
                dropdown.style.display = 'none';
            }
        });
    }

    // Add event listeners for new analysis buttons
    document.querySelectorAll('.analysis-btn').forEach(analysisBtn => {
        analysisBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const field = e.currentTarget.dataset.field;
            const analysisType = e.currentTarget.dataset.analysis;
            
            if (analysisType === 'spo') {
                handleSpoAnalysis(field);
            }
        });
    });
    
    // Show SPO Analysis buttons for all fields with content immediately after HTML creation
    ['title', 'h1', 'description', 'first1000'].forEach(fieldName => {
        showSpoAnalysisButtonIfHasContent(fieldName);
    });
    
    // Add event listener for "Close all popups" button
    const closeAllBtn = document.querySelector('.close-all-popups-btn');
    if (closeAllBtn) {
        closeAllBtn.addEventListener('click', () => {
            closeAllEntityPopups();
        });
    }
}

// Function to close all entity popups
function closeAllEntityPopups() {
    const allPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup');
    allPopups.forEach(popup => popup.remove());
    
    // Remove active class from all highlights
    document.querySelectorAll('.entity-highlight.active').forEach(highlight => {
        highlight.classList.remove('active');
    });
    
    // Hide the "Close all" button
    updateCloseAllButtonVisibility();
}

// Function to show/hide "Close all" button based on popup count
function updateCloseAllButtonVisibility() {
    const allPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup');
    const closeAllBtn = document.querySelector('.close-all-popups-btn');
    
    if (closeAllBtn) {
        if (allPopups.length > 0) {
            closeAllBtn.style.display = 'flex';
        } else {
            closeAllBtn.style.display = 'none';
        }
    }
}

// Function to toggle field editing mode
function toggleFieldEdit(field) {
    const display = document.getElementById(`${field}Display`);
    const edit = document.getElementById(`${field}Edit`);
    const button = document.querySelector(`[data-field="${field}"]`);
    
    if (!display || !edit || !button) return;
    
    const isEditing = edit.style.display !== 'none';
    
    if (isEditing) {
        // Save changes and switch to display mode
        const newValue = edit.value;
        const originalText = display.textContent || '';
        
        // Check if text actually changed
        if (newValue === originalText) {
            // No changes - restore original HTML with highlights if they exist
            // Just switch back to display mode without changing innerHTML
            
            // Show SPO results again if they were hidden
            const fieldContainer = display.closest('.editable-field');
            const spoResults = fieldContainer?.querySelector('.spo-results');
            if (spoResults) {
                spoResults.style.display = 'block';
            }
            
            // Show analysis buttons again if entities exist for this field
            // Check if the field has highlighted entities
            const hasEntities = display.querySelectorAll('.entity-highlight').length > 0;
            if (hasEntities) {
                showAnalysisButtonsForField(field);
            } else {
                // Even if no entities, show SPO Analysis button if field has content
                showSpoAnalysisButtonIfHasContent(field);
            }
        } else {
            // Text changed - update with new escaped HTML (highlights will be restored on next extraction)
            display.innerHTML = topicsEscapeHtml(newValue);
            
            // Save the edited value to user cache
            topicsUserFieldsCache[field] = newValue;
            saveUserCache(); // Save to storage
            
            // Hide analysis results when any text is changed (they're no longer valid)
            const analysisResults = document.querySelector('.analysis-results-section');
            if (analysisResults) {
                analysisResults.style.display = 'none';
            }
            
            // Hide SPO results for this field when text is changed
            const fieldContainer = display.closest('.editable-field');
            const spoResults = fieldContainer?.querySelector('.spo-results');
            if (spoResults) {
                spoResults.remove();
            }
            
            // Hide analysis buttons when text is changed (entities are no longer valid)
            hideAnalysisButtonsForField(field);
            
            // But show SPO Analysis button if new content exists
            showSpoAnalysisButtonIfHasContent(field);
        }
        
        display.style.display = 'block';
        edit.style.display = 'none';
        
        // Update button icon to edit icon
        button.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
        `;
        button.title = 'Редактировать';
    } else {
        // Switch to edit mode - get plain text content (without HTML markup)
        edit.value = display.textContent || '';
        display.style.display = 'none';
        edit.style.display = 'block';
        edit.focus();
        
        // Hide SPO results for this field during editing
        const fieldContainer = display.closest('.editable-field');
        const spoResults = fieldContainer?.querySelector('.spo-results');
        if (spoResults) {
            spoResults.style.display = 'none';
        }
        
        // Hide analysis buttons during editing
        hideAnalysisButtonsForField(field);
        
        // Update button icon to save icon
        button.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="20,6 9,17 4,12"></polyline>
            </svg>
        `;
        button.title = 'Сохранить';
    }
}

// Helper function to get field content
function getFieldContent(field) {
    const displayElement = document.getElementById(`${field}Display`);
    const editElement = document.getElementById(`${field}Edit`);
    
    if (editElement && editElement.style.display !== 'none') {
        return editElement.value || '';
    } else if (displayElement) {
        return displayElement.textContent || '';
    }
    return '';
}

// Placeholder functions for analysis handlers

async function handleSpoAnalysis(field) {
    console.log(`SPO Analysis requested for field: ${field}`);
    
    // Get field content
    const fieldContent = getFieldContent(field).trim();
    if (!fieldContent) {
        alert(`No content found in field: ${field}`);
        return;
    }
    
    // Create cache key based on field content (safe for Unicode)
    // Use a simple hash of the content length and first/last few characters
    const contentLength = fieldContent.length;
    const contentStart = fieldContent.slice(0, 10).replace(/[^\w]/g, '');
    const contentEnd = fieldContent.slice(-10).replace(/[^\w]/g, '');
    const cacheKey = `${field}_${contentLength}_${contentStart}_${contentEnd}`;
    
    // Check cache first
    if (topicsSpoAnalysisCache.has(cacheKey)) {
        console.log('Loading SPO analysis from cache for:', field);
        displaySpoAnalysisPopup(topicsSpoAnalysisCache.get(cacheKey), field, fieldContent);
        return;
    }
    
    // Find the button to show loading state
    const button = document.querySelector(`[data-field="${field}"][data-analysis="spo"]`);
    if (!button) return;
    
    const originalButtonHTML = button.innerHTML;
    
    // Show loading state
    button.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spin">
            <path d="m21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path>
            <path d="M3 21v-5h5"></path>
            <path d="m3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path>
            <path d="M21 3v5h-5"></path>
        </svg>
        Analyzing...
    `;
    button.disabled = true;
    
    try {
        // Get user ID
        const userId = await topicsGetUserId();
        
        // Get current URL
        let currentUrl = window.location.href;
        if (currentUrl.startsWith('chrome-extension://')) {
            try {
                const tabs = await chrome.tabs.query({active: true, currentWindow: true});
                if (tabs.length > 0) {
                    currentUrl = tabs[0].url;
                }
            } catch (error) {
                console.log('Could not get tab URL:', error);
            }
        }
        
        const requestPayload = {
            text: fieldContent,
            extractors: ["topics", "words", "phrases", "dependency-trees", "relations"],
            url: currentUrl,
            user_id: String(userId || 'anonymous')
        };
        
        console.log('Sending SPO analysis request:', requestPayload);
        
        const sessTx = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        const tokenTx = sessTx && sessTx.access_token ? sessTx.access_token : null;
        const response = await fetch('https://chrome-external-api.onrender.com/textrazor/analyze', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'Content-Type': 'application/json',
                ...(tokenTx ? { 'Authorization': `Bearer ${tokenTx}` } : {})
            },
            body: JSON.stringify(requestPayload)
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('SPO analysis API response:', data);
        
        // Cache the result
        topicsSpoAnalysisCache.set(cacheKey, data);
        saveSpoAnalysisCache();
        
        // Display the popup with results
        displaySpoAnalysisPopup(data, field, fieldContent);
        
    } catch (error) {
        console.error('Error in SPO analysis:', error);
        showNotificationPopup(`Error analyzing SPO relations: ${error.message}`, 'error');
    } finally {
        // Restore button state
        button.innerHTML = originalButtonHTML;
        button.disabled = false;
    }
}

// Function to display SPO analysis popup
function displaySpoAnalysisPopup(apiData, field, fieldContent) {
    // Create popup element
    const popup = document.createElement('div');
    popup.className = 'spo-analysis-popup compact';
    popup.id = `spo-analysis-popup-${field}`;
    
    // Check if popup already exists and bring to front
    const existingPopup = document.getElementById(popup.id);
    if (existingPopup) {
        existingPopup.style.zIndex = getHighestZIndex() + 1;
        existingPopup.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }
    
    // Extract data from API response
    const response = apiData.response || {};
    const words = response.sentences ? response.sentences.flatMap(s => s.words || []) : [];
    const relations = response.relations || [];
    const properties = response.properties || [];
    
    // Don't create popup if no data to display
    if (relations.length === 0 && properties.length === 0) {
        showNotificationPopup('No SPO relations or Property-Predicate data found for this field.', 'info');
        return;
    }
    
    // Helper function to get words by positions
    function getWordsByPositions(positions) {
        if (!positions || !Array.isArray(positions)) return [];
        return positions.map(pos => words[pos]?.token || '').filter(token => token).join(' ');
    }
    
    // Create SPO relations table (limit to first 5 for compactness)
    let spoRelationsHTML = '';
    if (relations.length > 0) {
        const visibleRelations = relations.slice(0, 5);
        const hiddenRelations = relations.slice(5);
        
        spoRelationsHTML = `
            <div class="spo-section">
                <h4>SPO Relations (${relations.length})</h4>
                <div class="spo-table-container">
                    <table class="spo-table compact">
                        ${visibleRelations.map((relation, index) => {
                            const subject = relation.params?.find(p => p.relation === 'SUBJECT');
                            const object = relation.params?.find(p => p.relation === 'OBJECT');
                            const predicate = relation.wordPositions;
                            
                            const subjectText = getWordsByPositions(subject?.wordPositions);
                            const objectText = getWordsByPositions(object?.wordPositions);
                            const predicateText = getWordsByPositions(predicate);
                            
                            return `
                                <tr>
                                    <td class="subject-cell" title="Subject">${topicsEscapeHtml(subjectText)}</td>
                                    <td class="predicate-cell" title="Predicate">${topicsEscapeHtml(predicateText)}</td>
                                    <td class="object-cell" title="Object">${topicsEscapeHtml(objectText)}</td>
                                </tr>
                            `;
                        }).join('')}
                        ${hiddenRelations.length > 0 ? `
                            <tbody class="hidden-spo-relations" style="display: none;">
                                ${hiddenRelations.map((relation, index) => {
                                    const subject = relation.params?.find(p => p.relation === 'SUBJECT');
                                    const object = relation.params?.find(p => p.relation === 'OBJECT');
                                    const predicate = relation.wordPositions;
                                    
                                    const subjectText = getWordsByPositions(subject?.wordPositions);
                                    const objectText = getWordsByPositions(object?.wordPositions);
                                    const predicateText = getWordsByPositions(predicate);
                                    
                                    return `
                                        <tr>
                                            <td class="subject-cell" title="Subject">${topicsEscapeHtml(subjectText)}</td>
                                            <td class="predicate-cell" title="Predicate">${topicsEscapeHtml(predicateText)}</td>
                                            <td class="object-cell" title="Object">${topicsEscapeHtml(objectText)}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        ` : ''}
                    </table>
                </div>
                ${hiddenRelations.length > 0 ? `
                    <button class="show-more-spo-btn" data-target="spo">
                        <span class="show-more-text">Show ${hiddenRelations.length} more</span>
                        <span class="show-less-text" style="display: none;">Show less</span>
                    </button>
                ` : ''}
            </div>
        `;
    }
    // Note: No else block - if no relations, spoRelationsHTML stays empty
    
    // Create Property-Predicate table (limit to first 5 for compactness)
    let propertyPredicateHTML = '';
    if (properties.length > 0) {
        const visibleProperties = properties.slice(0, 5);
        const hiddenProperties = properties.slice(5);
        
        propertyPredicateHTML = `
            <div class="property-section">
                <h4>Property-Predicate (${properties.length})</h4>
                <div class="property-table-container">
                    <table class="property-table compact">
                        ${visibleProperties.map((property, index) => {
                            const predicateText = getWordsByPositions(property.wordPositions);
                            const propertyText = getWordsByPositions(property.propertyPositions);
                            
                            return `
                                <tr>
                                    <td class="predicate-cell" title="Predicate">${topicsEscapeHtml(predicateText)}</td>
                                    <td class="property-cell" title="Property">${topicsEscapeHtml(propertyText)}</td>
                                </tr>
                            `;
                        }).join('')}
                        ${hiddenProperties.length > 0 ? `
                            <tbody class="hidden-property-relations" style="display: none;">
                                ${hiddenProperties.map((property, index) => {
                                    const predicateText = getWordsByPositions(property.wordPositions);
                                    const propertyText = getWordsByPositions(property.propertyPositions);
                                    
                                    return `
                                        <tr>
                                            <td class="predicate-cell" title="Predicate">${topicsEscapeHtml(predicateText)}</td>
                                            <td class="property-cell" title="Property">${topicsEscapeHtml(propertyText)}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        ` : ''}
                    </table>
                </div>
                ${hiddenProperties.length > 0 ? `
                    <button class="show-more-spo-btn" data-target="property">
                        <span class="show-more-text">Show ${hiddenProperties.length} more</span>
                        <span class="show-less-text" style="display: none;">Show less</span>
                    </button>
                ` : ''}
            </div>
        `;
    }
    // Note: No else block - if no properties, propertyPredicateHTML stays empty
    
    popup.innerHTML = `
        <div class="spo-analysis-header">
            <div class="spo-analysis-title">
                <h3>SPO Analysis - ${field.charAt(0).toUpperCase() + field.slice(1)}</h3>
                <div class="spo-analysis-subtitle">${topicsEscapeHtml(fieldContent.slice(0, 80))}${fieldContent.length > 80 ? '...' : ''}</div>
            </div>
            <div class="spo-analysis-close">×</div>
        </div>
        <div class="spo-analysis-content">
            ${spoRelationsHTML}
            ${propertyPredicateHTML}
        </div>
    `;
    
    // Position and add popup
    document.body.appendChild(popup);
    popup.style.position = 'fixed';
    popup.style.left = '50%';
    popup.style.top = '50%';
    popup.style.transform = 'translate(-50%, -50%)';
    popup.style.zIndex = getHighestZIndex() + 1;
    
    // Add event listeners for "Show more" buttons
    const showMoreBtns = popup.querySelectorAll('.show-more-spo-btn');
    showMoreBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const target = btn.dataset.target;
            const hiddenContainer = popup.querySelector(`.hidden-${target}-relations`);
            const showMoreText = btn.querySelector('.show-more-text');
            const showLessText = btn.querySelector('.show-less-text');
            
            if (hiddenContainer && hiddenContainer.style.display === 'none') {
                // Show hidden relations
                hiddenContainer.style.display = 'table-row-group';
                showMoreText.style.display = 'none';
                showLessText.style.display = 'inline';
            } else if (hiddenContainer) {
                // Hide relations
                hiddenContainer.style.display = 'none';
                showMoreText.style.display = 'inline';
                showLessText.style.display = 'none';
            }
        });
    });
    
    // Add close functionality
    const closeBtn = popup.querySelector('.spo-analysis-close');
    closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        popup.remove();
    });
    
    // Close on outside click
    document.addEventListener('click', function outsideClickHandler(e) {
        if (!popup.contains(e.target) && !topicsIsDragging) {
            popup.remove();
            document.removeEventListener('click', outsideClickHandler);
        }
    });
    
    // Make popup draggable
    makeDraggable(popup);
}

// Entity extraction functionality
async function handleExtractEntities(forceRefresh = false) {
    if (topicsIsExtractingEntities) return;
    
    const button = document.getElementById('extractEntitiesBtn');
    if (!button) return;
    
    // Get text from all fields
    const titleValue = document.getElementById('titleEdit')?.value || document.getElementById('titleDisplay')?.textContent || '';
    const h1Value = document.getElementById('h1Edit')?.value || document.getElementById('h1Display')?.textContent || '';
    const descriptionValue = document.getElementById('descriptionEdit')?.value || document.getElementById('descriptionDisplay')?.textContent || '';
    const first1000Value = document.getElementById('first1000Edit')?.value || document.getElementById('first1000Display')?.textContent || '';
    
    // Check if at least one field has content
    if (!titleValue.trim() && !h1Value.trim() && !descriptionValue.trim() && !first1000Value.trim()) {
        alert('Пожалуйста, заполните хотя бы одно поле для анализа сущностей.');
        return;
    }
    
    // Check if we have cached data for the same text and don't need to refresh
    if (!forceRefresh && topicsUserExtractedData) {
        // Combine text to compare with cached data
        const currentText = [titleValue, h1Value, descriptionValue, first1000Value]
            .filter(text => text.trim())
            .join('\n\n');
            
        // Check if we have the same text in cache
        if (topicsLastApiTextPayload === currentText) {
            console.log('Using cached entity extraction data');
            displayExtractedEntities(topicsUserExtractedData, titleValue, h1Value, descriptionValue, first1000Value);
            
            // Show analysis results
            const analysisResults = document.querySelector('.analysis-results-section');
            if (analysisResults) {
                analysisResults.style.display = 'block';
            }
        return;
        }
    }
    
    topicsIsExtractingEntities = true;
    
    // Clear previous mention data
    topicsMentionDataMap.clear();
    
    // Combine all text
    const combinedText = [titleValue, h1Value, descriptionValue, first1000Value]
        .filter(text => text.trim())
        .join('\n\n');
    
    // Update button state for loading
    const isRefreshMode = button.classList.contains('refresh-mode');
    const loadingText = isRefreshMode ? 'Обновление...' : 'Извлечение...';
    
    button.innerHTML = `
        <div class="loader-small"></div>
        ${loadingText}
    `;
    button.disabled = true;
    
    try {
        const userId = await topicsGetUserId();
        const requestBody = { 
            text: combinedText, 
            lang: 'auto', 
            user_id: userId 
        };
        
        console.log('Extracting entities with text:', combinedText);
        
        topicsLogApiUsage('diffbot/natural-language/analyze', userId);
        const sessDiff = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        const tokenDiff = sessDiff && sessDiff.access_token ? sessDiff.access_token : null;
        const apiResponse = await fetch('https://chrome-external-api.onrender.com/diffbot/natural-language/analyze', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'Content-Type': 'application/json',
                ...(tokenDiff ? { 'Authorization': `Bearer ${tokenDiff}` } : {})
            },
            body: JSON.stringify(requestBody)
        });

        if (!apiResponse.ok) {
            const errorBody = await apiResponse.text();
            throw new Error(`API Error: ${apiResponse.status} ${apiResponse.statusText}. Body: ${errorBody}`);
        }

        const data = await apiResponse.json();
        console.log('Received entity extraction data:', data);
        
        // Store the extracted data and text payload
        topicsCurrentExtractedData = data;
        topicsUserExtractedData = data;
        topicsLastApiTextPayload = combinedText;
        await saveUserCache();

        // Display the results
        displayExtractedEntities(data, titleValue, h1Value, descriptionValue, first1000Value);
        
        // Show analysis results if they were hidden
        const analysisResults = document.querySelector('.analysis-results-section');
        if (analysisResults) {
            analysisResults.style.display = 'block';
        }
        
        // Update accordion height after extraction (additional safety measure)
        updateTopicsAccordionHeight(100);
        
    } catch (error) {
        console.error('Error extracting entities:', error);
        alert('Ошибка при извлечении сущностей: ' + error.message);
    } finally {
        topicsIsExtractingEntities = false;
        
        // Restore button states
        // After entities are extracted, change button to refresh mode
        updateExtractButton(true);
    }
}

// Function to update extract button state
function updateExtractButton(hasEntities = false) {
    const button = document.getElementById('extractEntitiesBtn');
    if (!button) return;
    
    if (hasEntities) {
        // Change to refresh mode
        button.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M23 4v6h-6"></path>
                <path d="M1 20v-6h6"></path>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
            Обновить сущности
        `;
        button.classList.add('refresh-mode');
        button.title = "Принудительно обновить данные, игнорируя кэш";
    } else {
        // Change to extract mode
        button.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.35-4.35"></path>
            </svg>
            Извлечь сущности
        `;
        button.classList.remove('refresh-mode');
        button.title = "Извлечь сущности из текста";
    }
    
    button.disabled = false;
}

function displayExtractedEntities(data, titleValue, h1Value, descriptionValue, first1000Value) {
    // Update entities cache
    topicsEntitiesCache = data.entities || [];
    
    if (!data.entities || data.entities.length === 0) {
        // No entities found - just continue with empty arrays
        displayEntitiesForField('title', [], titleValue, []);
        displayEntitiesForField('h1', [], h1Value, []);
        displayEntitiesForField('description', [], descriptionValue, []);
        displayEntitiesForField('first1000', [], first1000Value, []);
        
        // Clear entity count in accordion header
        updateTopicsEntityCount([]);
        return;
    }
    
    // Calculate text positions for distributing entities to fields
    let currentPos = 0;
    const titleStart = currentPos;
    const titleEnd = titleStart + titleValue.length;
    currentPos = titleEnd + (titleValue ? 2 : 0); // +2 for \n\n separator

    const h1Start = currentPos;
    const h1End = h1Start + h1Value.length;
    currentPos = h1End + (h1Value ? 2 : 0);

    const descriptionStart = currentPos;
    const descriptionEnd = descriptionStart + descriptionValue.length;
    currentPos = descriptionEnd + (descriptionValue ? 2 : 0);

    const first1000Start = currentPos;
    const first1000End = first1000Start + first1000Value.length;
    
    // Distribute entities and mentions to fields
    const titleEntities = [];
    const h1Entities = [];
    const descriptionEntities = [];
    const first1000Entities = [];
    
    data.entities.forEach(entity => {
        const addedToTitle = new Set();
        const addedToH1 = new Set();
        const addedToDescription = new Set();
        const addedToFirst1000 = new Set();

        if (entity.mentions && entity.mentions.length > 0) {
            entity.mentions.forEach(mention => {
                const mentionStart = mention.beginOffset || 0;
                const mentionEnd = mention.endOffset || mentionStart + mention.text.length;
                let addedByPosition = false;
                
                // Try to add by position first
                if (titleValue.trim() && mentionStart >= titleStart && mentionStart < titleEnd) {
                    if (!addedToTitle.has(entity.name)) {
                        titleEntities.push(entity);
                        addedToTitle.add(entity.name);
                        addedByPosition = true;
                    }
                } else if (h1Value.trim() && mentionStart >= h1Start && mentionStart < h1End) {
                    if (!addedToH1.has(entity.name)) {
                        h1Entities.push(entity);
                        addedToH1.add(entity.name);
                        addedByPosition = true;
                    }
                } else if (descriptionValue.trim() && mentionStart >= descriptionStart && mentionStart < descriptionEnd) {
                    if (!addedToDescription.has(entity.name)) {
                        descriptionEntities.push(entity);
                        addedToDescription.add(entity.name);
                        addedByPosition = true;
                    }
                } else if (first1000Value.trim() && mentionStart >= first1000Start && mentionStart < first1000End) {
                    if (!addedToFirst1000.has(entity.name)) {
                        first1000Entities.push(entity);
                        addedToFirst1000.add(entity.name);
                        addedByPosition = true;
                    }
                }
                
                // If not added by position, try to add by text search as fallback
                if (!addedByPosition) {
                    const mentionText = mention.text.toLowerCase();
                    
                    if (titleValue.trim() && titleValue.toLowerCase().includes(mentionText) && !addedToTitle.has(entity.name)) {
                        titleEntities.push(entity);
                        addedToTitle.add(entity.name);
                    }
                    if (h1Value.trim() && h1Value.toLowerCase().includes(mentionText) && !addedToH1.has(entity.name)) {
                        h1Entities.push(entity);
                        addedToH1.add(entity.name);
                    }
                    if (descriptionValue.trim() && descriptionValue.toLowerCase().includes(mentionText) && !addedToDescription.has(entity.name)) {
                        descriptionEntities.push(entity);
                        addedToDescription.add(entity.name);
                    }
                    if (first1000Value.trim() && first1000Value.toLowerCase().includes(mentionText) && !addedToFirst1000.has(entity.name)) {
                        first1000Entities.push(entity);
                        addedToFirst1000.add(entity.name);
                    }
                }
            });
        }
    });
    
    // Display entities for each field - pass all mentions for entities found in each field
    displayEntitiesForField('title', titleEntities, titleValue, 
        titleEntities.flatMap(e => e.mentions || []));
    displayEntitiesForField('h1', h1Entities, h1Value,
        h1Entities.flatMap(e => e.mentions || []));
    displayEntitiesForField('description', descriptionEntities, descriptionValue,
        descriptionEntities.flatMap(e => e.mentions || []));
    displayEntitiesForField('first1000', first1000Entities, first1000Value,
        first1000Entities.flatMap(e => e.mentions || []));

    // Display analysis results (top 5 entities with multiple mentions + facts + recommendations) above extract-entities-section
    const allEntities = [...titleEntities, ...h1Entities, ...descriptionEntities, ...first1000Entities];
    // Use facts from the extraction API response, not from the general accordion data
    const extractedFacts = data.facts || [];
    
    console.log('=== CALLING displayGlobalTopEntities ===');
    console.log('All entities count:', allEntities.length);
    console.log('Extracted facts count:', extractedFacts.length);
    
    displayGlobalTopEntities(allEntities, extractedFacts);
    
    console.log('=== displayGlobalTopEntities CALL COMPLETED ===');
    
    // Update accordion height after displaying results
    updateTopicsAccordionHeight(50);
    
    // Show SPO Analysis buttons for all fields with content
    ['title', 'h1', 'description', 'first1000'].forEach(fieldName => {
        showSpoAnalysisButtonIfHasContent(fieldName);
    });
    
    // Update entity count in accordion header
    updateTopicsEntityCount(data.entities || []);
}

// Function to update entity count and top entity in accordion header
function updateTopicsEntityCount(entities) {
    const countWrapper = document.getElementById('topicsCountWrapper');
    if (!countWrapper) return;
    
    if (entities && entities.length > 0) {
        // Find entity with highest salience score
        const topEntity = entities.reduce((max, entity) => {
            const currentSalience = entity.salience || 0;
            const maxSalience = max.salience || 0;
            return currentSalience > maxSalience ? entity : max;
        }, entities[0]);
        
        let topEntityName = (topEntity.name || topEntity.entityName || '').replace(/<[^>]*>/g, '').trim();
        // Limit entity name length for header display
        if (topEntityName.length > 20) {
            topEntityName = topEntityName.substring(0, 17) + '...';
        }
        const saliencePercent = topEntity.salience ? (topEntity.salience * 100).toFixed(0) : '0';
        const entityCount = entities.length;
        
        const entityCountStr = `<span class="heading-count-tag"><span class="top-entity-name">${topEntityName}</span> <span class="entity-salience">${saliencePercent}%</span> <span class="entity-separator">•</span> <span class="entity-count">${entityCount} сущн.</span></span>`;
        countWrapper.innerHTML = entityCountStr;
    } else {
        countWrapper.innerHTML = '';
    }
}

// Function to show analysis buttons for a specific field
function showAnalysisButtonsForField(fieldName) {
    const analysisButtonsContainer = document.querySelector(`.field-analysis-buttons[data-field="${fieldName}"]`);
    if (analysisButtonsContainer) {
        analysisButtonsContainer.classList.add('show');
        console.log(`Analysis buttons shown for field: ${fieldName}`);
    }
}

// Function to show SPO analysis button if field has content
function showSpoAnalysisButtonIfHasContent(fieldName) {
    const fieldContent = getFieldContent(fieldName).trim();
    if (fieldContent && fieldContent.length > 0) {
        const analysisButtonsContainer = document.querySelector(`.field-analysis-buttons[data-field="${fieldName}"]`);
        if (analysisButtonsContainer) {
            analysisButtonsContainer.classList.add('show');
            console.log(`SPO Analysis button shown for field with content: ${fieldName}`);
        }
    }
}

// Function to hide analysis buttons for a specific field
function hideAnalysisButtonsForField(fieldName) {
    const analysisButtonsContainer = document.querySelector(`.field-analysis-buttons[data-field="${fieldName}"]`);
    if (analysisButtonsContainer) {
        analysisButtonsContainer.classList.remove('show');
        console.log(`Analysis buttons hidden for field: ${fieldName}`);
    }
}

function displayEntitiesForField(fieldName, entities, fieldText, mentions) {
    const displayElement = document.getElementById(`${fieldName}Display`);
    if (!displayElement) return;
    
    // Update field display with highlighted text (only if not in edit mode)
    if (fieldText && mentions && mentions.length > 0) {
        const editElement = document.getElementById(`${fieldName}Edit`);
        const isEditing = editElement && editElement.style.display !== 'none';
        
        if (!isEditing) {
            // Clear any existing highlighting before applying new highlighting
            // This prevents accumulation of HTML tags on repeated calls
            const cleanText = fieldText.replace(/<[^>]*>/g, '');
            const highlightedText = highlightTextWithMentions(cleanText, mentions, entities, fieldName);
            displayElement.innerHTML = highlightedText;
        }
    } else if (fieldText) {
        // If no mentions, just display clean text
        const editElement = document.getElementById(`${fieldName}Edit`);
        const isEditing = editElement && editElement.style.display !== 'none';
        if (!isEditing) {
            displayElement.innerHTML = topicsEscapeHtml(fieldText);
        }
    }

    // Add click handlers for entity highlights
    displayElement.querySelectorAll('.entity-highlight').forEach(highlight => {
        highlight.addEventListener('click', (e) => {
            e.stopPropagation();
            
            // Get mention data from Map using ID
            const mentionId = highlight.getAttribute('data-mention-id');
            console.log('=== Click handler ===');
            console.log('mentionId:', mentionId);
            console.log('topicsMentionDataMap has mentionId:', topicsMentionDataMap.has(mentionId));
            
            if (mentionId && topicsMentionDataMap.has(mentionId)) {
                const mentionData = topicsMentionDataMap.get(mentionId);
                console.log('Retrieved mentionData:', mentionData);
                console.log('Retrieved mention.allTypes:', mentionData.mention?.allTypes);
                console.log('Retrieved entity.allTypes:', mentionData.entity?.allTypes);
                console.log('Retrieved mention.allUris:', mentionData.mention?.allUris);
                console.log('Retrieved entity.allUris:', mentionData.entity?.allUris);
                console.log('====================');
                showMentionDetails(mentionData.mention, mentionData.entity, highlight, mentionData.fieldName);
        } else {
                // Fallback to old behavior
                const clickedText = highlight.textContent;
                const matchingEntity = entities.find(entity =>
                    entity.mentions && entity.mentions.some(mention =>
                        mention.text === clickedText
                    )
                );
                if (matchingEntity) {
                    showEntityDetails(matchingEntity, highlight);
                }
            }
        });
    });

    // Show analysis buttons if entities were found for this field
    if (entities && entities.length > 0 && mentions && mentions.length > 0) {
        showAnalysisButtonsForField(fieldName);
    } else {
        // Hide analysis buttons if no entities found
        hideAnalysisButtonsForField(fieldName);
        // But show SPO Analysis button if field has content
        showSpoAnalysisButtonIfHasContent(fieldName);
    }

    // Hide facts button - we don't show facts under fields anymore
    const factsBtn = displayElement.parentElement.parentElement.parentElement.querySelector('.facts-btn');
    if (factsBtn) {
        factsBtn.style.display = 'none';
    }
}

function restoreUserEntityExtractions() {
    if (!topicsUserExtractedData) {
        console.log('No cached user extracted data to restore');
        return;
    }
    
    console.log('Restoring cached user entity extractions', topicsUserExtractedData);
    
    // Clear previous mention data
    topicsMentionDataMap.clear();
    
    // Get current field values from cache first, then DOM elements as fallback
    const titleValue = topicsUserFieldsCache.title || 
                       document.getElementById('titleDisplay')?.textContent || 
                       document.getElementById('titleEdit')?.value || '';
    const h1Value = topicsUserFieldsCache.h1 || 
                    document.getElementById('h1Display')?.textContent || 
                    document.getElementById('h1Edit')?.value || '';
    const descriptionValue = topicsUserFieldsCache.description || 
                            document.getElementById('descriptionDisplay')?.textContent || 
                            document.getElementById('descriptionEdit')?.value || '';
    const first1000Value = topicsUserFieldsCache.first1000 || 
                          document.getElementById('first1000Display')?.textContent || 
                          document.getElementById('first1000Edit')?.value || '';
    
    console.log('Restoring with field values:', {
        title: titleValue.substring(0, 50) + '...',
        h1: h1Value.substring(0, 50) + '...',
        description: descriptionValue.substring(0, 50) + '...',
        first1000: first1000Value.substring(0, 50) + '...'
    });
    
    // Restore entity display
    displayExtractedEntities(topicsUserExtractedData, titleValue, h1Value, descriptionValue, first1000Value);
    
    // Show analysis results
    const analysisResults = document.querySelector('.analysis-results-section');
    if (analysisResults) {
        analysisResults.style.display = 'block';
    }
    
    // Check and show analysis buttons for fields that have entities
    setTimeout(() => {
        const fields = ['title', 'h1', 'description', 'first1000'];
        fields.forEach(fieldName => {
            const fieldDisplay = document.getElementById(`${fieldName}Display`);
            if (fieldDisplay) {
                const hasEntities = fieldDisplay.querySelectorAll('.entity-highlight').length > 0;
                if (hasEntities) {
                    showAnalysisButtonsForField(fieldName);
                    console.log(`Analysis buttons shown for restored field: ${fieldName}`);
                } else {
                    hideAnalysisButtonsForField(fieldName);
                    // But show SPO Analysis button if field has content
                    showSpoAnalysisButtonIfHasContent(fieldName);
                }
            }
        });
    }, 50);
    
    // Update accordion height after restoration
    updateTopicsAccordionHeight(50);
}

// Helper functions for entity display  
function topicsEscapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function updateTopicsAccordionHeight(delay = 50) {
    const content = document.getElementById('topicsOfInterestAccordionContent');
    if (content) {
        setTimeout(() => {
            const newHeight = content.scrollHeight;
            content.style.maxHeight = newHeight + "px";
            console.log('Updated topics accordion height to:', newHeight + 'px');
        }, delay);
    }
}

function highlightTextWithMentions(text, mentions, entities, fieldName = '') {
    if (!text || !mentions || mentions.length === 0) {
        return topicsEscapeHtml(text);
    }

    // Create mapping from mention text to corresponding entity
    const entityMap = new Map();
    entities.forEach(entity => {
        if (entity.mentions) {
            entity.mentions.forEach(mention => {
                entityMap.set(mention.text, entity);
            });
        }
    });

    // Instead of using API positions, search for mention text in this specific field
    let result = topicsEscapeHtml(text);
    
    // Get unique mention texts to avoid duplicate highlighting
    const uniqueMentions = new Map();
    mentions.forEach(mention => {
        const mentionText = mention.text;
        const correspondingEntity = entityMap.get(mentionText);
        if (correspondingEntity && !uniqueMentions.has(mentionText)) {
            uniqueMentions.set(mentionText, { mention, entity: correspondingEntity });
        }
    });
    
    // Sort by length (longest first) to avoid partial replacements
    const sortedMentions = Array.from(uniqueMentions.entries())
        .sort(([a], [b]) => b.length - a.length);
    
    sortedMentions.forEach(([mentionText, { mention, entity }]) => {
        const escapedMentionText = topicsEscapeHtml(mentionText);
        
        // Skip if this exact mention is already highlighted
        if (result.includes(`>${escapedMentionText}</mark>`)) {
            return;
        }
        
        // Check if the escaped mention text exists in the result
        if (!result.includes(escapedMentionText)) {
            return;
        }
        
        // Skip if the mention text is inside HTML tags (to avoid highlighting already marked content)
        const mentionRegex = new RegExp(`<[^>]*${topicsEscapeRegex(escapedMentionText)}[^>]*>`, 'i');
        if (mentionRegex.test(result)) {
        return;
    }
    
        // Get salience color
        const backgroundColor = getSalienceColor(entity.salience || 0);
        
        // Create tooltip with entity info (clean HTML from entity name)
        const cleanEntityName = entity.name.replace(/<[^>]*>/g, '').trim();
        const confidence = entity.confidence ? (entity.confidence * 100).toFixed(1) : 'N/A';
        const salience = entity.salience ? (entity.salience * 100).toFixed(1) : 'N/A';
        const tooltipText = `${cleanEntityName} | Confidence Score: ${confidence}% | Salience Score: ${salience}%`;
        
        // Escape tooltip text for HTML attribute
        const escapedTooltipText = tooltipText
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        
        // Generate unique ID for this mention
        const mentionId = `mention_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Store mention data in Map instead of HTML attribute (clean HTML from entity name)
        console.log('=== Storing mention data ===');
        console.log('Original mention:', mention);
        console.log('Original entity:', entity);
        console.log('mention.allTypes:', mention.allTypes);
        console.log('mention.allUris:', mention.allUris);
        console.log('entity.allTypes:', entity.allTypes);
        console.log('entity.allUris:', entity.allUris);
        
        const mentionData = {
            mention: {
                text: mention.text,
                confidence: mention.confidence,
                allTypes: mention.allTypes || [],
                diffbotUri: mention.diffbotUri,
                allUris: mention.allUris || []
            },
            entity: {
                name: cleanEntityName,
                confidence: entity.confidence,
                salience: entity.salience,
                allTypes: entity.allTypes || [],
                diffbotUri: entity.diffbotUri,
                allUris: entity.allUris || [],
                wikipediaUri: entity.wikipediaUri,
                wikidataUri: entity.wikidataUri,
                freebaseUri: entity.freebaseUri,
                description: entity.description,
                summary: entity.summary,
                categories: entity.categories || [],
                aliases: entity.aliases || []
            },
            fieldName: fieldName  // Add field information
        };
        
        console.log('Stored mentionData:', mentionData);
        console.log('=============================');
        
        topicsMentionDataMap.set(mentionId, mentionData);

        const highlightedText = `<mark class="entity-highlight"
                         style="background-color: ${backgroundColor}"
                         title="${escapedTooltipText}"
                         data-mention-id="${mentionId}">${escapedMentionText}</mark>`;

        // Simple string replacement - replace all occurrences
        result = result.split(escapedMentionText).join(highlightedText);
    });
    
    return result;
}

function getSalienceColor(salienceScore) {
    // Convert salience (0-1) to normalized value
    const salience = Math.min(1, Math.max(0, salienceScore));
    
    // Two distinct color schemes based on salience threshold of 0.1
    if (salience > 0.1) {
        // High salience entities: Yellow/amber tones suitable for dark theme
        // Intensity varies from 0.5 to 0.9 for good visibility on dark background
        const intensityRange = 0.4; // Range from 0.5 to 0.9
        const minIntensity = 0.5;
        const alpha = minIntensity + ((salience - 0.1) / 0.9) * intensityRange;
        return `rgba(251, 191, 36, ${alpha})`; // Yellow/amber (yellow-400)
    } else {
        // Low salience entities: Blue tones
        // Intensity varies from 0.3 to 0.6 for subtle but visible highlighting
        const intensityRange = 0.3; // Range from 0.3 to 0.6
        const minIntensity = 0.3;
        const alpha = minIntensity + (salience / 0.1) * intensityRange;
        return `rgba(59, 130, 246, ${alpha})`; // Blue (blue-500)
    }
}

// Function to create entities table
function createEntitiesTable(entities) {
    if (!entities || entities.length === 0) {
        return `
            <div class="no-entities-message">
                <p>Сущности не найдены</p>
            </div>
        `;
    }

    // Store entities data globally for rebuilding
    window.currentEntitiesData = entities;

    const visibleEntities = entities.slice(0, 5);
    const hiddenEntities = entities.slice(5);

    let html = `
        <div class="entities-table-container">
            <table class="analysis-entities-table">
                <thead>
                    <tr>
                        <th>Entity Name</th>
                        <th>Confidence</th>
                        <th>Salience</th>
                        <th>Mentions</th>
                        <th>Types</th>
                    </tr>
                </thead>
                <tbody class="visible-entities">
    `;

    visibleEntities.forEach((entity, index) => {
        html += createEntityTableRow(entity, index);
    });

    html += `
                </tbody>
    `;

    if (hiddenEntities.length > 0) {
        html += `
                <tbody class="hidden-entities" style="display: none;">
        `;
        hiddenEntities.forEach((entity, index) => {
            const globalIndex = visibleEntities.length + index;
            html += createEntityTableRow(entity, globalIndex);
        });
        html += `
                </tbody>
        `;
    }

    html += `
            </table>
    `;

    if (hiddenEntities.length > 0) {
        html += `
            <button class="show-more-keywords-btn" data-target="entities">
                <span class="show-more-text">Show ${hiddenEntities.length} more entities</span>
                <span class="show-less-text" style="display: none;">Show less</span>
            </button>
        `;
    }

    html += `
        </div>
    `;

    return html;
}

// Function to create single entity table row
function createEntityTableRow(entity, index) {
    // Safely get entity name
    const entityName = entity.name || entity.entityName || '';
    const cleanEntityName = String(entityName).replace(/<[^>]*>/g, '').trim();
    const confidence = entity.confidence ? (entity.confidence * 100).toFixed(1) + '%' : 'N/A';
    const salience = entity.salience ? (entity.salience * 100).toFixed(1) + '%' : 'N/A';
            const mentionsCount = entity.mentions ? entity.mentions.length : 0;
    
    // Handle types
    let typesText = 'N/A';
    if (entity.allTypes && Array.isArray(entity.allTypes) && entity.allTypes.length > 0) {
        // Extract type name properly - could be string or object with name property
        const firstTypeObj = entity.allTypes[0];
        const firstType = typeof firstTypeObj === 'string' ? firstTypeObj : 
                         (firstTypeObj && firstTypeObj.name) ? firstTypeObj.name : 
                         (firstTypeObj && firstTypeObj.type) ? firstTypeObj.type : 
                         String(firstTypeObj);
        
        const otherTypesCount = entity.allTypes.length - 1;
        typesText = otherTypesCount > 0 ? 
            `${firstType} (+${otherTypesCount})` : 
            firstType;
    }
            
            // Create clean entity object for JSON.stringify
            const cleanEntity = {
                ...entity,
                name: cleanEntityName
            };
            
    return `
        <tr class="entity-data-row ${index === expandedEntityTrendsIndex ? 'expanded' : ''}" data-entity-index="${index}">
            <td class="entity-name-cell" data-entity='${JSON.stringify(cleanEntity).replace(/'/g, '&#39;')}'
                title="Click to view details">
                    ${topicsEscapeHtml(cleanEntityName)}
            </td>
            <td class="confidence-cell">${confidence}</td>
            <td class="salience-cell">${salience}</td>
            <td class="mentions-cell">${mentionsCount}</td>
            <td class="types-cell" title="${entity.allTypes && Array.isArray(entity.allTypes) ? entity.allTypes.map(type => 
                typeof type === 'string' ? type : 
                (type && type.name) ? type.name : 
                (type && type.type) ? type.type : 
                String(type || '')
            ).join(', ') : 'N/A'}">
                ${topicsEscapeHtml(typesText)}
            </td>
        </tr>
    `;
}



// Function to create facts table
function createFactsTable(factsData) {
    if (!factsData || factsData.length === 0) {
        return `
            <div class="no-facts-message">
                <p>Факты не найдены</p>
            </div>
        `;
    }

    const visibleFacts = factsData.slice(0, 5);
    const hiddenFacts = factsData.slice(5);

    let html = `
        <div class="facts-table-container">
            <table class="analysis-facts-table">
                <thead>
                    <tr>
                        <th>Fact</th>
                        <th>Subject</th>
                        <th>Property</th>
                        <th>Object</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody class="visible-facts">
    `;

    visibleFacts.forEach(fact => {
        html += createFactTableRow(fact);
    });

        html += `
                </tbody>
    `;

    if (hiddenFacts.length > 0) {
            html += `
                <tbody class="hidden-facts" style="display: none;">
        `;
        hiddenFacts.forEach(fact => {
            html += createFactTableRow(fact);
        });
        html += `
                </tbody>
        `;
    }

            html += `
            </table>
    `;

    if (hiddenFacts.length > 0) {
        html += `
            <button class="show-more-analysis-btn" data-target="facts">
                <span class="show-more-text">Show ${hiddenFacts.length} more facts</span>
                <span class="show-less-text" style="display: none;">Show less</span>
                </button>
            `;
        }

            html += `
                </div>
        `;

    return html;
}

// Function to create single fact table row
function createFactTableRow(fact) {
    const factText = String(fact.fact || 'N/A');
    const subject = String(fact.subject || 'N/A');
    const property = String(fact.property || 'N/A');
    const object = String(fact.object || 'N/A');
    
    let status = 'Unknown';
    let statusClass = 'status-unknown';
    
    if (fact.qualifiers && fact.qualifiers.length > 0) {
        const qualifier = fact.qualifiers[0];
        if (qualifier.isCurrent === true) {
            status = 'Confirmed';
            statusClass = 'status-confirmed';
        } else if (qualifier.isCurrent === false) {
            status = 'Incorrect';
            statusClass = 'status-incorrect';
        }
    }

    return `
        <tr>
            <td class="fact-text-cell" title="${topicsEscapeHtml(factText)}">
                ${topicsEscapeHtml(factText.length > 50 ? factText.slice(0, 50) + '...' : factText)}
            </td>
            <td class="fact-subject-cell">${topicsEscapeHtml(subject)}</td>
            <td class="fact-property-cell">${topicsEscapeHtml(property)}</td>
            <td class="fact-object-cell">${topicsEscapeHtml(object)}</td>
            <td class="fact-status-cell">
                <span class="fact-status ${statusClass}">${status}</span>
            </td>
        </tr>
    `;
}

function displayGlobalTopEntities(allEntities, factsData = null) {
    console.log('=== displayGlobalTopEntities FUNCTION START ===');
    console.log('Received entities:', allEntities.length);
    console.log('Received facts:', factsData ? factsData.length : 0);
    
    // Create analysis results section if it doesn't exist
    let analysisResultsSection = document.querySelector('.analysis-results-section');
    console.log('Existing analysis-results-section:', !!analysisResultsSection);
    
    if (!analysisResultsSection) {
        const extractSection = document.querySelector('.extract-entities-section');
        if (!extractSection) return;
        
        analysisResultsSection = document.createElement('div');
        analysisResultsSection.className = 'analysis-results-section';
        analysisResultsSection.id = 'analysisResults';
        extractSection.parentNode.insertBefore(analysisResultsSection, extractSection);
    } else {
        // Ensure existing section has the correct ID
        if (!analysisResultsSection.id) {
            analysisResultsSection.id = 'analysisResults';
            console.log('Added ID to existing analysis section');
        }
    }
    
    console.log('Analysis section ID:', analysisResultsSection.id);
    console.log('Analysis section element:', analysisResultsSection);

    // Get unique entities with multiple mentions, sorted by salience
    const uniqueEntitiesMap = new Map();
    allEntities.forEach(entity => {
        if (!uniqueEntitiesMap.has(entity.name)) {
            uniqueEntitiesMap.set(entity.name, entity);
        }
    });

    // Sort unique entities by Salience Score (highest first)
    const sortedEntities = Array.from(uniqueEntitiesMap.values())
        .filter(entity => entity.salience !== undefined && entity.salience !== null)
        .sort((a, b) => (b.salience || 0) - (a.salience || 0));

    // Check if we have data to show
    const hasEntities = sortedEntities.length > 0;
    const hasFacts = factsData && factsData.length > 0;
    
    // If no data at all, show simple message
    if (!hasEntities && !hasFacts) {
        analysisResultsSection.innerHTML = `
            <div class="meta-section analysis-results">
                <div class="meta-item">
                    <div class="meta-label">Результаты анализа</div>
                    <div class="meta-value">
                        <div class="no-analysis-data">
                            Сущности и факты не найдены
                        </div>
                    </div>
                </div>
            </div>
        `;
        return;
    }

    let html = `
        <div class="meta-section analysis-results">
            <div class="meta-item">
                <div class="meta-label">Результаты анализа</div>
                <div class="meta-value">
    `;
    
    // Only show tabs if we have data for more than one type
    if (hasEntities && hasFacts) {
            html += `
            <div class="analysis-tabs-container">
                <div class="analysis-tab-buttons">
                    <button class="analysis-tab-btn active" data-tab="entities">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="M12 1v6m0 6v6"></path>
                            <path d="M1 12h6m6 0h6"></path>
                    </svg>
                        Entities (${sortedEntities.length})
                </button>
                    <button class="analysis-tab-btn" data-tab="facts">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14,2 14,8 20,8"></polyline>
                            <line x1="16" y1="13" x2="8" y2="13"></line>
                            <line x1="16" y1="17" x2="8" y2="17"></line>
                            <polyline points="10,9 9,9 8,9"></polyline>
                        </svg>
                        Facts (${factsData.length})
                    </button>
                </div>
                
                <div class="analysis-tab-content">
                    <!-- Entities Tab -->
                    <div class="analysis-tab-pane active" id="analysis-tab-entities">
                        ${createEntitiesTable(sortedEntities)}
                    </div>
                    
                    <!-- Facts Tab -->
                    <div class="analysis-tab-pane" id="analysis-tab-facts">
                        ${createFactsTable(factsData)}
                    </div>
            </div>
        </div>
    `;
    } else {
        // Show single content without tabs
        html += `<div class="analysis-single-content">`;
        if (hasEntities) {
            html += `
                ${createEntitiesTable(sortedEntities)}
            `;
        }
        if (hasFacts) {
        html += `
                <div class="analysis-section-title">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14,2 14,8 20,8"></polyline>
                        <line x1="16" y1="13" x2="8" y2="13"></line>
                        <line x1="16" y1="17" x2="8" y2="17"></line>
                        <polyline points="10,9 9,9 8,9"></polyline>
                    </svg>
                    Найденные факты (${factsData.length})
                </div>
                ${createFactsTable(factsData)}
        `;
        }
        html += `</div>`;
    }
    
    html += `
            </div>
        </div>
        </div>`;


    
    analysisResultsSection.innerHTML = html;

    // Add event listeners for tab buttons
    analysisResultsSection.querySelectorAll('.analysis-tab-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            const tabName = button.getAttribute('data-tab');
            switchAnalysisTab(analysisResultsSection, tabName);
        });
    });

    // Show refresh button after data is loaded
    const refreshButton = document.getElementById('topicsRefreshIcon');
    if (refreshButton) {
        refreshButton.classList.remove('hidden');
    }

    // Add entity event listeners with slight delay to ensure DOM is ready
    console.log('=== ABOUT TO CALL addEntityEventListeners ===');
    console.log('Current DOM state - analysisResults exists:', !!document.getElementById('analysisResults'));
    setTimeout(() => {
        console.log('=== CALLING addEntityEventListeners (after timeout) ===');
        addEntityEventListeners();
        console.log('=== addEntityEventListeners COMPLETED ===');
    }, 100);

    // Add event listeners for "Show more" buttons
    analysisResultsSection.querySelectorAll('.show-more-analysis-btn, .show-more-keywords-btn[data-target="entities"]').forEach(button => {
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            const targetTable = button.getAttribute('data-target');
            toggleAnalysisTableRows(analysisResultsSection, targetTable, button);
        });
    });
}

// Function to switch analysis tabs
function switchAnalysisTab(container, tabName) {
    // Remove active class from all tab buttons
    container.querySelectorAll('.analysis-tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Add active class to clicked tab button
    const activeBtn = container.querySelector(`[data-tab="${tabName}"]`);
    if (activeBtn) {
        activeBtn.classList.add('active');
    }
    
    // Hide all tab panes
    container.querySelectorAll('.analysis-tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });
    
    // Show target tab pane
    const activePane = container.querySelector(`#analysis-tab-${tabName}`);
    if (activePane) {
        activePane.classList.add('active');
    }
    
    // Update accordion height after tab switch
    updateTopicsAccordionHeight(150);
}

// Function to toggle "Show more" for analysis tables
function toggleAnalysisTableRows(container, targetTable, button) {
    const hiddenRows = container.querySelector(`.hidden-${targetTable}`);
    const showMoreText = button.querySelector('.show-more-text');
    const showLessText = button.querySelector('.show-less-text');
    
    if (hiddenRows && hiddenRows.style.display === 'none') {
        // Show hidden rows
        hiddenRows.style.display = 'table-row-group';
        showMoreText.style.display = 'none';
        showLessText.style.display = 'inline';
        
        // Update accordion height to accommodate new rows
        updateTopicsAccordionHeight(100);
    } else if (hiddenRows) {
        // Hide rows
        hiddenRows.style.display = 'none';
        showMoreText.style.display = 'inline';
        showLessText.style.display = 'none';
        
        // Update accordion height after hiding rows
        updateTopicsAccordionHeight(100);
    }
}

// Cache for entity trends data
let topicsEntityTrendsCache = new Map();

// Track expanded entity trends rows
let expandedEntityTrendsIndex = null;



// Test function to manually trigger popup (for debugging)
window.testEntityPopup = function() {
    console.log('=== MANUAL TEST ===');
    const testEntity = {
        name: "Test Entity",
        confidence: 0.95,
        salience: 0.8,
        mentions: [{text: "test", confidence: 0.9}],
        allTypes: ["Organization"],
        description: "This is a test entity"
    };
    const testCell = document.createElement('div');
    showEntityDetailsFromAnalysisTable(testEntity, testCell);
};

// Test function to check DOM state
window.checkDOMState = function() {
    console.log('=== DOM STATE CHECK ===');
    const analysisResults = document.getElementById('analysisResults');
    console.log('analysisResults element:', analysisResults);
    
    if (analysisResults) {
        console.log('analysisResults innerHTML length:', analysisResults.innerHTML.length);
        const entityCells = analysisResults.querySelectorAll('.entity-name-cell');
        console.log('Found .entity-name-cell elements:', entityCells.length);
        
        const allTds = analysisResults.querySelectorAll('td');
        console.log('Total td elements:', allTds.length);
        
        if (allTds.length > 0) {
            console.log('First td element:', allTds[0]);
            console.log('First td classes:', allTds[0].className);
            console.log('First td innerHTML:', allTds[0].innerHTML);
        }
        
        const tables = analysisResults.querySelectorAll('table');
        console.log('Tables found:', tables.length);
        
        if (tables.length > 0) {
            console.log('First table classes:', tables[0].className);
        }
    }
    
    // Try to manually add event listener to test
    const cells = document.querySelectorAll('.entity-name-cell');
    console.log('Global .entity-name-cell search:', cells.length);
    
    return {
        analysisResults,
        entityCells: analysisResults ? analysisResults.querySelectorAll('.entity-name-cell').length : 0,
        totalTds: analysisResults ? analysisResults.querySelectorAll('td').length : 0
    };
};

// Function to add event listeners for entity table elements
function addEntityEventListeners() {
    console.log('=== addEntityEventListeners FUNCTION START ===');
    
    const analysisResultsSection = document.getElementById('analysisResults');
    console.log('analysisResults section:', analysisResultsSection);
    
    if (!analysisResultsSection) {
        console.error('addEntityEventListeners: analysisResults section not found');
        return;
    }
    
    console.log('analysisResults innerHTML length:', analysisResultsSection.innerHTML.length);
    console.log('analysisResults children count:', analysisResultsSection.children.length);
    
    // Check for all table cells first
    const allCells = analysisResultsSection.querySelectorAll('td');
    console.log('Total td elements found:', allCells.length);
    
    // Check for entity table specifically
    const entityTable = analysisResultsSection.querySelector('.analysis-entities-table');
    console.log('Entity table found:', !!entityTable);
    if (entityTable) {
        console.log('Entity table innerHTML length:', entityTable.innerHTML.length);
    }
    
    // Add event listeners for entity rows (clicks on entity names)
    const entityCells = analysisResultsSection.querySelectorAll('.entity-name-cell');
    console.log('addEntityEventListeners: Found entity cells:', entityCells.length);
    
    if (entityCells.length === 0) {
        // Try alternative selectors
        const alternativeCells1 = analysisResultsSection.querySelectorAll('td:first-child');
        const alternativeCells2 = analysisResultsSection.querySelectorAll('.analysis-entities-table td:first-child');
        console.log('Alternative selector 1 (td:first-child):', alternativeCells1.length);
        console.log('Alternative selector 2 (.analysis-entities-table td:first-child):', alternativeCells2.length);
        
        if (alternativeCells1.length > 0) {
            console.log('First alternative cell:', alternativeCells1[0]);
            console.log('First alternative cell classes:', alternativeCells1[0].className);
        }
    }
    
    entityCells.forEach((cell, index) => {
        console.log(`Processing cell ${index}:`, cell);
        console.log(`Cell data-entity:`, cell.getAttribute('data-entity'));
        
        // Remove any existing click listeners by cloning the node
        const newCell = cell.cloneNode(true);
        cell.parentNode.replaceChild(newCell, cell);
        
        // Add visual indicator that cell is clickable
        newCell.style.cursor = 'pointer';
        newCell.style.textDecoration = 'underline';
        newCell.title = 'Click to view entity details';
        
        newCell.addEventListener('click', (e) => {
            console.log('=== ENTITY CELL CLICKED ===');
            console.log('Clicked element:', newCell);
            console.log('Event target:', e.target);
            console.log('Event current target:', e.currentTarget);
            
            e.preventDefault();
            e.stopPropagation();
            
            try {
                const entityDataAttr = newCell.getAttribute('data-entity');
                console.log('Raw data-entity attribute:', entityDataAttr);
                
                if (!entityDataAttr) {
                    console.error('No data-entity attribute found');
                    return;
                }
                
                const entityData = JSON.parse(entityDataAttr);
                console.log('Parsed entity data:', entityData);
                
                console.log('Calling showEntityDetailsFromAnalysisTable...');
                showEntityDetailsFromAnalysisTable(entityData, newCell);
                console.log('showEntityDetailsFromAnalysisTable call completed');
                
            } catch (error) {
                console.error('Error in entity cell click handler:', error);
            }
        });
        
        console.log(`Added click listener to cell ${index}`);
    });


}

// Simple function to test API call directly
async function testDirectAPICall(entityName) {
    console.log('testDirectAPICall called with:', entityName);
    
    try {
        const requestData = {
            items: [{
                time_range: "past_30_days",
                item_types: [
                    "google_trends_graph",
                    "google_trends_topics_list", 
                    "google_trends_queries_list"
                ],
                keywords: [entityName],
                location_code: 2840
            }],
            url: "https://example.com",
            user_id: "test_user"
        };
        
        console.log('Direct API test - request data:', requestData);
        
        const response = await fetch('https://chrome-external-api.onrender.com/dataforseo/google-trends/explore/live', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'accept': 'application/json',
                'X-Proxy-API-Key': 'BONUS300FREESPINS'
            },
            body: JSON.stringify(requestData)
        });
        
        console.log('Direct API test - response status:', response.status);
        
        if (response.ok) {
            const data = await response.json();
            console.log('Direct API test - response data:', data);
            alert('API test successful! Check console for details.');
        } else {
            const errorText = await response.text();
            console.error('Direct API test - error response:', errorText);
            alert('API test failed: ' + response.status + ' - ' + errorText);
        }
        
    } catch (error) {
        console.error('Direct API test - error:', error);
        alert('API test error: ' + error.message);
    }
}



// Function to handle Google Trends request for entity
async function handleEntityTrendsRequest(entityName, entityRow, button) {
    console.log('handleEntityTrendsRequest called with:', { entityName, entityRow, button });
    
    const selectedCountry = topicsCountries.find(c => c.code === topicsSelectedCountry);
    const cacheKey = `${entityName}_${topicsSelectedCountry}`;
    
    console.log('Selected country:', selectedCountry);
    console.log('Cache key:', cacheKey);
    
    // Check cache first
    if (topicsEntityTrendsCache.has(cacheKey)) {
        console.log('Loading entity trends from cache for:', entityName);
        // Find the trends row for this entity
        const entityIndex = button.getAttribute('data-entity-index');
        const analysisResultsSection = document.getElementById('analysisResults');
        const currentEntityRow = analysisResultsSection.querySelector(`[data-entity-index="${entityIndex}"]`);
        if (currentEntityRow) {
            const nextRow = currentEntityRow.nextElementSibling;
            if (nextRow && nextRow.classList.contains('entity-trends-row')) {
                displayEntityTrendsDataInRow(topicsEntityTrendsCache.get(cacheKey), nextRow);
            }
        }
        return;
    }
    
    console.log('No cached data found, proceeding with API request...');
    
    // Show loading state in trends container
    const entityIndex = button.getAttribute('data-entity-index');
    const analysisResultsSection = document.getElementById('analysisResults');
    const currentEntityRow = analysisResultsSection.querySelector(`[data-entity-index="${entityIndex}"]`);
    let trendsContainer = null;
    
    if (currentEntityRow) {
        const nextRow = currentEntityRow.nextElementSibling;
        if (nextRow && nextRow.classList.contains('entity-trends-row')) {
            trendsContainer = nextRow.querySelector('.trends-result-container');
        }
    }
    
    if (trendsContainer) {
        trendsContainer.innerHTML = `
            <div class="loading-trends-data">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spin">
                    <line x1="12" y1="2" x2="12" y2="6"></line>
                    <line x1="12" y1="18" x2="12" y2="22"></line>
                    <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
                    <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
                    <line x1="2" y1="12" x2="6" y2="12"></line>
                    <line x1="18" y1="12" x2="22" y2="12"></line>
                    <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
                    <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
                </svg>
                <span>Loading trends data...</span>
            </div>
        `;
    }
    
    // Disable the button temporarily
    const originalHTML = button.innerHTML;
    button.disabled = true;
    
    try {
        console.log('Starting API request process...');
        
        // Get user ID and current URL
        const userId = await topicsGetUserId();
        console.log('Got user ID:', userId);
        
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        let currentUrl = tab.url;
        console.log('Got current URL:', currentUrl);
        
        // Check if we're on an extension page and get actual tab URL
        if (currentUrl.startsWith('chrome-extension://')) {
            // Use a fallback URL if we're on extension page
            currentUrl = 'https://example.com';
        }
        
        // Get location code - default to US (2840) if not found
        const locationCode = selectedCountry?.code === 'US' ? 2840 : 
                           selectedCountry?.code === 'GB' ? 2826 : 
                           selectedCountry?.code === 'CA' ? 2124 : 
                           selectedCountry?.code === 'AU' ? 2036 : 
                           selectedCountry?.code === 'DE' ? 2276 : 
                           selectedCountry?.code === 'FR' ? 2250 : 
                           selectedCountry?.code === 'IT' ? 2380 : 
                           selectedCountry?.code === 'ES' ? 2724 : 
                           selectedCountry?.code === 'NL' ? 2528 : 
                           selectedCountry?.code === 'JP' ? 2392 : 
                           2840; // Default to US
        
        const requestData = {
            items: [{
                time_range: "past_30_days",
                item_types: [
                    "google_trends_graph",
                    "google_trends_topics_list", 
                    "google_trends_queries_list"
                ],
                keywords: [entityName],
                location_code: locationCode
            }],
            url: currentUrl,
            user_id: String(userId || 'anonymous')
        };
        
        console.log('Sending entity trends request:', requestData);
        
        console.log('Making fetch request to API...');
        const response = await fetch('https://chrome-external-api.onrender.com/dataforseo/google-trends/explore/live', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'accept': 'application/json',
                'X-Proxy-API-Key': 'BONUS300FREESPINS'
            },
            body: JSON.stringify(requestData)
        });
        
        console.log('Fetch response status:', response.status);
        
        if (!response.ok) {
            let errorMessage = `API request failed: ${response.status}`;
            try {
                const errorData = await response.json();
                console.error('API error response:', errorData);
                if (errorData.message || errorData.error) {
                    errorMessage += ` - ${errorData.message || errorData.error}`;
                }
            } catch (e) {
                console.error('Could not parse error response:', e);
            }
            throw new Error(errorMessage);
        }
        
        const data = await response.json();
        console.log('Entity trends API response:', data);
        
        // Cache the response
        topicsEntityTrendsCache.set(cacheKey, data);
        
        // Find the trends row for this entity
        const entityIndex = button.getAttribute('data-entity-index');
        const analysisResultsSection = document.getElementById('analysisResults');
        const currentEntityRow = analysisResultsSection.querySelector(`[data-entity-index="${entityIndex}"]`);
        if (currentEntityRow) {
            const nextRow = currentEntityRow.nextElementSibling;
            if (nextRow && nextRow.classList.contains('entity-trends-row')) {
                displayEntityTrendsDataInRow(data, nextRow);
            }
        }
        
    } catch (error) {
        console.error('Error fetching entity trends:', error);
        console.error('Error stack:', error.stack);
        
        // Show error in trends container
        const entityIndex = button.getAttribute('data-entity-index');
        const analysisResultsSection = document.getElementById('analysisResults');
        const currentEntityRow = analysisResultsSection.querySelector(`[data-entity-index="${entityIndex}"]`);
        if (currentEntityRow) {
            const nextRow = currentEntityRow.nextElementSibling;
            if (nextRow && nextRow.classList.contains('entity-trends-row')) {
                const trendsContainer = nextRow.querySelector('.trends-result-container');
                if (trendsContainer) {
                    trendsContainer.innerHTML = `<div class="no-trends-data">Error: ${error.message}</div>`;
                }
            }
        }
        
        alert('Ошибка при получении данных Google Trends: ' + error.message);
    } finally {
        // Restore button
        button.disabled = false;
    }
}

// Function to display Google Trends data in entity trends row
function displayEntityTrendsDataInRow(apiResponse, trendsRow) {
    const trendsContainer = trendsRow.querySelector('.trends-result-container');
    if (!trendsContainer) return;
    
    // Parse API response
    const tasks = apiResponse.tasks || [];
    if (tasks.length === 0 || !tasks[0].result || tasks[0].result.length === 0) {
        trendsContainer.innerHTML = '<div class="no-trends-data">No trends data available</div>';
        trendsContainer.style.display = 'block';
        return;
    }
    
    const result = tasks[0].result[0];
    const items = result.items || [];
    const graphItem = items.find(item => item.type === 'google_trends_graph');
    
    if (!graphItem || !graphItem.data) {
        trendsContainer.innerHTML = '<div class="no-trends-data">No graph data available</div>';
        trendsContainer.style.display = 'block';
        return;
    }
    
    // Create mini chart
    const chartId = `entity-trends-chart-${Date.now()}`;
    trendsContainer.innerHTML = `
        <div class="entity-trends-mini-chart">
            <div class="trends-title">Trends for ${result.keywords[0]} (${result.location_code})</div>
            <canvas id="${chartId}" width="300" height="100"></canvas>
        </div>
    `;
    trendsContainer.style.display = 'block';
    
    // Prepare chart data
    const labels = graphItem.data.map(item => {
        const date = new Date(item.date_from);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });
    
    const values = graphItem.data.map(item => item.values[0] || 0);
    
    // Create chart
    const canvas = document.getElementById(chartId);
    const ctx = canvas.getContext('2d');
    
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: result.keywords[0],
                data: values,
                borderColor: '#3B82F6',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                x: {
                    display: false
                },
                y: {
                    display: false,
                    beginAtZero: true
                }
            },
            elements: {
                point: {
                    radius: 0
                }
            }
        }
    });
    
    // Update accordion height after chart is created
    updateTopicsAccordionHeight(200);
}

function categorizeFacts(facts) {
    const confirmed = []; // is current = true
    const incorrect = []; // is current = false
    const unqualified = []; // no qualifier

    facts.forEach(fact => {
        let hasQualifier = false;

        if (fact.qualifiers && fact.qualifiers.length > 0) {
            for (const qualifier of fact.qualifiers) {
                if (qualifier.property.name === 'is current' && qualifier.value.name === 'true') {
                    confirmed.push(fact);
                    hasQualifier = true;
                    break;
                } else if ((qualifier.property.name === 'is current' && qualifier.value.name === 'false') ||
                          (qualifier.property.name === 'is not current' && qualifier.value.name === 'true')) {
                    incorrect.push(fact);
                    hasQualifier = true;
                    break;
                }
            }
        }

        if (!hasQualifier) {
            unqualified.push(fact);
        }
    });

    return { confirmed, incorrect, unqualified };
}

function toggleFactsCategory(clickedButton) {
    const factsContainer = document.querySelector('.facts-expanded-container');
    const allButtons = document.querySelectorAll('.facts-category-btn');
    
    // Check if this button is already active
    const isCurrentlyActive = clickedButton.classList.contains('facts-btn-active');
    
    // Remove active state from all buttons
    allButtons.forEach(btn => btn.classList.remove('facts-btn-active'));
    
    if (isCurrentlyActive) {
        // Hide facts if clicking the same button
        factsContainer.style.display = 'none';
        factsContainer.innerHTML = '';
    } else {
        // Show facts for the clicked category
        clickedButton.classList.add('facts-btn-active');
        
        const category = clickedButton.getAttribute('data-category');
        const factsDataStr = clickedButton.getAttribute('data-facts');
        
        try {
            const facts = JSON.parse(factsDataStr.replace(/&#39;/g, "'"));
            
            let categoryTitle = '';
            switch (category) {
                case 'confirmed':
                    categoryTitle = 'Подтвержденные факты';
                    break;
                case 'incorrect':
                    categoryTitle = 'Ошибочные факты';
                    break;
                case 'unqualified':
                    categoryTitle = 'Не квалифицированные факты';
                    break;
            }
            
            const factsHtml = facts.map((fact, index) => createDetailedFactItem(fact, index)).join('');
            
            factsContainer.innerHTML = `
                <div class="facts-category-header">
                    <h4 class="facts-${category}">${categoryTitle}</h4>
                </div>
                <div class="facts-category-list">
                    ${factsHtml}
                </div>
            `;
            
            factsContainer.style.display = 'block';
        } catch (error) {
            console.error('Error parsing facts data:', error);
        }
    }
}

function createDetailedFactItem(fact, index) {
    const entityName = fact.entity ? fact.entity.name.replace(/<[^>]*>/g, '').trim() : 'Unknown';
    const propertyName = fact.property ? fact.property.name : 'Unknown';
    const valueName = fact.value ? fact.value.name : 'Unknown';

    // Confidence
    const confidence = fact.confidence ? (fact.confidence * 100).toFixed(1) + '%' : 'N/A';

    // Qualifiers
    let qualifiersHtml = '';
    if (fact.qualifiers && fact.qualifiers.length > 0) {
        const filteredQualifiers = fact.qualifiers.filter(q => q.property.name !== 'rounded down');
        qualifiersHtml = filteredQualifiers.map(q => {
            if (q.property.name === 'is not current' && q.value.name === 'true') {
                return `<span class="qualifier-tag qualifier-incorrect">Неактуально</span>`;
            }
            if (q.property.name === 'is current' && q.value.name === 'true') {
                return `<span class="qualifier-tag qualifier-correct">Подтверждено</span>`;
            }
            return `<span class="qualifier-tag">${q.property.name}: ${q.value.name}</span>`;
        }).join(' ');
    }

    // Evidence count
    const evidenceCount = fact.evidence ? fact.evidence.length : 0;

    return `
        <div class="detailed-fact-item">
            <div class="fact-main-info">
                <div class="fact-triple">
                    <span class="fact-entity">${topicsEscapeHtml(entityName)}</span>
                    <span class="fact-relation"> → ${topicsEscapeHtml(propertyName)} → </span>
                    <span class="fact-value">${topicsEscapeHtml(valueName)}</span>
                </div>
                ${qualifiersHtml ? `<div class="fact-qualifiers">${qualifiersHtml}</div>` : ''}
            </div>
            <div class="fact-meta-info">
                <span class="fact-confidence">Уверенность: ${confidence}</span>
                ${evidenceCount > 0 ? `<span class="fact-evidence">Пассажей: ${evidenceCount}</span>` : ''}
            </div>
        </div>
    `;
}

// Tab functionality for entity popups
function initTabFunctionality(popupElement) {
    console.log('=== initTabFunctionality called ===');
    const tabButtons = popupElement.querySelectorAll('.tab-btn');
    const tabPanes = popupElement.querySelectorAll('.tab-pane');
    
    console.log('Initializing tabs - buttons:', tabButtons.length, 'panes:', tabPanes.length);
    
    tabButtons.forEach(button => {
        console.log('Adding click handler to tab:', button.dataset.tab);
        button.addEventListener('click', (e) => {
            const targetTab = e.target.dataset.tab;
            console.log('Tab clicked:', targetTab);
            
            // Remove active class from all buttons and panes
            tabButtons.forEach(btn => btn.classList.remove('active'));
            tabPanes.forEach(pane => {
                pane.classList.remove('active');
                pane.style.display = 'none';
            });
            
            // Add active class to clicked button and corresponding pane
            e.target.classList.add('active');
            const targetPane = popupElement.querySelector(`#tab-${targetTab}`);
            console.log('Target pane for', targetTab, ':', !!targetPane);
            if (targetPane) {
                targetPane.classList.add('active');
                targetPane.style.display = 'block';
                console.log('Activated pane:', targetTab);
            }
        });
    });
    console.log('=================================');
}

// Function to switch to a specific tab
function switchToTab(popupElement, tabName) {
    console.log('=== switchToTab called ===');
    console.log('popupElement:', popupElement);
    console.log('tabName:', tabName);
    
    const tabButtons = popupElement.querySelectorAll('.tab-btn');
    const tabPanes = popupElement.querySelectorAll('.tab-pane');
    
    console.log('Found tab buttons:', tabButtons.length);
    console.log('Found tab panes:', tabPanes.length);
    
    // Remove active class from all buttons and panes
    tabButtons.forEach(btn => {
        console.log('Removing active from button:', btn.dataset.tab);
        btn.classList.remove('active');
    });
    tabPanes.forEach(pane => {
        console.log('Hiding pane:', pane.id);
        pane.classList.remove('active');
        pane.style.display = 'none';
    });
    
    // Add active class to target button and pane
    const targetButton = popupElement.querySelector(`[data-tab="${tabName}"]`);
    const targetPane = popupElement.querySelector(`#tab-${tabName}`);
    
    console.log('Target button found:', !!targetButton);
    console.log('Target pane found:', !!targetPane);
    
    if (targetButton) {
        console.log('Activating button for tab:', tabName);
        targetButton.classList.add('active');
    }
    if (targetPane) {
        console.log('Showing pane for tab:', tabName);
        targetPane.classList.add('active');
        targetPane.style.display = 'block';
        console.log('Pane display style:', targetPane.style.display);
        console.log('Pane computed style:', window.getComputedStyle(targetPane).display);
    }
    console.log('=========================');
}

// Function to get highest z-index among all popups
function getHighestZIndex() {
    const allPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup, .spo-analysis-popup, .notification-popup');
    const maxZIndex = Math.max(...Array.from(allPopups).map(p => parseInt(p.style.zIndex) || 10000));
    return maxZIndex;
}

// Function to show notification popup inside extension
function showNotificationPopup(message, type = 'info') {
    // Create notification popup
    const notification = document.createElement('div');
    notification.className = `notification-popup ${type}`;
    
    // Create notification content
    const icon = type === 'error' ? '⚠️' : type === 'success' ? '✅' : 'ℹ️';
    notification.innerHTML = `
        <div class="notification-content">
            <div class="notification-icon">${icon}</div>
            <div class="notification-message">${topicsEscapeHtml(message)}</div>
            <div class="notification-close">×</div>
        </div>
    `;
    
    // Position and add notification
    document.body.appendChild(notification);
    notification.style.position = 'fixed';
    notification.style.top = '20px';
    notification.style.right = '20px';
    notification.style.zIndex = getHighestZIndex() + 1;
    
    // Add close event listener
    const closeBtn = notification.querySelector('.notification-close');
    closeBtn.addEventListener('click', () => {
        notification.remove();
    });
    
    // Auto-close after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.remove();
        }
    }, 5000);
    
    // Add fade-in animation
    setTimeout(() => {
        notification.classList.add('show');
    }, 10);
}

// Function to check if footer should be hidden (all buttons are hidden)
function updateFooterVisibility(popupElement) {
    const footer = popupElement.querySelector('.entity-details-footer');
    if (!footer) return;
    
    const trendsBtn = footer.querySelector('.trends-btn');
    const similarityBtn = footer.querySelector('.similarity-btn');
    
    const trendsVisible = trendsBtn && trendsBtn.style.display !== 'none';
    const similarityVisible = similarityBtn && similarityBtn.style.display !== 'none';
    
    // Hide footer only if both buttons are hidden
    if (!trendsVisible && !similarityVisible) {
        footer.classList.add('hidden');
    } else {
        footer.classList.remove('hidden');
    }
}

// Function to show/hide tab buttons
function toggleTabButton(popupElement, tabName, show) {
    const tabButton = popupElement.querySelector(`[data-tab="${tabName}"]`);
    if (tabButton) {
        if (show) {
            tabButton.style.display = 'inline-block';
            // Add animation class for new tabs
            tabButton.classList.add('new-tab');
            // Remove animation class after animation completes
            setTimeout(() => {
                tabButton.classList.remove('new-tab');
            }, 400);
        } else {
            tabButton.style.display = 'none';
        }
    }
}

// Entity popup functions
function showMentionDetails(mention, entity, clickedHighlight, fieldName = '') {
    // Debug: Log all incoming data
    console.log('=== showMentionDetails called ===');
    console.log('mention:', mention);
    console.log('entity:', entity);
    console.log('fieldName:', fieldName);
    console.log('mention.allTypes:', mention?.allTypes);
    console.log('mention.allUris:', mention?.allUris);
    console.log('entity.allTypes:', entity?.allTypes);
    console.log('entity.allUris:', entity?.allUris);
    console.log('================================');
    
    // Check if popup for this specific mention in this field already exists
    const existingPopupId = `mention-popup-${mention.text}-${fieldName}`;
    const existingPopup = document.getElementById(existingPopupId);
    if (existingPopup) {
        // If popup already exists, bring it to front and return
        existingPopup.style.zIndex = Math.max(...Array.from(document.querySelectorAll('.mention-details-popup')).map(p => parseInt(p.style.zIndex) || 10000)) + 1;
        return;
    }

    // Remove active class from all highlights, then add to current
    document.querySelectorAll('.entity-highlight.active').forEach(highlight => {
        highlight.classList.remove('active');
    });

    // Add active class to clicked highlight
    clickedHighlight.classList.add('active');

    // Create popup
    const detailsPopup = document.createElement('div');
    detailsPopup.className = 'mention-details-popup';
    detailsPopup.id = existingPopupId;

    // Mention header with text and specific mention metrics
    const mentionConfidence = mention.confidence ? (mention.confidence * 100).toFixed(1) : 'N/A';
    const entitySalience = entity?.salience ? (entity.salience * 100).toFixed(1) : 'N/A';
    const entityConfidence = entity?.confidence ? (entity.confidence * 100).toFixed(1) : 'N/A';

    const mentionHeader = `
        <div class="entity-header">
            <div class="entity-header-top">
            <div class="entity-main-name">${topicsEscapeHtml(mention.text)}</div>
            </div>
            <div class="entity-scores">
                <span class="score-item confidence">Confidence Score: ${mentionConfidence}%</span>
                <span class="score-item salience">Salience Score: ${entitySalience}%</span>
            </div>
        </div>
    `;
    
    // Entity name (if different from mention text)
    let entityNameHtml = '';
    if (entity && entity.name && entity.name !== mention.text) {
        const cleanEntityName = entity.name.replace(/<[^>]*>/g, '').trim();
        entityNameHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Entity Name:</span>
                <span class="detail-value">${topicsEscapeHtml(cleanEntityName)}</span>
            </div>
        `;
    }
    
    // Mention-specific types (check mention first, then entity)
    let typesHtml = '';
    const mentionTypes = (mention.allTypes && mention.allTypes.length > 0) ? mention.allTypes : (entity && entity.allTypes);
    console.log('Types logic: mention.allTypes.length =', mention.allTypes?.length, 'entity.allTypes.length =', entity?.allTypes?.length);
    console.log('Selected mentionTypes:', mentionTypes);
    if (mentionTypes && mentionTypes.length > 0) {
        console.log('Mention types found:', mentionTypes);
        const typesContent = mentionTypes.slice(0, 5).map(type => {
            const typeName = type.name || 'Unknown';
            if (type.dbpediaUri) {
                return `<a href="${type.dbpediaUri}" target="_blank" class="type-link">${typeName}</a>`;
            }
            return `<span class="type-name">${typeName}</span>`;
        }).join(' ');
        
        const moreCount = mentionTypes.length > 5 ? ` +${mentionTypes.length - 5}` : '';
        const sourceLabel = mention.allTypes ? 'Mention Types' : 'Entity Types';
        
        typesHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">
                    ${sourceLabel}
                </span>
                <span class="detail-value">${typesContent}${moreCount}</span>
            </div>
        `;
    } else {
        console.log('No types found for mention:', mention.text, 'or entity:', entity?.name);
    }
    
    // External links (check mention first, then entity for each type)
    let externalLinksHtml = '';
    const externalLinks = [];
    
    // Diffbot URI
    const mentionDiffbotUri = mention.diffbotUri || (entity && entity.diffbotUri);
    if (mentionDiffbotUri) {
        externalLinks.push(`<a href="${mentionDiffbotUri}" target="_blank" class="entity-external-link">Diffbot</a>`);
    }
    
    // Wikipedia URI
    const mentionWikipediaUri = mention.wikipediaUri || (entity && entity.wikipediaUri);
    if (mentionWikipediaUri) {
        externalLinks.push(`<a href="${mentionWikipediaUri}" target="_blank" class="entity-external-link">Wikipedia</a>`);
    }
    
    // Wikidata URI (direct)
    const mentionWikidataUri = mention.wikidataUri || (entity && entity.wikidataUri);
    if (mentionWikidataUri) {
        externalLinks.push(`<a href="${mentionWikidataUri}" target="_blank" class="entity-external-link">Wikidata</a>`);
    }
    
    // Wikidata links from allUris
    const mentionAllUris = (mention.allUris && mention.allUris.length > 0) ? mention.allUris : (entity && entity.allUris);
    console.log('URIs logic: mention.allUris.length =', mention.allUris?.length, 'entity.allUris.length =', entity?.allUris?.length);
    console.log('Selected mentionAllUris:', mentionAllUris);
    console.log('Mention allUris:', mention.allUris, 'Entity allUris:', entity?.allUris);
    if (mentionAllUris && mentionAllUris.length > 0) {
        const wikidataUris = mentionAllUris.filter(uri => uri.includes('wikidata.org'));
        console.log('Wikidata URIs found:', wikidataUris);
        wikidataUris.forEach(uri => {
            // Only add if not already added via wikidataUri
            if (!mentionWikidataUri || mentionWikidataUri !== uri) {
                externalLinks.push(`<a href="${uri}" target="_blank" class="entity-external-link">Wikidata</a>`);
            }
        });
    }
    
    // Freebase URI
    const mentionFreebaseUri = mention.freebaseUri || (entity && entity.freebaseUri);
    if (mentionFreebaseUri) {
        externalLinks.push(`<a href="${mentionFreebaseUri}" target="_blank" class="entity-external-link">Freebase</a>`);
    }
    
    if (externalLinks.length > 0) {
        externalLinksHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">
                    External Links
                </span>
                <span class="detail-value">${externalLinks.join(' | ')}</span>
            </div>
        `;
    } else {
        console.log('No external links found for mention:', mention.text, 'or entity:', entity?.name);
    }
    
    // Description (check mention first, then entity)
    let descriptionHtml = '';
    const mentionDescription = mention.description || (entity && entity.description);
    if (mentionDescription) {
        const description = mentionDescription.length > 200 ? 
            mentionDescription.substring(0, 200) + '...' : mentionDescription;
        descriptionHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Description:</span>
                <span class="detail-value">${topicsEscapeHtml(description)}</span>
            </div>
        `;
    }
    
    // Summary (check mention first, then entity)
    let summaryHtml = '';
    const mentionSummary = mention.summary || (entity && entity.summary);
    if (mentionSummary) {
        const summary = mentionSummary.length > 300 ? 
            mentionSummary.substring(0, 300) + '...' : mentionSummary;
        summaryHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Summary:</span>
                <span class="detail-value">${topicsEscapeHtml(summary)}</span>
            </div>
        `;
    }
    
    // Categories (check mention first, then entity)
    let categoriesHtml = '';
    const mentionCategories = (mention.categories && mention.categories.length > 0) ? mention.categories : (entity && entity.categories);
    if (mentionCategories && mentionCategories.length > 0) {
        const categoriesList = mentionCategories.slice(0, 3).join(', ');
        const moreCount = mentionCategories.length > 3 ? ` +${mentionCategories.length - 3}` : '';
        
        categoriesHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Categories:</span>
                <span class="detail-value">${topicsEscapeHtml(categoriesList)}${moreCount}</span>
            </div>
        `;
    }
    
    // Aliases (check mention first, then entity)
    let aliasesHtml = '';
    const mentionAliases = (mention.aliases && mention.aliases.length > 0) ? mention.aliases : (entity && entity.aliases);
    if (mentionAliases && mentionAliases.length > 0) {
        const aliasesList = mentionAliases.slice(0, 3).join(', ');
        const moreCount = mentionAliases.length > 3 ? ` +${mentionAliases.length - 3}` : '';
        
        aliasesHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Aliases:</span>
                <span class="detail-value">${topicsEscapeHtml(aliasesList)}${moreCount}</span>
            </div>
        `;
    }
    
    // Assemble popup content
    detailsPopup.innerHTML = `
        <div class="entity-details-content">
            ${mentionHeader}
            <div class="entity-tabs">
                <div class="tab-buttons">
                    <button class="tab-btn active" data-tab="details">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14,2 14,8 20,8"></polyline>
                        </svg>
                        Details
                    </button>
                    <button class="tab-btn" data-tab="trends" style="display: none;">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="22,6 12,16 2,12"></polyline>
                            <path d="M16,6 L22,6 L22,12"></path>
                        </svg>
                        Trends
                    </button>
                    <button class="tab-btn" data-tab="similarity" style="display: none;">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="m12 1 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"></path>
                        </svg>
                        Similarity
                    </button>
                </div>
                <div class="tab-content">
                    <div class="tab-pane active" id="tab-details">
            <div class="entity-detail-body">
                ${entityNameHtml}
                ${typesHtml}
                            ${descriptionHtml}
                            ${summaryHtml}
                            ${categoriesHtml}
                            ${aliasesHtml}
                            ${externalLinksHtml}
                        </div>
                    </div>
                    <div class="tab-pane" id="tab-trends" style="display: none;">
                        <!-- Trends content will be inserted here -->
                    </div>
                    <div class="tab-pane" id="tab-similarity" style="display: none;">
                        <!-- Similarity content will be inserted here -->
                    </div>
                </div>
            </div>
            <div class="entity-details-footer">
                <button class="trends-btn" data-entity-name="${topicsEscapeHtml(mention.text)}" title="Get Google Trends">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="22,6 12,16 2,12"></polyline>
                        <path d="M16,6 L22,6 L22,12"></path>
                    </svg>
                    Get trends
                </button>
                <button class="similarity-btn" data-entity-name="${topicsEscapeHtml(mention.text)}" title="Get embedding similarity">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="3"></circle>
                        <path d="m12 1 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"></path>
                    </svg>
                    Get similarity
                </button>
            </div>
        </div>
        <div class="entity-details-close">×</div>
    `;
    
    // Position popup
    document.body.appendChild(detailsPopup);
    const rect = clickedHighlight.getBoundingClientRect();
    detailsPopup.style.position = 'fixed';
    detailsPopup.style.left = Math.min(rect.left, window.innerWidth - detailsPopup.offsetWidth - 10) + 'px';
    detailsPopup.style.top = (rect.bottom + 5) + 'px';
    
    // Set z-index higher than existing popups
    const existingPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup');
    const maxZIndex = Math.max(...Array.from(existingPopups).map(p => parseInt(p.style.zIndex) || 10000));
    detailsPopup.style.zIndex = (maxZIndex + 1).toString();
    
    // Make popup draggable
    makeDraggable(detailsPopup);
    
    // Initialize tab functionality
    initTabFunctionality(detailsPopup);
    
    // Force show the details tab initially and hide others
    setTimeout(() => {
        // Hide all tabs first
        const allTabs = detailsPopup.querySelectorAll('.tab-pane');
        allTabs.forEach(tab => {
            tab.style.display = 'none';
            tab.classList.remove('active');
        });
        
        // Show only details tab
        const detailsTab = detailsPopup.querySelector('#tab-details');
        if (detailsTab) {
            detailsTab.style.display = 'block';
            detailsTab.classList.add('active');
            console.log('Forced details tab to show (mention):', detailsTab.style.display);
        }
        
        // Ensure details tab button is active
        const detailsBtn = detailsPopup.querySelector('[data-tab="details"]');
        if (detailsBtn) {
            detailsBtn.classList.add('active');
        }
    }, 0);
    
    // Update close all button visibility
    updateCloseAllButtonVisibility();
    
    // Close handlers
    const closeBtn = detailsPopup.querySelector('.entity-details-close');
    const closePopup = () => {
        detailsPopup.remove();
        clickedHighlight.classList.remove('active');
        updateCloseAllButtonVisibility(); // Update button visibility after closing
    };

    closeBtn.addEventListener('click', closePopup);
    
    // Add trends button handler
    const trendsBtn = detailsPopup.querySelector('.trends-btn');
    if (trendsBtn) {
        trendsBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const entityName = e.target.closest('.trends-btn').dataset.entityName;
            await handleTrendsRequest(entityName, detailsPopup);
        });
    }
    
    // Add similarity button handler
    const similarityBtn = detailsPopup.querySelector('.similarity-btn');
    if (similarityBtn) {
        similarityBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const entityName = e.target.closest('.similarity-btn').dataset.entityName;
            await handleSimilarityRequest(entityName, detailsPopup, mention, fieldName);
        });
    }
    
    document.addEventListener('click', (e) => {
        // Don't close popup if we're currently dragging or just finished dragging
        if (topicsIsDragging) {
            return;
        }
        
        if (!detailsPopup.contains(e.target) && e.target !== clickedHighlight) {
            closePopup();
        }
    }, { once: true });
    
    // Check if trends data already exists and display chart automatically
    const selectedCountry = topicsCountries.find(c => c.code === topicsSelectedCountry);
    const trendsCacheKey = `${mention.text}_${topicsSelectedCountry}`;
    if (topicsTrendsCache.has(trendsCacheKey)) {
        const cachedData = topicsTrendsCache.get(trendsCacheKey);
        
        // Check if cached data is in old format (array) or new format (full API response)
        if (Array.isArray(cachedData)) {
            // Old format - convert to new format for compatibility
            const legacyApiResponse = {
                tasks: [{
                    result: [{
                        items: [{
                            type: 'google_trends_graph',
                            data: cachedData
                        }]
                    }]
                }]
            };
            displayTrendsChart(legacyApiResponse, detailsPopup, false);
        } else {
            // New format - full API response
            displayTrendsChart(cachedData, detailsPopup, false);
        }
        // Hide only trends button since data is already displayed
        const trendsBtn = detailsPopup.querySelector('.trends-btn');
        if (trendsBtn) {
            trendsBtn.style.display = 'none';
        }
        // Update footer visibility based on remaining buttons
        updateFooterVisibility(detailsPopup);
    }
    
    // Check if similarity data already exists and display it automatically
    // Use the fieldName passed from the click context
    if (fieldName) {
        const similarityCacheKey = `${mention.text}_${fieldName}_similarity`;
        if (topicsSimilarityCache.has(similarityCacheKey)) {
            console.log(`Found cached similarity data for "${mention.text}" in field "${fieldName}"`);
            displaySimilarityData(topicsSimilarityCache.get(similarityCacheKey), detailsPopup, false);
            // Hide similarity button since data is already displayed
            const similarityBtn = detailsPopup.querySelector('.similarity-btn');
            if (similarityBtn) {
                similarityBtn.style.display = 'none';
            }
            // Update footer visibility based on remaining buttons
            updateFooterVisibility(detailsPopup);
        } else {
            console.log(`No cached similarity data for "${mention.text}" in field "${fieldName}"`);
        }
    }
}

function showEntityDetails(entity, clickedTag) {
    // Debug log to see available entity fields
    console.log('Entity details - available fields:', Object.keys(entity));
    console.log('Entity data:', entity);
    
    // Check if popup for this specific entity already exists
    const cleanEntityName = entity.name.replace(/<[^>]*>/g, '').trim();
    const existingPopupId = `entity-popup-${cleanEntityName}`;
    const existingPopup = document.getElementById(existingPopupId);
    if (existingPopup) {
        // If popup already exists, bring it to front and return
        const allPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup');
        const maxZIndex = Math.max(...Array.from(allPopups).map(p => parseInt(p.style.zIndex) || 10000));
        existingPopup.style.zIndex = (maxZIndex + 1).toString();
        return;
    }

    // Create popup
    const detailsPopup = document.createElement('div');
    detailsPopup.className = 'entity-details-popup';
    detailsPopup.id = existingPopupId;

    // Entity header with name and metrics
    const confidence = entity.confidence ? (entity.confidence * 100).toFixed(1) : 'N/A';
    const salience = entity.salience ? (entity.salience * 100).toFixed(1) : 'N/A';
    const mentionsCount = entity.mentions ? entity.mentions.length : 0;
    const entityHeader = `
        <div class="entity-header">
            <div class="entity-header-top">
            <div class="entity-main-name">${topicsEscapeHtml(cleanEntityName)}</div>
            </div>
            <div class="entity-scores">
                <span class="score-item confidence">Confidence Score: ${confidence}%</span>
                <span class="score-item salience">Salience Score: ${salience}%</span>
                <span class="score-item mentions">Mentions: ${mentionsCount}</span>
            </div>
        </div>
    `;

    // Entity types
    let typesHtml = '';
    if (entity.allTypes && entity.allTypes.length > 0) {
        console.log('Entity types found:', entity.allTypes);
        const typesContent = entity.allTypes.slice(0, 5).map(type => {
            const typeName = type.name || 'Unknown';
            if (type.dbpediaUri) {
                return `<a href="${type.dbpediaUri}" target="_blank" class="type-link">${typeName}</a>`;
            }
            return `<span class="type-name">${typeName}</span>`;
        }).join(', ');

        const moreCount = entity.allTypes.length > 5 ? ` +${entity.allTypes.length - 5}` : '';

        typesHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 4px;">
                        <path d="M12 2L2 7v10c0 5.55 3.84 10 9 10s9-4.45 9-10V7L12 2z"></path>
                    </svg>
                    Types:
                </span>
                <span class="detail-value">${typesContent}${moreCount}</span>
                        </div>
                    `;
    } else {
        console.log('No types found for entity:', entity.name);
    }

    // Description
    let descriptionHtml = '';
    if (entity.description) {
        const description = entity.description.length > 200 ? 
            entity.description.substring(0, 200) + '...' : entity.description;
        descriptionHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Description:</span>
                <span class="detail-value description-text">${topicsEscapeHtml(description)}</span>
            </div>
        `;
    }

    // Summary (if different from description)
    let summaryHtml = '';
    if (entity.summary && entity.summary !== entity.description) {
        const summary = entity.summary.length > 150 ? 
            entity.summary.substring(0, 150) + '...' : entity.summary;
        summaryHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Summary:</span>
                <span class="detail-value">${topicsEscapeHtml(summary)}</span>
            </div>
        `;
    }

    // Categories
    let categoriesHtml = '';
    if (entity.categories && entity.categories.length > 0) {
        const categoriesList = entity.categories.slice(0, 5).map(category => {
            if (typeof category === 'object' && category.name) {
                return category.name;
            }
            return category;
        }).join(', ');
        const moreCount = entity.categories.length > 5 ? ` +${entity.categories.length - 5}` : '';
        
        categoriesHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Categories:</span>
                <span class="detail-value">${topicsEscapeHtml(categoriesList)}${moreCount}</span>
            </div>
        `;
    }

    // Aliases
    let aliasesHtml = '';
    if (entity.aliases && entity.aliases.length > 0) {
        const aliasesList = entity.aliases.slice(0, 3).join(', ');
        const moreCount = entity.aliases.length > 3 ? ` +${entity.aliases.length - 3}` : '';
        
        aliasesHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Aliases:</span>
                <span class="detail-value">${topicsEscapeHtml(aliasesList)}${moreCount}</span>
            </div>
        `;
    }

    // External links
    let externalLinksHtml = '';
    const externalLinks = [];
    
    if (entity.diffbotUri) {
        externalLinks.push(`<a href="${entity.diffbotUri}" target="_blank" class="entity-external-link">Diffbot</a>`);
    }
    if (entity.wikipediaUri) {
        externalLinks.push(`<a href="${entity.wikipediaUri}" target="_blank" class="entity-external-link">Wikipedia</a>`);
    }
    if (entity.wikidataUri) {
        externalLinks.push(`<a href="${entity.wikidataUri}" target="_blank" class="entity-external-link">Wikidata</a>`);
    }
    // Check allUris for Wikidata links
    if (entity.allUris && entity.allUris.length > 0) {
        const wikidataUris = entity.allUris.filter(uri => uri.includes('wikidata.org'));
        wikidataUris.forEach(uri => {
            // Only add if not already added via wikidataUri
            if (!entity.wikidataUri || entity.wikidataUri !== uri) {
                externalLinks.push(`<a href="${uri}" target="_blank" class="entity-external-link">Wikidata</a>`);
            }
        });
    }
    if (entity.freebaseUri) {
        externalLinks.push(`<a href="${entity.freebaseUri}" target="_blank" class="entity-external-link">Freebase</a>`);
    }

    if (externalLinks.length > 0) {
        externalLinksHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">External Links:</span>
                <span class="detail-value">${externalLinks.join(' | ')}</span>
            </div>
        `;
    }

    // Sentiment
    let sentimentHtml = '';
    if (entity.sentiment !== undefined && entity.sentiment !== null) {
        const sentimentValue = typeof entity.sentiment === 'number' ? 
            entity.sentiment.toFixed(2) : entity.sentiment;
        const sentimentLabel = entity.sentiment > 0 ? 'Positive' : 
                             entity.sentiment < 0 ? 'Negative' : 'Neutral';
        const sentimentColor = entity.sentiment > 0 ? '#4ade80' : 
                              entity.sentiment < 0 ? '#f87171' : '#94a3b8';
        
        sentimentHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Sentiment:</span>
                <span class="detail-value">
                    <span style="color: ${sentimentColor};">${sentimentLabel} (${sentimentValue})</span>
                </span>
            </div>
        `;
    }

    // Entity Score (if available)
    let entityScoreHtml = '';
    if (entity.entityScore !== undefined && entity.entityScore !== null) {
        const entityScore = (entity.entityScore * 100).toFixed(1);
        entityScoreHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Entity Score:</span>
                <span class="detail-value">${entityScore}%</span>
            </div>
        `;
    }
            
    // Mentions list
    let mentionsHtml = '';
    if (entity.mentions && entity.mentions.length > 0) {
        const mentionsList = entity.mentions.slice(0, 5).map(mention => {
            const mentionConfidence = mention.confidence ? (mention.confidence * 100).toFixed(1) + '%' : 'N/A';
            return `<div class="mention-item">
                <span class="mention-text">"${topicsEscapeHtml(mention.text)}"</span>
                <span class="mention-confidence">(${mentionConfidence})</span>
            </div>`;
        }).join('');

        const moreCount = entity.mentions.length > 5 ? ` +${entity.mentions.length - 5} more` : '';

        mentionsHtml = `
            <div class="entity-detail-row">
                <span class="detail-label">Mentions:</span>
                <div class="detail-value">
                    <div class="mentions-list">${mentionsList}${moreCount}</div>
                    </div>
                </div>
            `;
    }
    
    // Assemble popup content
    detailsPopup.innerHTML = `
        <div class="entity-details-content">
            ${entityHeader}
            <div class="entity-tabs">
                <div class="tab-buttons">
                    <button class="tab-btn active" data-tab="details">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14,2 14,8 20,8"></polyline>
                        </svg>
                        Details
                    </button>
                    <button class="tab-btn" data-tab="trends" style="display: none;">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="22,6 12,16 2,12"></polyline>
                            <path d="M16,6 L22,6 L22,12"></path>
                        </svg>
                        Trends
                    </button>
                    <button class="tab-btn" data-tab="similarity" style="display: none;">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="3"></circle>
                            <path d="m12 1 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"></path>
                        </svg>
                        Similarity
                    </button>
                </div>
                <div class="tab-content">
                    <div class="tab-pane active" id="tab-details">
            <div class="entity-detail-body">
                ${typesHtml}
                ${descriptionHtml}
                ${summaryHtml}
                ${categoriesHtml}
                ${aliasesHtml}
                ${externalLinksHtml}
                ${sentimentHtml}
                ${entityScoreHtml}
                ${mentionsHtml}
                        </div>
                    </div>
                    <div class="tab-pane" id="tab-trends" style="display: none;">
                        <!-- Trends content will be inserted here -->
                    </div>
                    <div class="tab-pane" id="tab-similarity" style="display: none;">
                        <!-- Similarity content will be inserted here -->
                    </div>
                </div>
            </div>
            <div class="entity-details-footer">
                <button class="trends-btn" data-entity-name="${topicsEscapeHtml(cleanEntityName)}" title="Get Google Trends">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="22,6 12,16 2,12"></polyline>
                        <path d="M16,6 L22,6 L22,12"></path>
                    </svg>
                    Get trends
                </button>
                <button class="similarity-btn" data-entity-name="${topicsEscapeHtml(cleanEntityName)}" title="Get embedding similarity">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="3"></circle>
                        <path d="m12 1 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"></path>
                    </svg>
                    Get similarity
                </button>
            </div>
            </div>
        <div class="entity-details-close">×</div>
    `;

    // Position popup
    document.body.appendChild(detailsPopup);
    const rect = clickedTag.getBoundingClientRect();
    detailsPopup.style.position = 'fixed';
    detailsPopup.style.left = Math.min(rect.left, window.innerWidth - detailsPopup.offsetWidth - 10) + 'px';
    detailsPopup.style.top = (rect.bottom + 5) + 'px';
    
    // Set z-index higher than existing popups
    const allPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup');
    const maxZIndex = Math.max(...Array.from(allPopups).map(p => parseInt(p.style.zIndex) || 10000));
    detailsPopup.style.zIndex = (maxZIndex + 1).toString();
    
    // Make popup draggable
    makeDraggable(detailsPopup);
    
    // Initialize tab functionality
    initTabFunctionality(detailsPopup);
    
    // Force show the details tab initially and hide others
    setTimeout(() => {
        // Hide all tabs first
        const allTabs = detailsPopup.querySelectorAll('.tab-pane');
        allTabs.forEach(tab => {
            tab.style.display = 'none';
            tab.classList.remove('active');
        });
        
        // Show only details tab
        const detailsTab = detailsPopup.querySelector('#tab-details');
        if (detailsTab) {
            detailsTab.style.display = 'block';
            detailsTab.classList.add('active');
            console.log('Forced details tab to show (entity):', detailsTab.style.display);
        }
        
        // Ensure details tab button is active
        const detailsBtn = detailsPopup.querySelector('[data-tab="details"]');
        if (detailsBtn) {
            detailsBtn.classList.add('active');
        }
    }, 0);
    
    // Update close all button visibility
    updateCloseAllButtonVisibility();
    
    // Close handlers
    const closeBtn = detailsPopup.querySelector('.entity-details-close');
    const closePopup = () => {
        detailsPopup.remove();
        updateCloseAllButtonVisibility(); // Update button visibility after closing
    };

    closeBtn.addEventListener('click', closePopup);
    
    // Add trends button handler
    const trendsBtn = detailsPopup.querySelector('.trends-btn');
    if (trendsBtn) {
        trendsBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const entityName = e.target.closest('.trends-btn').dataset.entityName;
            await handleTrendsRequest(entityName, detailsPopup);
        });
    }
    
    // Add similarity button handler
    const similarityBtn = detailsPopup.querySelector('.similarity-btn');
    if (similarityBtn) {
        similarityBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const entityName = e.target.closest('.similarity-btn').dataset.entityName;
            // For entities, we don't have fieldName context, so pass empty string (will use fallback detection)
            await handleSimilarityRequest(entityName, detailsPopup, entity, '');
        });
    }
    
    document.addEventListener('click', (e) => {
        // Don't close popup if we're currently dragging or just finished dragging
        if (topicsIsDragging) {
            return;
        }
        
        if (!detailsPopup.contains(e.target) && e.target !== clickedTag) {
            closePopup();
        }
    }, { once: true });
    
    // Check if trends data already exists and display chart automatically
    const selectedCountry = topicsCountries.find(c => c.code === topicsSelectedCountry);
    const trendsCacheKey = `${cleanEntityName}_${topicsSelectedCountry}`;
    if (topicsTrendsCache.has(trendsCacheKey)) {
        const cachedData = topicsTrendsCache.get(trendsCacheKey);
        
        // Check if cached data is in old format (array) or new format (full API response)
        if (Array.isArray(cachedData)) {
            // Old format - convert to new format for compatibility
            const legacyApiResponse = {
                tasks: [{
                    result: [{
                        items: [{
                            type: 'google_trends_graph',
                            data: cachedData
                        }]
                    }]
                }]
            };
            displayTrendsChart(legacyApiResponse, detailsPopup, false);
        } else {
            // New format - full API response
            displayTrendsChart(cachedData, detailsPopup, false);
        }
        // Hide only trends button since data is already displayed
        const trendsBtn = detailsPopup.querySelector('.trends-btn');
        if (trendsBtn) {
            trendsBtn.style.display = 'none';
        }
        // Update footer visibility based on remaining buttons
        updateFooterVisibility(detailsPopup);
    }
    
    // Check if similarity data already exists and display it automatically
    // Determine which field this entity belongs to
    let entityField = '';
    const fieldNames = ['title', 'h1', 'description', 'first1000'];
    for (const fieldName of fieldNames) {
        const fieldDisplay = document.getElementById(`${fieldName}Display`);
        if (fieldDisplay && fieldDisplay.textContent.includes(cleanEntityName)) {
            entityField = fieldName;
            break;
        }
    }
    
    if (entityField) {
        const similarityCacheKey = `${cleanEntityName}_${entityField}_similarity`;
        if (topicsSimilarityCache.has(similarityCacheKey)) {
            displaySimilarityData(topicsSimilarityCache.get(similarityCacheKey), detailsPopup, false);
            // Hide similarity button since data is already displayed
            const similarityBtn = detailsPopup.querySelector('.similarity-btn');
            if (similarityBtn) {
                similarityBtn.style.display = 'none';
            }
            // Update footer visibility based on remaining buttons
            updateFooterVisibility(detailsPopup);
        }
    }
}

// Function to show entity details from analysis table (without Get Similarity button)
function showEntityDetailsFromAnalysisTable(entity, clickedCell) {
    console.log('=== showEntityDetailsFromAnalysisTable START ===');
    console.log('Entity:', entity);
    console.log('Clicked cell:', clickedCell);
    console.log('Entity name:', entity.name);
    
    // Use the same logic as showEntityDetails but without similarity button
    // Check if popup for this specific entity already exists
    const cleanEntityName = entity.name.replace(/<[^>]*>/g, '').trim();
    console.log('Clean entity name:', cleanEntityName);
    const existingPopupId = `entity-popup-analysis-${cleanEntityName}`;
    const existingPopup = document.getElementById(existingPopupId);
    if (existingPopup) {
        // If popup already exists, bring it to front and return
        const allPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup');
        const maxZIndex = Math.max(...Array.from(allPopups).map(p => parseInt(p.style.zIndex) || 10000));
        existingPopup.style.zIndex = (maxZIndex + 1).toString();
        return;
    }

    // Create a modified version of the entity popup without similarity functionality
    // We'll reuse most of the showEntityDetails logic but remove similarity parts
    
    // Create popup
    const detailsPopup = document.createElement('div');
    detailsPopup.className = 'entity-details-popup';
    detailsPopup.id = existingPopupId;

    // Entity header with name and metrics
    const confidence = entity.confidence ? (entity.confidence * 100).toFixed(1) : 'N/A';
    const salience = entity.salience ? (entity.salience * 100).toFixed(1) : 'N/A';
    const mentionsCount = entity.mentions ? entity.mentions.length : 0;
    const entityHeader = `
        <div class="entity-header">
            <div class="entity-header-top">
            <div class="entity-main-name">${topicsEscapeHtml(cleanEntityName)}</div>
            </div>
            <div class="entity-scores">
                <span class="score-item confidence">Confidence Score: ${confidence}%</span>
                <span class="score-item salience">Salience Score: ${salience}%</span>
                <span class="score-item mentions">Mentions: ${mentionsCount}</span>
            </div>
        </div>
    `;

    // Build the same content as showEntityDetails but without similarity parts
    let detailsContent = '';
    
    // Entity types
    if (entity.allTypes && entity.allTypes.length > 0) {
        const typesContent = entity.allTypes.slice(0, 5).map(type => {
            const typeName = typeof type === 'string' ? type : 
                           (type && type.name) ? type.name : 
                           (type && type.type) ? type.type : 
                           String(type || 'Unknown');
            if (type.dbpediaUri) {
                return `<a href="${type.dbpediaUri}" target="_blank" class="type-link">${typeName}</a>`;
            }
            return `<span class="type-name">${typeName}</span>`;
        }).join(', ');

        const moreCount = entity.allTypes.length > 5 ? ` +${entity.allTypes.length - 5}` : '';

        detailsContent += `
            <div class="entity-detail-row">
                <span class="detail-label">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 4px;">
                        <path d="M12 2L2 7v10c0 5.55 3.84 10 9 10s9-4.45 9-10V7L12 2z"></path>
                    </svg>
                    Types:
                </span>
                <span class="detail-value">${typesContent}${moreCount}</span>
            </div>
        `;
    }

    // Description
    if (entity.description) {
        const description = entity.description.length > 200 ? 
            entity.description.substring(0, 200) + '...' : entity.description;
        detailsContent += `
            <div class="entity-detail-row">
                <span class="detail-label">Description:</span>
                <span class="detail-value description-text">${topicsEscapeHtml(description)}</span>
            </div>
        `;
    }

    // Summary (if different from description)
    if (entity.summary && entity.summary !== entity.description) {
        const summary = entity.summary.length > 150 ? 
            entity.summary.substring(0, 150) + '...' : entity.summary;
        detailsContent += `
            <div class="entity-detail-row">
                <span class="detail-label">Summary:</span>
                <span class="detail-value">${topicsEscapeHtml(summary)}</span>
            </div>
        `;
    }

    // Categories
    if (entity.categories && entity.categories.length > 0) {
        const categoriesList = entity.categories.slice(0, 5).map(category => {
            if (typeof category === 'object' && category.name) {
                return category.name;
            }
            return String(category);
        }).join(', ');
        
        const moreCount = entity.categories.length > 5 ? ` +${entity.categories.length - 5}` : '';
        
        detailsContent += `
            <div class="entity-detail-row">
                <span class="detail-label">Categories:</span>
                <span class="detail-value">${topicsEscapeHtml(categoriesList)}${moreCount}</span>
            </div>
        `;
    }

    // External links
    const externalLinks = [];
    if (entity.dbpediaUri) {
        externalLinks.push(`<a href="${entity.dbpediaUri}" target="_blank" class="entity-external-link">DBpedia</a>`);
    }
    if (entity.wikidataUri) {
        externalLinks.push(`<a href="${entity.wikidataUri}" target="_blank" class="entity-external-link">Wikidata</a>`);
    }
    if (entity.wikipediaUri) {
        externalLinks.push(`<a href="${entity.wikipediaUri}" target="_blank" class="entity-external-link">Wikipedia</a>`);
    }
    if (entity.freebaseUri) {
        externalLinks.push(`<a href="${entity.freebaseUri}" target="_blank" class="entity-external-link">Freebase</a>`);
    }

    if (externalLinks.length > 0) {
        detailsContent += `
            <div class="entity-detail-row">
                <span class="detail-label">External Links:</span>
                <span class="detail-value">${externalLinks.join(' | ')}</span>
            </div>
        `;
    }

    // Sentiment
    if (entity.sentiment !== undefined && entity.sentiment !== null) {
        const sentimentValue = typeof entity.sentiment === 'number' ? 
            entity.sentiment.toFixed(2) : entity.sentiment;
        const sentimentLabel = entity.sentiment > 0 ? 'Positive' : 
                             entity.sentiment < 0 ? 'Negative' : 'Neutral';
        const sentimentColor = entity.sentiment > 0 ? '#4ade80' : 
                              entity.sentiment < 0 ? '#f87171' : '#94a3b8';
        
        detailsContent += `
            <div class="entity-detail-row">
                <span class="detail-label">Sentiment:</span>
                <span class="detail-value">
                    <span style="color: ${sentimentColor};">${sentimentLabel} (${sentimentValue})</span>
                </span>
            </div>
        `;
    }

    // Mentions list
    if (entity.mentions && entity.mentions.length > 0) {
        const mentionsList = entity.mentions.slice(0, 5).map(mention => {
            const mentionConfidence = mention.confidence ? (mention.confidence * 100).toFixed(1) + '%' : 'N/A';
            return `<div class="mention-item">
                <span class="mention-text">"${topicsEscapeHtml(mention.text)}"</span>
                <span class="mention-confidence">(${mentionConfidence})</span>
            </div>`;
        }).join('');

        const moreCount = entity.mentions.length > 5 ? ` +${entity.mentions.length - 5} more` : '';

        detailsContent += `
            <div class="entity-detail-row">
                <span class="detail-label">Mentions:</span>
                <div class="detail-value">
                    <div class="mentions-list">${mentionsList}${moreCount}</div>
                </div>
            </div>
        `;
    }
    
    // Assemble popup content (without similarity button - only trends button)
    detailsPopup.innerHTML = `
        <div class="entity-details-content">
            ${entityHeader}
            <div class="entity-tabs">
                <div class="tab-buttons">
                    <button class="tab-btn active" data-tab="details">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14,2 14,8 20,8"></polyline>
                        </svg>
                        Details
                    </button>
                    <button class="tab-btn" data-tab="trends" style="display: none;">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="22,6 12,16 2,12"></polyline>
                            <path d="M16,6 L22,6 L22,12"></path>
                        </svg>
                        Trends
                    </button>
                </div>
                <div class="tab-content">
                    <div class="tab-pane active" id="tab-details">
                        <div class="entity-details">
                            ${detailsContent}
                        </div>
                    </div>
                    <div class="tab-pane" id="tab-trends" style="display: none;">
                        <!-- Trends content will be inserted here -->
                    </div>
                </div>
            </div>
            <div class="entity-details-footer">
                <button class="trends-btn" data-entity-name="${topicsEscapeHtml(cleanEntityName)}" title="Get Google Trends">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="22,6 12,16 2,12"></polyline>
                        <path d="M16,6 L22,6 L22,12"></path>
                    </svg>
                    Get trends
                </button>
            </div>
        </div>
        <div class="entity-details-close">×</div>
    `;

    // Position popup
    document.body.appendChild(detailsPopup);
    const rect = clickedCell.getBoundingClientRect();
    detailsPopup.style.position = 'fixed';
    detailsPopup.style.left = Math.min(rect.left, window.innerWidth - detailsPopup.offsetWidth - 10) + 'px';
    detailsPopup.style.top = (rect.bottom + 5) + 'px';
    
    // Set z-index higher than existing popups
    const allPopups = document.querySelectorAll('.mention-details-popup, .entity-details-popup');
    const maxZIndex = Math.max(...Array.from(allPopups).map(p => parseInt(p.style.zIndex) || 10000));
    detailsPopup.style.zIndex = (maxZIndex + 1).toString();
    
    // Make popup draggable
    if (typeof makeDraggable === 'function') {
        makeDraggable(detailsPopup);
    } else {
        console.warn('makeDraggable function not found');
    }
    
    // Initialize tab functionality
    if (typeof initTabFunctionality === 'function') {
        initTabFunctionality(detailsPopup);
    } else {
        console.warn('initTabFunctionality function not found');
    }
    
    // Force show the details tab initially
    setTimeout(() => {
        const allTabs = detailsPopup.querySelectorAll('.tab-pane');
        allTabs.forEach(tab => {
            tab.style.display = 'none';
            tab.classList.remove('active');
        });
        
        const detailsTab = detailsPopup.querySelector('#tab-details');
        if (detailsTab) {
            detailsTab.style.display = 'block';
            detailsTab.classList.add('active');
        }
        
        const detailsBtn = detailsPopup.querySelector('[data-tab="details"]');
        if (detailsBtn) {
            detailsBtn.classList.add('active');
        }
    }, 0);
    
    // Update close all button visibility
    if (typeof updateCloseAllButtonVisibility === 'function') {
        updateCloseAllButtonVisibility();
    }
    
    // Close handlers
    const closeBtn = detailsPopup.querySelector('.entity-details-close');
    const closePopup = () => {
        detailsPopup.remove();
        if (typeof updateCloseAllButtonVisibility === 'function') {
            updateCloseAllButtonVisibility();
        }
    };

    closeBtn.addEventListener('click', closePopup);
    
    // Add trends button handler (but no similarity button handler)
    const trendsBtn = detailsPopup.querySelector('.trends-btn');
    if (trendsBtn) {
        trendsBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const entityName = e.target.closest('.trends-btn').dataset.entityName;
            if (typeof handleTrendsRequest === 'function') {
                await handleTrendsRequest(entityName, detailsPopup);
            } else {
                console.warn('handleTrendsRequest function not found');
            }
        });
    }
    
    document.addEventListener('click', (e) => {
        if (topicsIsDragging) {
            return;
        }
        
        if (!detailsPopup.contains(e.target) && e.target !== clickedCell) {
            closePopup();
        }
    }, { once: true });
    
    console.log('=== showEntityDetailsFromAnalysisTable COMPLETED ===');
    console.log('Popup created and added to DOM:', detailsPopup);
    console.log('Popup ID:', detailsPopup.id);
    console.log('Popup position:', detailsPopup.style.left, detailsPopup.style.top);
}

// Trends functionality
async function handleTrendsRequest(entityName, popupElement) {
    const trendsBtn = popupElement.querySelector('.trends-btn');
    if (!trendsBtn) return;
    
    // Create cache key
    const selectedCountry = topicsCountries.find(c => c.code === topicsSelectedCountry);
    const cacheKey = `${entityName}_${topicsSelectedCountry}`;
    
    // Check cache first
    if (topicsTrendsCache.has(cacheKey)) {
        console.log('Loading trends from cache for:', entityName);
        const cachedData = topicsTrendsCache.get(cacheKey);
        
        // Check if cached data is in old format (array) or new format (full API response)
        if (Array.isArray(cachedData)) {
            // Old format - convert to new format for compatibility
            const legacyApiResponse = {
                tasks: [{
                    result: [{
                        items: [{
                            type: 'google_trends_graph',
                            data: cachedData
                        }]
                    }]
                }]
            };
            displayTrendsChart(legacyApiResponse, popupElement, false);
        } else {
            // New format - full API response
            displayTrendsChart(cachedData, popupElement, false);
        }
        return;
    }
    
    // Show loading state
    const originalContent = trendsBtn.innerHTML;
    trendsBtn.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="animate-spin">
            <path d="M21 12a9 9 0 11-6.219-8.56"/>
        </svg>
        Loading...
    `;
    trendsBtn.disabled = true;
    
    try {
        // Get current page URL and user ID
        const metadataCache = topicsMetadataCache();
        let currentUrl = metadataCache?.url || window.location.href;
        
        // If URL is chrome-extension, try to get the actual page URL from active tab
        if (currentUrl.startsWith('chrome-extension://')) {
            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                if (tab && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('chrome-extension://')) {
                    currentUrl = tab.url;
                }
            } catch (error) {
                console.warn('Could not get active tab URL:', error);
            }
        }
        
        const userId = await topicsGetUserId();
        
        // Ensure userId is a string
        const userIdString = typeof userId === 'string' ? userId : String(userId || 'anonymous');
        
        console.log('Trends request - userId type:', typeof userId, 'value:', userId);
        console.log('Trends request - userIdString:', userIdString);
        console.log('Trends request - currentUrl:', currentUrl);
        
        const requestData = {
            items: [
                {
                    keywords: [entityName],
                    location_name: selectedCountry?.name || 'United States',
                    time_range: 'past_30_days',
                    language_code: 'en',
                    item_types: [
                        "google_trends_graph",
                        "google_trends_topics_list",
                        "google_trends_queries_list"
                    ]
                }
            ],
            url: currentUrl,
            user_id: userIdString
        };
        
        console.log('Making trends API request:', requestData);
        
        const response = await fetch('https://chrome-external-api.onrender.com/dataforseo/google-trends/explore/live', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'X-Proxy-API-Key': 'BONUS300FREESPINS',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestData)
        });
        
        if (!response.ok) {
            throw new Error(`API request failed: ${response.status} ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log('Trends API response:', data);
        
        if (data.status_code === 20000 && data.tasks?.[0]?.result?.[0]) {
            // Cache the full API response for topics and queries data
            topicsTrendsCache.set(cacheKey, data);
            
            // Save to localStorage for persistence
            const cacheToSave = {};
            topicsTrendsCache.forEach((value, key) => {
                cacheToSave[key] = value;
            });
            localStorage.setItem('topicsTrendsCache', JSON.stringify(cacheToSave));
            
            // Display chart with full API response
            displayTrendsChart(data, popupElement);
            
            // Log API usage
            topicsLogApiUsage('google-trends', userIdString);
        } else {
            throw new Error('Invalid API response structure');
        }
        
    } catch (error) {
        console.error('Error fetching trends data:', error);
        
        // Show error state
        trendsBtn.innerHTML = `
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            Error
        `;
        
        setTimeout(() => {
            trendsBtn.innerHTML = originalContent;
            trendsBtn.disabled = false;
        }, 2000);
    }
}

// Similarity functionality
async function handleSimilarityRequest(entityName, popupElement, entityOrMention, targetFieldName = '') {
    const similarityBtn = popupElement.querySelector('.similarity-btn');
    if (!similarityBtn) return;
    
    // Use the targetFieldName if provided, otherwise try to determine it
    let fieldName = targetFieldName;
    
    // If no targetFieldName provided, try to determine it (fallback for old calls)
    if (!fieldName) {
        console.warn('No targetFieldName provided to handleSimilarityRequest, falling back to detection');
        if (entityOrMention.text) {
            // This is a mention - find the field it belongs to
            const fieldNames = ['title', 'h1', 'description', 'first1000'];
            for (const currentFieldName of fieldNames) {
                const fieldDisplay = document.getElementById(`${currentFieldName}Display`);
                if (fieldDisplay && fieldDisplay.textContent.includes(entityOrMention.text)) {
                    fieldName = currentFieldName;
                    break;
                }
            }
        } else if (entityOrMention.name) {
            // This is an entity - find the field it belongs to by checking all fields
            const fieldNames = ['title', 'h1', 'description', 'first1000'];
            for (const currentFieldName of fieldNames) {
                const fieldDisplay = document.getElementById(`${currentFieldName}Display`);
                if (fieldDisplay && fieldDisplay.textContent.includes(entityOrMention.name)) {
                    fieldName = currentFieldName;
                    break;
                }
            }
        }
    }
    
    // Create cache key with field information
    const cacheKey = `${entityName}_${fieldName}_similarity`;
    
    console.log(`handleSimilarityRequest: entity="${entityName}", targetField="${targetFieldName}", resolvedField="${fieldName}", cacheKey="${cacheKey}"`);
    
    // Check cache first
    if (topicsSimilarityCache.has(cacheKey)) {
        console.log('Using cached similarity data for:', entityName, 'in field:', fieldName);
        displaySimilarityData(topicsSimilarityCache.get(cacheKey), popupElement, false);
        return;
    } else {
        console.log('No cached data found for key:', cacheKey);
        console.log('Available cache keys:', Array.from(topicsSimilarityCache.keys()));
    }
    
    // Show loading state
    const originalContent = similarityBtn.innerHTML;
    similarityBtn.innerHTML = `
        <div class="animate-spin" style="display: inline-block;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="m12 1 3 6 6 3-6 3-3 6-3-6-6-3 6-3z"></path>
            </svg>
        </div>
        Loading...
    `;
    similarityBtn.disabled = true;
    
    try {
        // Get user ID
        const userId = await topicsGetUserId();
        const userIdString = typeof userId === 'string' ? userId : String(userId || 'anonymous');
        console.log('User ID for similarity request:', userIdString);
        
        // Get current page URL
        let currentUrl = window.location.href;
        if (currentUrl.startsWith('chrome-extension://')) {
            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                currentUrl = tab.url || currentUrl;
            } catch (e) {
                console.warn('Could not get active tab URL, using current URL:', e);
            }
        }
        console.log('Current URL for similarity request:', currentUrl);
        
        // Get text content for the determined field
        let textContent = '';
        if (fieldName) {
            const fieldDisplay = document.getElementById(`${fieldName}Display`);
            if (fieldDisplay) {
                textContent = fieldDisplay.textContent;
            }
        }
        
        if (!textContent || !fieldName) {
            throw new Error(`Could not determine text content or field for similarity analysis. Field: ${fieldName}, Text length: ${textContent.length}`);
        }
        
        console.log(`Similarity analysis for entity "${entityName}" in field "${fieldName}"`);
        
        const requestData = {
            text: textContent,
            keywords: [entityName],
            embedding_weight: 0.8,
            cosine_weight: 0.15,
            tfidf_weight: 0.05,
            url: currentUrl,
            user_id: userIdString
        };
        
        console.log('Similarity API request data:', requestData);
        
        const response = await fetch('https://chrome-external-api.onrender.com/relevance-score', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'X-Proxy-API-Key': 'BONUS300FREESPINS',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestData)
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('Similarity API response:', data);
        
        // Cache the result
        topicsSimilarityCache.set(cacheKey, data);
        saveSimilarityCache();
        
        // Display the similarity data
        displaySimilarityData(data, popupElement);
        
        // Log API usage
        if (topicsLogApiUsage) {
            await topicsLogApiUsage('relevance-score', userIdString);
        }
        
    } catch (error) {
        console.error('Error fetching similarity data:', error);
        
        // Show error state
        similarityBtn.innerHTML = `
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            Error
        `;
        
        setTimeout(() => {
            similarityBtn.innerHTML = originalContent;
            similarityBtn.disabled = false;
        }, 2000);
    }
}

function displaySimilarityData(similarityData, popupElement, autoSwitch = true) {
    // Show similarity tab button and add content to similarity tab
    toggleTabButton(popupElement, 'similarity', true);
    
    // Automatically switch to similarity tab only if requested
    if (autoSwitch) {
        switchToTab(popupElement, 'similarity');
    }
    
    const similarityTab = popupElement.querySelector('#tab-similarity');
    if (!similarityTab) return;
    
    // Get the first score (should only be one for single keyword)
    const score = similarityData.scores && similarityData.scores[0];
    if (!score) {
        similarityTab.innerHTML = '<div class="similarity-error">No similarity data available</div>';
        return;
    }
    
    // Format the scores as percentages
    const relevanceScore = (score.relevance_score * 100).toFixed(1);
    const embeddingScore = (score.embedding_similarity * 100).toFixed(1);
    const cosineScore = (score.cosine_similarity * 100).toFixed(1);
    const tfidfScore = (score.tfidf_score * 100).toFixed(1);
    
    similarityTab.innerHTML = `
        <div class="similarity-data-title">Embedding Similarity Analysis</div>
        <div class="similarity-metrics">
            <div class="similarity-metric">
                <div class="similarity-metric-header">
                    <span class="similarity-metric-label">Relevance Score</span>
                    <span class="similarity-metric-value">${relevanceScore}%</span>
                </div>
                <div class="similarity-progress-bar">
                    <div class="similarity-progress-fill relevance-fill" style="width: ${relevanceScore}%"></div>
                </div>
            </div>
            <div class="similarity-metric">
                <div class="similarity-metric-header">
                    <span class="similarity-metric-label">Embedding Similarity</span>
                    <span class="similarity-metric-value">${embeddingScore}%</span>
                </div>
                <div class="similarity-progress-bar">
                    <div class="similarity-progress-fill embedding-fill" style="width: ${embeddingScore}%"></div>
                </div>
            </div>
            <div class="similarity-metric">
                <div class="similarity-metric-header">
                    <span class="similarity-metric-label">Cosine Similarity</span>
                    <span class="similarity-metric-value">${cosineScore}%</span>
                </div>
                <div class="similarity-progress-bar">
                    <div class="similarity-progress-fill cosine-fill" style="width: ${cosineScore}%"></div>
                </div>
            </div>
            <div class="similarity-metric">
                <div class="similarity-metric-header">
                    <span class="similarity-metric-label">TF-IDF Score</span>
                    <span class="similarity-metric-value">${tfidfScore}%</span>
                </div>
                <div class="similarity-progress-bar">
                    <div class="similarity-progress-fill tfidf-fill" style="width: ${tfidfScore}%"></div>
                </div>
            </div>
        </div>
        ${similarityData.text_language ? `<div class="similarity-language">Language: ${similarityData.text_language}</div>` : ''}
    `;
    
    // Hide similarity button after successful display
    const similarityBtn = popupElement.querySelector('.similarity-btn');
    if (similarityBtn) {
        similarityBtn.style.display = 'none';
    }
    
    // Update footer visibility based on remaining buttons
    updateFooterVisibility(popupElement);
}

function displayTrendsChart(apiResponse, popupElement, autoSwitch = true, currentKeyword = null, keywordInfo = null) {
    // Get region name for chart title
    const selectedCountry = topicsCountries.find(c => c.code === topicsSelectedCountry);
    const regionName = selectedCountry ? selectedCountry.name : 'Unknown Region';
    
    // Show trends tab button and add content to trends tab
    toggleTabButton(popupElement, 'trends', true);
    
    // Automatically switch to trends tab only if requested
    if (autoSwitch) {
        switchToTab(popupElement, 'trends');
    }
    
    const trendsTab = popupElement.querySelector('#tab-trends');
    if (!trendsTab) return;
    
    // Extract data from API response
    let trendsData = [];
    let topicsData = null;
    let queriesData = null;
    
    if (apiResponse && apiResponse.tasks && apiResponse.tasks.length > 0) {
        const result = apiResponse.tasks[0].result;
        if (result && result.length > 0 && result[0].items) {
            const items = result[0].items;
            
            // Find graph data
            const graphItem = items.find(item => item.type === 'google_trends_graph');
            if (graphItem && graphItem.data) {
                trendsData = graphItem.data;
            }
            
            // Find topics list data
            const topicsItem = items.find(item => item.type === 'google_trends_topics_list');
            if (topicsItem && topicsItem.data) {
                topicsData = topicsItem.data;
            }
            
            // Find queries list data
            const queriesItem = items.find(item => item.type === 'google_trends_queries_list');
            if (queriesItem && queriesItem.data) {
                queriesData = queriesItem.data;
            }
        }
    }
    
    // Create unique canvas ID
    const canvasId = `trendsChart_${Date.now()}`;
    
    // Create topics tags HTML
    let topicsHTML = '';
    if (topicsData && topicsData.top && topicsData.top.length > 0) {
        const visibleTopics = topicsData.top.slice(0, 4);
        const hiddenTopics = topicsData.top.slice(4);
        
        topicsHTML = `
            <div class="trends-topics-section">
                <h4>Related Topics</h4>
                <div class="trends-tags-container">
                    ${visibleTopics.map(topic => `
                        <span class="trends-tag topics-tag" 
                              data-topic-id="${topic.topic_id}" 
                              data-topic-title="${topicsEscapeHtml(topic.topic_title)}"
                              data-topic-type="${topicsEscapeHtml(topic.topic_type)}"
                              title="${topicsEscapeHtml(topic.topic_type)} (${topic.value})">
                            ${topicsEscapeHtml(topic.topic_title)}
                            <span class="tag-value">${topic.value}</span>
                        </span>
                    `).join('')}
                    ${hiddenTopics.length > 0 ? `
                        <div class="hidden-tags-container topics-hidden" style="display: none;">
                            ${hiddenTopics.map(topic => `
                                <span class="trends-tag topics-tag" 
                                      data-topic-id="${topic.topic_id}" 
                                      data-topic-title="${topicsEscapeHtml(topic.topic_title)}"
                                      data-topic-type="${topicsEscapeHtml(topic.topic_type)}"
                                      title="${topicsEscapeHtml(topic.topic_type)} (${topic.value})">
                                    ${topicsEscapeHtml(topic.topic_title)}
                                    <span class="tag-value">${topic.value}</span>
                                </span>
                            `).join('')}
                        </div>
                    ` : ''}
                </div>
                ${hiddenTopics.length > 0 ? `
                    <button class="show-more-btn topics-show-more" data-target="topics">
                        <span class="show-more-text">Show ${hiddenTopics.length} more</span>
                        <span class="show-less-text" style="display: none;">Show less</span>
                    </button>
                ` : ''}
            </div>
        `;
    }
    
    // Create queries tags HTML
    let queriesHTML = '';
    if (queriesData && queriesData.top && queriesData.top.length > 0) {
        const visibleQueries = queriesData.top.slice(0, 4);
        const hiddenQueries = queriesData.top.slice(4);
        
        queriesHTML = `
            <div class="trends-queries-section">
                <h4>Related Queries</h4>
                <div class="trends-tags-container">
                    ${visibleQueries.map(query => `
                        <span class="trends-tag queries-tag" 
                              data-query="${topicsEscapeHtml(query.query)}"
                              title="Search volume: ${query.value}">
                            ${topicsEscapeHtml(query.query)}
                            <span class="tag-value">${query.value}</span>
                        </span>
                    `).join('')}
                    ${hiddenQueries.length > 0 ? `
                        <div class="hidden-tags-container queries-hidden" style="display: none;">
                            ${hiddenQueries.map(query => `
                                <span class="trends-tag queries-tag" 
                                      data-query="${topicsEscapeHtml(query.query)}"
                                      title="Search volume: ${query.value}">
                                    ${topicsEscapeHtml(query.query)}
                                    <span class="tag-value">${query.value}</span>
                                </span>
                            `).join('')}
                        </div>
                    ` : ''}
                </div>
                ${hiddenQueries.length > 0 ? `
                    <button class="show-more-btn queries-show-more" data-target="queries">
                        <span class="show-more-text">Show ${hiddenQueries.length} more</span>
                        <span class="show-less-text" style="display: none;">Show less</span>
                    </button>
                ` : ''}
            </div>
        `;
    }
    
    // Create current query info HTML
    let currentQueryInfo = '';
    if (currentKeyword && keywordInfo) {
        currentQueryInfo = `
            <div class="current-query-info">
                <span class="query-keyword">${topicsEscapeHtml(keywordInfo.title)}</span>
                ${keywordInfo.type ? `<span class="query-type">${topicsEscapeHtml(keywordInfo.type)}</span>` : ''}
            </div>
        `;
    }
    
    trendsTab.innerHTML = `
        <div class="trends-chart-container">
            <div class="trends-chart-title">Google Trends Data - ${regionName}</div>
            ${currentQueryInfo}
            <canvas id="${canvasId}" width="300" height="150"></canvas>
        </div>
        ${topicsHTML}
        ${queriesHTML}
    `;
    
    const canvas = trendsTab.querySelector(`#${canvasId}`);
    if (!canvas || !trendsData || trendsData.length === 0) return;
    
    // Prepare data for Chart.js
    const labels = trendsData.map((item, index) => {
        const date = new Date(item.timestamp * 1000);
        // Show only every 3rd label to reduce clutter
        if (index % 3 === 0 || index === trendsData.length - 1) {
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
        return '';
    });
    
    const values = trendsData.map(item => item.values[0]);
    
    // Create chart
    const ctx = canvas.getContext('2d');
    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Trend Score',
                data: values,
                backgroundColor: 'rgba(59, 130, 246, 0.8)',
                borderColor: '#3b82f6',
                borderWidth: 1,
                borderRadius: 4,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: {
                        display: false  // Убираем обозначения на оси Y
                    },
                    grid: {
                        display: false  // Убираем горизонтальные вспомогательные линии
                    }
                },
                x: {
                    ticks: {
                        font: {
                            size: 9
                        },
                        color: '#6b7280',
                        maxRotation: 0,  // Убираем наклон дат
                        minRotation: 0
                    },
                    grid: {
                        display: false
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index'
            }
        }
    });
    
    // Add click event listeners for "Show more" buttons
    const showMoreBtns = trendsTab.querySelectorAll('.show-more-btn');
    showMoreBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const target = btn.dataset.target;
            const hiddenContainer = trendsTab.querySelector(`.${target}-hidden`);
            const showMoreText = btn.querySelector('.show-more-text');
            const showLessText = btn.querySelector('.show-less-text');
            
            if (hiddenContainer.style.display === 'none') {
                // Show hidden tags
                hiddenContainer.style.display = 'flex';
                showMoreText.style.display = 'none';
                showLessText.style.display = 'inline';
            } else {
                // Hide tags
                hiddenContainer.style.display = 'none';
                showMoreText.style.display = 'inline';
                showLessText.style.display = 'none';
            }
        });
    });
    
    // Add click event listeners to topic tags
    const topicTags = trendsTab.querySelectorAll('.topics-tag');
    topicTags.forEach(tag => {
        tag.addEventListener('click', async (e) => {
            e.stopPropagation();
            const topicId = tag.dataset.topicId;
            const topicTitle = tag.dataset.topicTitle;
            const topicType = tag.dataset.topicType;
            
            if (topicId) {
                console.log('Clicked on topic:', topicTitle, 'ID:', topicId);
                
                // Show loading state on the clicked tag
                const originalContent = tag.innerHTML;
                tag.innerHTML = `<span class="tag-loading">Loading...</span>`;
                tag.style.pointerEvents = 'none';
                
                try {
                    // Make new API request with topic_id as keyword
                    await makeTopicTrendsRequest(topicId, topicTitle, popupElement, {
                        title: topicTitle,
                        type: topicType
                    });
                } catch (error) {
                    console.error('Error fetching trends for topic:', error);
                    alert('Error loading trends for this topic');
                } finally {
                    // Restore original content if the tag still exists
                    if (tag.parentNode) {
                        tag.innerHTML = originalContent;
                        tag.style.pointerEvents = 'auto';
                    }
                }
            }
        });
    });
    
    // Add click event listeners to query tags
    const queryTags = trendsTab.querySelectorAll('.queries-tag');
    queryTags.forEach(tag => {
        tag.addEventListener('click', async (e) => {
            e.stopPropagation();
            const query = tag.dataset.query;
            
            if (query) {
                console.log('Clicked on query:', query);
                
                // Show loading state on the clicked tag
                const originalContent = tag.innerHTML;
                tag.innerHTML = `<span class="tag-loading">Loading...</span>`;
                tag.style.pointerEvents = 'none';
                
                try {
                    // Make new API request with query as keyword
                    await makeTopicTrendsRequest(query, query, popupElement, {
                        title: query,
                        type: 'Search Query'
                    });
                } catch (error) {
                    console.error('Error fetching trends for query:', error);
                    alert('Error loading trends for this query');
                } finally {
                    // Restore original content if the tag still exists
                    if (tag.parentNode) {
                        tag.innerHTML = originalContent;
                        tag.style.pointerEvents = 'auto';
                    }
                }
            }
        });
    });
    
    // Hide only trends button after successful chart display
    const trendsBtn = popupElement.querySelector('.trends-btn');
    if (trendsBtn) {
        trendsBtn.style.display = 'none';
    }
    
    // Update footer visibility based on remaining buttons
    updateFooterVisibility(popupElement);
}

// Function to make trends request for clicked topics/queries
async function makeTopicTrendsRequest(keyword, displayName, popupElement, keywordInfo = null) {
    console.log('Making trends request for:', keyword, displayName, keywordInfo);
    
    try {
        // Get current page URL and user ID
        const metadataCache = topicsMetadataCache();
        let currentUrl = metadataCache?.url || window.location.href;
        
        // If URL is chrome-extension, try to get the actual page URL from active tab
        if (currentUrl.startsWith('chrome-extension://')) {
            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                if (tab && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('chrome-extension://')) {
                    currentUrl = tab.url;
                }
            } catch (error) {
                console.warn('Could not get active tab URL:', error);
            }
        }
        
        const userId = await topicsGetUserId();
        const userIdString = typeof userId === 'string' ? userId : String(userId || 'anonymous');
        const selectedCountry = topicsCountries.find(c => c.code === topicsSelectedCountry);
        
        const requestData = {
            items: [
                {
                    keywords: [keyword],
                    location_name: selectedCountry?.name || 'United States',
                    time_range: 'past_30_days',
                    language_code: 'en',
                    item_types: [
                        "google_trends_graph",
                        "google_trends_topics_list",
                        "google_trends_queries_list"
                    ]
                }
            ],
            url: currentUrl,
            user_id: userIdString
        };
        
        console.log('Making topic trends API request:', requestData);
        
        const response = await fetch('https://chrome-external-api.onrender.com/dataforseo/google-trends/explore/live', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'X-Proxy-API-Key': 'BONUS300FREESPINS',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestData)
        });
        
        if (!response.ok) {
            throw new Error(`API request failed: ${response.status} ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log('Topic trends API response:', data);
        
        if (data.status_code === 20000 && data.tasks?.[0]?.result?.[0]) {
            // Cache the result with the new keyword
            const cacheKey = `${keyword}_${topicsSelectedCountry}`;
            topicsTrendsCache.set(cacheKey, data);
            
            // Save to localStorage for persistence
            const cacheToSave = {};
            topicsTrendsCache.forEach((value, key) => {
                cacheToSave[key] = value;
            });
            localStorage.setItem('topicsTrendsCache', JSON.stringify(cacheToSave));
            
            // Display updated chart with new data
            displayTrendsChart(data, popupElement, true, keyword, keywordInfo);
            
            // Log API usage
            topicsLogApiUsage('google-trends', userIdString);
        } else {
            throw new Error('Invalid API response structure');
        }
    } catch (error) {
        console.error('Error in topic trends request:', error);
        throw error;
    }
}

// Load trends cache from localStorage on module init
function loadTrendsCache() {
    try {
        const cached = localStorage.getItem('topicsTrendsCache');
        if (cached) {
            const cacheData = JSON.parse(cached);
            Object.entries(cacheData).forEach(([key, value]) => {
                topicsTrendsCache.set(key, value);
            });
            console.log('Loaded trends cache with', topicsTrendsCache.size, 'entries');
        }
    } catch (error) {
        console.error('Error loading trends cache:', error);
    }
}

// Load similarity cache from localStorage on module init
function loadSimilarityCache() {
    try {
        const cached = localStorage.getItem('topicsSimilarityCache');
        if (cached) {
            const cacheData = JSON.parse(cached);
            Object.entries(cacheData).forEach(([key, value]) => {
                topicsSimilarityCache.set(key, value);
            });
            console.log('Loaded similarity cache with', topicsSimilarityCache.size, 'entries');
        }
    } catch (error) {
        console.error('Error loading similarity cache:', error);
    }
}

// Save similarity cache to localStorage
function saveSimilarityCache() {
    try {
        const cacheData = Object.fromEntries(topicsSimilarityCache);
        localStorage.setItem('topicsSimilarityCache', JSON.stringify(cacheData));
        console.log('Saved similarity cache with', topicsSimilarityCache.size, 'entries');
    } catch (error) {
        console.error('Error saving similarity cache:', error);
    }
}

// Load SPO analysis cache from localStorage
function loadSpoAnalysisCache() {
    try {
        const cached = localStorage.getItem('topicsSpoAnalysisCache');
        if (cached) {
            const cacheData = JSON.parse(cached);
            Object.entries(cacheData).forEach(([key, value]) => {
                topicsSpoAnalysisCache.set(key, value);
            });
            console.log('Loaded SPO analysis cache with', topicsSpoAnalysisCache.size, 'entries');
        }
    } catch (error) {
        console.error('Error loading SPO analysis cache:', error);
    }
}

// Save SPO analysis cache to localStorage
function saveSpoAnalysisCache() {
    try {
        const cacheData = Object.fromEntries(topicsSpoAnalysisCache);
        localStorage.setItem('topicsSpoAnalysisCache', JSON.stringify(cacheData));
        console.log('Saved SPO analysis cache with', topicsSpoAnalysisCache.size, 'entries');
    } catch (error) {
        console.error('Error saving SPO analysis cache:', error);
    }
}



// Add drag & drop functionality to popup
function makeDraggable(popupElement) {
    let isDragging = false;
    let dragOffset = { x: 0, y: 0 };
    
    // Position will be handled in startDrag function
    
    // Add draggable cursor to header area
    let header = popupElement.querySelector('.entity-header-top');
    
    // Check for SPO analysis popup header
    if (!header) {
        header = popupElement.querySelector('.spo-analysis-header');
    }
    
    console.log('makeDraggable: header element found:', !!header, header);
    
    if (header) {
        header.style.cursor = 'move';
        header.style.userSelect = 'none';
        
        header.addEventListener('mousedown', startDrag);
        console.log('makeDraggable: event listener added to header');
    } else {
        // Fallback to .entity-header if .entity-header-top not found
        const fallbackHeader = popupElement.querySelector('.entity-header');
        console.log('makeDraggable: fallback header found:', !!fallbackHeader, fallbackHeader);
        
        if (fallbackHeader) {
            fallbackHeader.style.cursor = 'move';
            fallbackHeader.style.userSelect = 'none';
            fallbackHeader.addEventListener('mousedown', startDrag);
            console.log('makeDraggable: event listener added to fallback header');
        }
    }
    
    function startDrag(e) {
        // Don't start drag if clicking on buttons or close button
        if (e.target.closest('button') || e.target.closest('.entity-details-close')) {
            return;
        }
        
        // Prevent any default behaviors and event propagation
        e.preventDefault();
        e.stopPropagation();
        
        isDragging = true;
        topicsIsDragging = true; // Set global dragging flag
        
        // Get initial position before any changes
        const initialRect = popupElement.getBoundingClientRect();
        console.log('startDrag: initial rect:', initialRect);
        
        // Calculate offset from mouse to popup top-left corner BEFORE changing position
        dragOffset.x = e.clientX - initialRect.left;
        dragOffset.y = e.clientY - initialRect.top;
        
        console.log('startDrag: mouse position:', e.clientX, e.clientY);
        console.log('startDrag: drag offset:', dragOffset);
        
        // Convert to absolute positioning while maintaining exact position
        const computedStyle = getComputedStyle(popupElement);
        if (computedStyle.position === 'fixed') {
            // Convert fixed coordinates to absolute coordinates
            const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
            const scrollY = window.pageYOffset || document.documentElement.scrollTop;
            
            popupElement.style.position = 'absolute';
            popupElement.style.left = (initialRect.left + scrollX) + 'px';
            popupElement.style.top = (initialRect.top + scrollY) + 'px';
            popupElement.style.right = 'auto';
            popupElement.style.bottom = 'auto';
            popupElement.style.transform = 'none'; // Remove any transforms
            
            console.log('startDrag: converted to absolute at:', (initialRect.left + scrollX), (initialRect.top + scrollY));
        }
        
        // Add global event listeners
        document.addEventListener('mousemove', drag);
        document.addEventListener('mouseup', stopDrag);
        
        // Add dragging class for visual feedback
        popupElement.classList.add('dragging');
    }
    
    function drag(e) {
        if (!isDragging) return;
        
        // Prevent default to avoid any unwanted behaviors
        e.preventDefault();
        e.stopPropagation();
        
        // Calculate new position based on mouse movement
        const mouseX = e.clientX;
        const mouseY = e.clientY;
        
        // For absolute positioning, we need to account for scroll
        const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
        const scrollY = window.pageYOffset || document.documentElement.scrollTop;
        
        // Calculate new absolute position
        const newX = mouseX + scrollX - dragOffset.x;
        const newY = mouseY + scrollY - dragOffset.y;
        
        // Get current viewport and document dimensions
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const documentWidth = Math.max(document.documentElement.scrollWidth, viewportWidth);
        const documentHeight = Math.max(document.documentElement.scrollHeight, viewportHeight);
        
        // Get current popup dimensions
        const currentWidth = popupElement.offsetWidth;
        const currentHeight = popupElement.offsetHeight;
        
        // Add padding from viewport edges
        const padding = 10;
        
        // Constrain to document bounds (not just viewport)
        const minX = scrollX + padding;
        const maxX = scrollX + viewportWidth - currentWidth - padding;
        const minY = scrollY + padding;
        const maxY = scrollY + viewportHeight - currentHeight - padding;
        
        const constrainedX = Math.max(minX, Math.min(newX, maxX));
        const constrainedY = Math.max(minY, Math.min(newY, maxY));
        
        // Apply new position
        popupElement.style.left = constrainedX + 'px';
        popupElement.style.top = constrainedY + 'px';
        
        // Ensure no conflicting positioning
        popupElement.style.right = 'auto';
        popupElement.style.bottom = 'auto';
        
        console.log('drag: new position:', constrainedX, constrainedY);
    }
    
    function stopDrag() {
        isDragging = false;
        
        // Remove global event listeners
        document.removeEventListener('mousemove', drag);
        document.removeEventListener('mouseup', stopDrag);
        
        // Remove dragging class
        popupElement.classList.remove('dragging');
        
        // Reset global dragging flag after a delay to prevent immediate popup closing
        setTimeout(() => {
            topicsIsDragging = false;
            console.log('stopDrag: dragging flag reset');
        }, 200);
    }
}

// Export module API
window.TopicsModule = {
    initTopicsModule: initTopicsModule,
    initializeTopicsAccordion: initializeTopicsAccordion,
    clearUserCache: clearUserCache,
    saveUserCache: saveUserCache
}; 