// Twitter Card Module - handles "Twitter Card" accordion functionality

// Module state variables
let twitterCardDataInitialized = false;

// Dependencies injected from main popup.js
let twitterCardMakeUrlClickable;

// Initialize the module with dependencies
function initTwitterCardModule(dependencies) {
    twitterCardMakeUrlClickable = dependencies.makeUrlClickable;
    console.log('Twitter Card module initialized');
}

function displayTwitterCardMetadata(metadata) {
    const twitterContent = document.getElementById('twitterContent');
    let twitterHtml = '';

    // Всегда рендерим аккордеон
    twitterHtml += '<div class="meta-group">';

    const twitterTags = [];
    if (metadata.twitter && metadata.twitter.card) {
        twitterTags.push(`<span class="og-info-tag">CARD<span class="og-info-number">${metadata.twitter.card}</span></span>`);
    }
    if (metadata.twitter && metadata.twitter.title) {
        const titleClass = metadata.twitter.title.length > 60 ? 'warning' : '';
        twitterTags.push(`<span class="og-info-tag ${titleClass}">TITLE<span class="og-info-number">${metadata.twitter.title}</span></span>`);
    }

    twitterHtml += `<div class="meta-group-title accordion-header">
        <span>Twitter Card</span>
        <div class="og-info-wrapper">${twitterTags.join('')}</div>
        <span class="accordion-icon">▼</span>
    </div>`;
    twitterHtml += '<div class="accordion-content">';

    let hasAny = metadata.twitter && Object.keys(metadata.twitter).length > 0;
    if (hasAny) {
        Object.entries(metadata.twitter).forEach(([key, value]) => {
            let charCount = '';
            if (key === 'title') {
                const countClass = value.length > 60 ? 'warning' : value.length > 55 ? 'warning-yellow' : '';
                charCount = `<span class="char-count ${countClass}">${value.length} симв.</span>`;
            } else if (key === 'description') {
                const countClass = value.length > 160 ? 'warning' : value.length > 150 ? 'warning-yellow' : '';
                charCount = `<span class="char-count ${countClass}">${value.length} симв.</span>`;
            }

            const isImage = key === 'image' || (typeof value === 'string' && value.includes('twitter:image'));
            const linkClass = isImage ? 'metadata-link' : '';
            const imageAttr = isImage ? `data-image="${value}" style="--image-url: url('${value}')"` : '';

            twitterHtml += `<div class="meta-item">
                <span class="meta-label">${key}</span>
                <span class="meta-value">${isImage ? `<a href="${value}" target="_blank" class="${linkClass}" ${imageAttr}>${value}</a>` : twitterCardMakeUrlClickable(value)}${charCount}</span>
            </div>`;
        });
    } else {
        twitterHtml += '<div class="no-data">Twitter Card метаданные не найдены</div>';
    }

    twitterHtml += '</div></div>';

    twitterContent.innerHTML = twitterHtml;

    // Add accordion functionality for Twitter Card
    initializeTwitterCardAccordion();
}

function initializeTwitterCardAccordion() {
    const twitterContent = document.getElementById('twitterContent');
    const twitterAccordionHeader = twitterContent.querySelector('.accordion-header');
    
    if (twitterAccordionHeader) {
        twitterAccordionHeader.addEventListener('click', () => {
            const content = twitterAccordionHeader.nextElementSibling;
            const icon = twitterAccordionHeader.querySelector('.accordion-icon');
            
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

// Export module API
window.TwitterCardModule = {
    initTwitterCardModule: initTwitterCardModule,
    displayTwitterCardMetadata: displayTwitterCardMetadata,
    initializeTwitterCardAccordion: initializeTwitterCardAccordion
}; 