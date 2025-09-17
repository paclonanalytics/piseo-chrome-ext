// Basic Meta Module - handles basic metadata display functionality

// Module state variables
let basicMetaDataInitialized = false;

// Dependencies injected from main popup.js
let basicMetaMakeUrlClickable;
let basicMetaIsValidUrl;

// Initialize the module with dependencies
function initBasicMetaModule(dependencies) {
    basicMetaMakeUrlClickable = dependencies.makeUrlClickable;
    basicMetaIsValidUrl = dependencies.isValidUrl;
    console.log('Basic Meta module initialized');
}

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

    // Определяем правильное склонение слова "символ"
    let word = 'символов';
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

// Function to get hreflang description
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
        'FI': 'Finnish',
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

// Display URL section with page size and server response
function displayUrlSection(metadata) {
    const urlText = String(metadata.currentUrl || '');
    const truncated = urlText.length > 200 ? (urlText.substring(0, 200) + '…') : urlText;
    const full = urlText;
    return `<div class="meta-item">
        <span class="meta-label">URL</span>
        <div class="meta-value">
            <span title="${full}">${truncated}</span>
            <span class="meta-value-secondary">${metadata.pageSize}</span>
            <span class="meta-value-secondary ${getServerStatusClass(metadata.serverResponse.status)}">${metadata.serverResponse.status}</span>
        </div>
    </div>`;
}

// Display HTML Lang and Doctype section
function displayHtmlLangAndDoctype(metadata) {
    return `<div class="meta-item">
        <span class="meta-label">HTML Lang</span>
        <span class="meta-value">${metadata.htmlLang || 'Не указан'}</span>
    </div>
    <div class="meta-item">
        <span class="meta-label">Doctype</span>
        <span class="meta-value">${metadata.doctype || 'Не указан'}</span>
    </div>`;
}

// Display title section with character count
function displayTitleSection(metadata) {
    if (!metadata.title) return '';
    
    const titleLength = metadata.title.length;
    const titleCountClass = titleLength > 80 ? 'warning' : titleLength > 60 ? 'warning-yellow' : '';
    
    return `<div class="meta-item">
        <span class="meta-label">title</span>
        <span class="meta-value">${metadata.title}<span class="char-count ${titleCountClass}">${titleLength} симв.</span></span>
    </div>`;
}

// Display description section with character count
function displayDescriptionSection(metadata) {
    if (!metadata.description) return '';
    
    const descLength = metadata.description.length;
    const descCountClass = descLength > 160 ? 'warning' : descLength > 140 ? 'warning-yellow' : '';
    
    return `<div class="meta-item">
        <span class="meta-label">description</span>
        <span class="meta-value">${metadata.description}<span class="char-count ${descCountClass}">${descLength} симв.</span></span>
    </div>`;
}

// Display keywords section
function displayKeywordsSection(metadata) {
    if (!metadata.keywords) return '';
    
    return `<div class="meta-item">
        <span class="meta-label">keywords ${getCharCountWithColor(metadata.keywords, 200, 180)}</span>
        <span class="meta-value">${metadata.keywords}</span>
    </div>`;
}

// Display canonical section
function displayCanonicalSection(metadata) {
    if (metadata.canonical) {
        const isCanonicalMismatch = metadata.canonical !== metadata.currentUrl;
        const canonicalValue = isCanonicalMismatch ? 
            `${basicMetaMakeUrlClickable(metadata.canonical)} <span class="canonical-warning" title="URL страницы отличается от canonical">⚠️</span>` : 
            basicMetaMakeUrlClickable(metadata.canonical);
        
        return `<div class="meta-item">
            <span class="meta-label">canonical</span>
            <span class="meta-value">${canonicalValue}</span>
        </div>`;
    } else {
        return `<div class="meta-item">
            <span class="meta-label">canonical</span>
            <span class="meta-value"><span class="canonical-warning" title="Тег canonical отсутствует на странице">⚠️</span> Тег отсутствует</span>
        </div>`;
    }
}

// Display robots section
function displayRobotsSection(metadata) {
    if (!metadata.robots) return '';
    
    const hasNoindex = metadata.robots.toLowerCase().includes('noindex');
    const robotsValue = hasNoindex ? 
        metadata.robots.replace(/noindex/i, '<span class="canonical-warning" title="Страница закрыта от индексации">⚠️</span> noindex') : 
        metadata.robots;
    
    return `<div class="meta-item">
        <span class="meta-label">robots</span>
        <span class="meta-value">${robotsValue}</span>
    </div>`;
}

// Display AMP HTML section
function displayAmphtmlSection(metadata) {
    if (!metadata.amphtml) return '';
    
    return `<div class="meta-item">
        <span class="meta-label">amphtml</span>
        <span class="meta-value">${basicMetaMakeUrlClickable(metadata.amphtml)}</span>
    </div>`;
}

