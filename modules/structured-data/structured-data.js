// Structured Data Module - handles "Structured Data" accordion functionality

// Module state variables
let structuredDataInitialized = false;

// Dependencies - currently no external dependencies needed

// Initialize the module with dependencies
function initStructuredDataModule(dependencies = {}) {
    console.log('Structured Data module initialized');
}

// Format JSON-LD data for display
function formatJsonLd(jsonLd) {
    if (!jsonLd) return '';
    
    // Remove formatted property if it exists
    const cleanJsonLd = Array.isArray(jsonLd) 
        ? jsonLd.map(item => {
            const { formatted, ...rest } = item;
            return rest;
        })
        : (() => {
            const { formatted, ...rest } = jsonLd;
            return rest;
        })();

    return JSON.stringify(cleanJsonLd, null, 2);
}

// Display JSON-LD data with syntax highlighting
function displayJsonLd(jsonLd) {
    const jsonLdContainer = document.getElementById('jsonLdContainer');
    if (!jsonLd || (Array.isArray(jsonLd) && jsonLd.length === 0)) {
        jsonLdContainer.innerHTML = '<div class="no-data">JSON-LD разметка отсутствует</div>';
        return;
    }

    const jsonLdArray = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
    
    // Create JSON-LD blocks
    const jsonLdBlocks = document.createElement('div');
    jsonLdArray.forEach((item, index) => {
        const block = document.createElement('div');
        block.className = 'jsonld-block';
        
        const data = document.createElement('pre');
        data.className = 'jsonld-data';
        
        // Форматируем JSON с подсветкой
        const formattedJson = formatJsonLd(item);
        const lines = formattedJson.split('\n');
        let currentType = null;
        let inTypeArray = false;
        
        const highlightedLines = lines.map((line, lineIndex) => {
            // Проверяем начало массива @type
            if (line.includes('"@type": [')) {
                inTypeArray = true;
                currentType = null;
            }
            // Проверяем конец массива @type
            else if (line.includes(']') && inTypeArray) {
                inTypeArray = false;
                currentType = null;
            }
            // Если мы внутри массива @type, извлекаем тип
            else if (inTypeArray) {
                const typeMatch = line.match(/"([^"]+)"/);
                if (typeMatch) {
                    currentType = typeMatch[1];
                }
            }
            // Проверяем одиночное значение @type
            else if (line.includes('"@type":')) {
                const typeMatch = line.match(/"@type":\s*"([^"]+)"/);
                if (typeMatch) {
                    currentType = typeMatch[1];
                }
            }
            
            // Подсветка ключей
            line = line.replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>');
            
            // Подсветка строковых значений
            line = line.replace(/: "([^"]*)"/g, ': <span class="json-string">"$1"</span>');
            
            // Подсветка чисел
            line = line.replace(/: (\d+)/g, ': <span class="json-number">$1</span>');
            
            // Подсветка булевых значений
            line = line.replace(/: (true|false)/g, ': <span class="json-boolean">$1</span>');
            
            // Подсветка null
            line = line.replace(/: null/g, ': <span class="json-null">null</span>');
            
            // Добавляем data-type если есть текущий тип
            if (currentType) {
                return `<span class="jsonld-line" data-type="${currentType}">${line}</span>`;
            }
            
            return `<span class="jsonld-line">${line}</span>`;
        });
        
        data.innerHTML = highlightedLines.join('');
        block.appendChild(data);
        jsonLdBlocks.appendChild(block);
    });
    
    // Clear and update container
    jsonLdContainer.innerHTML = '';
    jsonLdContainer.appendChild(jsonLdBlocks);
}

