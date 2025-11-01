// Keywords module - функционал для работы с ключевыми словами

// Состояние модуля ключевых слов
let isKeywordsCheckInProgress = false;
let keywordsData = [];
let keywordSortConfig = { key: 'result_relevance_score', direction: 'desc' };
let keywordFilterText = '';
let isKeywordFilterActive = false;

// SERP filter variables
let serpFilterText = '';
let isSerpFilterActive = false;

// Ahrefs metrics requests tracking
let ahrefsRequests = new Set();

// Global Ahrefs cache for synchronous access
window.ahrefsCache = window.ahrefsCache || {};
let selectedRelevanceType = 'all_text';
let expandedKeywordIndex = null;
let expandedSearchVolumeIndex = null;
let expandedSerpIndex = null;
let expandedSerpSnippetIndex = null;
let pageTextCache = '';
let visibleKeywordsCount = 15;
let keywordsLanguage = 'en';
let selectedEngine = 'google';
let selectedCountry = 'us';
let searchVolumeRequests = new Set();
let serpPositionRequests = new Set();
let activeCharts = {};

// Импортируемые зависимости - будут переданы при инициализации
let keywordsMetadataCache = null;
let keywordsEscapeHtml = null;
let keywordsGetUserId = null;
let keywordsLogApiUsage = null;

const engineIcons = {
    google: `<svg width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M21.35 11.1h-9.2v2.7h5.3c-.2 1.7-1.7 4.2-5.3 4.2-3.2 0-5.8-2.6-5.8-5.8s2.6-5.8 5.8-5.8c1.8 0 3 .8 3.7 1.5l2.2-2.2C17.2 3.9 14.9 3 12.15 3c-5 0-9 4-9 9s4 9 9 9c5.2 0 8.7-3.5 8.7-8.7 0-.6-.1-1.2-.2-1.8z"/></svg>`,
    yandex: `<svg width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#FF0000"/><text x="12" y="16" text-anchor="middle" fill="white" font-family="Arial, sans-serif" font-size="10" font-weight="bold">Я</text></svg>`
};

const countries = [
    { code: 'af', name: 'Afghanistan', flag: '🇦🇫' },
    { code: 'al', name: 'Albania', flag: '🇦🇱' },
    { code: 'dz', name: 'Algeria', flag: '🇩🇿' },
    { code: 'as', name: 'American Samoa', flag: '🇦🇸' },
    { code: 'ad', name: 'Andorra', flag: '🇦🇩' },
    { code: 'ao', name: 'Angola', flag: '🇦🇴' },
    { code: 'ai', name: 'Anguilla', flag: '🇦🇮' },
    { code: 'aq', name: 'Antarctica', flag: '🇦🇶' },
    { code: 'ag', name: 'Antigua and Barbuda', flag: '🇦🇬' },
    { code: 'ar', name: 'Argentina', flag: '🇦🇷' },
    { code: 'am', name: 'Armenia', flag: '🇦🇲' },
    { code: 'aw', name: 'Aruba', flag: '🇦🇼' },
    { code: 'au', name: 'Australia', flag: '🇦🇺' },
    { code: 'at', name: 'Austria', flag: '🇦🇹' },
    { code: 'az', name: 'Azerbaijan', flag: '🇦🇿' },
    { code: 'bs', name: 'Bahamas', flag: '🇧🇸' },
    { code: 'bh', name: 'Bahrain', flag: '🇧🇭' },
    { code: 'bd', name: 'Bangladesh', flag: '🇧🇩' },
    { code: 'bb', name: 'Barbados', flag: '🇧🇧' },
    { code: 'by', name: 'Belarus', flag: '🇧🇾' },
    { code: 'be', name: 'Belgium', flag: '🇧🇪' },
    { code: 'bz', name: 'Belize', flag: '🇧🇿' },
    { code: 'bj', name: 'Benin', flag: '🇧🇯' },
    { code: 'bm', name: 'Bermuda', flag: '🇧🇲' },
    { code: 'bt', name: 'Bhutan', flag: '🇧🇹' },
    { code: 'bo', name: 'Bolivia', flag: '🇧🇴' },
    { code: 'ba', name: 'Bosnia and Herzegovina', flag: '🇧🇦' },
    { code: 'bw', name: 'Botswana', flag: '🇧🇼' },
    { code: 'br', name: 'Brazil', flag: '🇧🇷' },
    { code: 'bn', name: 'Brunei', flag: '🇧🇳' },
    { code: 'bg', name: 'Bulgaria', flag: '🇧🇬' },
    { code: 'bf', name: 'Burkina Faso', flag: '🇧🇫' },
    { code: 'bi', name: 'Burundi', flag: '🇧🇮' },
    { code: 'kh', name: 'Cambodia', flag: '🇰🇭' },
    { code: 'cm', name: 'Cameroon', flag: '🇨🇲' },
    { code: 'ca', name: 'Canada', flag: '🇨🇦' },
    { code: 'cv', name: 'Cape Verde', flag: '🇨🇻' },
    { code: 'bq', name: 'Caribbean Netherlands', flag: '🇧🇶' },
    { code: 'cf', name: 'Central African Republic', flag: '🇨🇫' },
    { code: 'td', name: 'Chad', flag: '🇹🇩' },
    { code: 'cl', name: 'Chile', flag: '🇨🇱' },
    { code: 'cn', name: 'China', flag: '🇨🇳' },
    { code: 'cx', name: 'Christmas Island', flag: '🇨🇽' },
    { code: 'cc', name: 'Cocos (Keeling) Islands', flag: '🇨🇨' },
    { code: 'co', name: 'Colombia', flag: '🇨🇴' },
    { code: 'km', name: 'Comoros', flag: '🇰🇲' },
    { code: 'cg', name: 'Congo, Republic of the', flag: '🇨🇬' },
    { code: 'cd', name: 'Congo, Democratic Republic of the', flag: '🇨🇩' },
    { code: 'ck', name: 'Cook Islands', flag: '🇨🇰' },
    { code: 'cr', name: 'Costa Rica', flag: '🇨🇷' },
    { code: 'ci', name: 'Cote d\'Ivoire', flag: '🇨🇮' },
    { code: 'hr', name: 'Croatia', flag: '🇭🇷' },
    { code: 'cw', name: 'Curacao', flag: '🇨🇼' },
    { code: 'cy', name: 'Cyprus', flag: '🇨🇾' },
    { code: 'cz', name: 'Czechia', flag: '🇨🇿' },
    { code: 'dk', name: 'Denmark', flag: '🇩🇰' },
    { code: 'dj', name: 'Djibouti', flag: '🇩🇯' },
    { code: 'dm', name: 'Dominica', flag: '🇩🇲' },
    { code: 'do', name: 'Dominican Republic', flag: '🇩🇴' },
    { code: 'ec', name: 'Ecuador', flag: '🇪🇨' },
    { code: 'eg', name: 'Egypt', flag: '🇪🇬' },
    { code: 'sv', name: 'El Salvador', flag: '🇸🇻' },
    { code: 'gq', name: 'Equatorial Guinea', flag: '🇬🇶' },
    { code: 'er', name: 'Eritrea', flag: '🇪🇷' },
    { code: 'ee', name: 'Estonia', flag: '🇪🇪' },
    { code: 'sz', name: 'Eswatini', flag: '🇸🇿' },
    { code: 'et', name: 'Ethiopia', flag: '🇪🇹' },
    { code: 'fj', name: 'Fiji', flag: '🇫🇯' },
    { code: 'fi', name: 'Finland', flag: '🇫🇮' },
    { code: 'fr', name: 'France', flag: '🇫🇷' },
    { code: 'pf', name: 'French Polynesia', flag: '🇵🇫' },
    { code: 'tf', name: 'French Southern and Antarctic Lands', flag: '🇹🇫' },
    { code: 'ga', name: 'Gabon', flag: '🇬🇦' },
    { code: 'gm', name: 'Gambia', flag: '🇬🇲' },
    { code: 'ge', name: 'Georgia', flag: '🇬🇪' },
    { code: 'de', name: 'Germany', flag: '🇩🇪' },
    { code: 'gh', name: 'Ghana', flag: '🇬🇭' },
    { code: 'gr', name: 'Greece', flag: '🇬🇷' },
    { code: 'gd', name: 'Grenada', flag: '🇬🇩' },
    { code: 'gu', name: 'Guam', flag: '🇬🇺' },
    { code: 'gt', name: 'Guatemala', flag: '🇬🇹' },
    { code: 'gg', name: 'Guernsey', flag: '🇬🇬' },
    { code: 'gn', name: 'Guinea', flag: '🇬🇳' },
    { code: 'gw', name: 'Guinea-Bissau', flag: '🇬🇼' },
    { code: 'gy', name: 'Guyana', flag: '🇬🇾' },
    { code: 'ht', name: 'Haiti', flag: '🇭🇹' },
    { code: 'hm', name: 'Heard Island and McDonald Islands', flag: '🇭🇲' },
    { code: 'hn', name: 'Honduras', flag: '🇭🇳' },
    { code: 'hu', name: 'Hungary', flag: '🇭🇺' },
    { code: 'is', name: 'Iceland', flag: '🇮🇸' },
    { code: 'in', name: 'India', flag: '🇮🇳' },
    { code: 'id', name: 'Indonesia', flag: '🇮🇩' },
    { code: 'iq', name: 'Iraq', flag: '🇮🇶' },
    { code: 'ie', name: 'Ireland', flag: '🇮🇪' },
    { code: 'il', name: 'Israel', flag: '🇮🇱' },
    { code: 'it', name: 'Italy', flag: '🇮🇹' },
    { code: 'jm', name: 'Jamaica', flag: '🇯🇲' },
    { code: 'jp', name: 'Japan', flag: '🇯🇵' },
    { code: 'je', name: 'Jersey', flag: '🇯🇪' },
    { code: 'jo', name: 'Jordan', flag: '🇯🇴' },
    { code: 'kz', name: 'Kazakhstan', flag: '🇰🇿' },
    { code: 'ke', name: 'Kenya', flag: '🇰🇪' },
    { code: 'ki', name: 'Kiribati', flag: '🇰🇮' },
    { code: 'kw', name: 'Kuwait', flag: '🇰🇼' },
    { code: 'kg', name: 'Kyrgyzstan', flag: '🇰🇬' },
    { code: 'la', name: 'Laos', flag: '🇱🇦' },
    { code: 'lv', name: 'Latvia', flag: '🇱🇻' },
    { code: 'lb', name: 'Lebanon', flag: '🇱🇧' },
    { code: 'ls', name: 'Lesotho', flag: '🇱🇸' },
    { code: 'lr', name: 'Liberia', flag: '🇱🇷' },
    { code: 'ly', name: 'Libya', flag: '🇱🇾' },
    { code: 'li', name: 'Liechtenstein', flag: '🇱🇮' },
    { code: 'lt', name: 'Lithuania', flag: '🇱🇹' },
    { code: 'lu', name: 'Luxembourg', flag: '🇱🇺' },
    { code: 'mg', name: 'Madagascar', flag: '🇲🇬' },
    { code: 'mw', name: 'Malawi', flag: '🇲🇼' },
    { code: 'my', name: 'Malaysia', flag: '🇲🇾' },
    { code: 'mv', name: 'Maldives', flag: '🇲🇻' },
    { code: 'ml', name: 'Mali', flag: '🇲🇱' },
    { code: 'mt', name: 'Malta', flag: '🇲🇹' },
    { code: 'mh', name: 'Marshall Islands', flag: '🇲🇭' },
    { code: 'mq', name: 'Martinique', flag: '🇲🇶' },
    { code: 'mr', name: 'Mauritania', flag: '🇲🇷' },
    { code: 'mu', name: 'Mauritius', flag: '🇲🇺' },
    { code: 'yt', name: 'Mayotte', flag: '🇾🇹' },
    { code: 'mx', name: 'Mexico', flag: '🇲🇽' },
    { code: 'fm', name: 'Micronesia', flag: '🇫🇲' },
    { code: 'md', name: 'Moldova', flag: '🇲🇩' },
    { code: 'mc', name: 'Monaco', flag: '🇲🇨' },
    { code: 'mn', name: 'Mongolia', flag: '🇲🇳' },
    { code: 'me', name: 'Montenegro', flag: '🇲🇪' },
    { code: 'ms', name: 'Montserrat', flag: '🇲🇸' },
    { code: 'ma', name: 'Morocco', flag: '🇲🇦' },
    { code: 'mz', name: 'Mozambique', flag: '🇲🇿' },
    { code: 'mm', name: 'Myanmar', flag: '🇲🇲' },
    { code: 'na', name: 'Namibia', flag: '🇳🇦' },
    { code: 'nr', name: 'Nauru', flag: '🇳🇷' },
    { code: 'np', name: 'Nepal', flag: '🇳🇵' },
    { code: 'nl', name: 'Netherlands', flag: '🇳🇱' },
    { code: 'nc', name: 'New Caledonia', flag: '🇳🇨' },
    { code: 'nz', name: 'New Zealand', flag: '🇳🇿' },
    { code: 'ni', name: 'Nicaragua', flag: '🇳🇮' },
    { code: 'ne', name: 'Niger', flag: '🇳🇪' },
    { code: 'ng', name: 'Nigeria', flag: '🇳🇬' },
    { code: 'nu', name: 'Niue', flag: '🇳🇺' },
    { code: 'nf', name: 'Norfolk Island', flag: '🇳🇫' },
    { code: 'mp', name: 'Northern Mariana Islands', flag: '🇲🇵' },
    { code: 'no', name: 'Norway', flag: '🇳🇴' },
    { code: 'om', name: 'Oman', flag: '🇴🇲' },
    { code: 'pk', name: 'Pakistan', flag: '🇵🇰' },
    { code: 'pw', name: 'Palau', flag: '🇵🇼' },
    { code: 'ps', name: 'Palestine', flag: '🇵🇸' },
    { code: 'pa', name: 'Panama', flag: '🇵🇦' },
    { code: 'pg', name: 'Papua New Guinea', flag: '🇵🇬' },
    { code: 'py', name: 'Paraguay', flag: '🇵🇾' },
    { code: 'pe', name: 'Peru', flag: '🇵🇪' },
    { code: 'ph', name: 'Philippines', flag: '🇵🇭' },
    { code: 'pn', name: 'Pitcairn', flag: '🇵🇳' },
    { code: 'pl', name: 'Poland', flag: '🇵🇱' },
    { code: 'pt', name: 'Portugal', flag: '🇵🇹' },
    { code: 'pr', name: 'Puerto Rico', flag: '🇵🇷' },
    { code: 'qa', name: 'Qatar', flag: '🇶🇦' },
    { code: 're', name: 'Reunion', flag: '🇷🇪' },
    { code: 'ro', name: 'Romania', flag: '🇷🇴' },
    { code: 'ru', name: 'Russia', flag: '🇷🇺' },
    { code: 'rw', name: 'Rwanda', flag: '🇷🇼' },
    { code: 'bl', name: 'Saint Barthelemy', flag: '🇧🇱' },
    { code: 'sh', name: 'Saint Helena', flag: '🇸🇭' },
    { code: 'kn', name: 'Saint Kitts and Nevis', flag: '🇰🇳' },
    { code: 'lc', name: 'Saint Lucia', flag: '🇱🇨' },
    { code: 'mf', name: 'Saint Martin', flag: '🇲🇫' },
    { code: 'pm', name: 'Saint Pierre and Miquelon', flag: '🇵🇲' },
    { code: 'vc', name: 'Saint Vincent and the Grenadines', flag: '🇻🇨' },
    { code: 'ws', name: 'Samoa', flag: '🇼🇸' },
    { code: 'sm', name: 'San Marino', flag: '🇸🇲' },
    { code: 'st', name: 'Sao Tome and Principe', flag: '🇸🇹' },
    { code: 'sa', name: 'Saudi Arabia', flag: '🇸🇦' },
    { code: 'sn', name: 'Senegal', flag: '🇸🇳' },
    { code: 'rs', name: 'Serbia', flag: '🇷🇸' },
    { code: 'sc', name: 'Seychelles', flag: '🇸🇨' },
    { code: 'sl', name: 'Sierra Leone', flag: '🇸🇱' },
    { code: 'sg', name: 'Singapore', flag: '🇸🇬' },
    { code: 'sx', name: 'Sint Maarten', flag: '🇸🇽' },
    { code: 'sk', name: 'Slovakia', flag: '🇸🇰' },
    { code: 'si', name: 'Slovenia', flag: '🇸🇮' },
    { code: 'sb', name: 'Solomon Islands', flag: '🇸🇧' },
    { code: 'so', name: 'Somalia', flag: '🇸🇴' },
    { code: 'za', name: 'South Africa', flag: '🇿🇦' },
    { code: 'gs', name: 'South Georgia and the South Sandwich Islands', flag: '🇬🇸' },
    { code: 'kr', name: 'South Korea', flag: '🇰🇷' },
    { code: 'ss', name: 'South Sudan', flag: '🇸🇸' },
    { code: 'es', name: 'Spain', flag: '🇪🇸' },
    { code: 'lk', name: 'Sri Lanka', flag: '🇱🇰' },
    { code: 'sd', name: 'Sudan', flag: '🇸🇩' },
    { code: 'sr', name: 'Suriname', flag: '🇸🇷' },
    { code: 'sj', name: 'Svalbard and Jan Mayen', flag: '🇸🇯' },
    { code: 'se', name: 'Sweden', flag: '🇸🇪' },
    { code: 'ch', name: 'Switzerland', flag: '🇨🇭' },
    { code: 'tw', name: 'Taiwan', flag: '🇹🇼' },
    { code: 'tj', name: 'Tajikistan', flag: '🇹🇯' },
    { code: 'tz', name: 'Tanzania', flag: '🇹🇿' },
    { code: 'th', name: 'Thailand', flag: '🇹🇭' },
    { code: 'tl', name: 'Timor-Leste', flag: '🇹🇱' },
    { code: 'tg', name: 'Togo', flag: '🇹🇬' },
    { code: 'tk', name: 'Tokelau', flag: '🇹🇰' },
    { code: 'to', name: 'Tonga', flag: '🇹🇴' },
    { code: 'tt', name: 'Trinidad and Tobago', flag: '🇹🇹' },
    { code: 'tn', name: 'Tunisia', flag: '🇹🇳' },
    { code: 'tr', name: 'Turkey', flag: '🇹🇷' },
    { code: 'tm', name: 'Turkmenistan', flag: '🇹🇲' },
    { code: 'tc', name: 'Turks and Caicos Islands', flag: '🇹🇨' },
    { code: 'tv', name: 'Tuvalu', flag: '🇹🇻' },
    { code: 'ug', name: 'Uganda', flag: '🇺🇬' },
    { code: 'ua', name: 'Ukraine', flag: '🇺🇦' },
    { code: 'ae', name: 'United Arab Emirates', flag: '🇦🇪' },
    { code: 'gb', name: 'United Kingdom', flag: '🇬🇧' },
    { code: 'us', name: 'United States', flag: '🇺🇸' },
    { code: 'um', name: 'United States Minor Outlying Islands', flag: '🇺🇲' },
    { code: 'uy', name: 'Uruguay', flag: '🇺🇾' },
    { code: 'uz', name: 'Uzbekistan', flag: '🇺🇿' },
    { code: 'vu', name: 'Vanuatu', flag: '🇻🇺' },
    { code: 'va', name: 'Vatican City', flag: '🇻🇦' },
    { code: 've', name: 'Venezuela', flag: '🇻🇪' },
    { code: 'vn', name: 'Vietnam', flag: '🇻🇳' },
    { code: 'vg', name: 'Virgin Islands, British', flag: '🇻🇬' },
    { code: 'vi', name: 'Virgin Islands, U.S.', flag: '🇻🇮' },
    { code: 'wf', name: 'Wallis and Futuna', flag: '🇼🇫' },
    { code: 'eh', name: 'Western Sahara', flag: '🇪🇭' },
    { code: 'ye', name: 'Yemen', flag: '🇾🇪' },
    { code: 'zm', name: 'Zambia', flag: '🇿🇲' },
    { code: 'zw', name: 'Zimbabwe', flag: '🇿🇼' }
];

