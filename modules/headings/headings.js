// Headings Structure Module - handles "Headings Structure" accordion functionality

// Module state variables
let headingsDataInitialized = false;

// Dependencies - will be injected from main popup.js
// (This module doesn't need external dependencies currently)

// Initialize the module with dependencies
function initHeadingsModule(dependencies = {}) {
    // No external dependencies needed for this module
    console.log('Headings module initialized');
}

function displayHeadingsStructure(metadata) {
    const headingsContent = document.getElementById('headingsContent');
    let headingsHtml = '';
    
    if (metadata.headings && metadata.headings.length > 0) {
        headingsHtml += '<div class="meta-group">';
        
        // Создаем объект для подсчета заголовков каждого уровня
        const headingCounts = {
            h1: 0,
            h2: 0,
            h3: 0,
            h4: 0,
            h5: 0,
            h6: 0
        };
        
        // Подсчитываем количество заголовков каждого уровня
        metadata.headings.forEach(heading => {
            headingCounts[heading.tag.toLowerCase()]++;
        });

        // Формируем строку с количеством заголовков
        const headingCountsStr = Object.entries(headingCounts)
            .filter(([_, count]) => count > 0)
            .map(([tag, count]) => {
                // Для H1 добавляем текст заголовка
                if (tag === 'h1') {
                    const h1Text = metadata.headings.find(h => h.tag === 'H1')?.text || '';
                    return `<span class="heading-count-tag">H1<span class="heading-count-number" title="${h1Text}">${count} • ${h1Text}</span></span>`;
                }
                return `<span class="heading-count-tag">${tag.toUpperCase()}<span class="heading-count-number">${count}</span></span>`;
            })
            .join('');

        headingsHtml += `<div class="meta-group-title accordion-header">
            <span>Структура заголовков</span>
            <div class="heading-counts-wrapper">${headingCountsStr}</div>
            <span class="accordion-icon">▼</span>
        </div>`;
        headingsHtml += '<div class="accordion-content">';
        
        // Создаем дерево заголовков
        headingsHtml += '<div class="headings-tree">';
        
        // Отображаем заголовки с учетом иерархии
        let currentLevel = 1;
        let lastLevel = 1;
        
        metadata.headings.forEach((heading, index) => {
            const level = parseInt(heading.tag[1]);
            const headingClass = heading.tag.toLowerCase();
            const headingLength = heading.text.length;
            const countClass = headingLength > 60 ? 'heading-count warning' : 'heading-count';
            
            // Добавляем отступы в зависимости от уровня
            const marginLeft = (level - 1) * 12;
            
            headingsHtml += `
                <div class="heading-item ${headingClass}" style="margin-left: ${marginLeft}px">
                    <span class="heading-tag">${heading.tag}</span>
                    <span class="heading-text">${heading.text}</span>
                    <span class="${countClass}">${headingLength} симв.</span>
                </div>`;
            
            currentLevel = level;
            lastLevel = level;
        });
        
        headingsHtml += '</div>';

        // Добавляем кнопки для копирования и скачивания в конце аккордеона
        headingsHtml += `
            <div class="headings-actions">
                <button class="action-button copy-headings">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M20 9H11C9.89543 9 9 9.89543 9 11V20C9 21.1046 9.89543 22 11 22H20C21.1046 22 22 21.1046 22 20V11C22 9.89543 21.1046 9 20 9Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M5 15H4C3.46957 15 2.96086 14.7893 2.58579 14.4142C2.21071 14.0391 2 13.5304 2 13V4C2 3.46957 2.21071 2.96086 2.58579 2.58579C2.96086 2.21071 3.46957 2 4 2H13C13.5304 2 14.0391 2.21071 14.4142 2.58579C14.7893 2.96086 15 3.46957 15 4V5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    Копировать
                </button>
                <button class="action-button download-headings">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M7 10L12 15L17 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M12 15V3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    Скачать
                </button>
            </div>
        `;
        
        headingsHtml += '</div></div>';
    }
    
    headingsContent.innerHTML = headingsHtml || '<div class="no-data">Заголовки не найдены</div>';

    // Add accordion functionality for headings
    initializeHeadingsAccordion(metadata);
}

function initializeHeadingsAccordion(metadata) {
    const headingsContent = document.getElementById('headingsContent');
    const headingsAccordionHeader = headingsContent.querySelector('.accordion-header');
    
    if (headingsAccordionHeader) {
        headingsAccordionHeader.addEventListener('click', () => {
            const content = headingsAccordionHeader.nextElementSibling;
            const icon = headingsAccordionHeader.querySelector('.accordion-icon');
            
            if (content.style.maxHeight) {
                content.style.maxHeight = null;
                icon.textContent = '▼';
            } else {
                content.style.maxHeight = content.scrollHeight + "px";
                icon.textContent = '▲';
                 
                // Add event handlers for copy and download buttons when accordion is opened
                setTimeout(() => {
                    setupHeadingsActionButtons(metadata);
                }, 0);
            }
        });
    }
}

function setupHeadingsActionButtons(metadata) {
    const copyButton = document.querySelector('.copy-headings');
    const downloadButton = document.querySelector('.download-headings');

    if (copyButton) {
        copyButton.addEventListener('click', () => {
            handleCopyHeadings(metadata, copyButton);
        });
    }

    if (downloadButton) {
        downloadButton.addEventListener('click', () => {
            handleDownloadHeadings(metadata, downloadButton);
        });
    }
}

function handleCopyHeadings(metadata, copyButton) {
    const headingsText = metadata.headings
        .map(heading => `${'	'.repeat(parseInt(heading.tag[1]) - 1)}${heading.tag} ${heading.text}`)
        .join('\n');
    
    navigator.clipboard.writeText(headingsText).then(() => {
        const originalText = copyButton.innerHTML;
        copyButton.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            Скопировано
        `;
        copyButton.classList.add('success');
        
        setTimeout(() => {
            copyButton.innerHTML = originalText;
            copyButton.classList.remove('success');
        }, 2000);
    });
}

function handleDownloadHeadings(metadata, downloadButton) {
    const headingsText = metadata.headings
        .map(heading => `${'	'.repeat(parseInt(heading.tag[1]) - 1)}${heading.tag} ${heading.text}`)
        .join('\n');
    
    const blob = new Blob([headingsText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'headings-structure.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const originalText = downloadButton.innerHTML;
    downloadButton.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        Скачано
    `;
    downloadButton.classList.add('success');
    
    setTimeout(() => {
        downloadButton.innerHTML = originalText;
        downloadButton.classList.remove('success');
    }, 2000);
}

// Export module API
window.HeadingsModule = {
    initHeadingsModule: initHeadingsModule,
    displayHeadingsStructure: displayHeadingsStructure,
    initializeHeadingsAccordion: initializeHeadingsAccordion
}; 