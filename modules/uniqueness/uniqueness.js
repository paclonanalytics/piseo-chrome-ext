// Uniqueness Module - handles "Uniqueness Check" accordion functionality

// Module state variables
let uniquenessIsUniquenessCheckInProgress = false;
let uniquenessDataInitialized = false;
let uniquenessCurrentData = null; // Store current analysis data
let uniquenessOriginalText = null; // Store original text for comparison

// Dependencies injected from main popup.js
let uniquenessMetadataCache;
let uniquenessGetUserId;
let uniquenessLogApiUsage;
let uniquenessGetFromStorage;
let uniquenessAddRefreshButton;

// Initialize the module with dependencies
function initUniquenessModule(dependencies) {
    uniquenessMetadataCache = dependencies.metadataCache;
    uniquenessGetUserId = dependencies.getUserId;
    uniquenessLogApiUsage = dependencies.logApiUsage;
    uniquenessGetFromStorage = dependencies.getFromStorage;
    uniquenessAddRefreshButton = dependencies.addRefreshButton;
}

async function checkInitialUniqueness() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return;
    const cacheKey = `uniqueness_cache_${tab.url}`;
    const cachedData = await uniquenessGetFromStorage(cacheKey);
    if (cachedData) {
        updateUIAfterUniquenessCheck(cachedData);
    }
}

// Legacy function for compatibility - now redirects to manual check
async function handleUniquenessCheck(forceRefresh = false) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const cacheKey = `uniqueness_cache_${tab.url}`;
    
    // Switch to content tab if needed and ensure accordion is open
    await ensureContentTabActive();
    await ensureUniquenessAccordionOpen();
    
    if (!forceRefresh) {
        const cachedData = await uniquenessGetFromStorage(cacheKey);
        if (cachedData) {
            await displayUniquenessInitialView(cachedData);
            updateUIAfterUniquenessCheck(cachedData);
            return;
        }
    } else {
        // Clear cache for force refresh
        await chrome.storage.local.remove(cacheKey);
        
        // For force refresh, automatically start the check
        await displayUniquenessInitialView(null);
        
        // Wait a bit for the interface to be ready, then trigger automatic check
        setTimeout(async () => {
            const textDisplay = document.getElementById('uniquenessTextDisplay');
            const textContent = textDisplay?.querySelector('.text-content');
            if (textContent) {
                const textToCheck = textContent.textContent;
                const checkBtn = document.getElementById('uniquenessCheckBtn');
                if (checkBtn && textToCheck) {
                    await handleManualUniquenessCheck(textToCheck, checkBtn);
                }
            }
        }, 200);
        return;
    }
    
    // Show initial view without cached data
    await displayUniquenessInitialView(null);
}

// Helper function to ensure content tab is active
async function ensureContentTabActive() {
    const contentTab = document.getElementById('content');
    const contentTabButton = document.querySelector('button[data-tab="content"]');
    
    if (contentTab && !contentTab.classList.contains('active')) {
        // Switch to content tab
        document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
        
        if (contentTabButton) contentTabButton.classList.add('active');
        contentTab.classList.add('active');
        
        // Wait a bit for tab switch animation
        await new Promise(resolve => setTimeout(resolve, 100));
    }
}

// Helper function to ensure accordion is open
async function ensureUniquenessAccordionOpen() {
    const accordionContent = document.getElementById('uniquenessAccordionContent');
    const accordionHeader = accordionContent?.previousElementSibling;
    const icon = accordionHeader?.querySelector('.accordion-icon');
    
    if (accordionContent && !accordionContent.style.maxHeight) {
        // Accordion is closed, open it
        if (icon) icon.textContent = '▲';
        
        if (!uniquenessDataInitialized) {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const cacheKey = `uniqueness_cache_${tab.url}`;
            const cachedData = await uniquenessGetFromStorage(cacheKey);

            if (cachedData) {
                await displayUniquenessInitialView(cachedData);
                if (accordionHeader && !accordionHeader.querySelector('#refreshUniquenessButton')) {
                    uniquenessAddRefreshButton(accordionHeader, 'uniqueness');
                }
            } else {
                await displayUniquenessInitialView(null);
            }
            uniquenessDataInitialized = true;
        }
        
        // Set height after content is loaded
        setTimeout(() => {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }, 100);
    }
}

