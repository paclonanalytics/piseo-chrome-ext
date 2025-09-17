// Redirects Module - handles redirects analysis and display functionality

// Module state variables
let redirectsDataInitialized = false;

// Initialize the module
function initRedirectsModule(dependencies = {}) {
    console.log('Redirects module initialized');
}

// Function to format URL for display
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

// Function to add URL container to redirect display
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

// Function to display redirect chain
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
    redirectsList.innerHTML = '<h3>Status</h3>';
    redirectsList.appendChild(chainContainer);
}

// Main function to load redirects information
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
                displayCurrentUrlInfo(activeTab, response);
                return;
            }

            // Если есть редиректы, отображаем их как обычно
            displayRedirectsInfo(response, activeTab);
        });
    });
}

// Function to display current URL info when no redirects
function displayCurrentUrlInfo(activeTab, response) {
    const redirectsList = document.getElementById('redirectsList');
    const totalRedirectsValue = document.getElementById('totalRedirectsValue');
    const redirectChainValue = document.getElementById('redirectChainValue');
    const statusTab = document.querySelector('button[data-tab="redirects"]');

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
    redirectsList.innerHTML = '<h3>Status</h3>';
    redirectsList.appendChild(currentUrlContainer);
    
    // Обновляем статистику
    totalRedirectsValue.textContent = '0';
    redirectChainValue.textContent = '0';
    
    // Обновляем название таба
    statusTab.innerHTML = `Whios & Status <span class="status-code" data-code="${response.currentUrlStatus || '200'}">${response.currentUrlStatus || '200'}</span>`;
}

// Function to display redirects information
function displayRedirectsInfo(response, activeTab) {
    const totalRedirectsValue = document.getElementById('totalRedirectsValue');
    const redirectChainValue = document.getElementById('redirectChainValue');
    const statusTab = document.querySelector('button[data-tab="redirects"]');

    // Фильтр трекинговых/аналитических редиректов (не относящихся к цепочке навигации)
    function shouldExcludeRedirectUrl(url) {
        try {
            const u = new URL(url);
            const host = u.hostname.toLowerCase();
            const path = u.pathname.toLowerCase();
            const blockedHosts = [
                'google-analytics.com', 'www.google-analytics.com', 'analytics.google.com',
                'googletagmanager.com', 'www.googletagmanager.com',
                'g.doubleclick.net', 'doubleclick.net',
                'connect.facebook.net', 'facebook.com', 'www.facebook.com',
                'bat.bing.com', 'clarity.ms',
                'mc.yandex.ru', 'metrika.yandex.ru',
                'static.hotjar.com', 'script.hotjar.com', 'in.hotjar.com',
                'stats.wp.com', 'pixel.wp.com'
            ];
            if (blockedHosts.some(h => host === h || host.endsWith('.' + h))) return true;
            if (host.endsWith('google.com') && (path.startsWith('/collect') || path.startsWith('/ccm/collect'))) return true;
            const pathKeywords = ['/collect', '/ccm/collect', '/gtm.js', '/events/collect', '/g/collect', '/pixel', '/track', '/beacon'];
            if (pathKeywords.some(k => path.includes(k))) return true;
            return false;
        } catch (_) {
            return false;
        }
    }

    const rawRedirects = Array.isArray(response.redirects) ? response.redirects : [];
    const filteredRedirects = rawRedirects.filter(r => r && r.url && !shouldExcludeRedirectUrl(r.url));

    // Если после фильтрации редиректов не осталось — показываем текущее состояние URL
    if (!filteredRedirects.length) {
        totalRedirectsValue.textContent = '0';
        redirectChainValue.textContent = '0';
        displayCurrentUrlInfo(activeTab, response);
        return;
    }

    // Обновляем статистику по отфильтрованной цепочке
    totalRedirectsValue.textContent = filteredRedirects.length.toString();
    redirectChainValue.textContent = filteredRedirects.length.toString();

    // Обновляем название таба с информацией о статусе первого значимого редиректа
    const firstRedirect = filteredRedirects[0];
    statusTab.innerHTML = `Whios & Status <span class="status-code" data-code="${firstRedirect.statusCode}">${firstRedirect.statusCode}</span>`;

    // Отображаем цепочку редиректов (без трекинговых)
    displayRedirectChain(filteredRedirects, activeTab);
}

// Function to handle redirects error state
function handleRedirectsError() {
    const redirectsList = document.getElementById('redirectsList');
    if (redirectsList) {
        redirectsList.innerHTML = '<h3>Status</h3><div class="no-data">Редиректы не могут быть загружены на этой странице</div>';
    }
}

// Function to clear redirects display
function clearRedirectsDisplay() {
    const redirectsList = document.getElementById('redirectsList');
    if (redirectsList) {
        redirectsList.innerHTML = '<h3>Status</h3>';
    }
}

// Initialize event handlers for redirects functionality
function initializeRedirectsEventHandlers() {
    // Добавляем обработчик клика на таб "Статус"
    const redirectsTab = document.querySelector('button[data-tab="redirects"]');
    if (redirectsTab) {
        redirectsTab.addEventListener('click', function() {
            loadRedirects();
        });
    }
}

// Get redirects statistics
function getRedirectsStatistics() {
    const totalRedirectsValue = document.getElementById('totalRedirectsValue');
    const redirectChainValue = document.getElementById('redirectChainValue');
    
    return {
        total: totalRedirectsValue ? totalRedirectsValue.textContent : '0',
        chain: redirectChainValue ? redirectChainValue.textContent : '0'
    };
}

// Update tab status with code
function updateTabStatus(statusCode) {
    const statusTab = document.querySelector('button[data-tab="redirects"]');
    if (statusTab) {
        statusTab.innerHTML = `Whios & Status <span class="status-code" data-code="${statusCode}">${statusCode}</span>`;
    }
}

// Export module API
window.RedirectsModule = {
    initRedirectsModule: initRedirectsModule,
    loadRedirects: loadRedirects,
    displayRedirectChain: displayRedirectChain,
    addUrlContainer: addUrlContainer,
    formatUrl: formatUrl,
    displayCurrentUrlInfo: displayCurrentUrlInfo,
    displayRedirectsInfo: displayRedirectsInfo,
    handleRedirectsError: handleRedirectsError,
    clearRedirectsDisplay: clearRedirectsDisplay,
    initializeRedirectsEventHandlers: initializeRedirectsEventHandlers,
    getRedirectsStatistics: getRedirectsStatistics,
    updateTabStatus: updateTabStatus
}; 