// Функция инициализации модуля  
function initKeywordsModule(dependencies) {
    // Сохраняем ссылку на функцию получения metadataCache
    keywordsMetadataCache = dependencies.metadataCache;
    keywordsEscapeHtml = dependencies.escapeHtml;
    keywordsGetUserId = dependencies.getUserId;
    keywordsLogApiUsage = dependencies.logApiUsage;
    
    // Initialize Ahrefs cache
    initializeAhrefsCache();
}

// Функция для получения текущего metadataCache
function getMetadataCache() {
    return typeof keywordsMetadataCache === 'function' ? keywordsMetadataCache() : keywordsMetadataCache;
}

function initializeKeywordsAccordion() {
    const accordionHeader = document.querySelector('#keywordsAccordionContent').previousElementSibling;
    const accordionContent = document.getElementById('keywordsAccordionContent');
    const icon = accordionHeader.querySelector('.accordion-icon');

    // Check cache on initialization and display count if data exists
    (async () => {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab?.url) {
                const cacheKey = `keywords_${tab.url}`;
                const cachedData = await chrome.storage.local.get([cacheKey]);
                console.log('INIT KEYWORDS CACHE DEBUG:', {
                    cacheKey,
                    hasCachedData: !!cachedData[cacheKey],
                    hasKeywords: cachedData[cacheKey]?.keywords?.length > 0,
                    keywordsCount: cachedData[cacheKey]?.keywords?.length || 0
                });
                if (cachedData[cacheKey] && cachedData[cacheKey].keywords) {
                    // Update the count in header without expanding accordion
                    const keywordsCountWrapper = document.getElementById('keywordsCountWrapper');
                    if (keywordsCountWrapper) {
                        const keywordsCount = cachedData[cacheKey].keywords.length;
                        const keywordsCountStr = `<span class="heading-count-tag">Keywords found<span class="heading-count-number">${keywordsCount}</span></span>`;
                        keywordsCountWrapper.innerHTML = keywordsCountStr;
                    }
                    
                    // Also set the keywordsData variable so it can be used when accordion is opened
                    keywordsData = cachedData[cacheKey].keywords || [];
                    pageTextCache = cachedData[cacheKey].text || '';
                    keywordsLanguage = cachedData[cacheKey].language || 'en';
                    
                    // Show refresh button since data is available
                    const refreshButton = document.getElementById('keywordsRefreshIcon');
                    if (refreshButton) {
                        refreshButton.classList.remove('hidden');
                    }
                }
            }
        } catch (error) {
            console.error('Error checking keywords cache:', error);
        }
    })();

    accordionHeader.addEventListener('click', function() {
        if (accordionContent.style.maxHeight) {
            accordionContent.style.maxHeight = null;
            this.querySelector('.accordion-icon').textContent = '▼';
        } else {
            this.querySelector('.accordion-icon').textContent = '▲';
            
            // Load data when opened for the first time
            if (!keywordsData || keywordsData.length === 0) {
                // Set initial height for loading state
                accordionContent.style.maxHeight = "200px";
                handleKeywordsCheck().then(() => {
                    // Height will be recalculated by displayKeywords function
                    // No need to set it again here
                });
            } else {
                // Data already exists, just expand and render UI
                renderKeywordsUI();
                accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
            }
        }
    });
    
    // Add refresh button event listener
    const refreshButton = document.getElementById('keywordsRefreshIcon');
    if (refreshButton) {
        refreshButton.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent accordion toggle
            handleKeywordsRefresh();
        });
    }
}

async function handleKeywordsRefresh() {
    // Force refresh keywords data from API (is_fresh=true) and overwrite local storage
    // Show loading state
    const refreshButton = document.getElementById('keywordsRefreshIcon');
    if (refreshButton) {
        refreshButton.style.animation = 'spin 1s linear infinite';
        refreshButton.title = 'Обновление...';
    }

    try {
        // Force refresh keywords data (forceRefresh=true -> is_fresh=true in API)
        await handleKeywordsCheck(true);
    } catch (error) {
        console.error('Keywords refresh failed:', error);
    } finally {
        // Reset loading state
        if (refreshButton) {
            refreshButton.style.animation = '';
            refreshButton.title = 'Обновить ключевые слова';
        }
    }
}

async function handleKeywordsCheck(forceRefresh = false) {
    if (isKeywordsCheckInProgress) return;

    const keywordsContainer = document.getElementById('keywordsContainer');
    if (!keywordsContainer) return;

    isKeywordsCheckInProgress = true;
    
    // Clear keywords count in header during loading
    const keywordsCountWrapper = document.getElementById('keywordsCountWrapper');
    if (keywordsCountWrapper) {
        keywordsCountWrapper.innerHTML = '';
    }
    
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.url) {
            keywordsContainer.innerHTML = '<p>Unable to get current page URL</p>';
            return;
        }

        const cacheKey = `keywords_${tab.url}`;
        
        if (!forceRefresh) {
            const cachedData = await chrome.storage.local.get([cacheKey]);
            
            // Get all cache keys to see what's actually stored
            const allCache = await chrome.storage.local.get();
            const allCacheKeys = Object.keys(allCache);
            const keywordsKeys = allCacheKeys.filter(key => key.startsWith('keywords_'));
            
            console.log('KEYWORDS CACHE DEBUG:', {
                cacheKey,
                hasCachedData: !!cachedData[cacheKey],
                specificCacheKeys: Object.keys(cachedData),
                allKeywordsKeys: keywordsKeys,
                totalCacheKeys: allCacheKeys.length,
                hasKeywords: cachedData[cacheKey]?.keywords?.length > 0,
                keywordsCount: cachedData[cacheKey]?.keywords?.length || 0
            });
            
            if (cachedData[cacheKey] && cachedData[cacheKey].keywords && cachedData[cacheKey].keywords.length > 0) {
                console.log('Using cached keywords data');
                displayKeywords(cachedData[cacheKey]);
                return;
            } else {
                console.log('No valid cached data found, making API request');
            }
        }

        keywordsContainer.innerHTML = '<div class="loader">Loading keywords...</div>';

        const textResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getPageText' });
        if (!textResponse || !textResponse.text) {
            keywordsContainer.innerHTML = '<p>Unable to extract text from page</p>';
            return;
        }

        const pageText = textResponse.text;
        const first_500 = pageText.substring(0, 500);

        let metadata = getMetadataCache();
        if (!metadata) {
            const metadataResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getMetadata' });
            metadata = metadataResponse?.metadata || null;
            // Примечание: метаданные кэшируются в основном модуле
        }
        const title = metadata?.title || '';
        const description = metadata?.description || '';
        const h1 = metadata?.headings?.find(h => h.tag === 'H1')?.text || '';

        // Detect language
        let languageCode = 'en';
        try {
                    const userId = await keywordsGetUserId();
        keywordsLogApiUsage('fasttext/detect-language', userId);
            const sessLang = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
            const tokenLang = sessLang && sessLang.access_token ? sessLang.access_token : null;
            const langResponse = await fetch('https://chrome-external-api.onrender.com/fasttext/detect-language', {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'Content-Type': 'application/json',
                    ...(tokenLang ? { 'Authorization': `Bearer ${tokenLang}` } : {})
                },
                body: JSON.stringify({ text: pageText, user_id: userId, url: tab.url })
            });
            
            if (langResponse.ok) {
                const langData = await langResponse.json();
                if (langData.language) {
                    languageCode = langData.language;
                }
            }
        } catch (error) {
            console.error('Language detection failed:', error);
        }

        const userId = await keywordsGetUserId();
        keywordsLogApiUsage('eden-ai/keywords', userId);
        const sessKw = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        const tokenKw = sessKw && sessKw.access_token ? sessKw.access_token : null;
        const apiResponse = await fetch('https://chrome-external-api.onrender.com/eden-ai/keywords', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'Content-Type': 'application/json',
                ...(tokenKw ? { 'Authorization': `Bearer ${tokenKw}` } : {})
            },
            body: JSON.stringify({
                text: pageText,
                providers: "openai,amazon,microsoft",
                language: languageCode,
                title,
                description,
                h1,
                first_500,
                user_id: userId,
                url: tab.url,
                is_fresh: forceRefresh // true = force fresh data, false = allow cached data
            })
        });

        if (!apiResponse.ok) {
            throw new Error(`HTTP error! status: ${apiResponse.status}`);
        }

        const data = await apiResponse.json();
        console.log('API RESPONSE DATA:', {
            hasData: !!data,
            hasKeywords: !!data.keywords,
            keywordsCount: data.keywords?.length || 0,
            hasText: !!data.text,
            dataKeys: Object.keys(data || {}),
            firstThreeKeywords: data.keywords ? data.keywords.slice(0, 3).map(k => ({
                keyword: k.keyword,
                relevance: k.result_relevance_score
            })) : []
        });
        
        if (!data.text) {
            data.text = pageText;
        }
        data.language = languageCode;

        // Filter keywords with relevance score less than 10% (0.1) before saving
        const initialKeywordsCount = data.keywords?.length || 0;
        if (data.keywords && Array.isArray(data.keywords)) {
            data.keywords = data.keywords.filter(keyword => {
                const relevanceScore = keyword.result_relevance_score || 0;
                return relevanceScore >= 0.1; // Keep keywords with 10% or higher relevance
            });
        }
        const filteredKeywordsCount = data.keywords?.length || 0;
        
        console.log('KEYWORDS FILTERING:', {
            initialCount: initialKeywordsCount,
            filteredCount: filteredKeywordsCount,
            removedCount: initialKeywordsCount - filteredKeywordsCount,
            threshold: '10%',
            remainingKeywords: data.keywords ? data.keywords.slice(0, 3).map(k => ({
                keyword: k.keyword,
                relevance: k.result_relevance_score
            })) : [],
            willSaveData: filteredKeywordsCount > 0
        });

        // Check if we have any keywords to save after filtering
        if (!data.keywords || data.keywords.length === 0) {
            console.warn('NO KEYWORDS TO SAVE: All keywords were filtered out or no keywords received from API');
            keywordsAccordionContent.innerHTML = '<div class="no-data">No keywords found with relevance score ≥ 10%</div>';
            return;
        }

        // Load existing search volume and SERP position data from cache if available
        const existingCachedData = await chrome.storage.local.get([cacheKey]);
        if (existingCachedData[cacheKey] && existingCachedData[cacheKey].keywords) {
            // Merge search volume and SERP position data from existing cache
            const existingKeywords = existingCachedData[cacheKey].keywords;
            data.keywords.forEach((newKeyword, index) => {
                const existingKeyword = existingKeywords.find(k => k.keyword === newKeyword.keyword);
                if (existingKeyword) {
                    if (existingKeyword.search_volume_data) {
                        data.keywords[index].search_volume_data = existingKeyword.search_volume_data;
                    }
                    if (existingKeyword.serp_position_data) {
                        data.keywords[index].serp_position_data = existingKeyword.serp_position_data;
                    }
                }
            });
        }

        try {
            // Add timestamp for storage cleanup
            data.last_updated = new Date().toISOString();
            
            // Check data structure before saving
            const dataSize = JSON.stringify(data).length;
            console.log('KEYWORDS DATA BEFORE SAVE:', {
                cacheKey,
                dataSize: `${(dataSize / 1024).toFixed(2)} KB`,
                dataStructure: {
                    hasKeywords: !!data.keywords,
                    keywordsCount: data.keywords?.length || 0,
                    hasText: !!data.text,
                    textLength: data.text?.length || 0,
                    hasLanguage: !!data.language,
                    language: data.language,
                    lastUpdated: data.last_updated,
                    topLevelKeys: Object.keys(data)
                }
            });
            
            await chrome.storage.local.set({ [cacheKey]: data });
            console.log('KEYWORDS CACHE SAVE SUCCESS!');
            
            // Verify that data was actually saved
            const verifyCache = await chrome.storage.local.get([cacheKey]);
            console.log('KEYWORDS CACHE VERIFICATION:', {
                cacheKey,
                savedSuccessfully: !!verifyCache[cacheKey],
                savedKeywordsCount: verifyCache[cacheKey]?.keywords?.length || 0,
                allCacheKeys: Object.keys(verifyCache)
            });
        } catch (error) {
            console.error('KEYWORDS CACHE SAVE ERROR:', error);
            console.error('Error details:', {
                message: error.message,
                stack: error.stack,
                dataKeys: Object.keys(data || {}),
                cacheKey
            });
        }
        displayKeywords(data);

    } catch (error) {
        console.error('Keywords check failed:', error);
        keywordsContainer.innerHTML = '<p>Failed to load keywords. Please try again.</p>';
        
        // Clear keywords count in header on error
        const keywordsCountWrapper = document.getElementById('keywordsCountWrapper');
        if (keywordsCountWrapper) {
            keywordsCountWrapper.innerHTML = '';
        }
        
        // Recalculate height even for error state
        setTimeout(() => {
            const accordionContent = document.getElementById('keywordsAccordionContent');
            if (accordionContent) {
                accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
            }
        }, 100);
    } finally {
        isKeywordsCheckInProgress = false;
    }
}