function updateUIAfterUniquenessCheck(data) {
    const valueContainerMeta = document.getElementById('uniquenessValueContainerMeta');
    const valueContainerContent = document.getElementById('uniquenessValueContainerContent');
    const uniquenessCountWrapper = document.getElementById('uniquenessCountWrapper');
    
    // Update keywords count in accordion header
    if (uniquenessCountWrapper) {
        const sourcesCount = data?.sources?.filter(s => s.plagiarismWords > 1).length || 0;
        if (sourcesCount > 0) {
            const uniquenessCountStr = `<span class="heading-count-tag">НАЙДЕНО<span class="heading-count-number">${sourcesCount}</span></span>`;
            uniquenessCountWrapper.innerHTML = uniquenessCountStr;
        } else {
            uniquenessCountWrapper.innerHTML = '';
        }
    }

    // Update metric
    let uniquenessHtml = '<span class="error-icon" title="Ошибка">⚠️</span>';
    let uniquenessHtmlWithRefresh = uniquenessHtml;
    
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
        uniquenessHtmlWithRefresh = `<span class="${colorClass}">${uniquenessScore.toFixed(0)}%</span> <span class="refresh-icon" title="Check Plagiarism">&#x21bb;</span>`;
    } else {
        uniquenessHtmlWithRefresh = `${uniquenessHtml} <span class="refresh-icon" title="Check Plagiarism">&#x21bb;</span>`;
    }
    
    if (valueContainerMeta) valueContainerMeta.innerHTML = uniquenessHtml;
    if (valueContainerContent) {
        valueContainerContent.innerHTML = uniquenessHtmlWithRefresh;
        
        // Re-attach click handler for refresh icon
        const refreshIcon = valueContainerContent.querySelector('.refresh-icon');
        if (refreshIcon) {
            refreshIcon.addEventListener('click', () => {
                handleUniquenessCheck(true);
            });
        }
    }
}

async function displayUniquenessInitialView(data) {
    const detailsContainer = document.getElementById('uniquenessDetailsContainer');
    
    // Get current page text for initial display
    const getInitialText = async () => {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const textResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });
            const metadataCache = uniquenessMetadataCache();
            const pageTitle = metadataCache ? metadataCache.title : '';
            return pageTitle ? `${pageTitle}\n\n${textResponse.text}` : textResponse.text;
        } catch (error) {
            console.error('Error getting page text:', error);
            return 'Ошибка получения текста страницы';
        }
    };

    const initializeInitialView = async () => {
        const initialText = await getInitialText();
        const wordCount = initialText.split(/\s+/).filter(word => word.length > 0).length;
        
        const initialViewHtml = `
            <div class="uniqueness-initial-view">
                <div class="uniqueness-header">
                    <h4>Check Plagiarism</h4>
                </div>
                <div class="uniqueness-content-wrapper">
                    <div class="uniqueness-text-section">
                        <div class="uniqueness-text-display" id="uniquenessTextDisplay">
                            <div class="text-content">${initialText}</div>
                        </div>
                        <textarea class="uniqueness-text-editor" id="uniquenessTextEditor" style="display: none;">${initialText}</textarea>
                    </div>
                    <div class="uniqueness-metrics-section">
                        <div class="uniqueness-metric">
                            <div class="metric-value" id="uniquenessMetricValue">?</div>
                            <div class="metric-label">Plagiarism</div>
                        </div>
                        <div class="uniqueness-metric">
                            <div class="metric-value" id="matchesMetricValue">?</div>
                            <div class="metric-label">Совпадений</div>
                        </div>
                        <div class="uniqueness-metric">
                            <div class="metric-value" id="wordCountMetricValue">${wordCount}</div>
                            <div class="metric-label">Количество слов</div>
                        </div>
                        <button class="uniqueness-check-btn" id="uniquenessCheckBtn">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="btn-icon">
                                <path d="M23 4v6h-6"></path>
                                <path d="M1 20v-6h6"></path>
                                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                            </svg>
                            <span class="btn-text">Проверить</span>
                            <div class="btn-loader" style="display: none;"></div>
                        </button>
                    </div>
                </div>
                <div class="uniqueness-results-section" id="uniquenessResultsSection" style="display: none;"></div>
            </div>
        `;
        
        detailsContainer.innerHTML = initialViewHtml;
        
        // If we have cached data, update the metrics and show results
        if (data && data.result) {
            console.log('displayUniquenessInitialView: Loading cached data with text length:', data.text ? data.text.length : 'null');
            // Store the data for restoration
            uniquenessCurrentData = data;
            uniquenessOriginalText = data.text;
            
            updateMetricsFromData(data);
            displayUniquenessResults(data);
        } else {
            console.log('displayUniquenessInitialView: No cached data available');
        }
        
        setupInitialViewEventHandlers();
    };
    
    await initializeInitialView();
}

