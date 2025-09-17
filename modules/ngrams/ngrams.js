// N-grams Module
// Модуль для работы с N-граммами (однограммы, биграммы, триграммы)

// Глобальные переменные состояния для модуля N-грамм
let ngramsNgramsDataCache = {
    unigrams: { all: [], headings: null, currentFilter: 'all' },
    bigrams:  { all: [], headings: null, currentFilter: 'all' },
    trigrams: { all: [], headings: null, currentFilter: 'all' }
};
let ngramsDataInitialized = false;

// Импортируемые зависимости - будут переданы при инициализации
let ngramsActiveTabId = null;

// Функция инициализации модуля  
function initNgramsModule(dependencies) {
    ngramsActiveTabId = dependencies.activeTabId;
}

// Функция для получения активного ID вкладки
function getActiveTabId() {
    return typeof ngramsActiveTabId === 'function' ? ngramsActiveTabId() : ngramsActiveTabId;
}

// Function to update N-grams content
function updateNGramsContent() {
    const ngramsContainer = document.getElementById('ngramsContainer');
    if (!ngramsContainer) return;

    // Update N-grams count in accordion header
    const ngramsCountWrapper = document.getElementById('ngramsCountWrapper');
    if (ngramsCountWrapper) {
        const unigramsCount = ngramsNgramsDataCache.unigrams.all.length;
        const bigramsCount = ngramsNgramsDataCache.bigrams.all.length;
        const trigramsCount = ngramsNgramsDataCache.trigrams.all.length;
        
        if (unigramsCount > 0 || bigramsCount > 0 || trigramsCount > 0) {
            const ngramsCountStr = [
                unigramsCount > 0 ? `<span class="heading-count-tag">1-GRAMM<span class="heading-count-number">${unigramsCount}</span></span>` : '',
                bigramsCount > 0 ? `<span class="heading-count-tag">2-GRAMM<span class="heading-count-number">${bigramsCount}</span></span>` : '',
                trigramsCount > 0 ? `<span class="heading-count-tag">3-GRAMM<span class="heading-count-number">${trigramsCount}</span></span>` : ''
            ].filter(str => str).join('');
            ngramsCountWrapper.innerHTML = ngramsCountStr;
        } else {
            ngramsCountWrapper.innerHTML = '';
        }
    }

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
    const cacheEntry = ngramsNgramsDataCache[ngramType];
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

    const cacheEntry = ngramsNgramsDataCache[ngramType];
    cacheEntry.currentFilter = filterType; // Update state

    if (filterType === 'all') {
        displayData(cacheEntry.all);
    } else if (filterType === 'headings') {
        if (cacheEntry.headings) {
            displayData(cacheEntry.headings);
        } else {
            tbody.innerHTML = '<tr><td colspan="3">Загрузка N-грамм из заголовков...</td></tr>';
            const activeTabId = getActiveTabId();
            chrome.tabs.sendMessage(activeTabId, { action: 'getNGrams', scope: 'headings' }, (response) => {
                if (chrome.runtime.lastError || !response || !response.ngramsStats) {
                    tbody.innerHTML = '<tr><td colspan="3">Ошибка загрузки данных.</td></tr>';
                    console.error('Failed to fetch headings n-grams:', chrome.runtime.lastError?.message, response);
                    return;
                }
                
                ngramsNgramsDataCache.unigrams.headings = response.ngramsStats.unigrams || [];
                ngramsNgramsDataCache.bigrams.headings  = response.ngramsStats.bigrams || [];
                ngramsNgramsDataCache.trigrams.headings = response.ngramsStats.trigrams || [];
                
                displayData(ngramsNgramsDataCache[ngramType].headings);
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
    const currentFilter = ngramsNgramsDataCache[tabName].currentFilter;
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
                     const currentFilter = ngramsNgramsDataCache[type].currentFilter;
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
    loadingIndicator.textContent = 'Поиск предложений...';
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

// Function to initialize the N-grams accordion
function initializeNGramsAccordion() {
    const accordionHeader = document.querySelector('#ngramsAccordionContent').previousElementSibling;
    const content = document.getElementById('ngramsAccordionContent');
    const icon = accordionHeader.querySelector('.accordion-icon');

    // Check if N-grams data exists in cache and update header count
    if (ngramsNgramsDataCache.unigrams.all.length > 0 || ngramsNgramsDataCache.bigrams.all.length > 0 || ngramsNgramsDataCache.trigrams.all.length > 0) {
        const ngramsCountWrapper = document.getElementById('ngramsCountWrapper');
        if (ngramsCountWrapper) {
            const unigramsCount = ngramsNgramsDataCache.unigrams.all.length;
            const bigramsCount = ngramsNgramsDataCache.bigrams.all.length;
            const trigramsCount = ngramsNgramsDataCache.trigrams.all.length;
            
            const ngramsCountStr = [
                unigramsCount > 0 ? `<span class="heading-count-tag">1-GRAMM<span class="heading-count-number">${unigramsCount}</span></span>` : '',
                bigramsCount > 0 ? `<span class="heading-count-tag">2-GRAMM<span class="heading-count-number">${bigramsCount}</span></span>` : '',
                trigramsCount > 0 ? `<span class="heading-count-tag">3-GRAMM<span class="heading-count-number">${trigramsCount}</span></span>` : ''
            ].filter(str => str).join('');
            ngramsCountWrapper.innerHTML = ngramsCountStr;
        }
    }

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
                    
                    // Clear N-grams count in header during loading
                    const ngramsCountWrapper = document.getElementById('ngramsCountWrapper');
                    if (ngramsCountWrapper) {
                        ngramsCountWrapper.innerHTML = '';
                    }
                    
                    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                    const ngramsResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getNGrams' });
                    
                    if (ngramsResponse && ngramsResponse.ngramsStats) {
                        ngramsNgramsDataCache.unigrams.all = ngramsResponse.ngramsStats.unigrams || [];
                        ngramsNgramsDataCache.bigrams.all  = ngramsResponse.ngramsStats.bigrams || [];
                        ngramsNgramsDataCache.trigrams.all = ngramsResponse.ngramsStats.trigrams || [];

                        ngramsNgramsDataCache.unigrams.headings = null;
                        ngramsNgramsDataCache.bigrams.headings = null;
                        ngramsNgramsDataCache.trigrams.headings = null;
                    }
                    
                    updateNGramsContent();
                    
                    // Recalculate maxHeight after content is loaded
                    content.style.maxHeight = content.scrollHeight + "px";

                    ngramsDataInitialized = true;

                } catch (error) {
                    console.error('Error loading N-grams data:', error);
                    const ngramsContainer = document.getElementById('ngramsContainer');
                    ngramsContainer.innerHTML = '<div class="no-data">Ошибка при загрузке N-грамм.</div>';
                    
                    // Clear N-grams count in header on error
                    const ngramsCountWrapper = document.getElementById('ngramsCountWrapper');
                    if (ngramsCountWrapper) {
                        ngramsCountWrapper.innerHTML = '';
                    }
                }
            }
        }
    });
}