function displayKeywords(data) {
    console.log('DISPLAY KEYWORDS DEBUG:', {
        hasData: !!data,
        hasKeywords: !!data.keywords,
        keywordsCount: data.keywords?.length || 0,
        hasText: !!data.text,
        hasLanguage: !!data.language
    });
    keywordsData = data.keywords || [];
    pageTextCache = data.text || '';
    keywordsLanguage = data.language || 'en';

    if (keywordsLanguage === 'ru') {
        selectedEngine = 'google'; // Changed from 'yandex' since it's disabled
        selectedCountry = 'ru';
    } else {
        selectedEngine = 'google';
        selectedCountry = 'us';
    }

    keywordSortConfig = { key: 'result_relevance_score', direction: 'desc' };
    keywordFilterText = '';
    isKeywordFilterActive = false;
    serpFilterText = '';
    isSerpFilterActive = false;
    expandedKeywordIndex = null;
    expandedSearchVolumeIndex = null; // Reset search volume expansion
    expandedSerpIndex = null; // Reset SERP table expansion
    expandedSerpSnippetIndex = null; // Reset SERP snippet expansion
    visibleKeywordsCount = 15; // Reset for pagination
    
    // Update keywords count in accordion header
    const keywordsCountWrapper = document.getElementById('keywordsCountWrapper');
    if (keywordsCountWrapper && keywordsData.length > 0) {
        const keywordsCountStr = `<span class="heading-count-tag">Keywords found<span class="heading-count-number">${keywordsData.length}</span></span>`;
        keywordsCountWrapper.innerHTML = keywordsCountStr;
    } else if (keywordsCountWrapper) {
        keywordsCountWrapper.innerHTML = '';
    }
    
    renderKeywordsUI();
    
    // Recalculate accordion height after rendering
    setTimeout(() => {
        const accordionContent = document.getElementById('keywordsAccordionContent');
        if (accordionContent && accordionContent.style.maxHeight) {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }
    }, 100);
    
    // Show refresh button after data is loaded
    const refreshButton = document.getElementById('keywordsRefreshIcon');
    if (refreshButton) {
        refreshButton.classList.remove('hidden');
    }
}