function updateMetricsFromData(data) {
    const { result, sources } = data;
    const isCopyleaks = data.scanInformation && data.scanInformation.scanId;
    const uniquenessScore = isCopyleaks ? result.score : (100 - result.score);
    const displayableSources = sources ? sources.filter(s => s.plagiarismWords > 1) : [];
    
    const uniquenessMetric = document.getElementById('uniquenessMetricValue');
    const matchesMetric = document.getElementById('matchesMetricValue');
    
    if (uniquenessMetric) {
        let colorClass = 'metric-red';
        if (uniquenessScore >= 95) {
            colorClass = 'metric-green';
        } else if (uniquenessScore >= 65) {
            colorClass = 'metric-yellow';
        }
        uniquenessMetric.textContent = `${uniquenessScore.toFixed(0)}%`;
        uniquenessMetric.className = `metric-value ${colorClass}`;
    }
    
    if (matchesMetric) {
        matchesMetric.textContent = displayableSources.length;
    }
}

function setupInitialViewEventHandlers() {
    const textDisplay = document.getElementById('uniquenessTextDisplay');
    const textEditor = document.getElementById('uniquenessTextEditor');
    const checkBtn = document.getElementById('uniquenessCheckBtn');
    const wordCountMetric = document.getElementById('wordCountMetricValue');
    
    // Handle text display click to switch to editor
    if (textDisplay) {
        textDisplay.addEventListener('click', () => {
            // Save the current display text as the reference for comparison
            const currentDisplayText = textDisplay.querySelector('.text-content')?.textContent || '';
            if (currentDisplayText) {
                uniquenessOriginalText = currentDisplayText;
                // Sync the editor content with the display content
                textEditor.value = currentDisplayText;
                console.log('Updated original text from display:', uniquenessOriginalText.length, 'characters');
                console.log('Synced editor content with display content');
            }
            
            textDisplay.style.display = 'none';
            textEditor.style.display = 'block';
            textEditor.focus();
        });
    }
    
    // Handle text editor blur to switch back to display
    if (textEditor) {
        textEditor.addEventListener('blur', () => {
            console.log('Text editor blur event triggered');
            textDisplay.style.display = 'block';
            textEditor.style.display = 'none';
            
            const newText = textEditor.value;
            const textContent = textDisplay.querySelector('.text-content');
            
            // Update word count
            const wordCount = newText.split(/\s+/).filter(word => word.length > 0).length;
            if (wordCountMetric) {
                wordCountMetric.textContent = wordCount;
            }
            
            // Check if text has changed significantly
            // Advanced text normalization for better comparison
            const normalizeText = (text) => {
                return text
                    .replace(/\r\n/g, '\n')        // Normalize line endings
                    .replace(/\r/g, '\n')          // Normalize line endings
                    .replace(/\n+/g, '\n')         // Multiple newlines to single
                    .replace(/[ \t]+/g, ' ')       // Multiple spaces/tabs to single space
                    .replace(/\n /g, '\n')         // Remove spaces after newlines
                    .replace(/ \n/g, '\n')         // Remove spaces before newlines
                    .trim();
            };
            
            const normalizedNewText = normalizeText(newText);
            const normalizedOriginalText = uniquenessOriginalText ? normalizeText(uniquenessOriginalText) : '';
            
            // Calculate similarity percentage using character-level comparison
            const calculateSimilarity = (text1, text2) => {
                if (!text1 || !text2) return 0;
                const maxLength = Math.max(text1.length, text2.length);
                if (maxLength === 0) return 100;
                
                let matches = 0;
                const minLength = Math.min(text1.length, text2.length);
                
                for (let i = 0; i < minLength; i++) {
                    if (text1[i] === text2[i]) matches++;
                }
                
                return (matches / maxLength) * 100;
            };
            
            const similarity = calculateSimilarity(normalizedNewText, normalizedOriginalText);
            const lengthDifference = Math.abs(normalizedNewText.length - normalizedOriginalText.length);
            const lengthDifferencePercent = normalizedOriginalText.length > 0 ? 
                (lengthDifference / normalizedOriginalText.length) * 100 : 100;
            
            console.log('New text length:', newText.length);
            console.log('Original text length:', uniquenessOriginalText ? uniquenessOriginalText.length : 'null');
            console.log('Normalized new text length:', normalizedNewText.length);
            console.log('Normalized original text length:', normalizedOriginalText.length);
            console.log('Text similarity:', similarity.toFixed(2) + '%');
            console.log('Length difference percent:', lengthDifferencePercent.toFixed(2) + '%');
            console.log('Has current data:', !!uniquenessCurrentData);
            
            // Debug: Show first 100 characters of both texts for comparison
            if (normalizedNewText && normalizedOriginalText) {
                console.log('First 100 chars of new text:', JSON.stringify(normalizedNewText.substring(0, 100)));
                console.log('First 100 chars of original text:', JSON.stringify(normalizedOriginalText.substring(0, 100)));
            }
            
            // Consider text unchanged if similarity is high (>90%) and length difference is small (<15%)
            // OR if the texts are exactly equal after normalization
            const textsAreEqual = normalizedNewText === normalizedOriginalText;
            const hasSignificantChanges = !uniquenessOriginalText || 
                (!textsAreEqual && (similarity < 90 || lengthDifferencePercent > 15));
                
            console.log('Texts are equal after normalization:', textsAreEqual);
            
            console.log('Has significant changes:', hasSignificantChanges);
            
            if (hasSignificantChanges || !uniquenessCurrentData) {
                console.log('Clearing results due to significant changes or no data');
                // Text changed significantly or no previous data - clear results
                if (textContent) {
                    textContent.textContent = newText; // Use textContent to clear HTML
                }
                
                const resultsSection = document.getElementById('uniquenessResultsSection');
                if (resultsSection) {
                    resultsSection.style.display = 'none';
                }
                
                // Reset metrics
                const uniquenessMetric = document.getElementById('uniquenessMetricValue');
                const matchesMetric = document.getElementById('matchesMetricValue');
                if (uniquenessMetric) uniquenessMetric.textContent = '?';
                if (matchesMetric) matchesMetric.textContent = '?';
                
                // Clear stored data
                uniquenessCurrentData = null;
                uniquenessOriginalText = null;
            } else {
                console.log('Restoring highlighting and results');
                // Text unchanged or minor changes - restore highlighting and results
                if (textContent) {
                    // First set plain text, then restore highlighting
                    textContent.textContent = newText;
                    restoreUniquenessHighlighting(newText);
                }
                
                // Restore metrics from cached data
                if (uniquenessCurrentData) {
                    updateMetricsFromData(uniquenessCurrentData);
                }
                
                // Ensure results section is visible
                const resultsSection = document.getElementById('uniquenessResultsSection');
                if (resultsSection && uniquenessCurrentData) {
                    console.log('Making results section visible');
                    resultsSection.style.display = 'block';
                    
                    // If results section was cleared, rebuild it
                    if (!resultsSection.innerHTML.trim()) {
                        console.log('Results section was empty, rebuilding...');
                        displayUniquenessResults(uniquenessCurrentData);
                    }
                } else {
                    console.log('Results section not found or no current data');
                }
            }
        });
    }
    
    // Handle check button click
    if (checkBtn) {
        checkBtn.addEventListener('click', async () => {
            const textToCheck = textEditor ? textEditor.value : textDisplay.querySelector('.text-content').textContent;
            await handleManualUniquenessCheck(textToCheck, checkBtn);
        });
    }
}

