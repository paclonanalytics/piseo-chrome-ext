// Links Module - handles link analysis functionality

// Module state variables
let linksDataCache = null;
let dependencies = null;

// Initialize the module with dependencies
function initLinksModule(deps = {}) {
    dependencies = deps;
    console.log('Links module initialized');
}

// Analyze links data and return statistics
function analyzeLinksData(linksData) {
    if (!linksData || !Array.isArray(linksData.links)) {
        return getEmptyStats();
    }

    const links = linksData.links;
    const currentDomain = linksData.currentDomain;
    
    // Calculate statistics
    const allLinks = links.length;
    const uniqueUrls = new Set(links.map(link => link.url)).size;
    
    const internal = links.filter(link => link.type === 'internal').length;
    const external = links.filter(link => link.type === 'external').length;
    
    const externalLinks = links.filter(link => link.type === 'external');
    const dofollow = externalLinks.filter(link => !link.nofollow).length;
    const nofollow = externalLinks.filter(link => link.nofollow).length;
    
    const anchors = links.filter(link => link.anchorText && link.anchorText.trim() !== '').length;
    const noAnchors = links.filter(link => !link.anchorText || link.anchorText.trim() === '').length;
    
    // Count self-referential links
    const selfReferential = links.filter(link => 
        isSelfReferencingLink(link.url, linksData.currentUrl)
    ).length;
    
    // Calculate links to text characters ratio
    const textCharacters = linksData.textCharacters || 0;
    const linksToTextRatio = textCharacters > 0 ? parseFloat(((allLinks / textCharacters) * 1000).toFixed(2)) : 0; // per 1000 characters
    
    // Count various error types
    const errorsData = analyzeLinksErrors(links, linksData);

    return {
        allLinks,
        unique: uniqueUrls,
        internal,
        external,
        dofollow,
        nofollow,
        anchors,
        noAnchors,
        selfReferential,
        linksToTextRatio,
        textCharacters,
        errors: errorsData
    };
}

// Analyze links for various errors
function analyzeLinksErrors(links, linksData) {
    const errors = {
        externalNoNofollow: 0,
        externalNoBlank: 0,
        selfReferential: 0,
        empty: 0,
        containsHtmlTags: 0,
        duplicateAnchors: 0,
        imageNoAlt: 0,
        total: 0
    };
    
    // Count anchor duplicates
    const anchorCounts = {};
    links.forEach(link => {
        if (link.anchorText && link.anchorText.trim()) {
            const key = `${link.url}|${link.anchorText.trim()}`;
            anchorCounts[key] = (anchorCounts[key] || 0) + 1;
        }
    });
    
    links.forEach(link => {
        // 1. External links without nofollow
        if (link.type === 'external' && !link.nofollow) {
            errors.externalNoNofollow++;
        }
        
        // 2. External links without _blank
        if (link.type === 'external' && !link.hasBlankTarget) {
            errors.externalNoBlank++;
        }
        
        // 3. Self-referential links (non-anchor)
        if (isSelfReferencingLink(link.url, linksData.currentUrl) && !link.url.includes('#')) {
            errors.selfReferential++;
        }
        
        // 4. Empty links (no text, no images, no filled title)
        const hasText = link.anchorText && link.anchorText.trim();
        const hasTitle = link.title && link.title.trim();
        if (!hasText && !link.hasImage && !hasTitle) {
            errors.empty++;
        }
        
        // 5. Links containing HTML tags
        if (link.hasHeadings || link.hasOtherTags) {
            errors.containsHtmlTags++;
        }
        
        // 6. Links with images without alt
        if (link.hasMissingAlt) {
            errors.imageNoAlt++;
        }
    });
    
    // Count duplicate anchors (more than 2 links with same anchor to same URL)
    Object.values(anchorCounts).forEach(count => {
        if (count > 2) {
            errors.duplicateAnchors += count;
        }
    });
    
    // Calculate total unique errors (a link can have multiple error types)
    const linksWithErrors = new Set();
    links.forEach(link => {
        let hasError = false;
        
        if (link.type === 'external' && !link.nofollow) hasError = true;
        if (link.type === 'external' && !link.hasBlankTarget) hasError = true;
        if (isSelfReferencingLink(link.url, linksData.currentUrl) && !link.url.includes('#')) hasError = true;
        
        // Check for empty links (no text, no images, no filled title)
        const hasText = link.anchorText && link.anchorText.trim();
        const hasTitle = link.title && link.title.trim();
        if (!hasText && !link.hasImage && !hasTitle) hasError = true;
        
        if (link.hasHeadings || link.hasOtherTags) hasError = true;
        if (link.hasMissingAlt) hasError = true;
        
        const anchorKey = `${link.url}|${link.anchorText ? link.anchorText.trim() : ''}`;
        if (anchorCounts[anchorKey] > 2) hasError = true;
        
        if (hasError) {
            linksWithErrors.add(link.url + '|' + (link.anchorText || ''));
        }
    });
    
    errors.total = linksWithErrors.size;
    return errors;
}

// Get empty statistics object
function getEmptyStats() {
    return {
        allLinks: 0,
        unique: 0,
        internal: 0,
        external: 0,
        dofollow: 0,
        nofollow: 0,
        anchors: 0,
        noAnchors: 0,
        selfReferential: 0,
        linksToTextRatio: 0,
        textCharacters: 0,
        errors: {
            externalNoNofollow: 0,
            externalNoBlank: 0,
            selfReferential: 0,
            empty: 0,
            containsHtmlTags: 0,
            duplicateAnchors: 0,
            imageNoAlt: 0,
            total: 0
        }
    };
}