function updateKeywordRows() {
    const tbody = document.querySelector('.keywords-table tbody');
    if (!tbody) return;

    // Clean up any existing charts
    if (window.chartInstances) {
        window.chartInstances.forEach((chart, chartId) => {
            if (document.getElementById(chartId)) {
                try {
                    chart.destroy();
                } catch (e) {
                    console.log('Chart cleanup error:', e);
                }
            }
        });
        window.chartInstances.clear();
    }

    const isGoogleSelected = selectedEngine === 'google';

    const chartIconSvg = `<svg class="chart-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V10M18 20V4M6 20V16"/></svg>`;
    const tableIconSvg = `<svg class="table-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h4m6 0h10"/></svg>`;

    const filteredData = keywordFilterText ? keywordsData.filter(kw => kw.keyword.toLowerCase().includes(keywordFilterText.toLowerCase())) : [...keywordsData];

    filteredData.sort((a, b) => {
        let aValue, bValue;
        const key = keywordSortConfig.key;

        if (key.includes('.')) {
            const keys = key.split('.');
            if (keys[0] === 'search_volume_data' && keys[1] === 'search_volume') {
                // Special handling for search volume data
                const currentSVDataA = getCurrentSearchVolumeData(a);
                const currentSVDataB = getCurrentSearchVolumeData(b);
                aValue = currentSVDataA ? currentSVDataA.search_volume : 0;
                bValue = currentSVDataB ? currentSVDataB.search_volume : 0;
            } else {
                aValue = keys.reduce((obj, k) => obj && obj[k], a);
                bValue = keys.reduce((obj, k) => obj && obj[k], b);
            }
        } else {
            aValue = a[key];
            bValue = b[key];
        }

        aValue = aValue || 0;
        bValue = bValue || 0;

        if (typeof aValue === 'string') {
            return keywordSortConfig.direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
        }
        return keywordSortConfig.direction === 'asc' ? aValue - bValue : bValue - aValue;
    });

    const refreshIconSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="refresh-icon-cell"><path d="M23 4v6h-6"></path><path d="M1 20v-6h6"></path><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>`;
    const loadingSpinner = `<div class="search-volume-spinner"></div>`;
    let tableRowsHtml = '';

    const dataToShow = filteredData.slice(0, visibleKeywordsCount);

    dataToShow.forEach((keywordData, index) => {
        // Get relevance score and cos similarity based on selected type
        let relevanceScore = 0;
        let cosSimilarity = 0;
        
        switch (selectedRelevanceType) {
            case 'all_text':
                relevanceScore = keywordData.result_relevance_score || 0;
                cosSimilarity = keywordData.text_analysis?.cosine_similarity || 0;
                break;
            case 'title':
                relevanceScore = keywordData.title_analysis?.relevance_score || 0;
                cosSimilarity = keywordData.title_analysis?.cosine_similarity || 0;
                break;
            case 'h1':
                relevanceScore = keywordData.h1_analysis?.relevance_score || 0;
                cosSimilarity = keywordData.h1_analysis?.cosine_similarity || 0;
                break;
            case 'first_500':
                relevanceScore = keywordData.first_500_analysis?.relevance_score || 0;
                cosSimilarity = keywordData.first_500_analysis?.cosine_similarity || 0;
                break;
        }
        
        const exactMatches = keywordData.text_analysis?.exact_matches?.count || 0;
        const keyword = keywordData.keyword;
        
        let searchVolumeCell = '';
        if (isGoogleSelected) {
            const isLoading = searchVolumeRequests.has(keyword);
            const currentSVData = getCurrentSearchVolumeData(keywordData);
            const hasValidSearchVolume = currentSVData && 
                                       currentSVData.search_volume !== undefined &&
                                       currentSVData.search_volume !== null;
            
            if (isLoading) {
                searchVolumeCell = `<td class="search-volume-cell loading" data-keyword="${keyword}">${loadingSpinner}</td>`;
            } else if (hasValidSearchVolume) {
                const searchVolume = currentSVData.search_volume;
                const displayVolume = (searchVolume !== null && searchVolume !== undefined) ? searchVolume : 0;
                let searchVolumeContent = displayVolume.toLocaleString();

                if (searchVolume > 0) {
                    searchVolumeContent = `
                        <div class="search-volume-content">
                            <span>${searchVolumeContent}</span>
                            <span class="chart-icon-container">${chartIconSvg}</span>
                        </div>
                    `;
                }
                searchVolumeCell = `<td class="search-volume-cell clickable" data-keyword="${keyword}">${searchVolumeContent}</td>`;
            } else {
                // Check if we have data for other engine/country combinations
                const hasOtherData = keywordData.search_volume_data && Object.keys(keywordData.search_volume_data).length > 0;
                if (hasOtherData) {
                    // Show available regions count with detailed tooltip
                    const regionsCount = Object.keys(keywordData.search_volume_data).length;
                    const tooltip = showAvailableRegions(keyword, keywordData);
                    
                    searchVolumeCell = `<td class="search-volume-cell clickable" data-keyword="${keyword}" title="${tooltip}">${refreshIconSvg} (${regionsCount})</td>`;
                } else {
                    searchVolumeCell = `<td class="search-volume-cell clickable" data-keyword="${keyword}">${refreshIconSvg}</td>`;
                }
            }
        }

        // SERP Position cell
        let serpPositionCell = '';
        const isSerpLoading = serpPositionRequests.has(keyword);
        const currentSerpData = getCurrentSerpPositionData(keywordData);
        const hasValidSerpPosition = currentSerpData && currentSerpData.position !== undefined;
        
        if (isSerpLoading) {
            serpPositionCell = `<td class="serp-position-cell loading" data-keyword="${keyword}">${loadingSpinner}</td>`;
        } else if (hasValidSerpPosition) {
            const position = currentSerpData.position;
            const displayPosition = position !== null ? position : '100+';
            let positionClass = '';
            
            if (position !== null) {
                if (position <= 3) positionClass = 'position-blue';
                else if (position <= 10) positionClass = 'position-green';
                else if (position <= 20) positionClass = 'position-yellow';
                else positionClass = 'position-white';
            }
            
            // Check if we have organic results to show table
            const hasOrganicResults = currentSerpData.organic_results && currentSerpData.organic_results.length > 0;
            const hasHigherUrls = currentSerpData.has_higher_urls || false;
            
            // Warning icon SVG for higher positioned URLs
            const warningIconSvg = `<svg class="warning-icon" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>`;
            
            let serpPositionContent = `<span class="position-value ${positionClass}">${displayPosition}</span>`;
            
            if (hasOrganicResults) {
                const warningIcon = hasHigherUrls ? `<span class="warning-icon-container" title="Есть URL домена выше по позиции">${warningIconSvg}</span>` : '';
                serpPositionContent = `
                    <div class="serp-position-content">
                        <span class="position-value ${positionClass}">${displayPosition}</span>
                        ${warningIcon}
                        <span class="table-icon-container">${tableIconSvg}</span>
                    </div>
                `;
            }
            
            serpPositionCell = `<td class="serp-position-cell ${hasOrganicResults ? 'clickable' : ''}" data-keyword="${keyword}">${serpPositionContent}</td>`;
        } else {
            // Check if we have data for other engine/country combinations
            const hasOtherSerpData = keywordData.serp_position_data && Object.keys(keywordData.serp_position_data).length > 0;
            if (hasOtherSerpData) {
                const regionsCount = Object.keys(keywordData.serp_position_data).length;
                serpPositionCell = `<td class="serp-position-cell clickable" data-keyword="${keyword}" title="Click to check position for current settings">${refreshIconSvg} (${regionsCount})</td>`;
            } else {
                serpPositionCell = `<td class="serp-position-cell clickable" data-keyword="${keyword}" title="Click to check SERP position">${refreshIconSvg}</td>`;
            }
        }

        tableRowsHtml += `
            <tr class="keyword-data-row ${index === expandedKeywordIndex ? 'expanded' : ''}" data-keyword-index="${index}">
                <td class="keyword-cell">
                    <span class="keyword-text">${keywordData.keyword}</span>
                    <button class="copy-keyword-btn" data-keyword="${keywordData.keyword}" title="Копировать ключевое слово">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2 2v1"></path>
                        </svg>
                    </button>
                </td>
                <td>${(relevanceScore * 100).toFixed(0)}%</td>
                <td>${(cosSimilarity * 100).toFixed(0)}%</td>
                <td>${exactMatches}</td>
                ${searchVolumeCell}
                ${serpPositionCell}
            </tr>
        `;
        if (index === expandedKeywordIndex) {
            tableRowsHtml += createKeywordDetailsRow(keywordData);
        }
        
        // Add search volume chart row if expanded and has valid data
        if (index === expandedSearchVolumeIndex && isSearchVolumeDataValid(keywordData)) {
            const currentSVData = getCurrentSearchVolumeData(keywordData);
            if (currentSVData && currentSVData.monthly_searches) {
                tableRowsHtml += createSearchVolumeChartRow(keywordData);
            }
        }
        
        // Add SERP results table row if expanded and has valid data
        if (index === expandedSerpIndex && isSerpPositionDataValid(keywordData)) {
            const currentSerpData = getCurrentSerpPositionData(keywordData);
            if (currentSerpData && currentSerpData.organic_results) {
                tableRowsHtml += createSerpResultsRow(keywordData);
            }
        }
    });

    if (filteredData.length > visibleKeywordsCount) {
        const colspan = isGoogleSelected ? 6 : 5;
        tableRowsHtml += `
            <tr class="show-more-keywords-row">
                <td colspan="${colspan}">
                    <button class="show-more-keywords-btn">Show More</button>
                </td>
            </tr>
        `;
    }

    tbody.innerHTML = tableRowsHtml;
}

function renderKeywordsUI() {
    const keywordsContainer = document.getElementById('keywordsContainer');
    if (!keywordsContainer) {
        return;
    }

    const isGoogleSelected = selectedEngine === 'google';

    function getSortIndicator(key) {
        if (keywordSortConfig.key === key) {
            return `<span class="sort-indicator">${keywordSortConfig.direction === 'asc' ? '▲' : '▼'}</span>`;
        }
        return '';
    }
    
    const searchIconSvg = `<svg class="keyword-search-icon" width="14" height="14" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35"/></svg>`;

    // --- Build Selectors ---
    const currentEngine = engineIcons[selectedEngine];
    const currentCountry = countries.find(c => c.code === selectedCountry);
    
    const engineOptions = Object.keys(engineIcons).map(key => {
        const isDisabled = key === 'yandex';
        const comingSoonText = isDisabled ? ' - Coming Soon' : '';
        const disabledClass = isDisabled ? ' disabled' : '';
        return `
            <li class="selector-option${disabledClass}" data-value="${key}">
                ${engineIcons[key]} <span>${key.charAt(0).toUpperCase() + key.slice(1)}${comingSoonText}</span>
            </li>`;
    }).join('');

    const countryOptions = countries.map(c => `
        <li class="selector-option" data-value="${c.code}">
            <span class="selector-flag">${c.flag}</span> <span>${c.name}</span>
        </li>`).join('');

    // Relevance score options
    const relevanceOptions = [
        { value: 'all_text', label: 'Relevant Score by All text' },
        { value: 'title', label: 'Relevant Score by Title' },
        { value: 'h1', label: 'Relevant Score by H1' },
        { value: 'first_500', label: 'Relevant Score by First 500 Characters' }
    ];

    const currentRelevanceOption = relevanceOptions.find(opt => opt.value === selectedRelevanceType);
    const relevanceOptionsHtml = relevanceOptions.map(option => `
        <li class="selector-option" data-value="${option.value}">
            <span>${option.label}</span>
        </li>`).join('');

    const controlsHtml = `
        <div class="keywords-controls">
            <div class="custom-selector" id="relevanceSelectorWrapper">
                <div class="selector-display">
                    <span>${currentRelevanceOption.label}</span> <span class="selector-arrow">▼</span>
                </div>
                <ul class="selector-dropdown">${relevanceOptionsHtml}</ul>
            </div>
            <div class="custom-selector" id="engineSelectorWrapper">
                <div class="selector-display">${currentEngine} <span>${selectedEngine.charAt(0).toUpperCase() + selectedEngine.slice(1)}</span> <span class="selector-arrow">▼</span></div>
                <ul class="selector-dropdown">${engineOptions}</ul>
            </div>
            <div class="custom-selector" id="countrySelectorWrapper">
                <div class="selector-display">
                    <span class="selector-flag">${currentCountry.flag}</span> <span>${currentCountry.name}</span> <span class="selector-arrow">▼</span>
                </div>
                <div class="selector-dropdown">
                    <input type="text" class="country-search-input" placeholder="Search country...">
                    <ul class="selector-options-list">${countryOptions}</ul>
                </div>
            </div>
        </div>
    `;

    let keywordHeaderContent;
    if (isKeywordFilterActive) {
        const clearIconHtml = keywordFilterText ? 
            `<span id="clearKeywordFilter" class="clear-filter-icon">&times;</span>` : '';
        keywordHeaderContent = `
            <div class="keyword-filter-container">
                <input type="text" id="keywordFilterInput" placeholder="Filter..." value="${keywordFilterText}" autocomplete="off">
                ${clearIconHtml}
            </div>`;
    } else {
        keywordHeaderContent = `
            <div class="header-content-wrapper">
                <span>Keyword</span>
            </div>
            ${searchIconSvg}`;
    }

    const tableHtml = `
        <table class="facts-table keywords-table">
            <thead>
                <tr>
                    <th class="keyword-column" id="keywordHeaderTh">
                        <div class="keyword-header-content-flex">
                            ${keywordHeaderContent}
                        </div>
                    </th>
                    <th data-sort-key="result_relevance_score" class="sortable-header">Relevance Score ${getSortIndicator('result_relevance_score')}</th>
                    <th data-sort-key="text_analysis.cosine_similarity" class="sortable-header">Cos Similarity ${getSortIndicator('text_analysis.cosine_similarity')}</th>
                    <th data-sort-key="text_analysis.exact_matches.count" class="sortable-header">Exact Matches ${getSortIndicator('text_analysis.exact_matches.count')}</th>
                    ${isGoogleSelected ? '<th data-sort-key="search_volume_data.search_volume" class="sortable-header">Search Volume ' + getSortIndicator('search_volume_data.search_volume') + '</th>' : ''}
                    <th>Position SERP</th>
                </tr>
            </thead>
            <tbody></tbody>
        </table>`;

    keywordsContainer.innerHTML = controlsHtml + tableHtml;

    // Add CSV download button to keywords-controls
    const keywordsControls = keywordsContainer.querySelector('.keywords-controls');
    if (keywordsControls) {
        const csvButton = document.createElement('button');
        csvButton.className = 'keywords-download-button';
        csvButton.id = 'keywordsDownloadBtn';
        csvButton.title = 'Скачать таблицу в формате CSV';
        csvButton.innerHTML = `
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M7 10L12 15L17 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M12 15V3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            CSV
        `;
        csvButton.addEventListener('click', handleKeywordsDownload);
        keywordsControls.appendChild(csvButton);
    }

    updateKeywordRows(); // Initial row population

    // --- Attach Listeners ---
    document.querySelectorAll('.sortable-header').forEach(header => {
        if (header.id !== 'keywordHeaderTh') {
            header.addEventListener('click', handleSortClick);
        }
    });

    // Custom Selectors Logic
    const engineSelectorWrapper = document.getElementById('engineSelectorWrapper');
    const countrySelectorWrapper = document.getElementById('countrySelectorWrapper');
    const relevanceSelectorWrapper = document.getElementById('relevanceSelectorWrapper');

    document.addEventListener('click', (e) => {
        if (!engineSelectorWrapper.contains(e.target)) engineSelectorWrapper.classList.remove('open');
        if (!countrySelectorWrapper.contains(e.target)) countrySelectorWrapper.classList.remove('open');
        if (!relevanceSelectorWrapper.contains(e.target)) relevanceSelectorWrapper.classList.remove('open');
    });

    // Add delegated event listeners for SERP filter input
    document.addEventListener('input', (e) => {
        if (e.target.id === 'serpFilterInput') {
            const cursorPosition = e.target.selectionStart;
            serpFilterText = e.target.value;
            updateKeywordRows();
            
            // Restore focus and cursor position after re-render
            setTimeout(() => {
                const serpFilterInput = document.getElementById('serpFilterInput');
                if (serpFilterInput) {
                    serpFilterInput.focus();
                    serpFilterInput.setSelectionRange(cursorPosition, cursorPosition);
                    
                    // Add a temporary attribute to prevent blur during active typing
                    serpFilterInput.setAttribute('data-typing', 'true');
                    setTimeout(() => {
                        serpFilterInput.removeAttribute('data-typing');
                    }, 200);
                }
            }, 0);
            
            // Add or remove clear icon after re-render
            setTimeout(() => {
                const clearIcon = document.getElementById('clearSerpFilter');
                const serpFilterInput = document.getElementById('serpFilterInput');
                if (serpFilterText && !clearIcon && serpFilterInput) {
                    const newClearIcon = document.createElement('span');
                    newClearIcon.id = 'clearSerpFilter';
                    newClearIcon.className = 'clear-filter-icon';
                    newClearIcon.innerHTML = '&times;';
                    serpFilterInput.parentElement.appendChild(newClearIcon);
                } else if (!serpFilterText && clearIcon) {
                    clearIcon.remove();
                }
            }, 0);
        }
    });
    
    document.addEventListener('blur', (e) => {
        if (e.target.id === 'serpFilterInput') {
            // Use setTimeout to allow other events to process first
            setTimeout(() => {
                // Only deactivate if the input still exists and is still empty
                const currentSerpInput = document.getElementById('serpFilterInput');
                if (!serpFilterText && currentSerpInput && !currentSerpInput.matches(':focus') && !currentSerpInput.hasAttribute('data-typing')) {
                    console.log('SERP filter deactivated via blur');
                    isSerpFilterActive = false;
                    updateKeywordRows();
                } else if (currentSerpInput && (currentSerpInput.matches(':focus') || currentSerpInput.hasAttribute('data-typing'))) {
                    console.log('SERP filter blur prevented - user is actively typing');
                }
            }, 100);
        }
    }, true);

    engineSelectorWrapper.querySelector('.selector-display').addEventListener('click', () => {
        countrySelectorWrapper.classList.remove('open');
        relevanceSelectorWrapper.classList.remove('open');
        engineSelectorWrapper.classList.toggle('open');
    });

    countrySelectorWrapper.querySelector('.selector-display').addEventListener('click', () => {
        engineSelectorWrapper.classList.remove('open');
        relevanceSelectorWrapper.classList.remove('open');
        countrySelectorWrapper.classList.toggle('open');
        countrySelectorWrapper.querySelector('.country-search-input').focus();
    });

    relevanceSelectorWrapper.querySelector('.selector-display').addEventListener('click', () => {
        engineSelectorWrapper.classList.remove('open');
        countrySelectorWrapper.classList.remove('open');
        relevanceSelectorWrapper.classList.toggle('open');
    });

    engineSelectorWrapper.querySelectorAll('.selector-option').forEach(option => {
        option.addEventListener('click', () => {
            // Prevent selection of disabled options (yandex)
            if (option.classList.contains('disabled')) {
                return;
            }
            selectedEngine = option.dataset.value;
            engineSelectorWrapper.classList.remove('open');
            renderKeywordsUI(); // Re-render to update display
        });
    });

    countrySelectorWrapper.querySelectorAll('.selector-option').forEach(option => {
        option.addEventListener('click', () => {
            selectedCountry = option.dataset.value;
            countrySelectorWrapper.classList.remove('open');
            renderKeywordsUI(); // Re-render to update display
        });
    });

    relevanceSelectorWrapper.querySelectorAll('.selector-option').forEach(option => {
        option.addEventListener('click', () => {
            selectedRelevanceType = option.dataset.value;
            
            // Update sort config to sort by new relevance score field
            switch (selectedRelevanceType) {
                case 'all_text':
                    keywordSortConfig.key = 'result_relevance_score';
                    break;
                case 'title':
                    keywordSortConfig.key = 'title_analysis.relevance_score';
                    break;
                case 'h1':
                    keywordSortConfig.key = 'h1_analysis.relevance_score';
                    break;
                case 'first_500':
                    keywordSortConfig.key = 'first_500_analysis.relevance_score';
                    break;
            }
            keywordSortConfig.direction = 'desc'; // Always sort by descending
            
            relevanceSelectorWrapper.classList.remove('open');
            renderKeywordsUI(); // Re-render to update display
        });
    });
    
    countrySelectorWrapper.querySelector('.country-search-input').addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        countrySelectorWrapper.querySelectorAll('.selector-option').forEach(option => {
            const countryName = option.textContent.toLowerCase();
            option.style.display = countryName.includes(searchTerm) ? '' : 'none';
        });
    });

    document.querySelector('.keywords-table tbody').addEventListener('click', (e) => {
        // Handle SERP refresh button clicks
        const serpRefreshBtn = e.target.closest('.serp-refresh-btn');
        if (serpRefreshBtn) {
            e.preventDefault();
            e.stopPropagation();
            const keyword = serpRefreshBtn.dataset.keyword;
            if (keyword && !serpPositionRequests.has(keyword)) {
                // Reset expanded SERP to show loading state
                expandedSerpSnippetIndex = null;
                handleSerpPositionRequest(keyword, true); // Force refresh = true
            }
            return;
        }

        // Handle SERP CSV export button clicks
        const serpCsvBtn = e.target.closest('.serp-csv-btn');
        if (serpCsvBtn) {
            e.preventDefault();
            e.stopPropagation();
            const keyword = serpCsvBtn.dataset.keyword;
            if (keyword) {
                exportSerpToCsv(keyword);
            }
            return;
        }

        // Handle copy keyword button clicks
        const copyBtn = e.target.closest('.copy-keyword-btn');
        if (copyBtn) {
            console.log('Copy button clicked:', copyBtn); // Debug log
            e.preventDefault(); // Prevent default behavior
            e.stopPropagation(); // Prevent row click
            const keyword = copyBtn.dataset.keyword;
            console.log('Keyword to copy:', keyword); // Debug log
            if (keyword) {
                copyToClipboard(keyword);
            }
            return;
        }

        // Handle search volume cell clicks
        const searchVolumeCell = e.target.closest('.search-volume-cell');
        if (searchVolumeCell && !searchVolumeCell.classList.contains('loading')) {
            const keyword = searchVolumeCell.dataset.keyword;
            if (keyword && selectedEngine === 'google') {
                const hasData = searchVolumeCell.classList.contains('clickable') && !searchVolumeCell.querySelector('.refresh-icon-cell');
                
                if (hasData) {
                    // Toggle search volume chart display only
                    const row = searchVolumeCell.closest('tr');
                    const keywordIndex = parseInt(row.dataset.keywordIndex, 10);
                    
                    if (expandedSearchVolumeIndex === keywordIndex) {
                        expandedSearchVolumeIndex = null;
                    } else {
                        expandedSearchVolumeIndex = keywordIndex;
                        expandedKeywordIndex = null; // Hide keyword details when showing search volume
                        expandedSerpIndex = null; // Hide SERP table when showing search volume
                        expandedSerpSnippetIndex = null; // Hide SERP snippet when showing search volume
                    }
                    updateKeywordRows();
                    
                    // Recalculate accordion height
                    const accordionContent = document.getElementById('keywordsAccordionContent');
                    if (accordionContent && accordionContent.style.maxHeight) {
                        setTimeout(() => {
                            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                        }, 50);
                    }
                } else {
                    // Request search volume data
                    handleSearchVolumeRequest(keyword);
                }
            }
            return;
        }

        // Handle SERP position cell clicks
        const serpPositionCell = e.target.closest('.serp-position-cell');
        if (serpPositionCell && !serpPositionCell.classList.contains('loading')) {
            const keyword = serpPositionCell.dataset.keyword;
            if (keyword && selectedEngine === 'google') {
                const hasClickableIcon = serpPositionCell.classList.contains('clickable');
                const keywordData = keywordsData.find(kw => kw.keyword === keyword);
                const hasSerpData = keywordData && isSerpPositionDataValid(keywordData);
                
                if (hasSerpData) {
                    // Toggle SERP results table display
                    const row = serpPositionCell.closest('tr');
                    const keywordIndex = parseInt(row.dataset.keywordIndex, 10);
                    
                    if (expandedSerpIndex === keywordIndex) {
                        expandedSerpIndex = null;
                    } else {
                        expandedSerpIndex = keywordIndex;
                        expandedKeywordIndex = null; // Hide keyword details when showing SERP
                        expandedSearchVolumeIndex = null; // Hide search volume chart when showing SERP
                        expandedSerpSnippetIndex = null; // Reset SERP snippet when showing new SERP table
                    }
                    updateKeywordRows();
                    
                    // Recalculate accordion height
                    const accordionContent = document.getElementById('keywordsAccordionContent');
                    if (accordionContent && accordionContent.style.maxHeight) {
                        setTimeout(() => {
                            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                        }, 50);
                    }
                } else if (hasClickableIcon) {
                    // Request SERP position data (force refresh when user clicks icon)
                    handleSerpPositionRequest(keyword, true);
                }
            }
            return;
        }

        // Handle show more button in text content
        const showMoreBtn = e.target.closest('.show-more-btn');
        if (showMoreBtn) {
            const textContentDiv = showMoreBtn.closest('.details-text-content');
            if (!textContentDiv) return;

            const snippet = textContentDiv.querySelector('.text-snippet');
            const full = textContentDiv.querySelector('.text-full');

            if (snippet && full) {
                const isHidden = full.style.display === 'none';
                snippet.style.display = isHidden ? 'none' : 'block';
                full.style.display = isHidden ? 'block' : 'none';
                showMoreBtn.textContent = isHidden ? 'Show less' : 'Show more';

                const accordionContent = document.getElementById('keywordsAccordionContent');
                if (accordionContent && accordionContent.style.maxHeight) {
                    setTimeout(() => {
                        accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                    }, 50);
                }
            }
            return;
        }

        // Handle show more keywords button
        const showMoreKeywordsBtn = e.target.closest('.show-more-keywords-btn');
        if(showMoreKeywordsBtn) {
            visibleKeywordsCount += 15;
            updateKeywordRows();

            // Recalculate accordion height after adding new rows
            const accordionContent = document.getElementById('keywordsAccordionContent');
            if (accordionContent && accordionContent.style.maxHeight) {
                setTimeout(() => {
                    accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                }, 50);
            }
            return;
        }

        // Handle SERP filter functionality
        const serpWebsiteHeader = e.target.closest('#serpWebsiteHeaderTh');
        if (serpWebsiteHeader) {
            if (e.target.id === 'serpFilterInput' || e.target.id === 'clearSerpFilter') {
                if (e.target.id === 'clearSerpFilter') {
                    console.log('SERP filter cleared via X button');
                    clearSerpFilter();
                }
                return;
            }
            if (!isSerpFilterActive) {
                console.log('Activating SERP filter');
                isSerpFilterActive = true;
                updateKeywordRows();
                
                // Focus the input after it's created
                setTimeout(() => {
                    const serpFilterInput = document.getElementById('serpFilterInput');
                    if (serpFilterInput) {
                        serpFilterInput.focus();
                    }
                }, 10);
            }
            return;
        }

        // Handle SERP filter input
        if (e.target.id === 'serpFilterInput') {
            return; // Let the input handle its own events
        }

        // Handle Ahrefs metrics refresh buttons
        const ahrefsBtn = e.target.closest('.serp-metric-refresh-btn');
        if (ahrefsBtn) {
            e.preventDefault();
            e.stopPropagation();
            
            const url = ahrefsBtn.dataset.url;
            const metric = ahrefsBtn.dataset.metric;
            
            if (url && metric && !ahrefsRequests.has(url)) {
                console.log('Ahrefs request:', { url, metric });
                handleAhrefsRequest(url, metric);
            }
            return;
        }

        // Handle Ahrefs load/refresh buttons in snippet
        const ahrefsLoadBtn = e.target.closest('.ahrefs-load-btn') || e.target.closest('.ahrefs-refresh-btn') || e.target.closest('.ahrefs-refresh-btn-circle');
        if (ahrefsLoadBtn) {
            e.preventDefault();
            e.stopPropagation();
            
            const url = ahrefsLoadBtn.dataset.url;
            
            if (url && !ahrefsRequests.has(url)) {
                console.log('Ahrefs snippet request:', { url });
                handleAhrefsRequest(url, 'all');
            }
            return;
        }

        // Handle SERP result row clicks to show/hide snippets
        const serpResultRow = e.target.closest('.serp-result-row');
        if (serpResultRow && !e.target.closest('.serp-link-icon')) {
            e.preventDefault(); // Prevent default browser behavior
            e.stopPropagation(); // Prevent other handlers
            
            const serpIndex = parseInt(serpResultRow.dataset.serpIndex, 10);
            const keyword = serpResultRow.dataset.keyword;
            
            // Find the current SERP data to get the result for snippet creation
            const keywordData = keywordsData.find(kd => kd.keyword === keyword);
            if (!keywordData) return;
            
            const currentSerpData = getCurrentSerpPositionData(keywordData);
            if (!currentSerpData || !currentSerpData.organic_results) return;
            
            const result = currentSerpData.organic_results[serpIndex];
            if (!result) return;
            
            // Check if snippet is already shown
            const existingSnippet = serpResultRow.nextElementSibling;
            const isSnippetRow = existingSnippet && existingSnippet.classList.contains('serp-snippet-row');
            
            if (isSnippetRow) {
                // Remove existing snippet
                existingSnippet.remove();
                expandedSerpSnippetIndex = null;
            } else {
                // Remove any other open snippets in this table first
                const serpTable = serpResultRow.closest('.serp-results-table');
                const existingSnippets = serpTable.querySelectorAll('.serp-snippet-row');
                existingSnippets.forEach(snippet => snippet.remove());
                
                // Add new snippet right after the clicked row
                const snippetHtml = createSerpSnippetRow(result, serpIndex);
                serpResultRow.insertAdjacentHTML('afterend', snippetHtml);
                expandedSerpSnippetIndex = serpIndex;
            }
            
            // Recalculate accordion height
            const accordionContent = document.getElementById('keywordsAccordionContent');
            if (accordionContent && accordionContent.style.maxHeight) {
                setTimeout(() => {
                    accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                }, 10);
            }
            return;
        }

        // Handle keyword row clicks (for details expansion) - exclude search volume cell
        const row = e.target.closest('.keyword-data-row');
        if (row && !e.target.closest('.search-volume-cell')) {
            const index = parseInt(row.dataset.keywordIndex, 10);
            if (expandedKeywordIndex === index) {
                expandedKeywordIndex = null;
            } else {
                expandedKeywordIndex = index;
                expandedSearchVolumeIndex = null; // Hide search volume chart when showing keyword details
                expandedSerpIndex = null; // Hide SERP table when showing keyword details
                expandedSerpSnippetIndex = null; // Hide SERP snippet when showing keyword details
            }
            updateKeywordRows();

            // Recalculate accordion height
            const accordionContent = document.getElementById('keywordsAccordionContent');
            if (accordionContent && accordionContent.style.maxHeight) {
                setTimeout(() => {
                    accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                }, 50);
            }
        }
    });

    const keywordHeaderTh = document.getElementById('keywordHeaderTh');
    if (keywordHeaderTh) {
        keywordHeaderTh.addEventListener('click', (e) => {
            if (e.target.id === 'keywordFilterInput' || e.target.id === 'clearKeywordFilter') {
                return;
            }
            if (!isKeywordFilterActive) {
                isKeywordFilterActive = true;
                renderKeywordsUI();
            }
        });
    }

    const keywordFilterInput = document.getElementById('keywordFilterInput');
    if (keywordFilterInput) {
        keywordFilterInput.focus();
        
        keywordFilterInput.addEventListener('input', (e) => {
            keywordFilterText = e.target.value;
            updateKeywordRows();
            
            // Toggle clear icon based on input
            const clearIcon = document.getElementById('clearKeywordFilter');
            if (keywordFilterText && !clearIcon) {
                const newClearIcon = document.createElement('span');
                newClearIcon.id = 'clearKeywordFilter';
                newClearIcon.className = 'clear-filter-icon';
                newClearIcon.innerHTML = '&times;';
                keywordFilterInput.parentElement.appendChild(newClearIcon);
                newClearIcon.addEventListener('click', clearFilter);
            } else if (!keywordFilterText && clearIcon) {
                clearIcon.remove();
            }
        });

        keywordFilterInput.addEventListener('blur', () => {
            if (!keywordFilterText) {
                isKeywordFilterActive = false;
                renderKeywordsUI();
            }
        });
    }

    const clearIcon = document.getElementById('clearKeywordFilter');
    if (clearIcon) {
        clearIcon.addEventListener('click', clearFilter);
    }

    function clearFilter() {
        keywordFilterText = '';
        isKeywordFilterActive = false;
        // Don't clear SERP filter when clearing keywords filter
        // serpFilterText = '';
        // isSerpFilterActive = false;
        renderKeywordsUI();
    }



    // Recalculate accordion height after UI is fully rendered
    setTimeout(() => {
        const accordionContent = document.getElementById('keywordsAccordionContent');
        if (accordionContent) {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }
    }, 50);
}

