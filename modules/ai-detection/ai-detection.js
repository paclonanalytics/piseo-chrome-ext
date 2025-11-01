// AI Detection Module - handles "AI Detection" accordion functionality

// Module state variables
let aiDetectionIsAiCheckInProgress = false;
let aiDetectionDataInitialized = false;
let aiDetectionCurrentData = null; // Store current analysis data
let aiDetectionOriginalText = null; // Store original text for comparison

// Dependencies injected from main popup.js
let aiDetectionMetadataCache;
let aiDetectionGetUserId;
let aiDetectionLogApiUsage;
let aiDetectionGetFromStorage;
let aiDetectionEscapeHtml;

// Initialize the module with dependencies
function initAiDetectionModule(dependencies) {
    aiDetectionMetadataCache = dependencies.metadataCache;
    aiDetectionGetUserId = dependencies.getUserId;
    aiDetectionLogApiUsage = dependencies.logApiUsage;
    aiDetectionGetFromStorage = dependencies.getFromStorage;
    aiDetectionEscapeHtml = dependencies.escapeHtml;
}

async function checkInitialAiScore() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return;
    const cacheKey = `ai_cache_${tab.url}`;
    const cachedData = await aiDetectionGetFromStorage(cacheKey);
    if (cachedData) {
        updateUIAfterAiCheck(cachedData);
    }
}

// Legacy function for compatibility - now redirects to initial view
async function handleAiCheck(forceRefresh = false) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const cacheKey = `ai_cache_${tab.url}`;
    
    // Switch to content tab if needed and ensure accordion is open
    await ensureContentTabActive();
    await ensureAiAccordionOpen();
    
    if (!forceRefresh) {
        const cachedData = await aiDetectionGetFromStorage(cacheKey);
        if (cachedData) {
            await displayAiDetectionInitialView(cachedData);
            // updateUIAfterAiCheck(cachedData); // Removed - new interface handles this
            return;
        }
    } else {
        // Clear cache for force refresh
        await chrome.storage.local.remove(cacheKey);
        
        // For force refresh, automatically start the check
        await displayAiDetectionInitialView(null);
        
        // Wait a bit for the interface to be ready, then trigger automatic check
        setTimeout(async () => {
            const textDisplay = document.getElementById('aiDetectionTextDisplay');
            const textContent = textDisplay?.querySelector('.text-content');
            if (textContent) {
                const textToCheck = textContent.textContent;
                const checkBtn = document.getElementById('aiDetectionCheckBtn');
                if (checkBtn && textToCheck) {
                    await handleManualAiCheck(textToCheck, checkBtn);
                }
            }
        }, 200);
        return;
    }
    
    // Show initial view without cached data
    await displayAiDetectionInitialView(null);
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
async function ensureAiAccordionOpen() {
    const accordionContent = document.getElementById('aiAccordionContent');
    const accordionHeader = accordionContent?.previousElementSibling;
    const icon = accordionHeader?.querySelector('.accordion-icon');
    
    if (accordionContent && !accordionContent.style.maxHeight) {
        // Accordion is closed, open it
        if (icon) icon.textContent = '▲';
        
        if (!aiDetectionDataInitialized) {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const cacheKey = `ai_cache_${tab.url}`;
            const cachedData = await aiDetectionGetFromStorage(cacheKey);

            if (cachedData) {
                await displayAiDetectionInitialView(cachedData);
            } else {
                await displayAiDetectionInitialView(null);
            }
            aiDetectionDataInitialized = true;
        }
        
        // Set height after content is loaded
        setTimeout(() => {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }, 100);
    }
}

