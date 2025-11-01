// Whois Module for LSI Extension
(function() {
    'use strict';

    // Module state
    let whoisCache = new Map();
    let whoisHistoryCache = new Map();
    let currentDomain = null;
    let isLoading = false;
    let isHistoryLoading = false;
    let accordionInitialized = false;

    // Dependencies (will be injected)
    let dependencies = {};

    // Initialize the module
    function initWhoisModule(deps) {
        dependencies = deps || {};
        console.log('Whois module initialized');
    }

    // Get current domain from URL
    async function getCurrentDomain() {
        try {
            if (dependencies.getCurrentTabUrl) {
                const url = await dependencies.getCurrentTabUrl();
                const hostname = new URL(url).hostname;
                return hostname.replace(/^www\./, ''); // Remove www prefix
            }
            return null;
        } catch (error) {
            console.error('Error getting current domain:', error);
            return null;
        }
    }

    // Check if whois data is cached for current domain
    function isWhoisCached(domain) {
        return whoisCache.has(domain);
    }

    // Get whois data from cache
    function getWhoisFromCache(domain) {
        return whoisCache.get(domain);
    }

    // Cache whois data
    function cacheWhoisData(domain, data) {
        whoisCache.set(domain, {
            data: data,
            timestamp: Date.now()
        });
        
        // Also save to chrome storage for persistence
        if (dependencies.saveToStorage) {
            const storageKey = `whois_${domain}`;
            dependencies.saveToStorage(storageKey, {
                data: data,
                timestamp: Date.now()
            });
        }
    }

    // Cache whois history data
    function cacheWhoisHistoryData(domain, data) {
        whoisHistoryCache.set(domain, {
            data: data,
            timestamp: Date.now()
        });
        
        // Also save to chrome storage for persistence
        if (dependencies.saveToStorage) {
            const storageKey = `whois_history_${domain}`;
            dependencies.saveToStorage(storageKey, {
                data: data,
                timestamp: Date.now()
            });
        }
    }

    // Load whois data from chrome storage
    async function loadWhoisFromStorage(domain) {
        if (!dependencies.getFromStorage) return null;
        
        try {
            const storageKey = `whois_${domain}`;
            const cachedData = await dependencies.getFromStorage(storageKey);
            
            if (cachedData && cachedData.data) {
                // Check if data is not too old (24 hours)
                const maxAge = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
                if (Date.now() - cachedData.timestamp < maxAge) {
                    whoisCache.set(domain, cachedData);
                    return cachedData.data;
                }
            }
            return null;
        } catch (error) {
            console.error('Error loading whois from storage:', error);
            return null;
        }
    }

    // Load whois history data from chrome storage
    async function loadWhoisHistoryFromStorage(domain) {
        if (!dependencies.getFromStorage) return null;
        
        try {
            const storageKey = `whois_history_${domain}`;
            const cachedData = await dependencies.getFromStorage(storageKey);
            
            if (cachedData && cachedData.data) {
                // Check if data is not too old (7 days for history)
                const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds
                if (Date.now() - cachedData.timestamp < maxAge) {
                    whoisHistoryCache.set(domain, cachedData);
                    return cachedData.data;
                }
            }
            return null;
        } catch (error) {
            console.error('Error loading whois history from storage:', error);
            return null;
        }
    }

    // Fetch whois data from API
    async function fetchWhoisData(domain) {
        const apiUrl = `https://chrome-external-api.onrender.com/whoisfreaks/whois?domainName=${encodeURIComponent(domain)}&whois=live&is_fresh=false`;
        
        try {
            let token = null; try { const s = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session))); token = s && s.access_token ? s.access_token : null; } catch(_) {}
            const response = await fetch(apiUrl, {
                method: 'GET',
                headers: {
                    'accept': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            
            if (data.status === true) {
                return data;
            } else {
                throw new Error('API returned error status');
            }
        } catch (error) {
            console.error('Error fetching whois data:', error);
            throw error;
        }
    }

    // Fetch whois history data from API
    async function fetchWhoisHistoryData(domain) {
        const apiUrl = `https://chrome-external-api.onrender.com/whoisfreaks/whois?domainName=${encodeURIComponent(domain)}&whois=historical&is_fresh=false`;
        
        try {
            let token = null; try { const s = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session))); token = s && s.access_token ? s.access_token : null; } catch(_) {}
            const response = await fetch(apiUrl, {
                method: 'GET',
                headers: {
                    'accept': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            
            if (data.status === true && data.whois_domains_historical) {
                return data;
            } else {
                throw new Error('API returned error status or no historical data');
            }
        } catch (error) {
            console.error('Error fetching whois history data:', error);
            throw error;
        }
    }

    // Show loading indicator
    function showLoading() {
        const loadingElement = document.getElementById('whoisLoading');
        const dataElement = document.getElementById('whoisData');
        
        if (loadingElement) {
            loadingElement.style.display = 'block';
        }
        if (dataElement) {
            dataElement.innerHTML = '';
        }
        isLoading = true;
    }

    // Hide loading indicator
    function hideLoading() {
        const loadingElement = document.getElementById('whoisLoading');
        if (loadingElement) {
            loadingElement.style.display = 'none';
        }
        isLoading = false;
    }

    // Show history loading indicator
    function showHistoryLoading() {
        const loadingElement = document.getElementById('whoisHistoryLoading');
        const containerElement = document.getElementById('whoisHistoryContainer');
        
        if (loadingElement) {
            loadingElement.style.display = 'block';
        }
        if (containerElement) {
            containerElement.innerHTML = '';
        }
        isHistoryLoading = true;
    }

    // Hide history loading indicator
    function hideHistoryLoading() {
        const loadingElement = document.getElementById('whoisHistoryLoading');
        if (loadingElement) {
            loadingElement.style.display = 'none';
        }
        isHistoryLoading = false;
    }

    // Format date string
    function formatDate(dateString) {
        if (!dateString) return null;
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('ru-RU');
        } catch (error) {
            return dateString;
        }
    }

    // Format domain status array
    function formatDomainStatus(statusArray) {
        if (!Array.isArray(statusArray) || statusArray.length === 0) {
            return null;
        }
        return statusArray.map(status => 
            status.charAt(0).toUpperCase() + status.slice(1).replace(/([A-Z])/g, ' $1')
        ).join(', ');
    }

    // Format name servers
    function formatNameServers(nameServers) {
        if (!Array.isArray(nameServers) || nameServers.length === 0) {
            return null;
        }
        return nameServers.join(', ');
    }

    // Generate detailed information for a whois record
    function generateDetailedInfo(record) {
        let html = '<div class="whois-detailed-info">';
        
        // Basic information
        html += '<div class="detail-section"><h5>Основная информация</h5>';
        if (record.domain_name) html += createWhoisItem('Домен', record.domain_name);
        if (record.query_time) html += createWhoisItem('Время запроса', formatDate(record.query_time) || record.query_time);
        if (record.create_date) html += createWhoisItem('Дата создания', formatDate(record.create_date) || record.create_date);
        if (record.update_date) html += createWhoisItem('Дата обновления', formatDate(record.update_date) || record.update_date);
        if (record.expiry_date) html += createWhoisItem('Дата истечения', formatDate(record.expiry_date) || record.expiry_date);
        html += '</div>';
        
        // Registrar information (проверяем и record.domain_registrar и registry_data.domain_registrar)
        const registrar = record.domain_registrar || {};
        const registryRegistrar = (record.registry_data && record.registry_data.domain_registrar) || {};
        
        // Объединяем данные регистратора из обеих источников
        const combinedRegistrar = { ...registrar, ...registryRegistrar };
        
        if (Object.keys(combinedRegistrar).length > 0) {
            html += '<div class="detail-section"><h5>Регистратор</h5>';
            if (combinedRegistrar.registrar_name) html += createWhoisItem('Название', combinedRegistrar.registrar_name);
            if (combinedRegistrar.iana_id) html += createWhoisItem('IANA ID', combinedRegistrar.iana_id);
            if (combinedRegistrar.website_url) html += createWhoisItem('Веб-сайт', `<a href="${combinedRegistrar.website_url}" target="_blank" class="metadata-link">${combinedRegistrar.website_url}</a>`);
            if (combinedRegistrar.email_address) html += createWhoisItem('Email', combinedRegistrar.email_address);
            if (combinedRegistrar.phone_number) html += createWhoisItem('Телефон', combinedRegistrar.phone_number);
            if (combinedRegistrar.whois_server) html += createWhoisItem('Whois сервер', combinedRegistrar.whois_server);
            html += '</div>';
        }
        
        // Registrant contact
        const registrant = record.registrant_contact || {};
        if (Object.keys(registrant).length > 0) {
            html += '<div class="detail-section"><h5>Контактная информация владельца</h5>';
            if (registrant.name) html += createWhoisItem('Имя', registrant.name);
            if (registrant.company) html += createWhoisItem('Компания', registrant.company);
            if (registrant.street) html += createWhoisItem('Адрес', registrant.street);
            if (registrant.city) html += createWhoisItem('Город', registrant.city);
            if (registrant.state) html += createWhoisItem('Штат/Область', registrant.state);
            if (registrant.zip_code) html += createWhoisItem('Индекс', registrant.zip_code);
            if (registrant.country_name) html += createWhoisItem('Страна', registrant.country_name);
            if (registrant.email_address) html += createWhoisItem('Email', registrant.email_address);
            if (registrant.phone) html += createWhoisItem('Телефон', registrant.phone);
            if (registrant.fax) html += createWhoisItem('Факс', registrant.fax);
            html += '</div>';
        }
        
        // Administrative contact
        const admin = record.administrative_contact || {};
        if (Object.keys(admin).length > 0) {
            html += '<div class="detail-section"><h5>Административный контакт</h5>';
            if (admin.name) html += createWhoisItem('Имя', admin.name);
            if (admin.company) html += createWhoisItem('Компания', admin.company);
            if (admin.email_address) html += createWhoisItem('Email', admin.email_address);
            if (admin.phone) html += createWhoisItem('Телефон', admin.phone);
            html += '</div>';
        }
        
        // Technical contact
        const tech = record.technical_contact || {};
        if (Object.keys(tech).length > 0) {
            html += '<div class="detail-section"><h5>Технический контакт</h5>';
            if (tech.name) html += createWhoisItem('Имя', tech.name);
            if (tech.company) html += createWhoisItem('Компания', tech.company);
            if (tech.email_address) html += createWhoisItem('Email', tech.email_address);
            if (tech.phone) html += createWhoisItem('Телефон', tech.phone);
            html += '</div>';
        }
        
        // Name servers
        const nameServers = record.name_servers || [];
        if (nameServers.length > 0) {
            html += '<div class="detail-section"><h5>DNS серверы</h5>';
            html += createWhoisItem('Name Servers', nameServers.join(', '));
            html += '</div>';
        }
        
        // Domain status (проверяем и record.domain_status и registry_data.domain_status)
        let domainStatus = record.domain_status || [];
        if (domainStatus.length === 0 && record.registry_data && record.registry_data.domain_status) {
            domainStatus = record.registry_data.domain_status || [];
        }
        
        if (domainStatus.length > 0) {
            html += '<div class="detail-section"><h5>Статус домена</h5>';
            const formattedStatus = domainStatus.map(status => 
                status.charAt(0).toUpperCase() + status.slice(1).replace(/([A-Z])/g, ' $1')
            ).join(', ');
            html += createWhoisItem('Статусы', formattedStatus);
            html += '</div>';
        }
        
        // Raw registry data (если есть)
        if (record.registry_data && record.registry_data.whois_raw_registery) {
            html += '<div class="detail-section"><h5>Raw Registry Data</h5>';
            const rawData = record.registry_data.whois_raw_registery;
            // Обрезаем слишком длинные данные для отображения
            const truncatedData = rawData.length > 500 ? rawData.substring(0, 500) + '...' : rawData;
            html += createWhoisItem('Raw Data', `<pre class="raw-whois-data">${truncatedData}</pre>`);
            html += '</div>';
        }
        
        // Registry data (if available)
        const registry = record.registry_data || {};
        if (Object.keys(registry).length > 0) {
            html += '<div class="detail-section"><h5>Данные реестра</h5>';
            if (registry.domain_name) html += createWhoisItem('Домен реестра', registry.domain_name);
            if (registry.create_date) html += createWhoisItem('Дата создания (реестр)', formatDate(registry.create_date) || registry.create_date);
            if (registry.update_date) html += createWhoisItem('Дата обновления (реестр)', formatDate(registry.update_date) || registry.update_date);
            if (registry.expiry_date) html += createWhoisItem('Дата истечения (реестр)', formatDate(registry.expiry_date) || registry.expiry_date);
            html += '</div>';
        }
        
        html += '</div>';
        return html;
    }

    // Calculate domain age in years
    function calculateDomainAge(createDate) {
        if (!createDate) return null;
        
        try {
            const created = new Date(createDate);
            const now = new Date();
            const ageInYears = Math.floor((now - created) / (365.25 * 24 * 60 * 60 * 1000));
            return ageInYears > 0 ? `${ageInYears} лет` : 'Менее года';
        } catch (error) {
            console.error('Error calculating domain age:', error);
            return null;
        }
    }

    // Count owner changes based on whois history contact information
    function countOwnerChanges(historyRecords) {
        if (!historyRecords || historyRecords.length === 0) return 0;
        
        const contactHashes = new Set();
        let changes = 0;
        let lastContactHash = null;
        
        // Sort by date to track changes chronologically
        const sortedRecords = [...historyRecords].sort((a, b) => {
            const dateA = a.query_time || a.update_date || a.create_date;
            const dateB = b.query_time || b.update_date || b.create_date;
            if (!dateA || !dateB) return 0;
            return new Date(dateA) - new Date(dateB);
        });
        
        sortedRecords.forEach(record => {
            const registrant = record.registrant_contact || {};
            
            // Создаем хеш контактной информации для сравнения
            const contactInfo = {
                name: registrant.name || '',
                company: registrant.company || '',
                email: registrant.email_address || '',
                phone: registrant.phone || '',
                city: registrant.city || '',
                country: registrant.country_name || ''
            };
            
            // Исключаем privacy-protected записи из подсчета
            const isPrivacyProtected = 
                contactInfo.name.toLowerCase().includes('private') ||
                contactInfo.name.toLowerCase().includes('proxy') ||
                contactInfo.email.toLowerCase().includes('proxy') ||
                contactInfo.email.toLowerCase().includes('godaddy.com');
            
            if (!isPrivacyProtected) {
                // Создаем уникальный хеш контактной информации
                const contactHash = JSON.stringify(contactInfo);
                contactHashes.add(contactHash);
                
                if (lastContactHash && lastContactHash !== contactHash) {
                    changes++;
                }
                lastContactHash = contactHash;
            }
        });
        
        return changes;
    }

    // Update whois history accordion header with owner changes count
    function updateWhoisHistoryHeader(ownerChanges) {
        const countWrapper = document.getElementById('whoisHistoryCountWrapper');
        if (countWrapper) {
            if (ownerChanges > 0) {
                const countStr = `<span class="heading-count-tag">СМЕНЫ<span class="heading-count-number">${ownerChanges}</span></span>`;
                countWrapper.innerHTML = countStr;
            } else {
                countWrapper.innerHTML = '';
            }
        }
    }

    // Expand whois history accordion programmatically
    function expandWhoisHistoryAccordion() {
        const accordionContent = document.getElementById('whoisHistoryAccordionContent');
        const accordionHeader = document.getElementById('whoisHistoryHeader');
        
        if (accordionContent && accordionHeader) {
            // Expand the accordion
            accordionContent.style.display = 'block';
            accordionContent.style.maxHeight = 'none';
            accordionContent.style.overflow = 'visible';
            
            // Update icon
            const icon = accordionHeader.querySelector('.accordion-icon');
            if (icon) {
                icon.textContent = '▲';
            }
            
            console.log('Whois History accordion auto-expanded');
        }
    }

    // Helper function to create whois item HTML if value is not N/A (using metadata style)
    function createWhoisItem(label, value) {
        // Проверяем на различные варианты отсутствующих данных
        if (!value || 
            value === 'N/A' || 
            value === 'null' || 
            value === 'undefined' ||
            value === '' ||
            (typeof value === 'string' && value.trim() === '')) {
            return '';
        }
        
        return `
            <div class="meta-item">
                <div class="meta-label">${label}:</div>
                <div class="meta-value">${value}</div>
            </div>
        `;
    }

    // Display whois data
    function displayWhoisData(whoisData) {
        const dataElement = document.getElementById('whoisData');
        if (!dataElement) return;

        const registryData = whoisData.registry_data || {};
        const registrarFromRegistry = registryData.domain_registrar || {};
        const registrarTopLevel = whoisData.domain_registrar || {};
        const combinedRegistrar = { ...registrarTopLevel, ...registrarFromRegistry };

        // Собираем все Whois данные в одну группу
        let whoisItems = '';
        
        // Основная информация
        whoisItems += createWhoisItem('Домен', whoisData.domain_name);
        if (whoisData.domain_registered) {
            whoisItems += createWhoisItem('Статус регистрации', 
                whoisData.domain_registered === 'yes' ? 'Зарегистрирован' : 'Не зарегистрирован');
        }
        const createDate = formatDate(registryData.create_date || whoisData.create_date);
        whoisItems += createWhoisItem('Дата создания', createDate);
        const expiryDate = formatDate(registryData.expiry_date || whoisData.expiry_date);
        whoisItems += createWhoisItem('Дата истечения', expiryDate);
        const updateDate = formatDate(registryData.update_date || whoisData.update_date);
        whoisItems += createWhoisItem('Дата обновления', updateDate);
        const domainStatusArr = (registryData.domain_status || whoisData.domain_status || []);
        const domainStatus = formatDomainStatus(domainStatusArr);
        whoisItems += createWhoisItem('Статус домена', domainStatus);

        // Регистратор (объединенные данные из верхнего уровня и registry_data)
        whoisItems += createWhoisItem('Регистратор', combinedRegistrar.registrar_name);
        whoisItems += createWhoisItem('IANA ID', combinedRegistrar.iana_id);
        if (combinedRegistrar.website_url) {
            whoisItems += createWhoisItem('Веб-сайт регистратора', 
                `<a href="${combinedRegistrar.website_url}" target="_blank" class="metadata-link">${combinedRegistrar.website_url}</a>`);
        }
        whoisItems += createWhoisItem('Email регистратора', combinedRegistrar.email_address);
        whoisItems += createWhoisItem('Телефон регистратора', combinedRegistrar.phone_number);
        whoisItems += createWhoisItem('Whois сервер регистратора', combinedRegistrar.whois_server);

        // DNS серверы
        const nameServers = formatNameServers(whoisData.name_servers);
        whoisItems += createWhoisItem('Name Servers', nameServers);
        whoisItems += createWhoisItem('Whois сервер', whoisData.whois_server);

        // Время запроса
        whoisItems += createWhoisItem('Время запроса', formatDate(whoisData.query_time) || whoisData.query_time);

        // Контакты: Владелец, Админ, Тех (ключевые поля)
        const registrant = whoisData.registrant_contact || {};
        if (Object.keys(registrant).length > 0) {
            const ownerSummary = [registrant.name, registrant.company, registrant.email_address, registrant.phone]
                .filter(Boolean).join(' • ');
            whoisItems += createWhoisItem('Владелец (сводка)', ownerSummary);
        }
        const admin = whoisData.administrative_contact || {};
        if (Object.keys(admin).length > 0) {
            const adminSummary = [admin.name, admin.company, admin.email_address, admin.phone]
                .filter(Boolean).join(' • ');
            whoisItems += createWhoisItem('Административный контакт', adminSummary);
        }
        const tech = whoisData.technical_contact || {};
        if (Object.keys(tech).length > 0) {
            const techSummary = [tech.name, tech.company, tech.email_address, tech.phone]
                .filter(Boolean).join(' • ');
            whoisItems += createWhoisItem('Технический контакт', techSummary);
        }

        // Вычисляем возраст домена
        const domainAge = calculateDomainAge(registryData.create_date || whoisData.create_date);
        const ageText = domainAge ? ` (${domainAge})` : '';
        
        // Создаем HTML в стиле метаданных
        let html = '';
        
        if (whoisItems) {
            html += `
                <div class="meta-group">
                    <div class="meta-group-title">Whois${ageText}</div>
                    <div class="meta-section">
                        ${whoisItems}
                    </div>
                </div>
            `;
        }

        // Дополнительно: сырой WHOIS (усеченный)
        if (whoisData.whois_raw_domain && typeof whoisData.whois_raw_domain === 'string') {
            const raw = whoisData.whois_raw_domain;
            const truncated = raw.length > 800 ? raw.substring(0, 800) + '…' : raw;
            html += `
                <div class="meta-group">
                    <div class="meta-group-title">Raw WHOIS</div>
                    <div class="meta-section">
                        <div class="meta-item">
                            <div class="meta-label">Данные</div>
                            <div class="meta-value"><pre class="raw-whois-data">${truncated}</pre></div>
                        </div>
                    </div>
                </div>
            `;
        }

        dataElement.innerHTML = html;
    }

    // Display whois history data as timeline
    function displayWhoisHistoryData(historyData) {
        console.log('displayWhoisHistoryData called with:', historyData);
        
        const containerElement = document.getElementById('whoisHistoryContainer');
        console.log('Container element found:', !!containerElement);
        
        if (!containerElement) {
            console.error('whoisHistoryContainer element not found!');
            return;
        }

        const records = historyData.whois_domains_historical || [];
        console.log('Number of records:', records.length);
        
        if (records.length === 0) {
            console.log('No records found, displaying no data message');
            containerElement.innerHTML = `
                <div class="meta-item">
                    <div class="meta-label">Результат:</div>
                    <div class="meta-value">История Whois не найдена</div>
                </div>
            `;
            return;
        }

        // Sort records by query_time or num (descending - newest first)
        const sortedRecords = records.sort((a, b) => {
            if (a.query_time && b.query_time) {
                return new Date(b.query_time) - new Date(a.query_time);
            }
            return (b.num || 0) - (a.num || 0);
        });

        let html = `
            <div class="whois-history-table">
                <table class="whois-table">
                    <thead>
                        <tr>
                            <th>Date Check</th>
                            <th>Expiry Date</th>
                            <th>Domain Registrar</th>
                            <th>Registrant Country</th>
                            <th>NS</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        sortedRecords.forEach((record, index) => {
            const updateDate = record.update_date ? formatDate(record.update_date) || record.update_date : 
                              (record.query_time ? formatDate(record.query_time) || record.query_time : `Запись #${record.num}`);
            
            // Ищем expiry_date в record или в registry_data
            let expiryDate = record.expiry_date ? formatDate(record.expiry_date) || record.expiry_date : null;
            if (!expiryDate && record.registry_data && record.registry_data.expiry_date) {
                expiryDate = formatDate(record.registry_data.expiry_date) || record.registry_data.expiry_date;
            }
            expiryDate = expiryDate || '-';
            
            // Ищем registrar_name в record или в registry_data
            const registrar = record.domain_registrar || {};
            let registrarName = registrar.registrar_name;
            if (!registrarName && record.registry_data && record.registry_data.domain_registrar) {
                registrarName = record.registry_data.domain_registrar.registrar_name;
            }
            registrarName = registrarName || '-';
            
            const registrant = record.registrant_contact || {};
            const countryName = registrant.country_name || '-';
            
            const nameServers = record.name_servers || [];
            let nsDisplay = '-';
            let nsTooltip = '';
            
            if (nameServers.length > 0) {
                nsDisplay = nameServers[0];
                if (nameServers.length > 1) {
                    nsDisplay += ` (+${nameServers.length - 1})`;
                    nsTooltip = nameServers.join('\n');
                } else {
                    nsTooltip = nameServers[0];
                }
            }
            
            console.log(`Processing record ${index + 1}:`, {
                updateDate,
                expiryDate,
                registrarName,
                countryName,
                nsDisplay,
                record: record
            });

            html += `
                <tr class="whois-row" data-record-index="${index}">
                    <td>${updateDate}</td>
                    <td>${expiryDate}</td>
                    <td>${registrarName}</td>
                    <td>${countryName}</td>
                    <td class="ns-cell" title="${nsTooltip}">${nsDisplay}</td>
                </tr>
                <tr class="whois-details-row" id="details-${index}" style="display: none;">
                    <td colspan="5">
                        <div class="whois-details-content">
                            ${generateDetailedInfo(record)}
                        </div>
                    </td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
            </div>
        `;
        
        console.log('Generated HTML length:', html.length);
        console.log('Setting innerHTML to container...');
        
        containerElement.innerHTML = html;
        
        console.log('HTML set successfully. Container innerHTML length:', containerElement.innerHTML.length);
        console.log('Container is visible:', containerElement.offsetParent !== null);
        
        // Update accordion header with owner changes count
        const ownerChanges = countOwnerChanges(records);
        updateWhoisHistoryHeader(ownerChanges);
        
        // Auto-expand accordion when data is loaded
        expandWhoisHistoryAccordion();
        
        // Add click handlers for table rows
        const whoisRows = containerElement.querySelectorAll('.whois-row');
        whoisRows.forEach(row => {
            row.addEventListener('click', function() {
                const recordIndex = this.getAttribute('data-record-index');
                const detailsRow = document.getElementById(`details-${recordIndex}`);
                
                if (detailsRow) {
                    const isVisible = detailsRow.style.display !== 'none';
                    
                    // Hide all other details rows
                    containerElement.querySelectorAll('.whois-details-row').forEach(detailRow => {
                        detailRow.style.display = 'none';
                    });
                    
                    // Remove active class from all rows
                    containerElement.querySelectorAll('.whois-row').forEach(r => {
                        r.classList.remove('active');
                    });
                    
                    if (!isVisible) {
                        // Show this details row
                        detailsRow.style.display = 'table-row';
                        this.classList.add('active');
                        console.log(`Expanded details for record ${recordIndex}`);
                    } else {
                        console.log(`Collapsed details for record ${recordIndex}`);
                    }
                }
            });
        });
    }

    // Load and display whois data
    async function loadWhoisData(forceRefresh = false) {
        if (isLoading) return;

        try {
            const domain = await getCurrentDomain();
            if (!domain) {
                console.error('Could not determine current domain');
                return;
            }

            currentDomain = domain;
            showLoading();

            let whoisData = null;

            // Try to get from cache first (if not forcing refresh)
            if (!forceRefresh) {
                // Check memory cache
                if (isWhoisCached(domain)) {
                    whoisData = getWhoisFromCache(domain).data;
                } else {
                    // Check storage cache
                    whoisData = await loadWhoisFromStorage(domain);
                }
            }

            // If no cached data or forcing refresh, fetch from API
            if (!whoisData || forceRefresh) {
                whoisData = await fetchWhoisData(domain);
                cacheWhoisData(domain, whoisData);
                
                // Log API usage if function available
                if (dependencies.logApiUsage) {
                    dependencies.logApiUsage('whois', domain);
                }
            }

            displayWhoisData(whoisData);
            
        } catch (error) {
            console.error('Error loading whois data:', error);
            const dataElement = document.getElementById('whoisData');
            if (dataElement) {
                dataElement.innerHTML = `
                    <div class="meta-group">
                        <div class="meta-group-title">Whois</div>
                        <div class="meta-section">
                            <div class="meta-item">
                                <div class="meta-label">Ошибка:</div>
                                <div class="meta-value">${error.message}</div>
                            </div>
                            <div class="meta-item">
                                <div class="meta-label"></div>
                                <div class="meta-value">
                                    <button onclick="window.WhoisModule.loadWhoisData(true)" class="retry-button">Попробовать еще раз</button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }
        } finally {
            hideLoading();
        }
    }

    // Load and display whois history data
    async function loadWhoisHistoryData() {
        console.log('loadWhoisHistoryData called, isHistoryLoading:', isHistoryLoading);
        
        if (isHistoryLoading) {
            console.log('History loading already in progress, skipping');
            return;
        }

        try {
            console.log('Getting current domain...');
            const domain = await getCurrentDomain();
            console.log('Current domain:', domain);
            
            if (!domain) {
                console.error('Could not determine current domain for history');
                const containerElement = document.getElementById('whoisHistoryContainer');
                if (containerElement) {
                    containerElement.innerHTML = `
                        <div class="meta-item">
                            <div class="meta-label">Ошибка:</div>
                            <div class="meta-value">Не удалось определить текущий домен</div>
                        </div>
                    `;
                }
                return;
            }

            console.log('Showing history loading indicator...');
            showHistoryLoading();

            let historyData = null;

            // Check memory cache first
            console.log('Checking memory cache for domain:', domain);
            if (whoisHistoryCache.has(domain)) {
                console.log('Found data in memory cache');
                historyData = whoisHistoryCache.get(domain).data;
            } else {
                console.log('Not found in memory cache, checking storage cache...');
                // Check storage cache
                historyData = await loadWhoisHistoryFromStorage(domain);
                if (historyData) {
                    console.log('Found data in storage cache');
                } else {
                    console.log('Not found in storage cache');
                }
            }

            // If no cached data, fetch from API
            if (!historyData) {
                console.log('No cached data found, fetching from API...');
                try {
                    historyData = await fetchWhoisHistoryData(domain);
                    console.log('API response received:', historyData);
                    cacheWhoisHistoryData(domain, historyData);
                    
                    // Log API usage if function available
                    if (dependencies.logApiUsage) {
                        console.log('Logging API usage...');
                        dependencies.logApiUsage('whois-history', domain);
                    }
                } catch (apiError) {
                    console.error('API request failed:', apiError);
                    throw apiError;
                }
            } else {
                console.log('Using cached data');
            }

            console.log('Displaying whois history data...');
            displayWhoisHistoryData(historyData);
            
        } catch (error) {
            console.error('Error loading whois history data:', error);
            const containerElement = document.getElementById('whoisHistoryContainer');
            if (containerElement) {
                containerElement.innerHTML = `
                    <div class="meta-item">
                        <div class="meta-label">Ошибка:</div>
                        <div class="meta-value">${error.message}</div>
                    </div>
                    <div class="meta-item">
                        <div class="meta-label"></div>
                        <div class="meta-value">
                            <button onclick="window.WhoisModule.loadWhoisHistoryData()" class="retry-button">Попробовать еще раз</button>
                        </div>
                    </div>
                `;
            }
        } finally {
            hideHistoryLoading();
        }
    }

    // Initialize whois tab when it's opened for the first time
    async function initializeWhoisTab() {
        // Check if we need to load data
        const domain = await getCurrentDomain();
        if (domain && domain !== currentDomain) {
            loadWhoisData();
            // Check if history data is cached and auto-expand if so
            checkAndExpandHistoryAccordion(domain);
        } else if (domain && isWhoisCached(domain)) {
            // Display cached data
            const cachedData = getWhoisFromCache(domain).data;
            displayWhoisData(cachedData);
            // Check if history data is cached and auto-expand if so
            checkAndExpandHistoryAccordion(domain);
        } else if (domain) {
            // Load data for the first time
            loadWhoisData();
        }
    }

    // Check if history data is cached and auto-expand accordion
    async function checkAndExpandHistoryAccordion(domain) {
        // Check if history is cached
        if (whoisHistoryCache.has(domain)) {
            const cachedHistoryData = whoisHistoryCache.get(domain).data;
            displayWhoisHistoryData(cachedHistoryData);
        } else {
            // Check storage cache
            const historyData = await loadWhoisHistoryFromStorage(domain);
            if (historyData) {
                displayWhoisHistoryData(historyData);
            }
        }
    }

    // Initialize whois history accordion
    function initializeWhoisHistoryAccordion() {
        if (accordionInitialized) {
            console.log('Whois History accordion already initialized, skipping');
            return;
        }
        
        console.log('Initializing Whois History accordion...');
        
        const accordionHeader = document.getElementById('whoisHistoryHeader');
        const accordionContent = document.getElementById('whoisHistoryAccordionContent');
        
        console.log('Accordion elements:', {
            header: !!accordionHeader,
            content: !!accordionContent
        });
        
        if (accordionHeader && accordionContent) {
            accordionHeader.addEventListener('click', function(e) {
                console.log('Whois History accordion clicked');
                e.preventDefault();
                e.stopPropagation();
                
                const content = document.getElementById('whoisHistoryAccordionContent');
                const icon = accordionHeader.querySelector('.accordion-icon');
                
                // Проверяем текущее состояние - если display = 'none' или не установлен, то аккордеон закрыт
                const isCurrentlyHidden = content.style.display === 'none' || content.style.display === '';
                
                const computedStyle = window.getComputedStyle(content);
                console.log('Accordion state:', { 
                    isCurrentlyHidden, 
                    display: content.style.display,
                    computedDisplay: computedStyle.display,
                    maxHeight: computedStyle.maxHeight,
                    overflow: computedStyle.overflow
                });
                
                if (isCurrentlyHidden) {
                    // Открываем аккордеон
                    content.style.display = 'block';
                    content.style.maxHeight = 'none'; // Убираем ограничение высоты
                    content.style.overflow = 'visible';
                    if (icon) icon.textContent = '▲';
                    
                    // Проверяем, что стили применились
                    const newComputedStyle = window.getComputedStyle(content);
                    console.log('Accordion expanded. New styles:', {
                        display: newComputedStyle.display,
                        maxHeight: newComputedStyle.maxHeight,
                        overflow: newComputedStyle.overflow,
                        height: newComputedStyle.height
                    });
                    
                    // Load history data when accordion is opened for the first time
                    const container = document.getElementById('whoisHistoryContainer');
                    console.log('Container element:', !!container, 'isEmpty:', container ? container.innerHTML.trim() === '' : 'no container');
                    
                    if (container && container.innerHTML.trim() === '') {
                        console.log('Loading Whois history data...');
                        loadWhoisHistoryData();
                    }
                } else {
                    // Закрываем аккордеон
                    content.style.display = 'none';
                    content.style.maxHeight = '0';
                    content.style.overflow = 'hidden';
                    if (icon) icon.textContent = '▼';
                    console.log('Accordion collapsed');
                }
            });
            
            accordionInitialized = true;
            console.log('Whois History accordion initialized successfully');
        } else {
            console.error('Whois History accordion elements not found');
        }
    }

    // Public API
    window.WhoisModule = {
        initWhoisModule: initWhoisModule,
        initializeWhoisTab: initializeWhoisTab,
        initializeWhoisHistoryAccordion: initializeWhoisHistoryAccordion,
        loadWhoisData: loadWhoisData,
        loadWhoisHistoryData: loadWhoisHistoryData,
        getCurrentDomain: getCurrentDomain,
        isWhoisCached: isWhoisCached
    };

})();