function handleSortClick(e) {
    if (e.target.tagName === 'INPUT') return;
    
    const header = e.currentTarget;
    const newSortKey = header.dataset.sortKey;
    
    if (!newSortKey) return;
    
    if (keywordSortConfig.key === newSortKey) {
        keywordSortConfig.direction = keywordSortConfig.direction === 'asc' ? 'desc' : 'asc';
    } else {
        keywordSortConfig.key = newSortKey;
        keywordSortConfig.direction = 'desc';
    }
    renderKeywordsUI();
}

function createKeywordDetailsRow(keywordData) {
    const metadata = getMetadataCache();
    const pageTitle = metadata?.title || '';
    const pageDescription = metadata?.description || '';
    const pageH1 = metadata?.headings?.find(h => h.tag === 'H1')?.text || '';
    const first500Chars = pageTextCache.substring(0, 500);
    const isGoogleSelected = selectedEngine === 'google';
    const colspan = isGoogleSelected ? 6 : 5;

    const getScoreColorClass = (score) => {
        if (score > 0.8) return 'score-green';
        if (score >= 0.4) return 'score-yellow';
        return 'score-red';
    };

    const highlight = (text, matches) => {
        if (!text || !matches || !matches.length) return keywordsEscapeHtml(text || '');
    
        const sortedMatches = [...matches].sort((a, b) => a.start_position - b.start_position);
        
        let result = '';
        let lastIndex = 0;
        
        sortedMatches.forEach(match => {
            if (match.start_position > lastIndex) {
                result += keywordsEscapeHtml(text.substring(lastIndex, match.start_position));
            }
            result += `<mark>${keywordsEscapeHtml(text.substring(match.start_position, match.end_position))}</mark>`;
            lastIndex = match.end_position;
        });
        
        if (lastIndex < text.length) {
            result += keywordsEscapeHtml(text.substring(lastIndex));
        }
        
        return result;
    };
    
    const buildSection = (title, analysisData, text) => {
        if (!analysisData || !text) return '';

        const relevanceScore = analysisData.relevance_score || 0;
        const embeddingScore = analysisData.embedding_similarity || 0;
        const cosineScore = analysisData.cosine_similarity || 0;

        const relevanceClass = getScoreColorClass(relevanceScore);
        const embeddingClass = getScoreColorClass(embeddingScore);

        let textContentHtml;
        const isFullTextSection = title === 'Full Text';

        if (isFullTextSection && text.length > 600) {
            const snippetText = keywordsEscapeHtml(text.substring(0, 600));
            const fullHighlightedText = highlight(text, analysisData.exact_matches?.matches);
            textContentHtml = `
                <div class="details-text-content">
                    <div class="text-snippet">${snippetText}...</div>
                    <div class="text-full" style="display: none;">${fullHighlightedText}</div>
                    <button class="show-more-btn">Show more</button>
                </div>
            `;
        } else {
            const highlightedText = highlight(text, analysisData.exact_matches?.matches);
            textContentHtml = `<div class="details-text-content">${highlightedText}</div>`;
        }

        return `
            <div class="keyword-details-section">
                <div class="details-section-header">${title}</div>
                <div class="details-section-body">
                    ${textContentHtml}
                    <div class="details-metrics">
                        <div class="stat-item">
                            <div class="stat-value ${relevanceClass}">${(relevanceScore * 100).toFixed(0)}%</div>
                            <div class="stat-label">Relevance</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value ${embeddingClass}">${(embeddingScore * 100).toFixed(0)}%</div>
                            <div class="stat-label">Embedding</div>
                        </div>
                        <div class="stat-item">
                            <div class="stat-value">${(cosineScore * 100).toFixed(0)}%</div>
                            <div class="stat-label">Cosine</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    };

    const titleSection = buildSection('Title', keywordData.title_analysis, pageTitle);
    const descriptionSection = buildSection('Description', keywordData.description_analysis, pageDescription);
    const h1Section = buildSection('H1', keywordData.h1_analysis, pageH1);
    const first500Section = buildSection('First 500 Chars', keywordData.first_500_analysis, first500Chars);
    const fullTextSection = buildSection('Full Text', keywordData.text_analysis, pageTextCache);

    return `
        <tr class="keyword-details-row">
            <td colspan="${colspan}">
                <div class="keyword-details-content">
                    <div class="keyword-details-title">Relevance Score: <b>${keywordData.keyword}</b></div>
                    ${titleSection}
                    ${descriptionSection}
                    ${h1Section}
                    ${first500Section}
                    ${fullTextSection}
                </div>
            </td>
        </tr>
    `;
}

async function handleSearchVolumeRequest(keyword) {
    if (searchVolumeRequests.has(keyword) || selectedEngine !== 'google') {
        return;
    }

    // Check if we already have valid data for current settings
    const keywordData = keywordsData.find(kw => kw.keyword === keyword);
    if (keywordData && isSearchVolumeDataValid(keywordData)) {
        return;
    }

    searchVolumeRequests.add(keyword);
    
    try {
        updateKeywordRows(); // Show loading state

        // Calculate date_from (24 months ago) 
        const now = new Date();
        const dateFrom = new Date(now.getFullYear() - 2, now.getMonth(), now.getDate());
        const dateFromStr = dateFrom.toISOString().split('T')[0];

        // Get location name from selected country
        const selectedCountryData = countries.find(c => c.code === selectedCountry);
        const locationName = selectedCountryData ? selectedCountryData.name : 'United States';

                    const userId = await keywordsGetUserId();
        const requestBody = {
            items: [{
                keywords: [keyword],
                language_code: keywordsLanguage,
                date_from: dateFromStr,
                location_name: locationName,
                include_adult_keywords: true
            }],
            url: "string",
            user_id: userId
        };

        const sessSv = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        const tokenSv = sessSv && sessSv.access_token ? sessSv.access_token : null;
        const response = await fetch('https://chrome-external-api.onrender.com/dataforseo/google-ads/search-volume/live', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'Content-Type': 'application/json',
                ...(tokenSv ? { 'Authorization': `Bearer ${tokenSv}` } : {})
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        
        if (data.tasks && data.tasks[0] && data.tasks[0].result && data.tasks[0].result[0]) {
            const resultData = data.tasks[0].result[0];
            
            // Update keyword data with search volume - add safety checks
            const keywordIndex = keywordsData.findIndex(kw => kw.keyword === keyword);
            if (keywordIndex !== -1 && keywordsData[keywordIndex]) {
                // Initialize search_volume_data as object if it doesn't exist or is in old format
                if (!keywordsData[keywordIndex].search_volume_data || 
                    typeof keywordsData[keywordIndex].search_volume_data !== 'object' ||
                    keywordsData[keywordIndex].search_volume_data.hasOwnProperty('search_volume')) {
                    keywordsData[keywordIndex].search_volume_data = {};
                }
                
                // Create key for current engine-country combination
                const dataKey = `${selectedEngine}_${selectedCountry}`;
                
                keywordsData[keywordIndex].search_volume_data[dataKey] = {
                    search_volume: resultData.search_volume || 0,
                    competition: resultData.competition || 'N/A',
                    competition_index: resultData.competition_index || 0,
                    cpc: resultData.cpc || 0,
                    monthly_searches: resultData.monthly_searches || [],
                    engine: selectedEngine,
                    country: selectedCountry,
                    updated_at: new Date().toISOString()
                };
            }

            // Update cache with safety checks
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab?.url) {
                const cacheKey = `keywords_${tab.url}`;
                const cachedData = await chrome.storage.local.get([cacheKey]);
                if (cachedData[cacheKey] && cachedData[cacheKey].keywords) {
                    const updatedCache = { ...cachedData[cacheKey] };
                    const cachedKeywordIndex = updatedCache.keywords.findIndex(kw => kw.keyword === keyword);
                    if (cachedKeywordIndex !== -1 && keywordIndex !== -1 && keywordsData[keywordIndex]) {
                        updatedCache.keywords[cachedKeywordIndex].search_volume_data = keywordsData[keywordIndex].search_volume_data;
                        // Add timestamp for storage cleanup
                        updatedCache.last_updated = new Date().toISOString();
                        await chrome.storage.local.set({ [cacheKey]: updatedCache });
                    }
                }
            }
        }

    } catch (error) {
        console.error('Search volume request failed:', error);
        // Could show error state in UI
    } finally {
        searchVolumeRequests.delete(keyword);
        
        // Add a small delay to prevent race conditions
        setTimeout(() => {
            updateKeywordRows(); // Update UI with results or remove loading state
            
            // Recalculate accordion height
            const accordionContent = document.getElementById('keywordsAccordionContent');
            if (accordionContent && accordionContent.style.maxHeight) {
                setTimeout(() => {
                    accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                }, 50);
            }
        }, 100);
    }
}

async function handleSerpPositionRequest(keyword, forceRefresh = false) {
    if (serpPositionRequests.has(keyword) || selectedEngine !== 'google') {
        return;
    }

    // Check if we already have valid data for current settings (skip if force refresh)
    if (!forceRefresh) {
        const keywordData = keywordsData.find(kw => kw.keyword === keyword);
        if (keywordData && isSerpPositionDataValid(keywordData)) {
            return;
        }
    }

    serpPositionRequests.add(keyword);
    
    try {
        updateKeywordRows(); // Show loading state

        // Get current tab URL
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.url) {
            throw new Error('Unable to get current page URL');
        }

        // Get location name from selected country
        const selectedCountryData = countries.find(c => c.code === selectedCountry);
        const locationName = selectedCountryData ? selectedCountryData.name : 'United States';

        const userId = await keywordsGetUserId();
        keywordsLogApiUsage('dataforseo/serp/google/organic/live/advanced', userId);
        
        const requestBody = {
            items: [{
                keyword: keyword,
                language_code: keywordsLanguage,
                location_name: locationName
            }],
            url: tab.url,
            user_id: userId
        };

        const sessSerp = await new Promise((resolve)=>chrome.storage.local.get(['supabase_auth_session'], r=>resolve(r.supabase_auth_session)));
        const tokenSerp = sessSerp && sessSerp.access_token ? sessSerp.access_token : null;
        const response = await fetch('https://chrome-external-api.onrender.com/dataforseo/serp/google/organic/live/advanced', {
            method: 'POST',
            headers: {
                'accept': 'application/json',
                'Content-Type': 'application/json',
                ...(tokenSerp ? { 'Authorization': `Bearer ${tokenSerp}` } : {})
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        
        if (data.tasks && data.tasks[0] && data.tasks[0].result && data.tasks[0].result[0]) {
            const resultData = data.tasks[0].result[0];
            
            // Extract organic results and find position for current URL
            let position = null;
            let matchedResult = null;
            let organicResults = [];
            
            // Declare variables outside of if block to make them available in console.log
            const currentUrl = tab.url;
            const currentHostname = new URL(currentUrl).hostname;
            const cleanCurrentHostname = currentHostname.replace(/^www\./, '');
            let domainUrls = [];
            let higherDomainUrls = [];
            let exactMatch = null;
            
            if (resultData.items && Array.isArray(resultData.items)) {
                // Filter only organic results and extract required data
                const organicItems = resultData.items.filter(item => item.type === 'organic');
                
                organicResults = organicItems.map(item => ({
                    url: item.url || null,
                    website_name: item.website_name || null,
                    rank_group: item.rank_group || null,
                    title: item.title || null,
                    description: item.description || null,
                    domain: item.domain || null,
                    pre_snippet: item.pre_snippet || null
                }));
                
                // Find position for exact current URL and check for higher domain URLs
                
                // Collect all URLs from the same domain
                for (const item of organicItems) {
                    if (item.url) {
                        try {
                            const itemHostname = new URL(item.url).hostname.replace(/^www\./, '');
                            if (itemHostname === cleanCurrentHostname) {
                                domainUrls.push({
                                    url: item.url,
                                    position: item.rank_group,
                                    item: item
                                });
                            }
                        } catch (e) {
                            // Skip invalid URLs
                        }
                    }
                }
                
                // Find exact URL match
                exactMatch = domainUrls.find(urlData => {
                    try {
                        // Compare full URLs, normalizing trailing slashes and protocols
                        const normalizeUrl = (url) => {
                            return url.toLowerCase()
                                     .replace(/^https?:\/\//, '')
                                     .replace(/^www\./, '')
                                     .replace(/\/$/, '');
                        };
                        return normalizeUrl(urlData.url) === normalizeUrl(currentUrl);
                    } catch (e) {
                        return false;
                    }
                });
                
                if (exactMatch) {
                    position = exactMatch.position;
                    matchedResult = exactMatch.item;
                    
                    // Check for domain URLs with better positions
                    higherDomainUrls = domainUrls.filter(urlData => 
                        urlData.position < exactMatch.position
                    );
                } else if (domainUrls.length > 0) {
                    // If no exact match, use the best positioned URL from domain
                    const bestDomainUrl = domainUrls.reduce((best, current) => 
                        current.position < best.position ? current : best
                    );
                    position = bestDomainUrl.position;
                    matchedResult = bestDomainUrl.item;
                }
            }
            
            console.log('SERP PROCESSING:', {
                keyword,
                totalItems: resultData.items?.length || 0,
                organicCount: organicResults.length,
                foundPosition: position,
                currentHostname: new URL(tab.url).hostname,
                currentUrl: currentUrl,
                domainUrlsCount: domainUrls.length,
                higherUrlsCount: higherDomainUrls.length,
                exactMatch: !!exactMatch
            });
            
            // Update keyword data with SERP position - add safety checks
            const keywordIndex = keywordsData.findIndex(kw => kw.keyword === keyword);
            if (keywordIndex !== -1 && keywordsData[keywordIndex]) {
                // Initialize serp_position_data as object if it doesn't exist
                if (!keywordsData[keywordIndex].serp_position_data || 
                    typeof keywordsData[keywordIndex].serp_position_data !== 'object') {
                    keywordsData[keywordIndex].serp_position_data = {};
                }
                
                // Create key for current engine-country combination
                const dataKey = `${selectedEngine}_${selectedCountry}`;
                
                keywordsData[keywordIndex].serp_position_data[dataKey] = {
                    position: position,
                    organic_results: organicResults,
                    matched_result: matchedResult ? {
                        url: matchedResult.url || null,
                        website_name: matchedResult.website_name || null,
                        rank_group: matchedResult.rank_group || null,
                        title: matchedResult.title || null,
                        description: matchedResult.description || null,
                        domain: matchedResult.domain || null,
                        pre_snippet: matchedResult.pre_snippet || null
                    } : null,
                    total_results: resultData.se_results_count || 0,
                    engine: selectedEngine,
                    country: selectedCountry,
                    updated_at: new Date().toISOString(),
                    keyword: keyword,
                    location_name: locationName,
                    language_code: keywordsLanguage,
                    current_hostname: currentHostname,
                    current_url: currentUrl,
                    higher_domain_urls: higherDomainUrls,
                    has_higher_urls: higherDomainUrls.length > 0
                };
            }

            // Update cache with safety checks
            const cacheKey = `keywords_${tab.url}`;
            const cachedData = await chrome.storage.local.get([cacheKey]);
            if (cachedData[cacheKey] && cachedData[cacheKey].keywords) {
                const updatedCache = { ...cachedData[cacheKey] };
                const cachedKeywordIndex = updatedCache.keywords.findIndex(kw => kw.keyword === keyword);
                if (cachedKeywordIndex !== -1 && keywordIndex !== -1 && keywordsData[keywordIndex]) {
                    updatedCache.keywords[cachedKeywordIndex].serp_position_data = keywordsData[keywordIndex].serp_position_data;
                    // Add timestamp for storage cleanup
                    updatedCache.last_updated = new Date().toISOString();
                    await chrome.storage.local.set({ [cacheKey]: updatedCache });
                }
            }
        }

    } catch (error) {
        console.error('SERP position request failed:', error);
        // Could show error state in UI
    } finally {
        serpPositionRequests.delete(keyword);
        
        // Add a small delay to prevent race conditions
        setTimeout(() => {
            updateKeywordRows(); // Update UI with results or remove loading state
            
            // Recalculate accordion height
            const accordionContent = document.getElementById('keywordsAccordionContent');
            if (accordionContent && accordionContent.style.maxHeight) {
                setTimeout(() => {
                    accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
                }, 50);
            }
        }, 100);
    }
}

function createSearchVolumeChartRow(keywordData) {
    const currentSVData = getCurrentSearchVolumeData(keywordData);
    if (!currentSVData || !currentSVData.monthly_searches) {
        return '';
    }

    const isGoogleSelected = selectedEngine === 'google';
    const colspan = isGoogleSelected ? 6 : 5;
    const monthlyData = currentSVData.monthly_searches;
    
    // Add safety check for monthly data
    if (!Array.isArray(monthlyData) || monthlyData.length === 0) {
        return '';
    }
    
    // Sort by year and month (oldest first for chart)
    const sortedData = [...monthlyData].sort((a, b) => {
        if (a.year !== b.year) return a.year - b.year;
        return a.month - b.month;
    }); // Show all available data instead of just last 12 months

    // Add safety checks for display values
    const searchVolume = currentSVData.search_volume || 0;
    const cpc = currentSVData.cpc || 0;

    // Calculate month-over-month and year-over-year changes
    let momChange = null;
    let yoyChange = null;
    let lastMonthVolume = null;
    let lastMonthName = '';
    
    if (sortedData.length >= 2) {
        const lastMonth = sortedData[sortedData.length - 1];
        const previousMonth = sortedData[sortedData.length - 2];
        
        // Get last month's data
        lastMonthVolume = lastMonth.search_volume || 0;
        const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 
                           'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
        lastMonthName = `${monthNames[lastMonth.month - 1]} ${lastMonth.year}`;
        
        if (lastMonth.search_volume && previousMonth.search_volume) {
            momChange = ((lastMonth.search_volume - previousMonth.search_volume) / previousMonth.search_volume * 100);
        }
        
        // Find same month last year
        const lastMonthData = lastMonth;
        const sameMonthLastYear = sortedData.find(data => 
            data.month === lastMonthData.month && 
            data.year === lastMonthData.year - 1
        );
        
        if (sameMonthLastYear && lastMonth.search_volume && sameMonthLastYear.search_volume) {
            yoyChange = ((lastMonth.search_volume - sameMonthLastYear.search_volume) / sameMonthLastYear.search_volume * 100);
        }
    }

    // Helper function to get change color class
    const getChangeColorClass = (change) => {
        if (change === null) return '';
        return change >= 0 ? 'score-green' : 'score-red';
    };

    // Helper function to format change
    const formatChange = (change) => {
        if (change === null) return 'N/A';
        const sign = change >= 0 ? '+' : '';
        return `${sign}${change.toFixed(1)}%`;
    };

    // Generate unique chart ID
    const chartId = `search-volume-chart-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Prepare chart data
    const labels = sortedData.map(data => {
        const date = new Date(data.year, data.month - 1);
        return date.toLocaleDateString('en', { month: 'short', year: '2-digit' });
    });
    
    const volumes = sortedData.map(data => data.search_volume || 0);

    // Store chart data for later initialization
    setTimeout(() => {
        initializeSearchVolumeChart(chartId, labels, volumes);
    }, 200); // Increased timeout to ensure DOM is ready

    return `
        <tr class="search-volume-chart-row">
            <td colspan="${colspan}">
                <div class="search-volume-chart-content">
                    <div class="meta-group-title">Search Volume: <b>${keywordData.keyword}</b></div>
                    
                    <div class="text-stats search-volume-stats">
                        <div class="meta-item">
                            <div class="meta-label">Основные метрики</div>
                            <div class="meta-value">
                                <div class="stat-item">
                                    <div class="stat-value">${searchVolume.toLocaleString()}</div>
                                    <div class="stat-label">Avg. SV</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value">${lastMonthVolume ? lastMonthVolume.toLocaleString() : 'N/A'}</div>
                                    <div class="stat-label">${lastMonthName || 'Последний месяц'}</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value ${getChangeColorClass(momChange)}">${formatChange(momChange)}</div>
                                    <div class="stat-label">MoM SV</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value ${getChangeColorClass(yoyChange)}">${formatChange(yoyChange)}</div>
                                    <div class="stat-label">YoY SV</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value">$${cpc.toFixed(2)}</div>
                                    <div class="stat-label">CPC</div>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div class="chart-wrapper">
                        <canvas id="${chartId}" width="400" height="200"></canvas>
                    </div>
                </div>
            </td>
        </tr>
    `;
}

function createSerpResultsRow(keywordData) {
    const currentSerpData = getCurrentSerpPositionData(keywordData);
    if (!currentSerpData || !currentSerpData.organic_results) {
        return '';
    }

    const isGoogleSelected = selectedEngine === 'google';
    const colspan = isGoogleSelected ? 6 : 5;
    const organicResults = currentSerpData.organic_results;
    const userPosition = currentSerpData.position;
    const keyword = keywordData.keyword;
    
    // Create table rows for organic results
    let serpTableRows = '';
    
    // Refresh icon for new columns
    const refreshIconSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="23 4 23 10 17 10"></polyline>
        <polyline points="1 20 1 14 7 14"></polyline>
        <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path>
    </svg>`;
    
    // Get current URL and hostname for comparison
    const currentHostname = currentSerpData.current_hostname || '';
    const currentUrl = currentSerpData.current_url || '';
    const higherDomainUrls = currentSerpData.higher_domain_urls || [];
    
    console.log('SERP: Creating table with URL comparison:', {
        currentHostname,
        currentUrl,
        hasHostname: !!currentHostname,
        userPosition,
        higherUrlsCount: higherDomainUrls.length,
        totalResults: organicResults.length
    });
    
    // Count domain URLs for stats and track positions for cannibalization detection
    let domainUrlsCount = 0;
    let domainPositions = [];
    
    // Filter organic results if SERP filter is active
    const filteredOrganicResults = serpFilterText ? 
        organicResults.filter(result => result.url && result.url.toLowerCase().includes(serpFilterText.toLowerCase())) : 
        organicResults;

    // Check for cached Ahrefs data (synchronous check will be done in getAhrefsMetricCell)

    filteredOrganicResults.forEach((result, index) => {
        const position = result.rank_group || (index + 1);
        
        // Check if this result is the exact current URL
        let isCurrentUrl = false;
        // Check if this result is a higher positioned URL from same domain
        let isHigherDomainUrl = false;
        // Check if this result belongs to the same domain as current tab (generic)
        let isUserSite = false;
        
        if (currentUrl && result.url) {
            try {
                // Normalize URLs for comparison
                const normalizeUrl = (url) => {
                    return url.toLowerCase()
                             .replace(/^https?:\/\//, '')
                             .replace(/^www\./, '')
                             .replace(/\/$/, '');
                };
                isCurrentUrl = normalizeUrl(result.url) === normalizeUrl(currentUrl);
                
                // Check if this is a higher positioned URL from domain
                isHigherDomainUrl = higherDomainUrls.some(higherUrl => 
                    normalizeUrl(higherUrl.url) === normalizeUrl(result.url)
                );
                
                // Check domain match
                if (currentHostname) {
                    const resultHostname = result.domain || new URL(result.url).hostname || '';
                    const cleanCurrentHostname = currentHostname.replace(/^www\./, '');
                    const cleanResultHostname = resultHostname.replace(/^www\./, '');
                    isUserSite = cleanCurrentHostname && cleanResultHostname && cleanCurrentHostname === cleanResultHostname;
                    
                    // Count domain URLs for stats and track positions
                    if (isUserSite) {
                        domainUrlsCount++;
                        domainPositions.push(position);
                    }
                }
                
                // Debug log for URL comparison
                if (isCurrentUrl || isHigherDomainUrl) {
                    console.log(`SERP: URL match at position ${position}:`, {
                        isCurrentUrl,
                        isHigherDomainUrl,
                        resultUrl: result.url
                    });
                }
            } catch (e) {
                console.log('Error comparing URLs:', e);
            }
        } else if (currentHostname) {
            // Fallback for old data: use domain comparison
            try {
                const resultHostname = result.domain || new URL(result.url || '').hostname || '';
                const cleanCurrentHostname = currentHostname.replace(/^www\./, '');
                const cleanResultHostname = resultHostname.replace(/^www\./, '');
                isUserSite = cleanCurrentHostname && cleanResultHostname && cleanCurrentHostname === cleanResultHostname;
                
                // Count domain URLs for stats and track positions
                if (isUserSite) {
                    domainUrlsCount++;
                    domainPositions.push(position);
                }
            } catch (e) {
                isUserSite = false;
            }
        } else {
            // Fallback for old data: use position comparison
            isUserSite = position === userPosition;
            if (isUserSite) {
                domainUrlsCount++;
                domainPositions.push(position);
            }
        }
        
        // Determine row class based on URL type
        let rowClass = '';
        if (isCurrentUrl) {
            rowClass = 'user-site-row current-url-row';
        } else if (isHigherDomainUrl) {
            rowClass = 'user-site-row higher-domain-url-row';
        } else if (isUserSite) {
            rowClass = 'user-site-row';
        }
        
        const positionClass = position <= 3 ? 'position-blue' : position <= 10 ? 'position-green' : position <= 20 ? 'position-yellow' : 'position-white';
        
        // Extract domain for favicon
        let domain = '';
        try {
            domain = result.domain || new URL(result.url || '').hostname || '';
        } catch (e) {
            domain = result.domain || '';
        }
        
        const faviconUrl = domain ? `https://www.google.com/s2/favicons?domain=${domain}` : '';
        
        serpTableRows += `
            <tr class="serp-result-row ${rowClass}" data-serp-index="${index}" data-keyword="${keyword}">
                <td class="serp-position">
                    <span class="position-value ${positionClass}">${position}</span>
                </td>
                <td class="serp-website">
                    <div class="website-container">
                        ${faviconUrl ? `<img src="${faviconUrl}" class="serp-favicon js-hide-on-error" alt="Favicon">` : ''}
                        <div class="website-info">
                            <div class="website-title" title="${keywordsEscapeHtml(result.title || '')}">
                                ${keywordsEscapeHtml(result.title || 'No title')}
                            </div>
                            <div class="website-url" title="${keywordsEscapeHtml(result.url || '')}">
                                ${keywordsEscapeHtml(result.url || 'N/A')}
                            </div>
                        </div>
                    </div>
                </td>
                <td class="serp-dr">
                    ${getAhrefsMetricCell(result.url, 'dr', result.ahrefs_data)}
                </td>
                <td class="serp-backlinks">
                    ${getAhrefsMetricCell(result.url, 'backlinks', result.ahrefs_data)}
                </td>
                <td class="serp-keywords">
                    ${getAhrefsMetricCell(result.url, 'keywords', result.ahrefs_data)}
                </td>
            </tr>
        `;
    });

    // Check for cannibalization: 2+ domain URLs with position difference <= 20
    let hasCannibalization = false;
    if (domainUrlsCount >= 2 && domainPositions.length >= 2) {
        const minPosition = Math.min(...domainPositions);
        const maxPosition = Math.max(...domainPositions);
        const positionDifference = maxPosition - minPosition;
        hasCannibalization = positionDifference <= 20;
        
        console.log('CANNIBALIZATION CHECK:', {
            domainUrlsCount,
            domainPositions,
            minPosition,
            maxPosition,
            positionDifference,
            hasCannibalization
        });
    }

    // Format date and get location info
    const updatedAt = currentSerpData.updated_at ? new Date(currentSerpData.updated_at) : new Date();
    const formattedDate = updatedAt.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit', 
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    const engineName = currentSerpData.engine === 'google' ? 'Google' : currentSerpData.engine;
    const locationName = currentSerpData.location_name || 'Unknown';

    return `
        <tr class="serp-results-row">
            <td colspan="${colspan}">
                <div class="serp-results-content">
                    <div class="serp-header">
                        <div class="meta-group-title">SERP Results: <b>${keyword}</b></div>
                        <div class="serp-info">
                            <div class="serp-date-info">
                                <span class="serp-date-engine-location">
                                     <span class="serp-location">${locationName}</span>
                                    <span class="serp-engine">${engineName}</span>
                                </span>
                                <span class="serp-date">${formattedDate}</span>
                               
                            </div>
                            <button class="serp-refresh-btn ${serpPositionRequests.has(keyword) ? 'loading' : ''}" data-keyword="${keyword}" title="Update SERP data" ${serpPositionRequests.has(keyword) ? 'disabled' : ''}>
                                ${serpPositionRequests.has(keyword) ? 
                                    `<div class="serp-refresh-spinner"></div>` :
                                    `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <polyline points="23 4 23 10 17 10"></polyline>
                                        <polyline points="1 20 1 14 7 14"></polyline>
                                        <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path>
                                    </svg>`
                                }
                                ${serpPositionRequests.has(keyword) ? 'Updating...' : 'Update'}
                            </button>
                            <button class="serp-csv-btn" data-keyword="${keyword}" title="Export SERP to CSV">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                    <polyline points="7,10 12,15 17,10"></polyline>
                                    <line x1="12" y1="15" x2="12" y2="3"></line>
                                </svg>
                                CSV
                            </button>
                        </div>
                    </div>
                    
                    <div class="serp-table-wrapper">
                        <table class="serp-results-table">
                            <thead>
                                <tr>
                                    <th>Pos</th>
                                    <th id="serpWebsiteHeaderTh">
                                        ${isSerpFilterActive ? `
                                        <div class="serp-filter-container">
                                            <input type="text" id="serpFilterInput" placeholder="Filter by URL..." value="${serpFilterText}" autocomplete="off">
                                            ${serpFilterText ? `<span id="clearSerpFilter" class="clear-filter-icon">&times;</span>` : ''}
                                        </div>
                                        ` : `
                                        <div class="header-content-wrapper">
                                            <span>Website</span>
                                        </div>
                                        <svg class="serp-search-icon" width="14" height="14" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35"/></svg>
                                        `}
                                    </th>
                                    <th>DR</th>
                                    <th>Backlinks</th>
                                    <th>Keywords</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${serpTableRows}
                            </tbody>
                        </table>
                    </div>
                </div>
            </td>
        </tr>
    `;
}