function updateUIAfterAiCheck(data) {
    const valueContainerMeta = document.getElementById('humanScoreValueContainerMeta');
    const valueContainerContent = document.getElementById('humanScoreValueContainerContent');
    const aiScoresWrapper = document.getElementById('aiScoresWrapper');
    
    // Update AI scores in accordion header
    if (aiScoresWrapper) {
        if (data && data.summary) {
            const humanScore = Math.round(data.summary.human * 100);
            const aiScore = Math.round(data.summary.ai * 100);
            
            const aiScoresStr = [
                `<span class="heading-count-tag">HUMAN<span class="heading-count-number">${humanScore}%</span></span>`,
                `<span class="heading-count-tag">AI<span class="heading-count-number">${aiScore}%</span></span>`
            ].join('');
            aiScoresWrapper.innerHTML = aiScoresStr;
        } else {
            aiScoresWrapper.innerHTML = '';
        }
    }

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

    // Don't call displayAiDetectionDetails - let the new interface handle the results
    // The new interface is handled by updateAiDetectionMetricsFromData and displayAiDetectionResults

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
                        <div class="stat-label">Слов</div>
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
                            Высокая вероятность AI
                        </span>
                        <span class="ai-legend-item">
                            <span class="ai-legend-marker ai-text-medium"></span>
                            Средняя вероятность AI
                        </span>
                        <span class="ai-legend-item">
                            <span class="ai-legend-marker ai-text-low"></span>
                            Есть вероятность AI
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
        // Если explain.patterns отсутствует, выводим сообщение в консоль для отладки
        console.log('No explain.patterns data found, which may be expected.');
    }

    // Если нет AI фраз, возвращаем обычный текст
    if (aiPhrases.length === 0) {
        return aiDetectionEscapeHtml(originalText);
    }

    // Сортируем фразы по позиции
    aiPhrases.sort((a, b) => a.start - b.start);
    
    // Создаем HTML с выделениями
    let highlightedText = '';
    let currentPos = 0;
    
    aiPhrases.forEach((phrase, index) => {
        // Добавляем текст до выделения
        if (phrase.start > currentPos) {
            highlightedText += aiDetectionEscapeHtml(originalText.substring(currentPos, phrase.start));
        }
        
        // Пропускаем, если фраза перекрывается с предыдущей
        if (phrase.start < currentPos) {
            console.warn(`Skipping overlapping phrase at index ${index}:`, phrase);
            return;
        }
        
        // Создаем тултип с информацией о частоте встречаемости
        const tooltipContent = `AI частота: ${phrase.aiCount.toFixed(1)} | Human частота: ${phrase.humanCount.toFixed(1)} | Отношение: ${phrase.proportion.toFixed(1)}`;
        
        // Добавляем выделенный текст
        const highlightedContent = aiDetectionEscapeHtml(phrase.text);
        highlightedText += `<span class="ai-highlight ${phrase.intensityClass}" data-tooltip="${tooltipContent}" title="${tooltipContent}">${highlightedContent}</span>`;
        
        currentPos = phrase.end;
    });
    
    // Добавляем оставшийся текст
    if (currentPos < originalText.length) {
        highlightedText += aiDetectionEscapeHtml(originalText.substring(currentPos));
    }
    
    return highlightedText;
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