// Функция для обновления данных N-грамм (используется в loadContentTabData)
function updateNgramsDataCache(ngramsStats) {
    if (ngramsStats) {
        ngramsNgramsDataCache.unigrams.all = ngramsStats.unigrams || [];
        ngramsNgramsDataCache.bigrams.all = ngramsStats.bigrams || [];
        ngramsNgramsDataCache.trigrams.all = ngramsStats.trigrams || [];

        // Reset headings cache because fresh page
        ngramsNgramsDataCache.unigrams.headings = null;
        ngramsNgramsDataCache.bigrams.headings = null;
        ngramsNgramsDataCache.trigrams.headings = null;
        
        // Update N-grams count in accordion header after loading data
        const ngramsCountWrapper = document.getElementById('ngramsCountWrapper');
        if (ngramsCountWrapper) {
            const unigramsCount = ngramsNgramsDataCache.unigrams.all.length;
            const bigramsCount = ngramsNgramsDataCache.bigrams.all.length;
            const trigramsCount = ngramsNgramsDataCache.trigrams.all.length;
            
            if (unigramsCount > 0 || bigramsCount > 0 || trigramsCount > 0) {
                const ngramsCountStr = [
                    unigramsCount > 0 ? `<span class="heading-count-tag">1-GRAMM<span class="heading-count-number">${unigramsCount}</span></span>` : '',
                    bigramsCount > 0 ? `<span class="heading-count-tag">2-GRAMM<span class="heading-count-number">${bigramsCount}</span></span>` : '',
                    trigramsCount > 0 ? `<span class="heading-count-tag">3-GRAMM<span class="heading-count-number">${trigramsCount}</span></span>` : ''
                ].filter(str => str).join('');
                ngramsCountWrapper.innerHTML = ngramsCountStr;
            }
        }
    }
}

// Функция для проверки загружены ли данные N-грамм
function hasNgramsData() {
    return ngramsNgramsDataCache.unigrams.all.length > 0;
}

// Экспорт основных функций для использования в popup.js
window.NgramsModule = {
    initNgramsModule,
    initializeNGramsAccordion,
    updateNgramsDataCache,
    hasNgramsData,
    updateNGramsContent,
    handleNgramDownload,
    updateNgramView,
    handleNgramFilterClick,
    switchNGramsTab,
    initializePagination,
    showSentencesWithPhrase
}; 