function createAhrefsInfoBlock(ahrefsData, url) {
    if (!ahrefsData || ahrefsData.error) {
        return `
            <div class="ahrefs-metrics-row">
                <div class="ahrefs-no-data">
                    <span class="ahrefs-no-data-text">Ahrefs data not available</span>
                    ${!ahrefsData ? 
                        `<button class="ahrefs-load-btn" data-url="${url}" title="Load Ahrefs data">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="23 4 23 10 17 10"></polyline>
                                <polyline points="1 20 1 14 7 14"></polyline>
                                <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path>
                            </svg>
                            Load Data
                        </button>` : 
                        '<span class="ahrefs-error">Error loading data</span>'
                    }
                </div>
            </div>
        `;
    }

    // Get the cached data or use the provided data
    const urlRating = ahrefsData.urlRating || 0;
    const domainRating = ahrefsData.dr || ahrefsData.domainRating || 0;
    const backlinks = ahrefsData.backlinks || 0;
    const refDomains = ahrefsData.refDomains || 0;
    const organicKeywords = ahrefsData.keywords || ahrefsData.organicKeywords || 0;
    const organicTraffic = Math.round(ahrefsData.pageTraffic || 0);

    // Helper function to get color based on metric value and type
    function getMetricColor(value, type) {
        switch(type) {
            case 'ur':
            case 'dr':
                if (value >= 70) return '#4CAF50'; // Green
                if (value >= 60) return '#71af4c'; // Green
                if (value >= 50) return '#90af4c'; // Green
                if (value >= 40) return '#a5af4c'; // Green
                if (value >= 30) return '#afa14c'; // Green
                if (value >= 20) return '#af894c'; // Green
                if (value >= 10) return '#af554c'; // Green
                if (value >= 0) return '#af4c4c'; // Green
                return '#F44336'; // Red
            default:
                return '#9E9E9E'; // Gray
        }
    }

    // Helper function to format large numbers
    function formatNumber(num) {
        if (num >= 1000000) {
            return (num / 1000000).toFixed(1) + 'M';
        }
        if (num >= 1000) {
            return (num / 1000).toFixed(1) + 'K';
        }
        return num.toString();
    }

    return `
        <div class="ahrefs-metrics-row">
            <!-- Circular metrics for UR and DR -->
            <div class="ahrefs-metric-circle" style="border-color: ${getMetricColor(urlRating, 'ur')}">
                <div class="metric-value">${urlRating}</div>
                <div class="metric-label">UR</div>
            </div>

            <div class="ahrefs-metric-circle" style="border-color: ${getMetricColor(domainRating, 'dr')}">
                <div class="metric-value">${domainRating}</div>
                <div class="metric-label">DR</div>
            </div>

            <!-- Regular metrics for other data -->
            <div class="ahrefs-metric-block">
                <div class="metric-label">Backlinks</div>
                <div class="metric-value">${formatNumber(backlinks)}</div>
            </div>

            <div class="ahrefs-metric-block">
                <div class="metric-label">Referring domains</div>
                <div class="metric-value">${formatNumber(refDomains)}</div>
            </div>

            <div class="ahrefs-metric-block">
                <div class="metric-label">Organic keywords</div>
                <div class="metric-value">${formatNumber(organicKeywords)}</div>
            </div>

            <div class="ahrefs-metric-block">
                <div class="metric-label">Organic traffic</div>
                <div class="metric-value">${formatNumber(organicTraffic)}</div>
            </div>

            <button class="ahrefs-refresh-btn-circle" data-url="${url}" title="Refresh Ahrefs data">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="23 4 23 10 17 10"></polyline>
                    <polyline points="1 20 1 14 7 14"></polyline>
                    <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path>
                </svg>
            </button>
        </div>
    `;
}