async function displayAiDetectionInitialView(data) {
    const detailsContainer = document.getElementById('aiDetectionDetailsContainer');
    
    // Get current page text for initial display
    const getInitialText = async () => {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const textResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });
            const metadataCache = aiDetectionMetadataCache();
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
            <div class="ai-detection-initial-view">
                <div class="ai-detection-header">
                    <h4>Проверить текст на ИИ</h4>
                </div>
                <div class="ai-detection-content-wrapper">
                    <div class="ai-detection-text-section">
                        <div class="ai-detection-text-display" id="aiDetectionTextDisplay">
                            <div class="text-content">${aiDetectionEscapeHtml(initialText)}</div>
                        </div>
                        <textarea class="ai-detection-text-editor" id="aiDetectionTextEditor" style="display: none;">${initialText}</textarea>
                    </div>
                    <div class="ai-detection-metrics-section">
                        <div class="ai-detection-metric">
                            <div class="metric-value" id="humanScoreMetricValue">?</div>
                            <div class="metric-label">Human Score</div>
                        </div>
                        <div class="ai-detection-metric">
                            <div class="metric-value" id="aiScoreMetricValue">?</div>
                            <div class="metric-label">AI Score</div>
                        </div>
                        <div class="ai-detection-metric">
                            <div class="metric-value" id="wordCountAiMetricValue">${wordCount}</div>
                            <div class="metric-label">Количество слов</div>
                        </div>
                        <button class="ai-detection-check-btn" id="aiDetectionCheckBtn">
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
                <div class="ai-detection-results-section" id="aiDetectionResultsSection" style="display: none;"></div>
            </div>
        `;
        
        detailsContainer.innerHTML = initialViewHtml;
        
        // If we have cached data, update the metrics and show results
        if (data && data.summary) {
            console.log('displayAiDetectionInitialView: Loading cached data with text length:', data.originalText ? data.originalText.length : 'null');
            // Store the data for restoration
            aiDetectionCurrentData = data;
            aiDetectionOriginalText = data.originalText;
            
            updateAiDetectionMetricsFromData(data);
            displayAiDetectionResults(data);
        } else {
            console.log('displayAiDetectionInitialView: No cached data available');
        }
        
        setupAiDetectionInitialViewEventHandlers();
    };
    
    await initializeInitialView();
}

function updateAiDetectionMetricsFromData(data) {
    const { summary } = data;
    const humanScore = Math.round(summary.human * 100);
    const aiScore = Math.round(summary.ai * 100);
    
    // Update metrics in the new interface
    const humanScoreMetric = document.getElementById('humanScoreMetricValue');
    const aiScoreMetric = document.getElementById('aiScoreMetricValue');
    
    if (humanScoreMetric) {
        let colorClass = 'metric-red';
        if (humanScore > 75) {
            colorClass = 'metric-green';
        } else if (humanScore > 50) {
            colorClass = 'metric-yellow';
        }
        humanScoreMetric.textContent = `${humanScore}%`;
        humanScoreMetric.className = `metric-value ${colorClass}`;
    }
    
    if (aiScoreMetric) {
        let colorClass = 'metric-red';
        if (aiScore < 25) {
            colorClass = 'metric-green';
        } else if (aiScore < 50) {
            colorClass = 'metric-yellow';
        }
        aiScoreMetric.textContent = `${aiScore}%`;
        aiScoreMetric.className = `metric-value ${colorClass}`;
    }
    
    // Also update the meta and content cards in the header
    const valueContainerMeta = document.getElementById('humanScoreValueContainerMeta');
    const valueContainerContent = document.getElementById('humanScoreValueContainerContent');
    
    let humanScoreHtml = '<span class="error-icon" title="Ошибка">⚠️</span>';
    if (data && data.summary) {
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
}

function setupAiDetectionInitialViewEventHandlers() {
    const textDisplay = document.getElementById('aiDetectionTextDisplay');
    const textEditor = document.getElementById('aiDetectionTextEditor');
    const checkBtn = document.getElementById('aiDetectionCheckBtn');
    const wordCountMetric = document.getElementById('wordCountAiMetricValue');
    
    // Handle text display click to switch to editor
    if (textDisplay) {
        textDisplay.addEventListener('click', () => {
            // Save the current display text as the reference for comparison
            const currentDisplayText = textDisplay.querySelector('.text-content')?.textContent || '';
            if (currentDisplayText) {
                aiDetectionOriginalText = currentDisplayText;
                // Sync the editor content with the display content
                textEditor.value = currentDisplayText;
                console.log('Updated AI detection original text from display:', aiDetectionOriginalText.length, 'characters');
                console.log('Synced AI detection editor content with display content');
            }
            
            textDisplay.style.display = 'none';
            textEditor.style.display = 'block';
            textEditor.focus();
        });
    }
    
    // Handle text editor blur to switch back to display
    if (textEditor) {
        textEditor.addEventListener('blur', () => {
            console.log('AI detection text editor blur event triggered');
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
            const normalizedOriginalText = aiDetectionOriginalText ? normalizeText(aiDetectionOriginalText) : '';
            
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
            
            console.log('AI detection new text length:', newText.length);
            console.log('AI detection original text length:', aiDetectionOriginalText ? aiDetectionOriginalText.length : 'null');
            console.log('AI detection text similarity:', similarity.toFixed(2) + '%');
            console.log('AI detection length difference percent:', lengthDifferencePercent.toFixed(2) + '%');
            console.log('AI detection has current data:', !!aiDetectionCurrentData);
            
            // Consider text unchanged if similarity is high (>90%) and length difference is small (<15%)
            // OR if the texts are exactly equal after normalization
            const textsAreEqual = normalizedNewText === normalizedOriginalText;
            const hasSignificantChanges = !aiDetectionOriginalText || 
                (!textsAreEqual && (similarity < 90 || lengthDifferencePercent > 15));
                
            console.log('AI detection texts are equal after normalization:', textsAreEqual);
            console.log('AI detection has significant changes:', hasSignificantChanges);
            
            if (hasSignificantChanges || !aiDetectionCurrentData) {
                console.log('AI detection clearing results due to significant changes or no data');
                // Text changed significantly or no previous data - clear results
                if (textContent) {
                    textContent.textContent = newText; // Use textContent to clear HTML
                }
                
                const resultsSection = document.getElementById('aiDetectionResultsSection');
                if (resultsSection) {
                    resultsSection.style.display = 'none';
                }
                
                // Reset metrics
                const humanScoreMetric = document.getElementById('humanScoreMetricValue');
                const aiScoreMetric = document.getElementById('aiScoreMetricValue');
                if (humanScoreMetric) humanScoreMetric.textContent = '?';
                if (aiScoreMetric) aiScoreMetric.textContent = '?';
                
                // Clear stored data
                aiDetectionCurrentData = null;
                aiDetectionOriginalText = null;
            } else {
                console.log('AI detection restoring highlighting and results');
                // Text unchanged or minor changes - restore highlighting and results
                if (textContent) {
                    // First set plain text, then restore highlighting
                    textContent.textContent = newText;
                    restoreAiDetectionHighlighting(newText);
                }
                
                // Restore metrics from cached data
                if (aiDetectionCurrentData) {
                    updateAiDetectionMetricsFromData(aiDetectionCurrentData);
                }
                
                // Ensure results section is visible
                const resultsSection = document.getElementById('aiDetectionResultsSection');
                if (resultsSection && aiDetectionCurrentData) {
                    console.log('AI detection making results section visible');
                    resultsSection.style.display = 'block';
                    
                    // If results section was cleared, rebuild it
                    if (!resultsSection.innerHTML.trim()) {
                        console.log('AI detection results section was empty, rebuilding...');
                        displayAiDetectionResults(aiDetectionCurrentData);
                    }
                } else {
                    console.log('AI detection results section not found or no current data');
                }
            }
        });
    }
    
    // Handle check button click
    if (checkBtn) {
        checkBtn.addEventListener('click', async () => {
            const textToCheck = textEditor ? textEditor.value : textDisplay.querySelector('.text-content').textContent;
            await handleManualAiCheck(textToCheck, checkBtn);
        });
    }
}

// Helper function to restore highlighting from saved data
function restoreAiDetectionHighlighting(text) {
    console.log('restoreAiDetectionHighlighting called with text length:', text.length);
    
    if (!aiDetectionCurrentData) {
        console.log('No AI detection data to restore');
        return;
    }
    
    const textDisplayContainer = document.getElementById('aiDetectionTextDisplay');
    const textContent = textDisplayContainer?.querySelector('.text-content');
    
    if (!textContent) return;
    
    // Use the existing generateHighlightedText function
    const highlightedText = generateHighlightedText(aiDetectionCurrentData);
    textContent.innerHTML = highlightedText;
    
    // Setup tooltips again
    setupTooltips();
}

function displayAiDetectionResults(data) {
    const resultsSection = document.getElementById('aiDetectionResultsSection');
    if (!resultsSection) return;
    
    // Store current data and original text for later restoration
    aiDetectionCurrentData = data;
    aiDetectionOriginalText = data.originalText;
    
    console.log('displayAiDetectionResults: Stored data with text length:', data.originalText ? data.originalText.length : 'null');
    
    // Update AI scores in accordion header
    const aiScoresWrapper = document.getElementById('aiScoresWrapper');
    if (aiScoresWrapper && data && data.summary) {
        const humanScore = Math.round(data.summary.human * 100);
        const aiScore = Math.round(data.summary.ai * 100);
        
        const aiScoresStr = [
            `<span class="heading-count-tag">HUMAN<span class="heading-count-number">${humanScore}%</span></span>`,
            `<span class="heading-count-tag">AI<span class="heading-count-number">${aiScore}%</span></span>`
        ].join('');
        aiScoresWrapper.innerHTML = aiScoresStr;
    }
    
    resultsSection.style.display = 'block';
    
    // Show AI legend and highlighted text
    const { summary, results, explain, scannedDocument } = data;
    const totalWords = scannedDocument?.totalWords || 0;
    const modelVersion = data.modelVersion || 'Unknown';

    let resultsHtml = `
        <div class="ai-text-analysis">
            <div class="ai-text-header">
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
        </div>
    `;

    resultsSection.innerHTML = resultsHtml;

    // Update the text display with highlighting
    const textDisplayContainer = document.getElementById('aiDetectionTextDisplay');
    const textContent = textDisplayContainer?.querySelector('.text-content');
    
    if (textContent && data.originalText) {
        const highlightedText = generateHighlightedText(data);
        textContent.innerHTML = highlightedText;
        
        // Setup tooltips
        setupTooltips();
    }
    
    // Recalculate accordion height
    const accordionContent = document.getElementById('aiAccordionContent');
    if (accordionContent && accordionContent.style.maxHeight) {
        accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
    }
}

async function handleManualAiCheck(textToCheck, checkBtn) {
    if (aiDetectionIsAiCheckInProgress) {
        console.log('AI check already in progress. Skipping new request.');
        return;
    }

    aiDetectionIsAiCheckInProgress = true;
    
    // Update button state
    const btnText = checkBtn.querySelector('.btn-text');
    const btnIcon = checkBtn.querySelector('.btn-icon');
    const btnLoader = checkBtn.querySelector('.btn-loader');
    btnText.style.display = 'none';
    btnIcon.style.display = 'none';
    btnLoader.style.display = 'block';
    checkBtn.disabled = true;
    
    // Show loaders in stat cards
    const valueContainerMeta = document.getElementById('humanScoreValueContainerMeta');
    const valueContainerContent = document.getElementById('humanScoreValueContainerContent');
    const aiScoresWrapper = document.getElementById('aiScoresWrapper');
    
    // Clear AI scores in header during loading
    if (aiScoresWrapper) {
        aiScoresWrapper.innerHTML = '';
    }
    
    if (valueContainerMeta) valueContainerMeta.innerHTML = '<div class="loader-small"></div>';
    if (valueContainerContent) valueContainerContent.innerHTML = '<div class="loader-small"></div>';
    
    // Show loaders in metrics
    const humanScoreMetric = document.getElementById('humanScoreMetricValue');
    const aiScoreMetric = document.getElementById('aiScoreMetricValue');
    if (humanScoreMetric) humanScoreMetric.innerHTML = '<div class="loader-small"></div>';
    if (aiScoreMetric) aiScoreMetric.innerHTML = '<div class="loader-small"></div>';

    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const cacheKey = `ai_cache_${tab.url}`;

        const userId = await aiDetectionGetUserId();
        const requestBody = {
            text: textToCheck,
            sandbox: false,
            explain: true,
            sensitivity: 3,
            user_id: userId
        };

        aiDetectionLogApiUsage('copyleaks/writer-detector', userId);
        const sessAi = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        const tokenAi = sessAi && sessAi.access_token ? sessAi.access_token : null;
        const apiResponse = await fetch('https://chrome-external-api.onrender.com/copyleaks/writer-detector', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'Content-Type': 'application/json',
                ...(tokenAi ? { 'Authorization': `Bearer ${tokenAi}` } : {})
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
        data.originalText = textToCheck;
        
        // Add timestamp for storage cleanup
        data.last_updated = new Date().toISOString();
        
        chrome.storage.local.set({ [cacheKey]: data });
        
        // Update UI with results
        updateAiDetectionMetricsFromData(data);
        displayAiDetectionResults(data);
        // updateUIAfterAiCheck(data); // Removed - new interface handles this differently

    } catch (error) {
        console.error('Error checking AI content:', error);
        
        // Show error in metrics
        const humanScoreMetric = document.getElementById('humanScoreMetricValue');
        const aiScoreMetric = document.getElementById('aiScoreMetricValue');
        if (humanScoreMetric) humanScoreMetric.innerHTML = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
        if (aiScoreMetric) aiScoreMetric.innerHTML = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
        
        const errorHtml = '<span class="error-icon" title="Ошибка при проверке">⚠️</span>';
        if (valueContainerMeta) valueContainerMeta.innerHTML = errorHtml;
        if (valueContainerContent) valueContainerContent.innerHTML = errorHtml;
        
        // Clear AI scores in header on error
        if (aiScoresWrapper) {
            aiScoresWrapper.innerHTML = '';
        }
        
        // Show error message
        let errorMessage = 'Не удалось проверить на ИИ.';
        if (error.message.includes('403')) {
            errorMessage = 'Доступ запрещен. Возможно, превышены лимиты API или проблемы с сервером.';
        } else if (error.message.includes('429')) {
            errorMessage = 'Слишком много запросов. Попробуйте позже.';
        } else if (error.message.includes('500')) {
            errorMessage = 'Внутренняя ошибка сервера. Попробуйте позже.';
        }
        
        const resultsSection = document.getElementById('aiDetectionResultsSection');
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
        aiDetectionIsAiCheckInProgress = false;
        
        // Recalculate accordion height
        const accordionContent = document.getElementById('aiAccordionContent');
        if (accordionContent && accordionContent.style.maxHeight) {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }
    }
}

function initializeAiAccordion() {
    const accordionHeader = document.querySelector('#aiAccordionContent').previousElementSibling;
    const content = document.getElementById('aiAccordionContent');
    const icon = accordionHeader.querySelector('.accordion-icon');

    // Check if AI data exists in cache and update header scores
    (async () => {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab?.url) {
                const cacheKey = `ai_cache_${tab.url}`;
                const cachedData = await aiDetectionGetFromStorage(cacheKey);
                if (cachedData && cachedData.summary) {
                    const aiScoresWrapper = document.getElementById('aiScoresWrapper');
                    if (aiScoresWrapper) {
                        const humanScore = Math.round(cachedData.summary.human * 100);
                        const aiScore = Math.round(cachedData.summary.ai * 100);
                        
                        const aiScoresStr = [
                            `<span class="heading-count-tag">HUMAN<span class="heading-count-number">${humanScore}%</span></span>`,
                            `<span class="heading-count-tag">AI<span class="heading-count-number">${aiScore}%</span></span>`
                        ].join('');
                        aiScoresWrapper.innerHTML = aiScoresStr;
                    }
                }
            }
        } catch (error) {
            console.error('Error checking AI cache:', error);
        }
    })();

    accordionHeader.addEventListener('click', async () => {
        if (content.style.maxHeight) {
            content.style.maxHeight = null;
            icon.textContent = '▼';
        } else {
            icon.textContent = '▲';
            
            if (aiDetectionIsAiCheckInProgress) {
                document.getElementById('aiDetectionDetailsContainer').innerHTML = '<div class="loader">Идет проверка на ИИ... Это может занять некоторое время</div>';
                content.style.maxHeight = content.scrollHeight + "px";
                return;
            }

            if (!aiDetectionDataInitialized) {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                const cacheKey = `ai_cache_${tab.url}`;
                const cachedData = await aiDetectionGetFromStorage(cacheKey);

                // Always show initial view - no automatic API call
                await displayAiDetectionInitialView(cachedData);
                
                aiDetectionDataInitialized = true;
                
                // Set height after content is loaded
                setTimeout(() => {
                    content.style.maxHeight = content.scrollHeight + "px";
                }, 100);
            } else {
                content.style.maxHeight = content.scrollHeight + "px";
            }
        }
    });
}

// Export module API
window.AiDetectionModule = {
    initAiDetectionModule: initAiDetectionModule,
    initializeAiAccordion: initializeAiAccordion,
    handleAiCheck: handleAiCheck,
    checkInitialAiScore: checkInitialAiScore,
    isAiCheckInProgress: () => aiDetectionIsAiCheckInProgress
}; 