// Helper function to highlight text for a specific source
function highlightTextForSource(source, text) {
    const textDisplayContainer = document.getElementById('uniquenessTextDisplay');
    const textContent = textDisplayContainer?.querySelector('.text-content');
    
    if (!textContent) return;
    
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
    
    // Подсвечиваем в основном блоке с текстом
    textContent.innerHTML = highlightedText;

    // Скроллим к первому выделению в основном блоке
    const firstHighlight = textContent.querySelector('mark');
    if (firstHighlight) {
        const containerRect = textDisplayContainer.getBoundingClientRect();
        const highlightRect = firstHighlight.getBoundingClientRect();
        const scrollTop = highlightRect.top - containerRect.top + textDisplayContainer.scrollTop - 50; // 50px for padding
        textDisplayContainer.scrollTo({ top: scrollTop, behavior: 'smooth' });
    }
}

// Helper function to restore highlighting from saved data
function restoreUniquenessHighlighting(text) {
    console.log('restoreUniquenessHighlighting called with text length:', text.length);
    
    if (!uniquenessCurrentData || !uniquenessCurrentData.sources) {
        console.log('No uniqueness data to restore');
        return;
    }
    
    const displayableSources = uniquenessCurrentData.sources.filter(s => s.plagiarismWords > 1);
    if (displayableSources.length === 0) {
        console.log('No displayable sources found');
        return;
    }
    
    console.log('Found', displayableSources.length, 'displayable sources');
    
    // Find the currently active source
    const activeRow = document.querySelector('.uniqueness-table tbody tr.active');
    let activeSourceIndex = 0;
    if (activeRow) {
        activeSourceIndex = parseInt(activeRow.dataset.sourceIndex);
        console.log('Found active row with source index:', activeSourceIndex);
    } else {
        console.log('No active row found, using first source');
    }
    
    const activeSource = uniquenessCurrentData.sources[activeSourceIndex];
    if (activeSource) {
        console.log('Highlighting text for source:', activeSource.url);
        highlightTextForSource(activeSource, text);
    } else {
        console.log('No active source found at index:', activeSourceIndex);
    }
}