function createSerpSnippetRow(result, index) {
    const title = result.title || 'No title available';
    const description = result.description || result.pre_snippet || 'No description available';
    
    // Extract domain and site name
    let domain = '';
    let siteName = '';
    let breadcrumbUrl = '';
    let faviconUrl = '';
    
    try {
        const urlObj = new URL(result.url);
        domain = urlObj.hostname;
        const cleanDomain = domain.replace('www.', '');
        
        // Site name (capitalize first letter of domain)
        siteName = result.website_name || cleanDomain.split('.')[0].charAt(0).toUpperCase() + cleanDomain.split('.')[0].slice(1);
        
        // Favicon
        faviconUrl = `https://www.google.com/s2/favicons?domain=${cleanDomain}`;
        
        // Breadcrumb URL
        const path = urlObj.pathname + urlObj.search;
        if (path && path !== '/') {
            const pathParts = path.substring(1).split('/').filter(p => p).slice(0, 2);
            breadcrumbUrl = `${domain} › ${pathParts.join(' › ')}`;
            if (breadcrumbUrl.length > 60) {
                breadcrumbUrl = breadcrumbUrl.substring(0, 57) + '...';
            }
        } else {
            breadcrumbUrl = domain;
        }
    } catch (e) {
        siteName = 'Website';
        breadcrumbUrl = result.url || '';
        domain = result.domain || '';
    }

    // Get Ahrefs data for this URL
    const ahrefsData = result.ahrefs_data || (window.ahrefsCache && window.ahrefsCache[result.url]);
    const ahrefsHtml = createAhrefsInfoBlock(ahrefsData, result.url);
    
    return `
        <tr class="serp-snippet-row">
            <td colspan="5">
                <div class="snippet-container">
                    ${ahrefsHtml}
                    <div class="google-snippet">
                        <div class="google-site-info">
                            <div class="google-site-header">
                                ${faviconUrl ? `<img src="${faviconUrl}" class="google-favicon js-hide-on-error" alt="Favicon">` : ''}
                                <div class="google-site-details">
                                    <div class="google-site-name">${keywordsEscapeHtml(siteName)}</div>
                                    <div class="google-breadcrumb">${keywordsEscapeHtml(breadcrumbUrl)}</div>
                                </div>
                            </div>
                        </div>
                        <div class="google-result-content">
                            <a href="${result.url}" target="_blank" rel="noopener noreferrer" class="google-title">
                                ${keywordsEscapeHtml(title)}
                            </a>
                            <div class="google-description">${keywordsEscapeHtml(description)}</div>
                        </div>
                    </div>
                </div>
            </td>
        </tr>
    `;
}

// Function to initialize Chart.js chart
function initializeSearchVolumeChart(chartId, labels, volumes) {
    console.log('Attempting to initialize chart:', chartId, labels, volumes);
    const ctx = document.getElementById(chartId);
    
    if (!ctx) {
        console.error('Chart canvas not found:', chartId);
        return;
    }
    
    if (!window.Chart) {
        console.error('Chart.js library not loaded');
        return;
    }

    try {
        // Check if a chart instance already exists and destroy it
        if (activeCharts[chartId]) {
            activeCharts[chartId].destroy();
        }
        
        // Create new chart instance
        activeCharts[chartId] = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Search Volume',
                    data: volumes,
                    borderColor: '#7ab8ff',
                    backgroundColor: 'rgba(122, 184, 255, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#7ab8ff',
                    pointBorderColor: '#5a9cdf',
                    pointBorderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        backgroundColor: 'rgba(42, 42, 42, 0.9)',
                        titleColor: '#ffffff',
                        bodyColor: '#ffffff',
                        borderColor: '#7ab8ff',
                        borderWidth: 1,
                        displayColors: false,
                        callbacks: {
                            label: function(context) {
                                return 'Search Volume: ' + context.parsed.y.toLocaleString();
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#b0b0b0',
                            font: {
                                size: 11
                            }
                        }
                    },
                    y: {
                        beginAtZero: true,
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#b0b0b0',
                            font: {
                                size: 11
                            },
                            callback: function(value) {
                                return value.toLocaleString();
                            }
                        }
                    }
                },
                interaction: {
                    intersect: false,
                    mode: 'index'
                }
            }
        });
    } catch (error) {
        console.error('Error creating chart:', error);
        // Fallback: show text message if chart fails
        ctx.parentElement.innerHTML = '<p style="color: #b0b0b0; text-align: center; padding: 20px;">Unable to load chart. Data: ' + volumes.join(', ') + '</p>';
    }

    // Recalculate accordion height after chart is created
    setTimeout(() => {
        const accordionContent = document.getElementById('keywordsAccordionContent');
        if (accordionContent && accordionContent.style.maxHeight) {
            accordionContent.style.maxHeight = accordionContent.scrollHeight + "px";
        }
    }, 100);
}

// Helper function to get competition class for styling
function getCompetitionClass(competition) {
    if (!competition || competition === 'N/A') return '';
    
    switch(competition.toUpperCase()) {
        case 'LOW': return 'score-green';
        case 'MEDIUM': return 'score-yellow';
        case 'HIGH': return 'score-red';
        default: return '';
    }
}

// Helper function to check if search volume data matches current settings
function isSearchVolumeDataValid(keywordData) {
    if (!keywordData.search_volume_data) {
        return false;
    }
    
    const dataKey = `${selectedEngine}_${selectedCountry}`;
    return keywordData.search_volume_data[dataKey] && 
           keywordData.search_volume_data[dataKey].search_volume !== undefined;
}

// Helper function to get current search volume data for selected engine/country
function getCurrentSearchVolumeData(keywordData) {
    if (!keywordData.search_volume_data) {
        return null;
    }
    
    const dataKey = `${selectedEngine}_${selectedCountry}`;
    return keywordData.search_volume_data[dataKey] || null;
}

// Helper function to check if SERP position data matches current settings
function isSerpPositionDataValid(keywordData) {
    if (!keywordData.serp_position_data) {
        return false;
    }
    
    const dataKey = `${selectedEngine}_${selectedCountry}`;
    return keywordData.serp_position_data[dataKey] && 
           keywordData.serp_position_data[dataKey].position !== undefined;
}

// Helper function to get current SERP position data for selected engine/country
function getCurrentSerpPositionData(keywordData) {
    if (!keywordData.serp_position_data) {
        return null;
    }
    
    const dataKey = `${selectedEngine}_${selectedCountry}`;
    return keywordData.serp_position_data[dataKey] || null;
}

// Function to show available regions for a keyword
function showAvailableRegions(keyword, keywordData) {
    if (!keywordData.search_volume_data) return '';
    
    const regions = Object.keys(keywordData.search_volume_data);
    const regionsInfo = regions.map(key => {
        const [engine, country] = key.split('_');
        const data = keywordData.search_volume_data[key];
        const countryData = countries.find(c => c.code === country);
        const countryName = countryData ? countryData.name : country;
        const engineName = engine.charAt(0).toUpperCase() + engine.slice(1);
        
        return {
            key,
            engine,
            country,
            engineName,
            countryName,
            searchVolume: data.search_volume || 0,
            updatedAt: data.updated_at
        };
    });
    
    // Create tooltip content
    const tooltipContent = regionsInfo.map(info => 
        `${info.engineName} (${info.countryName}): ${info.searchVolume.toLocaleString()}`
    ).join('\n');
    
    return tooltipContent;
}

// Function to copy text to clipboard and show notification
async function copyToClipboard(text) {
    console.log('copyToClipboard called with text:', text); // Debug log
    
    try {
        await navigator.clipboard.writeText(text);
        console.log('Successfully copied using navigator.clipboard'); // Debug log
        showCopyNotification();
    } catch (err) {
        console.error('Failed to copy text:', err);
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        console.log('Successfully copied using fallback method'); // Debug log
        showCopyNotification();
    }
}

