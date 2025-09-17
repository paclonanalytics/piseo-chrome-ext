// Open Graph Module - handles "Open Graph" accordion functionality

// Module state variables
let socialMetaDataInitialized = false;

// Dependencies injected from main popup.js
let socialMetaMakeUrlClickable;

// Initialize the module with dependencies
function initOpenGraphModule(dependencies) {
    socialMetaMakeUrlClickable = dependencies.makeUrlClickable;
    console.log('Open Graph module initialized');
}

function displayOpenGraphMetadata(metadata) {
    const ogContent = document.getElementById('ogContent');
    let ogHtml = '';

    // Всегда рендерим аккордеон
    ogHtml += '<div class="meta-group">';

    // Формируем компактную информацию для заголовка
    const ogTags = [];
    if (metadata.og && metadata.og.type) {
        ogTags.push(`<span class="og-info-tag">TYPE<span class="og-info-number">${metadata.og.type}</span></span>`);
    }
    if (metadata.og && metadata.og.title) {
        const titleClass = metadata.og.title.length > 60 ? 'warning' : '';
        ogTags.push(`<span class="og-info-tag ${titleClass}">TITLE<span class="og-info-number">${metadata.og.title}</span></span>`);
    }
    if (metadata.og && metadata.og.locale) {
        ogTags.push(`<span class="og-info-tag">LOCALE<span class="og-info-number">${metadata.og.locale}</span></span>`);
    }
    if (metadata.og && metadata.og.image) {
        ogTags.push(`<span class="og-info-tag">IMAGE<span class="og-info-number">✓</span></span>`);
    }

    ogHtml += `<div class="meta-group-title accordion-header">
        <span>Open Graph</span>
        <div class="og-info-wrapper">${ogTags.join('')}</div>
        <span class="accordion-icon">▼</span>
    </div>`;
    ogHtml += '<div class="accordion-content">';

    let hasAnySection = false;
    if (metadata.og && Object.keys(metadata.og).length > 0) {
        hasAnySection = true;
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
                <span class="meta-value">${socialMetaMakeUrlClickable(value)}${charCount}</span>
            </div>`;
        });
        ogHtml += '</div>';
    }

    if (metadata.article && Object.keys(metadata.article).length > 0) {
        hasAnySection = true;
        ogHtml += '<div class="meta-section">';
        Object.entries(metadata.article).forEach(([key, value]) => {
            ogHtml += `<div class="meta-item">
                <span class="meta-label">${key}</span>
                <span class="meta-value">${socialMetaMakeUrlClickable(value)}</span>
            </div>`;
        });
        ogHtml += '</div>';
    }

    if (metadata.fb && Object.keys(metadata.fb).length > 0) {
        hasAnySection = true;
        ogHtml += '<div class="meta-section">';
        Object.entries(metadata.fb).forEach(([key, value]) => {
            ogHtml += `<div class="meta-item">
                <span class="meta-label">${key}</span>
                <span class="meta-value">${socialMetaMakeUrlClickable(value)}</span>
            </div>`;
        });
        ogHtml += '</div>';
    }

    if (!hasAnySection) {
        ogHtml += '<div class="no-data">Open Graph метаданные не найдены</div>';
    }

    ogHtml += '</div></div>';

    ogContent.innerHTML = ogHtml;

    // Add accordion functionality
    initializeOpenGraphAccordion();
}

function initializeOpenGraphAccordion() {
    const ogContent = document.getElementById('ogContent');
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
}

// Twitter Card functionality moved to modules/twitter-card/twitter-card.js

// initializeTwitterCardAccordion moved to modules/twitter-card/twitter-card.js

// displaySocialMetadata function removed - now handled by separate modules

// Export module API
window.OpenGraphModule = {
    initOpenGraphModule: initOpenGraphModule,
    displayOpenGraphMetadata: displayOpenGraphMetadata,
    initializeOpenGraphAccordion: initializeOpenGraphAccordion
}; 