function displayUniquenessResults(data) {
    const resultsSection = document.getElementById('uniquenessResultsSection');
    if (!resultsSection) return;
    
    // Store current data and original text for later restoration
    uniquenessCurrentData = data;
    uniquenessOriginalText = data.text;
    
    console.log('displayUniquenessResults: Stored data with text length:', data.text ? data.text.length : 'null');
    console.log('displayUniquenessResults: Sources count:', data.sources ? data.sources.length : 'null');
    
    const { result, sources, text } = data;
    const isCopyleaks = data.scanInformation && data.scanInformation.scanId;
    const uniquenessScore = isCopyleaks ? result.score : (100 - result.score);
    const displayableSources = sources ? sources.filter(s => s.plagiarismWords > 1) : [];

    resultsSection.style.display = 'block';
    resultsSection.innerHTML = '';

    // Build and append the table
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

            // Условное форматирование для % совпадений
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
        resultsSection.innerHTML += tableHtml;
    }
    
    // Add the snippet container
    resultsSection.innerHTML += `<div id="source-snippet-container"></div>`;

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
            metaItems.push(`<span>${source.plagiarismWords} совпало слов</span>`);
        }

        if (metaItems.length > 0) {
            snippetHtml += `<div class="snippet-meta">${metaItems.join(' &middot; ')}</div>`;
        }

        snippetHtml += '</div>';
        snippetContainer.innerHTML = snippetHtml;
    };



    if (displayableSources.length > 0) {
        highlightTextForSource(displayableSources[0], text);
        renderSourceSnippet(displayableSources[0]);
    }

    resultsSection.querySelectorAll('.open-source-link-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            window.open(button.dataset.url, '_blank');
        });
    });

    const tableRows = resultsSection.querySelectorAll('.uniqueness-table tbody tr');
    tableRows.forEach(row => {
        row.addEventListener('click', () => {
            handleSourceRowSelection(row, sources, text);
        });
    });

    const activeRow = resultsSection.querySelector('.uniqueness-table tbody tr.active');
    if (activeRow) {
        handleSourceRowSelection(activeRow, sources, text);
    }
    
    // Recalculate accordion height
    const accordionContent = document.getElementById('uniquenessAccordionContent');
    if (accordionContent && accordionContent.style.maxHeight) {
        accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
    }
}

// Legacy function for compatibility
function displayUniquenessDetails(data) {
    displayUniquenessResults(data);
}