// Function to show "Copied" notification
function showCopyNotification() {
    console.log('showCopyNotification called'); // Debug log
    
    // Remove existing notification if any
    const existingNotification = document.querySelector('.copy-notification');
    if (existingNotification && existingNotification.parentNode) {
        existingNotification.parentNode.removeChild(existingNotification);
    }

    // Create notification element
    const notification = document.createElement('div');
    notification.className = 'copy-notification';
    notification.textContent = 'Скопировано';
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background-color: #28a745;
        color: white;
        padding: 8px 16px;
        border-radius: 4px;
        font-size: 14px;
        font-weight: 500;
        z-index: 999999;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
        pointer-events: none;
        opacity: 0;
        transform: translateX(100%);
        transition: all 0.3s ease-out;
    `;
    
    document.body.appendChild(notification);
    
    console.log('Notification added to body:', notification); // Debug log
    console.log('Notification styles:', notification.style.cssText); // Debug log

    // Trigger animation
    setTimeout(() => {
        notification.style.opacity = '1';
        notification.style.transform = 'translateX(0)';
    }, 10);

    // Remove notification after 2 seconds
    setTimeout(() => {
        if (notification && notification.parentNode) {
            notification.style.opacity = '0';
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (notification && notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }
    }, 2000);
}

// Function to show/hide keywords refresh button
function toggleKeywordsRefreshButton(show) {
    const refreshButton = document.getElementById('keywordsRefreshIcon');
    if (refreshButton) {
        if (show) {
            refreshButton.classList.remove('hidden');
        } else {
            refreshButton.classList.add('hidden');
        }
    }
}

// Function to handle downloading keywords data as CSV
function handleKeywordsDownload() {
    const button = document.getElementById('keywordsDownloadBtn');
    if (!button) return;

    // Show loading state on button
    const originalButtonContent = button.innerHTML;
    button.innerHTML = 'Подготовка...';
    button.disabled = true;

    setTimeout(() => {
        try {
            if (!keywordsData || keywordsData.length === 0) {
                alert('Нет данных для скачивания');
                button.innerHTML = originalButtonContent;
                button.disabled = false;
                return;
            }

            // Get filtered data (same as displayed in table)
            const filteredData = keywordFilterText ? 
                keywordsData.filter(kw => kw.keyword.toLowerCase().includes(keywordFilterText.toLowerCase())) : 
                [...keywordsData];

            // Sort data same as table
            filteredData.sort((a, b) => {
                let aValue, bValue;
                const key = keywordSortConfig.key;

                if (key.includes('.')) {
                    const keys = key.split('.');
                    if (keys[0] === 'search_volume_data' && keys[1] === 'search_volume') {
                        // Special handling for search volume data
                        const currentSVDataA = getCurrentSearchVolumeData(a);
                        const currentSVDataB = getCurrentSearchVolumeData(b);
                        aValue = currentSVDataA ? currentSVDataA.search_volume : 0;
                        bValue = currentSVDataB ? currentSVDataB.search_volume : 0;
                    } else {
                        aValue = keys.reduce((obj, k) => obj && obj[k], a);
                        bValue = keys.reduce((obj, k) => obj && obj[k], b);
                    }
                } else {
                    aValue = a[key];
                    bValue = b[key];
                }

                aValue = aValue || 0;
                bValue = bValue || 0;

                if (typeof aValue === 'string') {
                    return keywordSortConfig.direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
                }
                return keywordSortConfig.direction === 'asc' ? aValue - bValue : bValue - aValue;
            });

            // Create CSV content
            let csvContent = '';
            const isGoogleSelected = selectedEngine === 'google';
            
            // CSV Header
            if (isGoogleSelected) {
                csvContent = 'Keyword,Relevance Score (%),Cos Similarity (%),Exact Matches,Search Volume,Position SERP\n';
            } else {
                csvContent = 'Keyword,Relevance Score (%),Cos Similarity (%),Exact Matches,Position SERP\n';
            }

            // Add data rows
            filteredData.forEach(keywordData => {
                const relevanceScore = keywordData.result_relevance_score || 0;
                const cosSimilarity = keywordData.text_analysis?.cosine_similarity || 0;
                const exactMatches = keywordData.text_analysis?.exact_matches?.count || 0;
                
                // Escape CSV fields
                const escapedKeyword = `"${keywordData.keyword.replace(/"/g, '""')}"`;
                const relevancePercent = (relevanceScore * 100).toFixed(0);
                const cosPercent = (cosSimilarity * 100).toFixed(0);
                
                let row = `${escapedKeyword},${relevancePercent},${cosPercent},${exactMatches}`;
                
                if (isGoogleSelected) {
                    const currentSVData = getCurrentSearchVolumeData(keywordData);
                    const searchVolume = currentSVData ? currentSVData.search_volume : 0;
                    row += `,${searchVolume}`;
                }
                
                // Get SERP position for current settings
                const currentSerpData = getCurrentSerpPositionData(keywordData);
                const serpPosition = currentSerpData && currentSerpData.position !== null ? currentSerpData.position : '100+';
                row += `,${serpPosition}\n`;
                csvContent += row;
            });

            // Create blob and download
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);

            // Create filename
            const engineName = selectedEngine.charAt(0).toUpperCase() + selectedEngine.slice(1);
            const countryData = countries.find(c => c.code === selectedCountry);
            const countryName = countryData ? countryData.name.replace(/\s+/g, '_') : selectedCountry;
            const fileName = `keywords_${engineName}_${countryName}_${new Date().toISOString().slice(0,10)}.csv`;

            // Download file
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
                    <path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                Готово
            `;
            
            setTimeout(() => {
                button.innerHTML = originalButtonContent;
                button.disabled = false;
            }, 2000);

        } catch (error) {
            console.error('Error downloading keywords CSV:', error);
            alert('Ошибка при создании CSV файла');
            button.innerHTML = originalButtonContent;
            button.disabled = false;
        }
    }, 100);
}

// SERP filter helper function
function clearSerpFilter() {
    console.log('clearSerpFilter called');
    serpFilterText = '';
    isSerpFilterActive = false;
    updateKeywordRows();
}

// Function to export SERP data to CSV
function exportSerpToCsv(keyword) {
    // Find the keyword data
    const keywordData = keywordsData.find(kd => kd.keyword === keyword);
    if (!keywordData) {
        console.error('Keyword data not found for:', keyword);
        return;
    }
    
    // Get current SERP data
    const currentSerpData = getCurrentSerpPositionData(keywordData);
    if (!currentSerpData || !currentSerpData.organic_results) {
        console.error('SERP data not found for keyword:', keyword);
        return;
    }
    
    // CSV headers
    const headers = [
        'Position',
        'URL', 
        'Title',
        'Description',
        'Domain',
        'DR',
        'UR',
        'Backlinks',
        'Referring domains',
        'Organic keywords',
        'Organic traffic'
    ];
    
    // Prepare CSV data
    const csvData = [headers];
    
    currentSerpData.organic_results.forEach((result, index) => {
        const position = result.rank_group || (index + 1);
        const url = result.url || '';
        const title = result.title || '';
        const description = result.description || result.pre_snippet || '';
        const domain = result.domain || '';
        
        // Get Ahrefs data for this URL
        const ahrefsData = result.ahrefs_data || (window.ahrefsCache && window.ahrefsCache[url]);
        
        const dr = ahrefsData ? (ahrefsData.dr || ahrefsData.domainRating || 0) : '';
        const ur = ahrefsData ? (ahrefsData.urlRating || 0) : '';
        const backlinks = ahrefsData ? (ahrefsData.backlinks || 0) : '';
        const refDomains = ahrefsData ? (ahrefsData.refDomains || 0) : '';
        const organicKeywords = ahrefsData ? (ahrefsData.keywords || ahrefsData.organicKeywords || 0) : '';
        const organicTraffic = ahrefsData ? Math.round(ahrefsData.pageTraffic || 0) : '';
        
        // Escape CSV values (handle commas, quotes, newlines)
        const escapeCSV = (value) => {
            if (value === null || value === undefined) return '';
            const str = String(value);
            if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        };
        
        csvData.push([
            position,
            escapeCSV(url),
            escapeCSV(title),
            escapeCSV(description),
            escapeCSV(domain),
            dr,
            ur,
            backlinks,
            refDomains,
            organicKeywords,
            organicTraffic
        ]);
    });
    
    // Convert to CSV string
    const csvContent = csvData.map(row => row.join(',')).join('\n');
    
    // Create and trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        
        // Create filename with keyword and date
        const now = new Date();
        const dateStr = now.toISOString().split('T')[0]; // YYYY-MM-DD format
        const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-'); // HH-MM-SS format
        const safeKeyword = keyword.replace(/[^a-zA-Z0-9]/g, '_'); // Replace special chars
        
        link.setAttribute('download', `SERP_${safeKeyword}_${dateStr}_${timeStr}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        console.log('SERP CSV exported for keyword:', keyword);
    } else {
        console.error('CSV download not supported in this browser');
    }
}

// Helper function to update only Ahrefs cells without full table re-render
function updateAhrefsCellsForUrl(targetUrl, ahrefsData) {
    // Normalize URLs for comparison  
    const normalizeUrl = (url) => {
        if (!url) return '';
        return url.toLowerCase()
                 .replace(/^https?:\/\//, '')
                 .replace(/^www\./, '')
                 .replace(/\/$/, '');
    };
    
    const normalizedTargetUrl = normalizeUrl(targetUrl);
    
    // Find all SERP tables and update cells for the specific URL
    const serpTables = document.querySelectorAll('.serp-results-table');
    
    serpTables.forEach(table => {
        // Find all rows with the matching URL
        const rows = table.querySelectorAll(`tr[data-serp-index]`);
        
        rows.forEach(row => {
            // Get the URL from the row data
            const websiteCell = row.querySelector('.serp-website');
            if (!websiteCell) return;
            
            const urlElement = websiteCell.querySelector('.website-url');
            if (!urlElement) return;
            
            const rowUrl = urlElement.textContent.trim();
            const normalizedRowUrl = normalizeUrl(rowUrl);
            
            if (normalizedRowUrl === normalizedTargetUrl) {
                // Update DR cell
                const drCell = row.querySelector('.serp-dr');
                if (drCell) {
                    drCell.innerHTML = getAhrefsMetricCell(targetUrl, 'dr', ahrefsData);
                }
                
                // Update Backlinks cell
                const backlinksCell = row.querySelector('.serp-backlinks');
                if (backlinksCell) {
                    backlinksCell.innerHTML = getAhrefsMetricCell(targetUrl, 'backlinks', ahrefsData);
                }
                
                // Update Keywords cell
                const keywordsCell = row.querySelector('.serp-keywords');
                if (keywordsCell) {
                    keywordsCell.innerHTML = getAhrefsMetricCell(targetUrl, 'keywords', ahrefsData);
                }
            }
        });
        
        // Also update any open snippet for this URL
        const serpTableWrapper = table.closest('.serp-table-wrapper');
        if (serpTableWrapper) {
            const snippetRows = serpTableWrapper.parentElement.querySelectorAll('.serp-snippet-row');
            snippetRows.forEach(snippetRow => {
                const snippetContainer = snippetRow.querySelector('.snippet-container');
                if (!snippetContainer) return;
                
                const googleSnippet = snippetContainer.querySelector('.google-snippet');
                if (!googleSnippet) return;
                
                const snippetUrl = googleSnippet.querySelector('.google-title')?.getAttribute('href');
                if (!snippetUrl) return;
                
                const normalizedSnippetUrl = normalizeUrl(snippetUrl);
                
                if (normalizedSnippetUrl === normalizedTargetUrl) {
                    // Update the Ahrefs metrics row in the snippet
                    const ahrefsMetricsRow = snippetContainer.querySelector('.ahrefs-metrics-row');
                    if (ahrefsMetricsRow) {
                        const newAhrefsHtml = createAhrefsInfoBlock(ahrefsData, targetUrl);
                        const tempDiv = document.createElement('div');
                        tempDiv.innerHTML = newAhrefsHtml;
                        const newMetricsRow = tempDiv.querySelector('.ahrefs-metrics-row');
                        if (newMetricsRow) {
                            ahrefsMetricsRow.replaceWith(newMetricsRow);
                        }
                    }
                }
            });
        }
    });
}

// Ahrefs API functions
async function handleAhrefsRequest(url, metric) {
    ahrefsRequests.add(url);
    updateAhrefsCellsForUrl(url, null); // Show loading state
    
    try {
        // Check cache first
        const cacheKey = `ahrefs_${url}`;
        const cachedData = await chrome.storage.local.get([cacheKey]);
        
        if (cachedData[cacheKey]) {
            console.log('Using cached Ahrefs data for:', url);
            window.ahrefsCache[url] = cachedData[cacheKey];
            updateAhrefsMetrics(url, cachedData[cacheKey]);
            
            // Update cells to show cached data
            updateAhrefsCellsForUrl(url, cachedData[cacheKey]);
        } else {
            console.log('Fetching Ahrefs data for:', url);
            
            const encodedUrl = encodeURIComponent(url);
            const apiResponse = await fetch(`https://chrome-external-api.onrender.com/rapidapi/ahrefs/seo-traffic-authority/url-metrics?target_url=${encodedUrl}&url=${encodedUrl}`, {
                method: 'GET',
                headers: {
                    'accept': 'application/json',
                    'X-Proxy-API-Key': 'BONUS300FREESPINS'
                }
            });

            if (!apiResponse.ok) {
                throw new Error(`HTTP error! status: ${apiResponse.status}`);
            }

            const data = await apiResponse.json();
            console.log('Ahrefs API response:', data);
            
            if (data.success && data.data) {
                // Save to cache with all available data
                const ahrefsData = {
                    // Page data
                    urlRating: data.data.page?.urlRating || 0,
                    backlinks: data.data.page?.backlinks || 0,
                    refDomains: data.data.page?.refDomains || 0,
                    keywords: data.data.page?.organicKeywords || 0,
                    organicKeywords: data.data.page?.organicKeywords || 0,
                    numberOfWordsOnPage: data.data.page?.numberOfWordsOnPage || 0,
                    pageTraffic: data.data.page?.traffic || 0,
                    
                    // Domain data
                    dr: data.data.domain?.domainRating || 0,
                    domainRating: data.data.domain?.domainRating || 0,
                    domainBacklinks: data.data.domain?.backlinks || 0,
                    domainRefDomains: data.data.domain?.refDomains || 0,
                    traffic: data.data.domain?.traffic || 0,
                    domainKeywords: data.data.domain?.organicKeywords || 0,
                    
                    updated_at: new Date().toISOString(),
                    last_updated: new Date().toISOString()
                };
                
                await chrome.storage.local.set({ [cacheKey]: ahrefsData });
                console.log('Ahrefs data cached for:', url);
                
                // Update global cache
                window.ahrefsCache[url] = ahrefsData;
                
                updateAhrefsMetrics(url, ahrefsData);
                
                // Update cells to show the data
                updateAhrefsCellsForUrl(url, ahrefsData);
            } else {
                throw new Error('Invalid API response format');
            }
        }
    } catch (error) {
        console.error('Ahrefs request failed:', error);
        // Show error state
        updateAhrefsMetrics(url, { error: true });
        
        // Update cells to show error
        updateAhrefsCellsForUrl(url, { error: true });
    } finally {
        ahrefsRequests.delete(url);
        
        // Final update to ensure loading state is removed
        setTimeout(() => {
            const finalData = window.ahrefsCache[url] || { error: true };
            updateAhrefsCellsForUrl(url, finalData);
        }, 100);
    }
}

function updateAhrefsMetrics(url, data) {
    console.log('updateAhrefsMetrics called:', { url, data });
    
    // Update all matching results in all expanded SERP tables
    const expandedRows = document.querySelectorAll('.serp-results-row');
    expandedRows.forEach(row => {
        const serpResults = row.querySelector('.serp-results-content');
        if (serpResults) {
            // Find the keyword data for this row
            const keywordIndex = expandedSerpIndex;
            if (keywordIndex !== null && keywordsData[keywordIndex]) {
                const keywordData = keywordsData[keywordIndex];
                const currentSerpData = getCurrentSerpPositionData(keywordData);
                
                if (currentSerpData && currentSerpData.organic_results) {
                    const result = currentSerpData.organic_results.find(r => r.url === url);
                    if (result) {
                        result.ahrefs_data = data;
                        console.log('Updated Ahrefs data for URL in keywordData:', url, data);
                    }
                }
            }
        }
    });
}

async function getAhrefsData(url) {
    const cacheKey = `ahrefs_${url}`;
    const cachedData = await chrome.storage.local.get([cacheKey]);
    return cachedData[cacheKey] || null;
}

async function initializeAhrefsCache() {
    try {
        // Load all cached Ahrefs data
        const allData = await chrome.storage.local.get();
        window.ahrefsCache = {};
        
        for (const [key, value] of Object.entries(allData)) {
            if (key.startsWith('ahrefs_') && value) {
                const url = key.replace('ahrefs_', '');
                window.ahrefsCache[url] = value;
            }
        }
        
        console.log('Ahrefs cache initialized with', Object.keys(window.ahrefsCache).length, 'entries');
    } catch (error) {
        console.error('Failed to initialize Ahrefs cache:', error);
        window.ahrefsCache = {};
    }
}

function getAhrefsMetricCell(url, metric, ahrefsData) {
    const refreshIconSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="23 4 23 10 17 10"></polyline>
        <polyline points="1 20 1 14 7 14"></polyline>
        <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path>
    </svg>`;
    
    const loadingSpinner = `<div class="ahrefs-loading-spinner"></div>`;
    
    // Check if request is in progress
    const isLoading = ahrefsRequests.has(url);
    
    if (isLoading) {
        return `<div class="ahrefs-loading">${loadingSpinner}</div>`;
    }
    
    // Get cached data synchronously by checking window.ahrefsCache
    if (!ahrefsData) {
        ahrefsData = window.ahrefsCache && window.ahrefsCache[url] ? window.ahrefsCache[url] : null;
    }
    
    if (ahrefsData && !ahrefsData.error) {
        let value = '';
        switch (metric) {
            case 'dr':
                value = ahrefsData.dr || '0';
                break;
            case 'backlinks':
                value = ahrefsData.backlinks ? ahrefsData.backlinks.toLocaleString() : '0';
                break;
            case 'keywords':
                value = ahrefsData.keywords ? ahrefsData.keywords.toLocaleString() : '0';
                break;
        }
        
        return `
            <div class="ahrefs-metric-value">
                <span class="ahrefs-value">${value}</span>
            </div>
        `;
    } else if (ahrefsData && ahrefsData.error) {
        return `
            <div class="ahrefs-metric-container error">
                <span class="ahrefs-error">Error</span>
                <button class="serp-metric-refresh-btn" data-metric="${metric}" data-url="${url}" title="Retry ${metric} data">
                    ${refreshIconSvg}
                </button>
            </div>
        `;
    } else {
        // No data yet
        return `
            <button class="serp-metric-refresh-btn" data-metric="${metric}" data-url="${url}" title="Load ${metric} data">
                ${refreshIconSvg}
            </button>
        `;
    }
}

// Обновляю экспорт для включения всех функций
window.KeywordsModule = {
    initKeywordsModule,
    initializeKeywordsAccordion,
    handleKeywordsRefresh,
    handleKeywordsCheck,
    displayKeywords,
    updateKeywordRows,
    renderKeywordsUI,
    handleSortClick,
    createKeywordDetailsRow,
    handleSearchVolumeRequest,
    handleSerpPositionRequest,
    createSearchVolumeChartRow,
    createSerpResultsRow,
    createSerpSnippetRow,
    initializeSearchVolumeChart,
    getCompetitionClass,
    isSearchVolumeDataValid,
    getCurrentSearchVolumeData,
    isSerpPositionDataValid,
    getCurrentSerpPositionData,
    showAvailableRegions,
    copyToClipboard,
    showCopyNotification,
    toggleKeywordsRefreshButton,
    handleKeywordsDownload
}; 