// Display RSS feeds section
function displayRssFeedsSection(metadata) {
    if (!metadata.rssFeeds || metadata.rssFeeds.length === 0) return '';
    
    return `<div class="meta-item">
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

// Display hreflang section
function displayHreflangSection(metadata) {
    if (!metadata.hreflangs || metadata.hreflangs.length === 0) return '';
    
    // Ensure x-default is first if present (case-insensitive)
    const list = Array.from(metadata.hreflangs || []);
    const xDefaultIndex = list.findIndex(h => String(h.lang).toLowerCase() === 'x-default');
    if (xDefaultIndex > 0) {
        const [xdef] = list.splice(xDefaultIndex, 1);
        list.unshift(xdef);
    }

    const maxVisible = 5;
    if (list.length <= maxVisible) {
        return `<div class="meta-item">
        <span class="meta-label">hreflang</span>
        <div class="meta-value">
            ${list.map(h => `
                <div class="hreflang-item">
                    <span class="hreflang-lang" title="${getHreflangDescription(h.lang)}">${h.lang}</span>
                    <span class="hreflang-url">${basicMetaMakeUrlClickable(h.href)}</span>
                </div>
            `).join('')}
        </div>
    </div>`;
    }

    const visible = list.slice(0, maxVisible);
    const hidden = list.slice(maxVisible);

    return `<div class="meta-item">
        <span class="meta-label">hreflang</span>
        <div class="meta-value">
            ${visible.map(h => `
                <div class="hreflang-item">
                    <span class="hreflang-lang" title="${getHreflangDescription(h.lang)}">${h.lang}</span>
                    <span class="hreflang-url">${basicMetaMakeUrlClickable(h.href)}</span>
                </div>
            `).join('')}
            <div class="hreflang-hidden" style="display: none;">
                ${hidden.map(h => `
                    <div class="hreflang-item">
                        <span class="hreflang-lang" title="${getHreflangDescription(h.lang)}">${h.lang}</span>
                        <span class="hreflang-url">${basicMetaMakeUrlClickable(h.href)}</span>
                    </div>
                `).join('')}
            </div>
            <button type="button" class="show-more-button-subtle hreflang-toggle" data-count="${hidden.length}">show more ${hidden.length}</button>
        </div>
    </div>`;
}

// Main display function for basic metadata
function displayBasicMetadata(metadata) {
    const basicMetaContent = document.getElementById('basicMetaContent');
    let basicMetaHtml = '';
    
    // Add all sections
    basicMetaHtml += displayUrlSection(metadata);
    basicMetaHtml += displayHtmlLangAndDoctype(metadata);
    basicMetaHtml += displayTitleSection(metadata);
    basicMetaHtml += displayDescriptionSection(metadata);
    basicMetaHtml += displayKeywordsSection(metadata);
    basicMetaHtml += displayCanonicalSection(metadata);
    basicMetaHtml += displayRobotsSection(metadata);
    basicMetaHtml += displayAmphtmlSection(metadata);
    basicMetaHtml += displayRssFeedsSection(metadata);
    basicMetaHtml += displayHreflangSection(metadata);
    
    basicMetaContent.innerHTML = basicMetaHtml || '<div class="no-data">Основные метаданные не найдены</div>';

    // Bind hreflang show more/less without inline handlers (CSP-safe)
    try {
        const buttons = basicMetaContent.querySelectorAll('.hreflang-toggle');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                const wrapper = btn.closest('.meta-value');
                const hidden = wrapper ? wrapper.querySelector('.hreflang-hidden') : null;
                if (!hidden) return;
                const isHidden = hidden.style.display === 'none' || hidden.style.display === '';
                hidden.style.display = isHidden ? 'block' : 'none';
                const totalHidden = parseInt(btn.getAttribute('data-count') || '0', 10);
                btn.textContent = isHidden ? 'show less' : `show more ${totalHidden}`;
            });
        });
    } catch (e) {}
}

// Toggle handler for hreflang show more/less
function toggleHreflangShowMore(btn) {
    try {
        const hidden = document.getElementById('hreflangHidden');
        if (!hidden || !btn) return;
        const isHidden = hidden.style.display === 'none' || hidden.style.display === '';
        hidden.style.display = isHidden ? 'block' : 'none';
        const totalHidden = parseInt(btn.getAttribute('data-count') || '0', 10);
        btn.textContent = isHidden ? 'show less' : `show more ${totalHidden}`;
    } catch (e) {}
}

// Export module API
window.BasicMetaModule = {
    initBasicMetaModule: initBasicMetaModule,
    displayBasicMetadata: displayBasicMetadata,
    getCharCountWithColor: getCharCountWithColor,
    getServerStatusClass: getServerStatusClass,
    getHreflangDescription: getHreflangDescription,
    displayUrlSection: displayUrlSection,
    displayTitleSection: displayTitleSection,
    displayDescriptionSection: displayDescriptionSection,
    displayCanonicalSection: displayCanonicalSection,
    displayRobotsSection: displayRobotsSection,
    displayHreflangSection: displayHreflangSection,
    toggleHreflangShowMore: toggleHreflangShowMore
}; 