// Highlight JSON-LD lines by schema type
function highlightJsonLdLine(schemaType) {
    const jsonLdBlocks = document.querySelectorAll('.jsonld-block');
    jsonLdBlocks.forEach(block => {
        const lines = block.querySelectorAll('.jsonld-line');
        lines.forEach(line => {
            // Проверяем, содержит ли строка @type и искомый тип
            const lineText = line.textContent.trim();
            if (lineText.includes('"@type"') && lineText.includes(schemaType)) {
                // Проверяем, является ли значение массивом
                const typeValueMatch = lineText.match(/"@type"\s*:\s*\[([^\]]+)\]/);
                if (typeValueMatch) {
                    const types = typeValueMatch[1].split(',').map(t => t.trim().replace(/"/g, ''));
                    if (types.includes(schemaType)) {
                        line.classList.add('highlighted');
                    } else {
                        line.classList.remove('highlighted');
                    }
                } else {
                    // Если это не массив, проверяем точное совпадение
                    if (lineText.includes(`"${schemaType}"`)) {
                        line.classList.add('highlighted');
                    } else {
                        line.classList.remove('highlighted');
                    }
                }
            } else {
                line.classList.remove('highlighted');
            }
        });
    });
}

// Extract schema types from JSON-LD data
function extractSchemaTypes(metadata) {
    const mainTypes = new Set();
    const nestedTypes = new Set();
    
    if (metadata.jsonld && metadata.jsonld.length > 0) {
        metadata.jsonld.forEach(data => {
            if (data.raw) {
                // Обрабатываем @graph если он есть
                const items = data.raw['@graph'] || [data.raw];
                items.forEach(item => {
                    // Функция для рекурсивного поиска типов
                    function extractTypes(obj, isMain = true) {
                        if (!obj || typeof obj !== 'object') return;
                        
                        if (obj['@type']) {
                            const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
                            types.forEach(type => {
                                if (isMain) {
                                    mainTypes.add(type);
                                } else {
                                    nestedTypes.add(type);
                                }
                            });
                        }
                        
                        // Рекурсивно проверяем все свойства объекта
                        Object.values(obj).forEach(value => {
                            if (typeof value === 'object' && value !== null) {
                                if (Array.isArray(value)) {
                                    value.forEach(item => extractTypes(item, false));
                                } else {
                                    extractTypes(value, false);
                                }
                            }
                        });
                    }
                    
                    extractTypes(item);
                });
            }
        });
    }
    
    // Добавляем типы из schemas, если они есть
    if (metadata.schemas && metadata.schemas.length > 0) {
        metadata.schemas.forEach(schema => {
            if (!mainTypes.has(schema)) {
                mainTypes.add(schema);
            }
        });
    }

    return Array.from(mainTypes);
}

// Initialize schema items event handlers
function initializeSchemaItemsHandlers() {
    const structuredDataContent = document.getElementById('structuredDataContent');
    const schemaItems = structuredDataContent.querySelectorAll('.schema-item');
    
    schemaItems.forEach(item => {
        item.addEventListener('click', () => {
            // Remove active class from all schema items
            schemaItems.forEach(si => si.classList.remove('active'));
            // Add active class to clicked item
            item.classList.add('active');
            
            const selectedType = item.dataset.type;
            
            // Remove highlight from all lines
            const allLines = document.querySelectorAll('.jsonld-line');
            allLines.forEach(line => {
                line.classList.remove('highlighted');
            });
            
            // Find and highlight matching lines
            const matchingLines = document.querySelectorAll(`.jsonld-line[data-type="${selectedType}"]`);
            matchingLines.forEach(line => {
                line.classList.add('highlighted');
                
                // Scroll to the first matching line
                if (matchingLines[0] === line) {
                    const container = document.getElementById('jsonLdContainer');
                    const containerRect = container.getBoundingClientRect();
                    const lineRect = line.getBoundingClientRect();
                    const containerScrollTop = container.scrollTop;
                    
                    // Вычисляем позицию для скролла, чтобы строка была видна
                    const scrollTop = containerScrollTop + (lineRect.top - containerRect.top) - (containerRect.height / 3);
                    
                    container.scrollTo({
                        top: scrollTop,
                        behavior: 'smooth'
                    });
                }
            });
        });
    });
}

// Initialize accordion functionality
function initializeStructuredDataAccordion() {
    const structuredDataContent = document.getElementById('structuredDataContent');
    const structuredDataAccordionHeader = structuredDataContent.querySelector('.accordion-header');
    
    if (structuredDataAccordionHeader) {
        structuredDataAccordionHeader.addEventListener('click', () => {
            const content = structuredDataAccordionHeader.nextElementSibling;
            const icon = structuredDataAccordionHeader.querySelector('.accordion-icon');
            
            if (content.style.maxHeight) {
                content.style.maxHeight = null;
                icon.textContent = '▼';
            } else {
                content.style.maxHeight = content.scrollHeight + "px";
                icon.textContent = '▲';
                
                // Add event listener for validation button when accordion is opened
                setTimeout(() => {
                    const validateButton = document.querySelector('.validate-schema');
                    if (validateButton) {
                        validateButton.addEventListener('click', async () => {
                            try {
                                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                                const url = tab.url;
                                const validatorUrl = `https://search.google.com/test/rich-results?url=${encodeURIComponent(url)}`;
                                window.open(validatorUrl, '_blank');
                            } catch (error) {
                                console.error('Error opening validator:', error);
                            }
                        });
                    }
                }, 0);
            }
        });
    }
}

// Main display function for structured data
function displayStructuredData(metadata) {
    const structuredDataContent = document.getElementById('structuredDataContent');
    let structuredDataHtml = '';

    // Всегда рендерим аккордеон
    structuredDataHtml += '<div class="meta-group">';

    const schemaTags = [];
    const allTypes = extractSchemaTypes(metadata);
    const maxVisibleTypes = 3;
    if (allTypes.length > maxVisibleTypes) {
        allTypes.slice(0, maxVisibleTypes).forEach(type => {
            schemaTags.push(`<span class=\"og-info-tag\">${type}</span>`);
        });
        const hiddenCount = allTypes.length - maxVisibleTypes;
        const hiddenTypes = allTypes.slice(maxVisibleTypes).join(', ');
        schemaTags.push(`<span class=\"og-info-tag\" title=\"Скрытые типы: ${hiddenTypes}\">+${hiddenCount}</span>`);
    } else if (allTypes.length) {
        allTypes.forEach(type => { schemaTags.push(`<span class=\"og-info-tag\">${type}</span>`); });
    }

    structuredDataHtml += `<div class=\"meta-group-title accordion-header\">
        <span>Структурированные данные</span>
        <div class=\"og-info-wrapper\">${schemaTags.join('')}</div>
        <span class=\"accordion-icon\">▼</span>
    </div>`;
    structuredDataHtml += '<div class=\"accordion-content\">';

    let hasAny = (metadata.schemas && metadata.schemas.length > 0) || (metadata.jsonld && metadata.jsonld.length > 0);
    if (metadata.schemas && metadata.schemas.length > 0) {
        structuredDataHtml += '<div class=\"meta-section\">';
        structuredDataHtml += '<div class=\"meta-section-title\">JSON-LD разметка</div>';
        structuredDataHtml += '<div class=\"schemas-container\">';
        structuredDataHtml += metadata.schemas.map(schema => `<span class=\"schema-item\" data-type=\"${schema}\">${schema}</span>`).join('');
        structuredDataHtml += '</div>';
        structuredDataHtml += '</div>';
    }

    if (metadata.jsonld && metadata.jsonld.length > 0) {
        structuredDataHtml += '<div class=\"meta-section\">';
        structuredDataHtml += '<div id=\"jsonLdContainer\" class=\"jsonld-container\"></div>';
        structuredDataHtml += '</div>';
    }

    if (!hasAny) {
        structuredDataHtml += '<div class=\"no-data\">Структурированные данные не найдены</div>';
    } else {
        structuredDataHtml += `
            <div class=\"validation-actions\">
                <button class=\"action-button validate-schema\">
                    <svg width=\"12\" height=\"12\" viewBox=\"0 0 24 24\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">
                        <path d=\"M9 16.17L4.83 12L3.41 13.41L9 19L21 7L19.59 5.59L9 16.17Z\" fill=\"currentColor\"/>
                    </svg>
                    Проверить в Google Rich Results
                </button>
            </div>
        `;
    }

    structuredDataHtml += '</div></div>';

    if (structuredDataContent) {
        structuredDataContent.innerHTML = structuredDataHtml;
    }

    // Initialize accordion functionality
    initializeStructuredDataAccordion();

    // Display JSON-LD data if exists
    if (metadata.jsonld && metadata.jsonld.length > 0) {
        displayJsonLd(metadata.jsonld);
    }

    // Initialize schema items event handlers
    initializeSchemaItemsHandlers();
}

// Export module API
window.StructuredDataModule = {
    initStructuredDataModule: initStructuredDataModule,
    displayStructuredData: displayStructuredData,
    displayJsonLd: displayJsonLd,
    formatJsonLd: formatJsonLd,
    highlightJsonLdLine: highlightJsonLdLine,
    initializeStructuredDataAccordion: initializeStructuredDataAccordion
}; 