// Display links statistics in metadata tab
function displayLinksStatsInMetadata(linksData) {
    const metadataTab = document.getElementById('metadata');
    const textStatsContent = document.getElementById('textStatsContent');
    if (!metadataTab || !textStatsContent) return;

    const stats = analyzeLinksData(linksData);

    // Find Text Stats section to insert before it
    const textStatsSection = textStatsContent.closest('.metadata-section');
    if (!textStatsSection) return;

    // Create or reuse a dedicated metadata-section for internal links stats
    let section = document.getElementById('internalLinksStatsSection');
    if (!section) {
        section = document.createElement('div');
        section.className = 'metadata-section';
        section.id = 'internalLinksStatsSection';

        // Place immediately after Text Statistics section
        metadataTab.insertBefore(section, textStatsSection.nextSibling);
    } else {
        // Ensure it stays immediately below Text Statistics
        if (section.previousSibling !== textStatsSection) {
            metadataTab.insertBefore(section, textStatsSection.nextSibling);
        }
    }

    section.innerHTML = `
        <div class="meta-group">
            <div class="meta-section">
                <div style="display:flex; gap:8px; width:100%;">
                    <!-- Left: Internal links -->
                    <div class="text-stats" style="flex:1;">
                        <div class="meta-item">
                            <div class="meta-label">Internal links</div>
                            <div class="meta-value">
                                <div class="stat-item">
                                    <div class="stat-value">${stats.internal}</div>
                                    <div class="stat-label">Internal</div>
                                </div>
                                <div class="stat-item">
                                    <div class="stat-value">${stats.external}</div>
                                    <div class="stat-label">External</div>
                                </div>
                                <div class="stat-item errors-stat metadata-errors-stat" data-errors='${JSON.stringify(stats.errors)}'>
                                    <div class="stat-value errors-count ${stats.errors.total === 0 ? 'errors-zero' : 'errors-positive'}">${stats.errors.total}</div>
                                    <div class="stat-label">Warnings</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Right: Images statistics -->
                    <div class="text-stats" style="flex:1;">
                        <div class="meta-item">
                            <div class="meta-label">Images metrics</div>
                            <div class="meta-value">
                                ${(() => {
                                    try {
                                        const imgs = (window.ImagesModule && window.ImagesModule.getImagesDataCache) ? (window.ImagesModule.getImagesDataCache()?.images || []) : [];
                                        const allImages = imgs.length;
                                        const withoutAlt = imgs.filter(im => !im.alt || im.alt.trim() === '').length;
                                        const resolutionMismatch = imgs.filter(im => im.resolutionMismatch).length;
                                        const warnings = withoutAlt + resolutionMismatch;
                                        return `
                                            <div class=\"stat-item\">
                                                <div class=\"stat-value\">${allImages}</div>
                                                <div class=\"stat-label\">All images</div>
                                            </div>
                                            <div class=\"stat-item images-warnings-stat\" data-alt=\"${withoutAlt}\" data-mismatch=\"${resolutionMismatch}\">
                                                <div class=\"stat-value ${warnings === 0 ? 'errors-zero' : 'errors-positive'}\">${warnings}</div>
                                                <div class=\"stat-label\">Warnings</div>
                                            </div>
                                        `;
                                    } catch (e) {
                                        return `
                                            <div class=\"stat-item\"><div class=\"stat-value\">0</div><div class=\"stat-label\">All images</div></div>
                                            <div class=\"stat-item images-warnings-stat\" data-alt=\"0\" data-mismatch=\"0\"><div class=\"stat-value errors-zero\">0</div><div class=\"stat-label\">Warnings</div></div>
                                        `;
                                    }
                                })()}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    // Initialize tooltips for Overview stats
    try { initializeOverviewImagesWarningsTooltip(); } catch (e) {}
    try { initializeErrorsTooltips(); } catch (e) {}
}

// Display full links analysis in Links tab
function displayLinksAnalysis(linksData) {
    const linksContent = document.getElementById('links');
    if (!linksContent) return;

    if (!linksData || !Array.isArray(linksData.links)) {
        linksContent.innerHTML = '<div class="no-data">Нет данных о ссылках</div>';
        return;
    }

    const stats = analyzeLinksData(linksData);
    const links = linksData.links;

    linksContent.innerHTML = `
        <div class="links-section">
            <div class="meta-group">
                <div class="meta-group-title">Internal link analysis</div>
                <div class="meta-section">
                    <div class="meta-item">
                        <div class="meta-label">Internal links</div>
                        <div class="meta-value">
                            <div class="stat-item">
                                <div class="stat-value">${stats.allLinks}</div>
                                <div class="stat-label">All links</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">${stats.unique}</div>
                                <div class="stat-label">Unique</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">${stats.internal}</div>
                                <div class="stat-label">Internal</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">${stats.external}</div>
                                <div class="stat-label">External</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">${stats.nofollow}</div>
                                <div class="stat-label">Nofollow</div>
                            </div>
                            <div class="stat-item errors-stat" data-errors='${JSON.stringify(stats.errors)}'>
                                <div class="stat-value errors-count ${stats.errors.total === 0 ? 'errors-zero' : 'errors-positive'}">${stats.errors.total}</div>
                                <div class="stat-label">Warnings</div>
                            </div>
                            <div class="stat-item links-ratio-stat" data-links="${stats.allLinks || 0}" data-chars="${stats.textCharacters || 0}">
                                <div class="stat-value">${stats.linksToTextRatio}</div>
                                <div class="stat-label">Links/1000 chars</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="meta-group">
                <div class="meta-section">
                    <div class="links-filters">
                        <button class="filter-btn active" data-filter="all">Все</button>
                        <button class="filter-btn" data-filter="internal">Internal</button>
                        <button class="filter-btn" data-filter="external">External</button>
                        <button class="filter-btn" data-filter="dofollow">Dofollow</button>
                        <button class="filter-btn" data-filter="nofollow">Nofollow</button>
                        <button class="filter-btn" data-filter="anchors">Text</button>
                        <button class="filter-btn" data-filter="no-anchors">No Text</button>
                        <button class="filter-btn" data-filter="anchor-links"># anchor</button>
                    </div>
                    <div class="error-filter-row">
                        <button class="filter-btn error-filter-btn" data-filter="errors">Links with Warnings (${stats.errors.total})</button>
                        <button class="csv-export-btn" id="exportLinksCSV" title="Экспорт в CSV">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                <polyline points="7,10 12,15 17,10"></polyline>
                                <line x1="12" y1="15" x2="12" y2="3"></line>
                            </svg>
                            CSV
                        </button>
                    </div>
                    <div class="error-sub-filters" id="errorSubFilters" style="display: none;">
                        <!-- Error sub-filters will be populated here -->
                    </div>
                    <div class="error-note" id="errorNote" style="display: none;">
                        <!-- Error notes will be displayed here -->
                    </div>
                    <div class="links-table-container">
                                                    <table class="links-table">
                                <thead>
                                    <tr>
                                        <th>Count</th>
                                        <th>URL</th>
                                        <th>Link text</th>
                                        <th>Has Image</th>
                                        <th>Nofollow</th>
                                    </tr>
                                </thead>
                                <tbody id="linksTableBody">
                                    ${generateLinksTableRows(links, linksData)}
                                </tbody>
                            </table>
                    </div>
                </div>
            </div>
        </div>
    `;

    initializeLinksFilters(links);
    initializeCSVExport(links);
    initializeImageTooltips();
    initializeWarningTooltips();
    initializeRatioTooltips();
    initializeErrorsTooltips();
    initializeHtmlCodePopup();
}

// Generate table rows for links
function generateLinksTableRows(links, linksData) {
    if (!Array.isArray(links) || links.length === 0) {
        return '<tr><td colspan="5" class="no-data">Нет ссылок для отображения</td></tr>';
    }

    // Group links by URL, anchor text, nofollow status, and image presence
    const groupedLinks = {};
    
    links.forEach(link => {
        const key = `${link.url}|${link.anchorText || ''}|${!!link.nofollow}|${!!link.hasImage}`;
        if (!groupedLinks[key]) {
            groupedLinks[key] = {
                ...link,
                count: 0,
                htmlCodes: [] // Array to store all HTML codes for this group
            };
        }
        groupedLinks[key].count++;
        // Add HTML code to the array (always add, we'll handle duplicates later if needed)
        if (link.htmlCode) {
            groupedLinks[key].htmlCodes.push(link.htmlCode);
        }
    });

    return Object.values(groupedLinks)
        .sort((a, b) => b.count - a.count)
        .map(link => {
            // Remove duplicate HTML codes while preserving order
            if (link.htmlCodes && link.htmlCodes.length > 0) {
                link.htmlCodes = [...new Set(link.htmlCodes)];
            }
            // Generate link text display with title consideration
            let anchorText = '';
            const hasText = link.anchorText && link.anchorText.trim();
            const hasTitle = link.title && link.title.trim();
            
            if (hasText) {
                anchorText = escapeHtml(link.anchorText.trim());
            } else if (!hasText && !hasTitle) {
                anchorText = '<span class="missing-text-and-title">Missing Text and Title</span>';
            } else if (!hasText && hasTitle) {
                anchorText = `<span class="missing-text">Missing Text</span><br><span class="has-title">Has Title: ${escapeHtml(link.title.trim())}</span>`;
            } else {
                anchorText = '<span class="missing-text">Missing Text</span>';
            }
            
            // Create tooltip that includes both URL and title
            let tooltipText = escapeHtml(link.url);
            if (link.title && link.title.trim()) {
                tooltipText += `\nTitle: ${escapeHtml(link.title.trim())}`;
            }

            let nofollowCell = '';
            if (link.type === 'external') {
                if (link.nofollow) {
                    nofollowCell = '<span class="nofollow-yes">Yes</span>';
                } else {
                    nofollowCell = '<span class="nofollow-warning" title="Внешняя ссылка без nofollow">No</span>';
                }
            } else {
                nofollowCell = '<span class="nofollow-na">-</span>';
            }

            // Get all errors for this specific link
            const linkErrors = getLinkErrors(link, linksData.currentUrl, linksData.links);
            
            // Build warning indicator with comprehensive tooltip
            let countCellContent = link.count;
            if (linkErrors.length > 0) {
                const tooltipText = linkErrors.join('|||'); // Use ||| as separator for multi-line tooltip
                countCellContent = `<span class="warning-indicator" data-tooltip="${escapeHtml(tooltipText)}">⚠️</span> ${link.count}`;
            }
            
            // Calculate values for data attributes (needed for filtering)
            const isSelfReference = isSelfReferencingLink(link.url, linksData.currentUrl);
            const hasHeadings = link.hasHeadings;
            const linkHasText = link.anchorText && link.anchorText.trim();
            const linkHasTitle = link.title && link.title.trim();
            const isEmpty = !linkHasText && !link.hasImage && !linkHasTitle;

            // Generate Has Image cell content
            let hasImageCell = '';
            if (link.hasImage && link.imageData) {
                const hasAlt = link.imageData.alt && link.imageData.alt.trim() !== '';
                
                // Build tooltip content
                let tooltipContent = `<img src="${escapeHtml(link.imageData.src)}" style="max-width: 150px;" alt="${escapeHtml(link.imageData.alt || '')}" />`;
                if (hasAlt) {
                    tooltipContent += `<div style="margin-top: 8px; color: #e0e0e0; font-size: 12px; text-align: center; word-wrap: break-word; max-width: 150px;">${escapeHtml(link.imageData.alt)}</div>`;
                }
                
                // Image - green Yes with image tooltip (no warning icon)
                hasImageCell = `<span class="has-image-yes" data-tooltip-html="${escapeHtml(tooltipContent)}">Yes</span>`;
            } else {
                hasImageCell = '<span class="no-image">-</span>';
            }

            // HTML codes collected for this link group
            
            // Get errors for this link group
            const linkGroupErrors = getLinkErrors(link, linksData.currentUrl, linksData.links);
            
            return `
                <tr class="link-row" 
                    data-type="${link.type}" 
                    data-nofollow="${link.nofollow}" 
                    data-has-anchor="${link.anchorText && link.anchorText.trim() ? 'true' : 'false'}"
                    data-has-title="${link.title ? 'true' : 'false'}"
                    data-has-image="${link.hasImage ? 'true' : 'false'}"
                    data-self-reference="${isSelfReference}"
                    data-has-headings="${hasHeadings}"
                    data-is-empty="${isEmpty}">
                    <td class="count-cell clickable-count" 
                        data-html-codes="${escapeHtml(JSON.stringify(link.htmlCodes || []))}"
                        data-link-errors="${escapeHtml(JSON.stringify(linkGroupErrors))}"
                        data-link-url="${escapeHtml(link.url)}"
                        data-link-text="${escapeHtml(link.anchorText || '')}"
                        data-link-count="${link.count}">${countCellContent}</td>
                    <td class="url-cell">
                        <a href="${escapeHtml(link.url)}" target="_blank" title="${tooltipText}">
                            ${formatUrlForDisplay(link.url, link.type)}
                        </a>
                    </td>
                    <td class="anchor-cell">${anchorText}</td>
                    <td class="has-image-cell">${hasImageCell}</td>
                    <td class="nofollow-cell">${nofollowCell}</td>
                </tr>
            `;
        }).join('');
}

// Initialize filter functionality
function initializeLinksFilters(links) {
    const filterButtons = document.querySelectorAll('.filter-btn');
    const tableBody = document.getElementById('linksTableBody');
    
    if (!tableBody) return;

    filterButtons.forEach(button => {
        button.addEventListener('click', () => {
            // Update active filter button
            filterButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            const filter = button.getAttribute('data-filter');
            
            // Handle errors filter specially
            if (filter === 'errors') {
                showErrorSubFilters(links);
                filterLinksTable(filter, links);
                // Show default "all-errors" note
                showErrorNote('all-errors');
            } else {
                hideErrorSubFilters();
                filterLinksTable(filter, links);
            }
        });
    });
    
    // Set initial state - "Все" is active
    const allButton = document.querySelector('.filter-btn[data-filter="all"]');
    if (allButton) {
        allButton.classList.add('active');
    }
}

// Show error sub-filters
function showErrorSubFilters(links) {
    const subFiltersContainer = document.getElementById('errorSubFilters');
    if (!subFiltersContainer) return;
    
    const stats = analyzeLinksData({ links, currentUrl: getLinksDataCache()?.currentUrl || '' });
    const errors = stats.errors;
    
    // Define all possible error types with their data and labels
    const errorTypes = [
        {
            key: 'externalNoNofollow',
            type: 'external-no-nofollow',
            label: 'External links without "nofollow"',
            count: errors.externalNoNofollow
        },
        {
            key: 'externalNoBlank',
            type: 'external-no-blank',
            label: 'External links without "_blank"',
            count: errors.externalNoBlank
        },
        {
            key: 'selfReferential',
            type: 'self-referential',
            label: 'Self-referential links',
            count: errors.selfReferential
        },
        {
            key: 'empty',
            type: 'empty',
            label: 'Empty links',
            count: errors.empty
        },
        {
            key: 'containsHtmlTags',
            type: 'html-tags',
            label: 'Links contains HTML tags',
            count: errors.containsHtmlTags
        },
        {
            key: 'duplicateAnchors',
            type: 'duplicate-anchors',
            label: 'More than 2 links with the same anchor',
            count: errors.duplicateAnchors
        },
        {
            key: 'imageNoAlt',
            type: 'image-no-alt',
            label: 'Link with image without alt',
            count: errors.imageNoAlt
        }
    ];
    
    // Filter out error types with 0 count
    const visibleErrorTypes = errorTypes.filter(errorType => errorType.count > 0);
    
    // Generate buttons HTML - start with "All errors" button
    let buttonsHTML = `<button class="error-sub-filter-btn active" data-error-type="all-errors">
        All errors (${errors.total})
    </button>`;
    
    // Add specific error type buttons for visible error types only
    buttonsHTML += visibleErrorTypes.map(errorType => 
        `<button class="error-sub-filter-btn" data-error-type="${errorType.type}">
            ${errorType.label} (${errorType.count})
        </button>`
    ).join('');
    
    subFiltersContainer.innerHTML = `
        <div class="error-sub-filters-title">Типы ошибок:</div>
        <div class="error-sub-filters-buttons">
            ${buttonsHTML}
        </div>
    `;
    
    subFiltersContainer.style.display = 'block';
    
    // Add event listeners to sub-filter buttons
    const subFilterButtons = subFiltersContainer.querySelectorAll('.error-sub-filter-btn');
    subFilterButtons.forEach(button => {
        button.addEventListener('click', () => {
            // Update active sub-filter button
            subFilterButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            const errorType = button.getAttribute('data-error-type');
            showErrorNote(errorType);
            filterLinksByErrorType(errorType, links);
        });
    });
}

// Hide error sub-filters
function hideErrorSubFilters() {
    const subFiltersContainer = document.getElementById('errorSubFilters');
    const noteContainer = document.getElementById('errorNote');
    
    if (subFiltersContainer) {
        subFiltersContainer.style.display = 'none';
    }
    if (noteContainer) {
        noteContainer.style.display = 'none';
    }
}

// Show error note based on error type
function showErrorNote(errorType) {
    const noteContainer = document.getElementById('errorNote');
    if (!noteContainer) return;
    
    const notes = {
        'all-errors': 'Отображаются все ссылки, которые содержат хотя бы одну из найденных ошибок. Для получения конкретных рекомендаций выберите определенный тип ошибки.',
        'external-no-nofollow': 'Рекомендуется для ссылок ведущих на внешние ресурсы использовать атрибут rel="nofollow"',
        'external-no-blank': 'Рекомендуется для ссылок ведущих на внешние ресурсы использовать атрибут target="_blank" для того чтобы страница открывалась в новой вкладке браузера для повышения поведенческих метрик на сайте.',
        'self-referential': 'Во избежание создания циклических переходов рекомендуется сократить число ссылок ведущих на текущую страницу. Такие ссылки не несут пользы для пользователя.',
        'empty': 'Пустые ссылки которые не содержат текста или изображения не являются полезными для пользователя, так как не дают понимания о том куда пользователь попадет после клика, а также имеют низкую оценку со стороны поисковых систем.',
        'html-tags': 'Использование внутри ссылки <a href=""></a> тегов заголовков (h1-h6), абзацев (p) и списков (ul, ol, li) не рекомендуется со стороны поисковых систем.',
        'duplicate-anchors': 'Рекомендуется использовать разный текст для ссылок на одну и ту же страницу, для разнообразия анкорлиста',
        'image-no-alt': 'Рекомендуется использовать тег alt для изображений которые содержатся в ссылках.'
    };
    
    noteContainer.innerHTML = `<div class="error-note-content">${notes[errorType] || ''}</div>`;
    noteContainer.style.display = 'block';
}

// Filter links by specific error type
function filterLinksByErrorType(errorType, links) {
    const linksData = getLinksDataCache();
    let filteredLinks = [];
    
    // Count anchor duplicates for duplicate-anchors filter
    const anchorCounts = {};
    links.forEach(link => {
        if (link.anchorText && link.anchorText.trim()) {
            const key = `${link.url}|${link.anchorText.trim()}`;
            anchorCounts[key] = (anchorCounts[key] || 0) + 1;
        }
    });
    
    switch (errorType) {
        case 'all-errors':
            // Show all links that have any errors
            filteredLinks = filterLinksWithErrors(links);
            break;
        case 'external-no-nofollow':
            filteredLinks = links.filter(link => link.type === 'external' && !link.nofollow);
            break;
        case 'external-no-blank':
            filteredLinks = links.filter(link => link.type === 'external' && !link.hasBlankTarget);
            break;
        case 'self-referential':
            filteredLinks = links.filter(link => 
                isSelfReferencingLink(link.url, linksData?.currentUrl) && !link.url.includes('#')
            );
            break;
        case 'empty':
            filteredLinks = links.filter(link => {
                const hasText = link.anchorText && link.anchorText.trim();
                const hasTitle = link.title && link.title.trim();
                return !hasText && !link.hasImage && !hasTitle;
            });
            break;
        case 'html-tags':
            filteredLinks = links.filter(link => link.hasHeadings || link.hasOtherTags);
            break;
        case 'duplicate-anchors':
            filteredLinks = links.filter(link => {
                if (!link.anchorText || !link.anchorText.trim()) return false;
                const key = `${link.url}|${link.anchorText.trim()}`;
                return anchorCounts[key] > 2;
            });
            break;
        case 'image-no-alt':
            filteredLinks = links.filter(link => link.hasMissingAlt);
            break;
        default:
            filteredLinks = links;
    }
    
    const tableBody = document.getElementById('linksTableBody');
    if (tableBody) {
        tableBody.innerHTML = generateLinksTableRows(filteredLinks, linksData);
        initializeImageTooltips();
        initializeWarningTooltips();
        initializeHtmlCodePopup();
    }
}

// Filter links table based on selected filter
function filterLinksTable(filter, links) {
    let filteredLinks = links;
    
    switch (filter) {
        case 'internal':
            filteredLinks = links.filter(link => link.type === 'internal');
            break;
        case 'external':
            filteredLinks = links.filter(link => link.type === 'external');
            break;
        case 'dofollow':
            filteredLinks = links.filter(link => !link.nofollow);
            break;
        case 'nofollow':
            filteredLinks = links.filter(link => link.type === 'external' && link.nofollow);
            break;
        case 'anchors':
            filteredLinks = links.filter(link => link.anchorText && link.anchorText.trim() !== '');
            break;
        case 'no-anchors':
            filteredLinks = links.filter(link => !link.anchorText || link.anchorText.trim() === '');
            break;
        case 'anchor-links':
            filteredLinks = links.filter(link => link.url && link.url.includes('#'));
            break;
        case 'errors':
            filteredLinks = filterLinksWithErrors(links);
            break;
        case 'all':
        default:
            // Show all links
            break;
    }
    
    const tableBody = document.getElementById('linksTableBody');
    if (tableBody) {
        // Get the cached links data for the current URL
        const currentLinksData = getLinksDataCache();
        tableBody.innerHTML = generateLinksTableRows(filteredLinks, currentLinksData);
        // Reinitialize tooltips after table update
        initializeImageTooltips();
        initializeWarningTooltips();
        initializeHtmlCodePopup();
    }
}

// Initialize image tooltips functionality
function initializeImageTooltips() {
    // Create tooltip element if it doesn't exist
    let tooltip = document.getElementById('image-tooltip');
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = 'image-tooltip';
        tooltip.className = 'image-tooltip';
        tooltip.style.cssText = `
            position: absolute;
            background: rgba(0, 0, 0, 0.9);
            color: white;
            padding: 8px;
            border-radius: 4px;
            pointer-events: none;
            z-index: 10000;
            max-width: 200px;
            display: none;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
        `;
        document.body.appendChild(tooltip);
    }

    // Add event listeners to image indicators
    document.addEventListener('mouseover', (e) => {
        if (e.target.classList.contains('has-image-yes')) {
            const imageData = e.target;
            if (imageData && imageData.dataset.tooltipHtml) {
                tooltip.innerHTML = decodeHtml(imageData.dataset.tooltipHtml);
                tooltip.style.display = 'block';
                
                // Position tooltip to the left and above the cursor
                const rect = e.target.getBoundingClientRect();
                tooltip.style.left = (rect.left + window.scrollX - 220) + 'px'; // 220px to the left (200px image width + 20px margin)
                tooltip.style.top = (rect.top + window.scrollY - 120) + 'px'; // 120px above (100px image height + 20px margin)
            }
        }
    });

    document.addEventListener('mouseout', (e) => {
        if (e.target.classList.contains('has-image-yes')) {
            tooltip.style.display = 'none';
        }
    });

    document.addEventListener('mousemove', (e) => {
        if (tooltip.style.display === 'block') {
            tooltip.style.left = (e.clientX + window.scrollX - 220) + 'px'; // 220px to the left
            tooltip.style.top = (e.clientY + window.scrollY - 120) + 'px'; // 120px above
        }
    });
}

// Helper function to decode HTML entities
function decodeHtml(html) {
    const txt = document.createElement('textarea');
    txt.innerHTML = html;
    return txt.value;
}

// Filter links that have any errors
function filterLinksWithErrors(links) {
    const linksData = getLinksDataCache();
    
    // Count anchor duplicates
    const anchorCounts = {};
    links.forEach(link => {
        if (link.anchorText && link.anchorText.trim()) {
            const key = `${link.url}|${link.anchorText.trim()}`;
            anchorCounts[key] = (anchorCounts[key] || 0) + 1;
        }
    });
    
    return links.filter(link => {
        // Check for any error condition
        if (link.type === 'external' && !link.nofollow) return true;
        if (link.type === 'external' && !link.hasBlankTarget) return true;
        if (isSelfReferencingLink(link.url, linksData?.currentUrl) && !link.url.includes('#')) return true;
        
        // Check for empty links (no text, no images, no filled title)
        const hasText = link.anchorText && link.anchorText.trim();
        const hasTitle = link.title && link.title.trim();
        if (!hasText && !link.hasImage && !hasTitle) return true;
        
        if (link.hasHeadings || link.hasOtherTags) return true;
        if (link.hasMissingAlt) return true;
        
        const anchorKey = `${link.url}|${link.anchorText ? link.anchorText.trim() : ''}`;
        if (anchorCounts[anchorKey] > 2) return true;
        
        return false;
    });
}

// Initialize CSV export functionality
function initializeCSVExport(links) {
    const exportButton = document.getElementById('exportLinksCSV');
    if (!exportButton) return;

    exportButton.addEventListener('click', () => {
        exportLinksToCSV(links);
    });
}

// Initialize warning tooltips functionality
function initializeWarningTooltips() {
    // Create tooltip element if it doesn't exist
    let tooltip = document.getElementById('warning-tooltip');
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = 'warning-tooltip';
        tooltip.className = 'warning-tooltip';
        tooltip.style.display = 'none';
        document.body.appendChild(tooltip);
    }

    // Add event listeners to all warning indicators
    const warningIndicators = document.querySelectorAll('.warning-indicator[data-tooltip]');
    
    warningIndicators.forEach(indicator => {
        indicator.addEventListener('mouseover', function(e) {
            const tooltipText = this.getAttribute('data-tooltip');
            if (!tooltipText) return;
            
            // Format tooltip content - replace ||| with line breaks
            const formattedText = tooltipText.split('|||').map(line => 
                `<div class="warning-tooltip-line">• ${line.trim()}</div>`
            ).join('');
            
            tooltip.innerHTML = `<div class="warning-tooltip-content">${formattedText}</div>`;
            tooltip.style.display = 'block';
            
            // Position tooltip
            const rect = this.getBoundingClientRect();
            const tooltipRect = tooltip.getBoundingClientRect();
            
            // Position to the left and slightly above the cursor
            let left = rect.left + window.scrollX - tooltipRect.width - 10;
            let top = rect.top + window.scrollY - 10;
            
            // Keep tooltip within viewport bounds
            if (left < 10) {
                left = rect.right + window.scrollX + 10; // Show on right if not enough space on left
            }
            if (top < 10) {
                top = 10;
            }
            
            tooltip.style.left = `${left}px`;
            tooltip.style.top = `${top}px`;
        });
        
        indicator.addEventListener('mouseout', function() {
            tooltip.style.display = 'none';
        });
    });
}

// Initialize ratio tooltips functionality
function initializeRatioTooltips() {
    // Create tooltip element if it doesn't exist
    let tooltip = document.getElementById('ratio-tooltip');
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = 'ratio-tooltip';
        tooltip.className = 'ratio-tooltip';
        tooltip.style.display = 'none';
        document.body.appendChild(tooltip);
    }

    // Add event listeners to all ratio stats
    const ratioStats = document.querySelectorAll('.links-ratio-stat');
    
    ratioStats.forEach(stat => {
        stat.addEventListener('mouseover', function(e) {
            const links = this.getAttribute('data-links') || '0';
            const chars = this.getAttribute('data-chars') || '0';
            const ratio = chars > 0 ? parseFloat(((links / chars) * 1000).toFixed(2)) : 0;
            
            tooltip.innerHTML = `
                <div class="ratio-tooltip-content">
                    <div class="ratio-tooltip-title">Расчет соотношения ссылок к тексту:</div>
                    <div class="ratio-tooltip-formula">${links} ссылок ÷ ${chars} символов × 1000 = ${ratio}</div>
                    <div class="ratio-tooltip-note">Показывает количество ссылок на каждые 1000 символов текста</div>
                </div>
            `;
            tooltip.style.display = 'block';
            
            // Position tooltip
            const rect = this.getBoundingClientRect();
            const tooltipRect = tooltip.getBoundingClientRect();
            
            // Position above the stat item
            let left = rect.left + window.scrollX + (rect.width / 2) - (tooltipRect.width / 2);
            let top = rect.top + window.scrollY - tooltipRect.height - 10;
            
            // Keep tooltip within viewport bounds
            if (left < 10) {
                left = 10;
            } else if (left + tooltipRect.width > window.innerWidth - 10) {
                left = window.innerWidth - tooltipRect.width - 10;
            }
            
            if (top < 10) {
                top = rect.bottom + window.scrollY + 10; // Show below if not enough space above
            }
            
            tooltip.style.left = `${left}px`;
            tooltip.style.top = `${top}px`;
        });
        
        stat.addEventListener('mouseout', function() {
            tooltip.style.display = 'none';
        });
    });
}

// Initialize errors tooltips and click handlers
function initializeErrorsTooltips() {
    // Create tooltip element if it doesn't exist
    let tooltip = document.getElementById('errors-tooltip');
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = 'errors-tooltip';
        tooltip.className = 'errors-tooltip';
        tooltip.style.display = 'none';
        document.body.appendChild(tooltip);
    }

    // Add event listeners to all errors stats
    const errorsStats = document.querySelectorAll('.errors-stat');
    
    errorsStats.forEach(stat => {
        const errorsData = JSON.parse(stat.getAttribute('data-errors') || '{}');
        
        // Mouseover event for tooltip
        stat.addEventListener('mouseover', function(e) {
            if (errorsData.total === 0) {
                tooltip.innerHTML = `
                    <div class="errors-tooltip-content">
                        <div class="errors-tooltip-title">Ошибки не найдены</div>
                        <div class="errors-tooltip-message">Все ссылки на странице корректны</div>
                    </div>
                `;
            } else {
                const errorsList = [
                    { key: 'externalNoNofollow', label: 'External links without "nofollow"', count: errorsData.externalNoNofollow || 0 },
                    { key: 'externalNoBlank', label: 'External links without "_blank"', count: errorsData.externalNoBlank || 0 },
                    { key: 'selfReferential', label: 'Self-referential links', count: errorsData.selfReferential || 0 },
                    { key: 'empty', label: 'Empty links', count: errorsData.empty || 0 },
                    { key: 'containsHtmlTags', label: 'Links contains HTML tags', count: errorsData.containsHtmlTags || 0 },
                    { key: 'duplicateAnchors', label: 'Duplicate anchor texts', count: errorsData.duplicateAnchors || 0 },
                    { key: 'imageNoAlt', label: 'Links with images without alt', count: errorsData.imageNoAlt || 0 }
                ].filter(error => error.count > 0);

                const errorsListHTML = errorsList.map(error => 
                    `<div class="errors-tooltip-item">${error.label}: <span class="error-count">${error.count}</span></div>`
                ).join('');

                tooltip.innerHTML = `
                    <div class="errors-tooltip-content">
                        <div class="errors-tooltip-list">${errorsListHTML}</div>
                    </div>
                `;
            }
            
            tooltip.style.display = 'block';
            
            // Position tooltip
            const rect = this.getBoundingClientRect();
            const tooltipRect = tooltip.getBoundingClientRect();
            
            // Position above the stat item
            let left = rect.left + window.scrollX + (rect.width / 2) - (tooltipRect.width / 2);
            let top = rect.top + window.scrollY - tooltipRect.height - 10;
            
            // Keep tooltip within viewport bounds
            if (left < 10) {
                left = 10;
            } else if (left + tooltipRect.width > window.innerWidth - 10) {
                left = window.innerWidth - tooltipRect.width - 10;
            }
            
            if (top < 10) {
                top = rect.bottom + window.scrollY + 10; // Show below if not enough space above
            }
            
            tooltip.style.left = `${left}px`;
            tooltip.style.top = `${top}px`;
        });
        
        // Mouseout event
        stat.addEventListener('mouseout', function() {
            tooltip.style.display = 'none';
        });
        
        // Click event to activate errors filter
        stat.addEventListener('click', function() {
            if (errorsData.total > 0) {
                // Check if this is a metadata errors stat (clicked from Metadata tab)
                if (stat.classList.contains('metadata-errors-stat')) {
                    // Switch to Links tab first
                    const linksTab = document.querySelector('.tab-btn[data-tab="links"]');
                    if (linksTab) {
                        linksTab.click();
                        
                        // Wait a moment for tab switch, then activate errors filter
                        setTimeout(() => {
                            const errorsFilterBtn = document.querySelector('.error-filter-btn[data-filter="errors"]');
                            if (errorsFilterBtn) {
                                errorsFilterBtn.click();
                            }
                        }, 100);
                    }
                } else {
                    // We're already on Links tab, just activate the filter
                    const errorsFilterBtn = document.querySelector('.error-filter-btn[data-filter="errors"]');
                    if (errorsFilterBtn) {
                        errorsFilterBtn.click();
                    }
                }
            }
        });
    });
}

// Initialize HTML code popup functionality
function initializeHtmlCodePopup() {
    // Create popup element if it doesn't exist
    let popup = document.getElementById('html-code-popup');
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'html-code-popup';
        popup.className = 'html-code-popup';
        popup.innerHTML = `
            <div class="html-code-popup-overlay">
                <div class="html-code-popup-content">
                    <div class="html-code-popup-header">
                        <h3 id="html-code-popup-title">HTML код ссылки</h3>
                        <button class="html-code-popup-close">&times;</button>
                    </div>
                    <div class="html-code-popup-body">
                        <pre><code id="html-code-content"></code></pre>
                    </div>
                    <div class="html-code-popup-footer">
                        <button class="html-code-copy-btn">Копировать</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(popup);

        // Add event listeners for popup
        const overlay = popup.querySelector('.html-code-popup-overlay');
        const closeBtn = popup.querySelector('.html-code-popup-close');
        const copyBtn = popup.querySelector('.html-code-copy-btn');

        // Close popup when clicking overlay or close button
        overlay.addEventListener('click', function(e) {
            if (e.target === overlay) {
                popup.style.display = 'none';
            }
        });

        closeBtn.addEventListener('click', function() {
            popup.style.display = 'none';
        });

        // Copy HTML code to clipboard
        copyBtn.addEventListener('click', function() {
            const codeContent = document.getElementById('html-code-content');
            if (codeContent) {
                navigator.clipboard.writeText(codeContent.textContent).then(() => {
                    copyBtn.textContent = 'Скопировано!';
                    setTimeout(() => {
                        copyBtn.textContent = 'Копировать';
                    }, 2000);
                }).catch(() => {
                    // Fallback for older browsers
                    const textArea = document.createElement('textarea');
                    textArea.value = codeContent.textContent;
                    document.body.appendChild(textArea);
                    textArea.select();
                    document.execCommand('copy');
                    document.body.removeChild(textArea);
                    
                    copyBtn.textContent = 'Скопировано!';
                    setTimeout(() => {
                        copyBtn.textContent = 'Копировать';
                    }, 2000);
                });
            }
        });

        // Close popup with Escape key
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape' && popup.style.display === 'block') {
                popup.style.display = 'none';
            }
        });
    }

    // Add click event listeners to count cells
    const countCells = document.querySelectorAll('.clickable-count');
    countCells.forEach(cell => {
        cell.addEventListener('click', function(e) {
            // Don't trigger if clicking on a link or button within the cell
            if (e.target.tagName === 'A' || e.target.tagName === 'BUTTON' || e.target.closest('a') || e.target.closest('button')) {
                return;
            }

            const htmlCodesAttr = cell.getAttribute('data-html-codes');
            const linkErrorsAttr = cell.getAttribute('data-link-errors');
            const linkUrl = cell.getAttribute('data-link-url');
            const linkText = cell.getAttribute('data-link-text');
            const linkCount = cell.getAttribute('data-link-count');
            
            if (htmlCodesAttr) {
                try {
                    // Decode HTML entities first
                    const decodedAttr = htmlCodesAttr.replace(/&lt;/g, '<')
                                                    .replace(/&gt;/g, '>')
                                                    .replace(/&quot;/g, '"')
                                                    .replace(/&#39;/g, "'")
                                                    .replace(/&amp;/g, '&');
                    
                    // Parse JSON array of HTML codes
                    const htmlCodes = JSON.parse(decodedAttr);
                    
                    if (Array.isArray(htmlCodes) && htmlCodes.length > 0) {
                        // Parse errors information
                        let linkErrors = [];
                        try {
                            if (linkErrorsAttr) {
                                const decodedErrors = linkErrorsAttr.replace(/&lt;/g, '<')
                                                                  .replace(/&gt;/g, '>')
                                                                  .replace(/&quot;/g, '"')
                                                                  .replace(/&#39;/g, "'")
                                                                  .replace(/&amp;/g, '&');
                                linkErrors = JSON.parse(decodedErrors);
                            }
                        } catch (e) {
                            console.error('Error parsing link errors:', e);
                        }
                        
                        // Format all HTML codes
                        const formattedHtmlCodes = htmlCodes.map((htmlCode, index) => {
                            const formattedCode = formatHtmlCode(htmlCode);
                            if (htmlCodes.length > 1) {
                                return `<!-- Ссылка ${index + 1} из ${htmlCodes.length} -->\n${formattedCode}`;
                            }
                            return formattedCode;
                        }).join('\n\n');
                        
                        // Create content with errors information
                        let popupContent = '';
                        
                        // Add link information
                        popupContent += `URL: ${linkUrl}\n`;
                        if (linkText) {
                            popupContent += `Текст: ${linkText}\n`;
                        } else {
                            popupContent += `Текст: [отсутствует]\n`;
                        }
                        popupContent += `Количество: ${linkCount}\n`;
                        
                        // Add errors information if any
                        if (linkErrors.length > 0) {
                            popupContent += `\nОшибки:\n`;
                            linkErrors.forEach(error => {
                                popupContent += `• ${error}\n`;
                            });
                        } else {
                            popupContent += `\nОшибки: отсутствуют\n`;
                        }
                        
                        popupContent += `\n${'='.repeat(50)}\nHTML КОД:\n${'='.repeat(50)}\n\n`;
                        popupContent += formattedHtmlCodes;
                        
                        // Update popup title with count and errors
                        const popupTitle = document.getElementById('html-code-popup-title');
                        if (popupTitle) {
                            const errorCount = linkErrors.length;
                            let titleText = htmlCodes.length > 1 ? `HTML код ссылок (${htmlCodes.length})` : 'HTML код ссылки';
                            if (errorCount > 0) {
                                titleText += ` - ${errorCount} ошибок`;
                            }
                            popupTitle.textContent = titleText;
                        }
                        
                        document.getElementById('html-code-content').textContent = popupContent;
                        popup.style.display = 'block';
                    }
                } catch (e) {
                    console.error('Error parsing HTML codes:', e);
                    // Fallback to old behavior
                    const htmlCode = row.getAttribute('data-html-code');
                    if (htmlCode) {
                        const decodedHtml = htmlCode.replace(/&lt;/g, '<')
                                                    .replace(/&gt;/g, '>')
                                                    .replace(/&quot;/g, '"')
                                                    .replace(/&#39;/g, "'")
                                                    .replace(/&amp;/g, '&');
                        const formattedHtml = formatHtmlCode(decodedHtml);
                        
                        // Update popup title for single link
                        const popupTitle = document.getElementById('html-code-popup-title');
                        if (popupTitle) {
                            popupTitle.textContent = 'HTML код ссылки';
                        }
                        
                        document.getElementById('html-code-content').textContent = formattedHtml;
                        popup.style.display = 'block';
                    }
                }
            }
        });

        // Add visual feedback for clickable count cells
        cell.style.cursor = 'pointer';
        cell.addEventListener('mouseenter', function() {
            cell.style.backgroundColor = '#374151';
            cell.style.borderRadius = '4px';
        });
        cell.addEventListener('mouseleave', function() {
            cell.style.backgroundColor = '';
            cell.style.borderRadius = '';
        });
    });
}

// Format HTML code for better readability
function formatHtmlCode(html) {
    // Simple HTML formatting - add line breaks and indentation
    let formatted = html;
    
    // Add line breaks before opening tags
    formatted = formatted.replace(/</g, '\n<');
    
    // Add line breaks after closing tags
    formatted = formatted.replace(/>/g, '>\n');
    
    // Clean up extra line breaks
    formatted = formatted.replace(/\n\s*\n/g, '\n');
    formatted = formatted.trim();
    
    // Add basic indentation
    const lines = formatted.split('\n');
    let indentLevel = 0;
    const indentedLines = lines.map(line => {
        const trimmedLine = line.trim();
        if (trimmedLine === '') return '';
        
        // Decrease indent for closing tags
        if (trimmedLine.startsWith('</')) {
            indentLevel = Math.max(0, indentLevel - 1);
        }
        
        const indentedLine = '  '.repeat(indentLevel) + trimmedLine;
        
        // Increase indent for opening tags (but not self-closing ones)
        if (trimmedLine.startsWith('<') && !trimmedLine.startsWith('</') && !trimmedLine.endsWith('/>')) {
            indentLevel++;
        }
        
        return indentedLine;
    });
    
    return indentedLines.join('\n');
}

// Export links to CSV
function exportLinksToCSV(links) {
    if (!Array.isArray(links) || links.length === 0) {
        alert('Нет данных для экспорта');
        return;
    }

    // Group links by URL, anchor text, and nofollow status
    const groupedLinks = {};
    
    links.forEach(link => {
        const key = `${link.url}|${link.anchorText || ''}|${!!link.nofollow}|${!!link.hasImage}`;
        if (!groupedLinks[key]) {
            groupedLinks[key] = {
                ...link,
                count: 0
            };
        }
        groupedLinks[key].count++;
    });

    const csvData = Object.values(groupedLinks);
    
    // Get current URL for error detection
    const linksDataCache = getLinksDataCache();
    const currentUrl = linksDataCache?.currentUrl || '';
    
    // Create CSV content - extended with errors and types
    const headers = ['Count', 'URL', 'Link text', 'Has Image', 'Nofollow', 'Type', 'Errors'];
    const csvContent = [
        headers.join(','),
        ...csvData.map(link => {
            // Get all errors for this link
            const linkErrors = getLinkErrors(link, currentUrl, links);
            const errorsText = linkErrors.length > 0 ? linkErrors.join('; ') : '';
            
            return [
                link.count,
                `"${(link.url || '').replace(/"/g, '""')}"`,
                `"${(link.anchorText || 'Missing Text').replace(/"/g, '""')}"`,
                link.hasImage ? 'Yes' : 'No',
                link.nofollow ? 'Yes' : 'No',
                link.type || 'Unknown',
                `"${errorsText.replace(/"/g, '""')}"`
            ].join(',');
        })
    ].join('\n');

    // Create and download file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `links-analysis-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Utility functions
function escapeHtml(text) {
    if (typeof text !== 'string') return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function truncateUrl(url, maxLength = 50) {
    if (!url || url.length <= maxLength) return url;
    return url.substring(0, maxLength - 3) + '...';
}

function formatUrlForDisplay(url, linkType) {
    if (!url) return '';
    
    // For external links, display the entire URL in blue (default color)
    if (linkType === 'external') {
        return escapeHtml(truncateUrl(url));
    }
    
    // For internal links, format with gray domain/protocol and blue path
    try {
        const urlObj = new URL(url);
        const protocol = urlObj.protocol; // e.g., "https:"
        const hostname = urlObj.hostname; // e.g., "example.com"
        const pathname = urlObj.pathname; // e.g., "/path/to/page"
        const search = urlObj.search; // e.g., "?param=value"
        const hash = urlObj.hash; // e.g., "#section"
        
        // Combine protocol and hostname (gray part)
        const domainPart = `${protocol}//${hostname}`;
        // Combine path, search, and hash (blue part)
        const pathPart = `${pathname}${search}${hash}`;
        
        // Truncate if necessary
        const fullUrl = `${domainPart}${pathPart}`;
        if (fullUrl.length > 50) {
            // Try to keep the path visible by truncating the domain first
            const maxDomainLength = 25;
            const maxPathLength = 22; // 50 - 3 (for "...")
            
            let truncatedDomain = domainPart;
            let truncatedPath = pathPart;
            
            if (domainPart.length > maxDomainLength) {
                truncatedDomain = domainPart.substring(0, maxDomainLength - 3) + '...';
            }
            
            if (truncatedPath.length > maxPathLength) {
                truncatedPath = '...' + truncatedPath.substring(truncatedPath.length - maxPathLength + 3);
            }
            
            return `<span class="url-domain">${escapeHtml(truncatedDomain)}</span><span class="url-path">${escapeHtml(truncatedPath)}</span>`;
        }
        
        return `<span class="url-domain">${escapeHtml(domainPart)}</span><span class="url-path">${escapeHtml(pathPart)}</span>`;
        
    } catch (error) {
        // If URL parsing fails, fall back to regular display
        return escapeHtml(truncateUrl(url));
    }
}

// Get all errors for a specific link
function getLinkErrors(link, currentUrl, allLinks) {
    const errors = [];
    
    // Check for external links without nofollow
    if (link.type === 'external' && !link.nofollow) {
        errors.push('External link without "nofollow" attribute');
    }
    
    // Check for external links without _blank target
    if (link.type === 'external' && !link.hasBlankTarget) {
        errors.push('External link without "_blank" target');
    }
    
    // Check for self-referential links (but not anchor links)
    const isSelfReference = isSelfReferencingLink(link.url, currentUrl);
    if (isSelfReference && !link.url.includes('#')) {
        errors.push('Self-referential link - leads to current page');
    }
    
    // Check for empty links
    const linkHasText = link.anchorText && link.anchorText.trim();
    const linkHasTitle = link.title && link.title.trim();
    const isEmpty = !linkHasText && !link.hasImage && !linkHasTitle;
    if (isEmpty) {
        errors.push('Empty link - no text, images or title');
    }
    
    // Check for links containing HTML tags (headings)
    if (link.hasHeadings && link.headingTags && link.headingTags.length > 0) {
        const headingsList = link.headingTags.join(', ');
        errors.push(`Link contains HTML headings (${headingsList}) - not recommended`);
    }
    
    // Check for links with other HTML tags (paragraphs, lists)
    if (link.hasOtherTags && link.otherTagNames && link.otherTagNames.length > 0) {
        const otherTagsList = link.otherTagNames.join(', ');
        errors.push(`Link contains HTML tags (${otherTagsList}) - not recommended`);
    }
    
    // Check for duplicate anchors (more than 2 links with same anchor text)
    if (linkHasText && allLinks) {
        const sameAnchorLinks = allLinks.filter(l => 
            l.anchorText && l.anchorText.trim() === link.anchorText.trim()
        );
        if (sameAnchorLinks.length > 2) {
            errors.push(`More than 2 links with same anchor text "${link.anchorText.trim()}"`);
        }
    }
    
    // Check for links with images without alt
    if (link.hasImage && link.imageData && link.hasMissingAlt) {
        errors.push('Link contains image without alt attribute');
    }
    
    return errors;
}

function isSelfReferencingLink(linkUrl, currentUrl) {
    if (!linkUrl || !currentUrl) return false;
    
    try {
        // Normalize URLs for comparison
        const linkUrlObj = new URL(linkUrl);
        const currentUrlObj = new URL(currentUrl);
        
        // Remove fragment (hash) for comparison as it doesn't change the page
        linkUrlObj.hash = '';
        currentUrlObj.hash = '';
        
        // Compare the normalized URLs
        return linkUrlObj.href === currentUrlObj.href;
        
    } catch (error) {
        // If URL parsing fails, do a simple string comparison
        // Remove hash and trailing slashes for basic comparison
        const normalizedLink = linkUrl.replace(/#.*$/, '').replace(/\/$/, '');
        const normalizedCurrent = currentUrl.replace(/#.*$/, '').replace(/\/$/, '');
        return normalizedLink === normalizedCurrent;
    }
}

// Cache management
function setLinksDataCache(data) {
    linksDataCache = data;
}

function getLinksDataCache() {
    return linksDataCache;
}

function hasLinksData() {
    return linksDataCache && Array.isArray(linksDataCache.links) && linksDataCache.links.length > 0;
}

// Export module API
window.LinksModule = {
    initLinksModule: initLinksModule,
    displayLinksAnalysis: displayLinksAnalysis,
    displayLinksStatsInMetadata: displayLinksStatsInMetadata,
    analyzeLinksData: analyzeLinksData,
    setLinksDataCache: setLinksDataCache,
    getLinksDataCache: getLinksDataCache,
    hasLinksData: hasLinksData,
    filterLinksTable: filterLinksTable,
    exportLinksToCSV: exportLinksToCSV
};

// Tooltip for images warnings in Overview
function initializeOverviewImagesWarningsTooltip() {
    const el = document.querySelector('.images-warnings-stat');
    if (!el) return;
    let tooltip = null;
    function ensure() {
        if (!tooltip) {
            tooltip = document.createElement('div');
            tooltip.className = 'pagespeed-float-tooltip';
            document.body.appendChild(tooltip);
        }
        return tooltip;
    }
    function show(e) {
        const t = ensure();
        const alt = el.getAttribute('data-alt') || '0';
        const mis = el.getAttribute('data-mismatch') || '0';
        t.innerHTML = `<div><div>Without alt: <strong>${alt}</strong></div><div>Resolution mismatch: <strong>${mis}</strong></div></div>`;
        t.style.display = 'block';
        const rect = t.getBoundingClientRect();
        let left = e.clientX + 10;
        let top = e.clientY - rect.height - 10;
        if (left + rect.width > window.innerWidth) left = e.clientX - rect.width - 10;
        if (top < 0) top = e.clientY + 10;
        t.style.left = left + 'px';
        t.style.top = top + 'px';
    }
    function hide() { if (tooltip) tooltip.style.display = 'none'; }
    el.addEventListener('mouseenter', show);
    el.addEventListener('mousemove', show);
    el.addEventListener('mouseleave', hide);
}