async function handleManualUniquenessCheck(textToCheck, checkBtn) {
    if (uniquenessIsUniquenessCheckInProgress) {
        console.log('Uniqueness check already in progress. Skipping new request.');
        return;
    }

    uniquenessIsUniquenessCheckInProgress = true;
    
    // Update button state
    const btnText = checkBtn.querySelector('.btn-text');
    const btnIcon = checkBtn.querySelector('.btn-icon');
    const btnLoader = checkBtn.querySelector('.btn-loader');
    btnText.style.display = 'none';
    btnIcon.style.display = 'none';
    btnLoader.style.display = 'block';
    checkBtn.disabled = true;
    
    // Show loaders in stat cards
    const valueContainerMeta = document.getElementById('uniquenessValueContainerMeta');
    const valueContainerContent = document.getElementById('uniquenessValueContainerContent');
    if (valueContainerMeta) valueContainerMeta.innerHTML = '<div class="loader-small"></div>';
    if (valueContainerContent) valueContainerContent.innerHTML = '<div class="loader-small"></div>';

    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const domain = new URL(tab.url).hostname;

        // 1. Detect language
        const userId = await uniquenessGetUserId();
        uniquenessLogApiUsage('fasttext/detect-language', userId);
        const sessU = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        const tokenU = sessU && sessU.access_token ? sessU.access_token : null;
        const langDetectResponse = await fetch('https://chrome-external-api.onrender.com/fasttext/detect-language', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'Content-Type': 'application/json',
                ...(tokenU ? { 'Authorization': `Bearer ${tokenU}` } : {})
            },
            body: JSON.stringify({ text: textToCheck, user_id: userId })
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
            plagiarismRequestBody = { text: textToCheck, user_id: userId };
        } else {
            console.log(`Language is ${languageCode}, using Winston API.`);
            plagiarismApiUrl = 'https://chrome-external-api.onrender.com/winston/plagiarism';
            plagiarismRequestBody = { text: textToCheck, excluded_sources: [domain], user_id: userId };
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
            data.text = textToCheck;
        }
        
        // Add timestamp for storage cleanup
        data.last_updated = new Date().toISOString();
        
        // Cache the data
        const cacheKey = `uniqueness_cache_${tab.url}`;
        chrome.storage.local.set({ [cacheKey]: data });
        
        // Update UI with results
        updateMetricsFromData(data);
        displayUniquenessResults(data);
        updateUIAfterUniquenessCheck(data);

    } catch (error) {
        console.error('Error checking uniqueness:', error);
        
        // Show error in metrics
        const uniquenessMetric = document.getElementById('uniquenessMetricValue');
        const matchesMetric = document.getElementById('matchesMetricValue');
        if (uniquenessMetric) uniquenessMetric.innerHTML = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
        if (matchesMetric) matchesMetric.innerHTML = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
        
        // Show error in stat cards
        const valueContainerMeta = document.getElementById('uniquenessValueContainerMeta');
        const valueContainerContent = document.getElementById('uniquenessValueContainerContent');
        const errorHtml = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
        const errorHtmlWithRefresh = `${errorHtml} <span class="refresh-icon" title="Check Plagiarism">&#x21bb;</span>`;
        
        if (valueContainerMeta) {
            valueContainerMeta.innerHTML = errorHtmlWithRefresh;
            // Re-attach click handler
            const refreshIcon = valueContainerMeta.querySelector('.refresh-icon');
            if (refreshIcon) {
                refreshIcon.addEventListener('click', () => {
                    handleUniquenessCheck(true);
                });
            }
        }
        if (valueContainerContent) {
            valueContainerContent.innerHTML = errorHtmlWithRefresh;
            // Re-attach click handler
            const refreshIcon = valueContainerContent.querySelector('.refresh-icon');
            if (refreshIcon) {
                refreshIcon.addEventListener('click', () => {
                    handleUniquenessCheck(true);
                });
            }
        }
        
        // Show error message
        let errorMessage = 'Не удалось Check Plagiarism.';
        if (error.message.includes('403')) {
            errorMessage = 'Доступ запрещен. Возможно, превышены лимиты API или проблемы с сервером.';
        } else if (error.message.includes('429')) {
            errorMessage = 'Слишком много запросов. Попробуйте позже.';
        } else if (error.message.includes('500')) {
            errorMessage = 'Внутренняя ошибка сервера. Попробуйте позже.';
        }
        
        const resultsSection = document.getElementById('uniquenessResultsSection');
        if (resultsSection) {
            resultsSection.style.display = 'block';
            resultsSection.innerHTML = `<div class="no-data">${errorMessage}</div>`;
        }
    } finally {
        // Reset button state
        btnText.style.display = 'block';
        btnIcon.style.display = 'block';
        btnLoader.style.display = 'none';
        checkBtn.disabled = false;
        uniquenessIsUniquenessCheckInProgress = false;
        
        // Recalculate accordion height
        const accordionContent = document.getElementById('uniquenessAccordionContent');
        if (accordionContent && accordionContent.style.maxHeight) {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }
    }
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
        if (source.plagiarismWords) metaItems.push(`<span>${source.plagiarismWords} совпало слов</span>`);

        if (metaItems.length > 0) {
            snippetHtml += `<div class="snippet-meta">${metaItems.join(' &middot; ')}</div>`;
        }

        snippetHtml += '</div>';
        snippetContainer.innerHTML = snippetHtml;
    } else if (snippetContainer) {
        snippetContainer.innerHTML = '';
    }

    const textDisplayContainer = document.getElementById('uniquenessTextDisplay');
    const textContent = textDisplayContainer?.querySelector('.text-content');

    if (sourceType === 'copyleaks') {
        if (source.plagiarismFound && source.plagiarismFound.length > 0) {
            highlightTextForSource(source, text);
            return;
        }

        if (textContent) textContent.innerHTML = '<div class="loader">Загрузка данных для выделения...</div>';

        const scanId = row.dataset.scanId;
        const sourceId = row.dataset.sourceId;
        
        try {
            const userId = await uniquenessGetUserId();
            const sessUx = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
            const tokenUx = sessUx && sessUx.access_token ? sessUx.access_token : null;
            const exportResponse = await fetch('https://chrome-external-api.onrender.com/copyleaks/export', {
                method: 'POST', headers: {'accept': 'application/json', 'Content-Type': 'application/json', ...(tokenUx ? { 'Authorization': `Bearer ${tokenUx}` } : {})},
                body: JSON.stringify({ scan_id: scanId, results: [{ id: sourceId }], user_id: userId })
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
            const fullCachedData = await uniquenessGetFromStorage(cacheKey);
            if (fullCachedData?.sources) {
                const sourceToUpdate = fullCachedData.sources.find(s => s.id === sourceId);
                if (sourceToUpdate) sourceToUpdate.plagiarismFound = highlights;
                // Add timestamp for storage cleanup
                fullCachedData.last_updated = new Date().toISOString();
                await chrome.storage.local.set({ [cacheKey]: fullCachedData });
            }
            
            highlightTextForSource(source, text);
        } catch (error) {
            console.error('Error fetching Copyleaks export:', error);
            highlightTextForSource(source, text);
        }
    } else { // Winston
        highlightTextForSource(source, text);
    }
}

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
            
            if (!uniquenessDataInitialized) {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                const cacheKey = `uniqueness_cache_${tab.url}`;
                const cachedData = await uniquenessGetFromStorage(cacheKey);
                const detailsContainer = document.getElementById('uniquenessDetailsContainer');

                if (cachedData) {
                    await displayUniquenessInitialView(cachedData);
                    if (!accordionHeader.querySelector('#refreshUniquenessButton')) {
                        uniquenessAddRefreshButton(accordionHeader, 'uniqueness');
                    }
                } else {
                    await displayUniquenessInitialView(null);
                }
                uniquenessDataInitialized = true;
                
                // Устанавливаем высоту после полной загрузки контента
                setTimeout(() => {
                    content.style.maxHeight = content.scrollHeight + "px";
                }, 50);
            } else {
                content.style.maxHeight = content.scrollHeight + "px";
            }
        }
    });
}

// Export module API
window.UniquenessModule = {
    initUniquenessModule: initUniquenessModule,
    initializeUniquenessAccordion: initializeUniquenessAccordion,
    handleUniquenessCheck: handleUniquenessCheck,
    checkInitialUniqueness: checkInitialUniqueness,
    isUniquenessCheckInProgress: () => uniquenessIsUniquenessCheckInProgress
};