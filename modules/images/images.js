// Images Module - handles image analysis functionality
(function() {
    'use strict';

    // Module state variables
    let imagesDataCache = null;
    let dependencies = null;

    // Initialize the module with dependencies
    function initImagesModule(deps = {}) {
        dependencies = deps;
        console.log('Images module initialized');
    }

    // Analyze images data and return statistics
    function analyzeImagesData(imagesData) {
        if (!imagesData || !Array.isArray(imagesData.images)) {
            return getEmptyStats();
        }

        const images = imagesData.images;
        
        // Calculate statistics
        const allImages = images.length;
        const withoutAlt = images.filter(img => !img.alt || img.alt.trim() === '').length;
        const withoutTitle = images.filter(img => !img.title || img.title.trim() === '').length;
        const resolutionMismatch = images.filter(img => img.resolutionMismatch).length;
        const srcsetImages = images.filter(img => img.srcset && img.srcset.trim() !== '').length;

        return {
            allImages,
            withoutAlt,
            withoutTitle,
            resolutionMismatch,
            srcsetImages
        };
    }

    // Get empty statistics object
    function getEmptyStats() {
        return {
            allImages: 0,
            withoutAlt: 0,
            withoutTitle: 0,
            resolutionMismatch: 0,
            srcsetImages: 0
        };
    }

    // Display full images analysis in Images tab
    function displayImagesAnalysis(imagesData) {
        const imagesContent = document.getElementById('images');
        if (!imagesContent) return;

        if (!imagesData || !Array.isArray(imagesData.images)) {
            imagesContent.innerHTML = '<div class="no-data">Нет данных об изображениях</div>';
            return;
        }

        const stats = analyzeImagesData(imagesData);
        const images = imagesData.images;

        // Show loading message briefly for better UX
        imagesContent.innerHTML = '<div class="loading-message">Обработка данных об изображениях...</div>';
        
        // Use setTimeout to allow the loading message to render
        setTimeout(() => {
            renderImagesContent(stats, images);
        }, 50);
    }

    // Render the images content
    function renderImagesContent(stats, images) {
        const imagesContent = document.getElementById('images');
        if (!imagesContent) return;

        imagesContent.innerHTML = `
            <div class="images-section">
                <div class="meta-group">
                                    <div class="meta-group-title">Images</div>
                <div class="meta-section">
                    <div class="meta-item">
                        <div class="meta-label">Images metrics</div>
                        <div class="meta-value">
                            <div class="stat-item">
                                <div class="stat-value">${stats.allImages}</div>
                                <div class="stat-label">All images</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">${stats.withoutAlt}</div>
                                <div class="stat-label">Without alt</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">${stats.withoutTitle}</div>
                                <div class="stat-label">Without title</div>
                            </div>
                            <div class="stat-item resolution-mismatch-stat">
                                <div class="stat-value">${stats.resolutionMismatch}</div>
                                <div class="stat-label">Resolution Mismatch</div>
                            </div>
                            <div class="stat-item">
                                <div class="stat-value">${stats.srcsetImages}</div>
                                <div class="stat-label">srcset Images</div>
                            </div>
                        </div>
                    </div>
                </div>
                </div>

                <div class="meta-group">
                    <div class="meta-section">
                        <div class="images-filters">
                            <button class="filter-btn active" data-filter="all">Все</button>
                            <button class="filter-btn" data-filter="no-alt">No Alt</button>
                            <button class="filter-btn" data-filter="no-title">No Title</button>
                            <button class="filter-btn" data-filter="resolution-mismatch">Resolution Mismatch</button>
                            <button class="filter-btn" data-filter="have-srcset">Have srcset</button>
                            <button class="csv-export-btn" id="exportImagesCSV" title="Экспорт в CSV">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                                    <polyline points="7,10 12,15 17,10"></polyline>
                                    <line x1="12" y1="15" x2="12" y2="3"></line>
                                </svg>
                                CSV
                            </button>
                        </div>
                        <div class="images-table-container">
                            <table class="images-table">
                                <thead>
                                    <tr>
                                        <th>Preview</th>
                                        <th>URL</th>
                                        <th>Alt</th>
                                        <th>Title</th>
                                        <th>Srcset</th>
                                    </tr>
                                </thead>
                                <tbody id="imagesTableBody">
                                    <tr><td colspan="5" class="loading-message">Загрузка таблицы изображений...</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Load table content asynchronously for better performance
        setTimeout(() => {
            const tableBody = document.getElementById('imagesTableBody');
            if (tableBody) {
                tableBody.innerHTML = generateImagesTableRows(images);
            }
            initializeImagesFilters(images);
            initializeCSVExport(images);
        }, 100);
    }

    // Generate table rows for images
    function generateImagesTableRows(images) {
        if (!Array.isArray(images) || images.length === 0) {
            return '<tr><td colspan="5" class="no-data">Нет изображений для отображения</td></tr>';
        }

        // For better performance, limit the number of images shown initially
        const maxImages = 100;
        const imagesToShow = images.length > maxImages ? images.slice(0, maxImages) : images;
        
        const rows = [];
        
        for (let i = 0; i < imagesToShow.length; i++) {
            const image = imagesToShow[i];
            
            const altText = image.alt && image.alt.trim() 
                ? escapeHtml(image.alt.trim()) 
                : '<span class="missing-alt">Missing alt</span>';
            
            const title = image.title 
                ? escapeHtml(image.title) 
                : '<span class="missing-title">-</span>';

            let srcsetInfo = '';
            if (image.resolutionMismatch && !(image.srcset && image.srcset.trim())) {
                // Prefer explicit warning when actual vs display sizes differ and no srcset is defined
                srcsetInfo = '<span class="srcset-no" data-tooltip="Отображаемый размер отличается от фактического. Рекомендуется использовать srcset для выбора подходящих источников под разные экраны.">⚠️ No</span>';
            } else if (image.srcset && image.srcset.trim()) {
                srcsetInfo = '<span class="srcset-yes">Yes</span>';
            } else if (image.displayWidth > 320) {
                srcsetInfo = '<span class="srcset-no" data-tooltip="Рекомендуется использовать srcset для адаптивной загрузки изображений под разные устройства.">⚠️ No</span>';
            } else {
                srcsetInfo = '<span class="srcset-na">-</span>';
            }

            const resolutionInfo = image.resolutionMismatch 
                ? ' data-resolution-mismatch="true"' 
                : '';

            rows.push(`
                <tr class="image-row" 
                    data-has-alt="${image.alt && image.alt.trim() ? 'true' : 'false'}"
                    data-has-title="${image.title ? 'true' : 'false'}"
                    data-has-srcset="${image.srcset && image.srcset.trim() ? 'true' : 'false'}"${resolutionInfo}>
                    <td class="preview-cell">
                        <img src="${escapeHtml(image.src)}" 
                             alt="${escapeHtml(image.alt || '')}" 
                             class="image-preview" 
                             loading="lazy"
                             onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
                        <div class="preview-error" style="display: none;">❌</div>
                    </td>
                    <td class="url-cell">
                        <a href="${escapeHtml(image.src)}" target="_blank" title="${escapeHtml(image.src)}">
                            ${escapeHtml(truncateUrl(image.src))}
                        </a>
                        ${image.resolutionMismatch ? `
                            <div class="resolution-info">
                                <small>Actual: ${image.naturalWidth}×${image.naturalHeight}</small>
                                <small>Display: ${image.displayWidth}×${image.displayHeight}</small>
                            </div>
                        ` : ''}
                    </td>
                    <td class="alt-cell">${altText}</td>
                    <td class="title-cell">${title}</td>
                    <td class="srcset-cell">${srcsetInfo}</td>
                </tr>
            `);
        }

        // Add a message if there are more images
        if (images.length > maxImages) {
            rows.push(`
                <tr class="more-images-row">
                    <td colspan="5" class="more-images-message">
                        Показано ${maxImages} из ${images.length} изображений. Используйте фильтры для уточнения результатов.
                    </td>
                </tr>
            `);
        }

        return rows.join('');
    }

    // Initialize filter functionality
    function initializeImagesFilters(images) {
        const filterButtons = document.querySelectorAll('.images-filters .filter-btn');
        const tableBody = document.getElementById('imagesTableBody');
        
        if (!tableBody) return;

        filterButtons.forEach(button => {
            button.addEventListener('click', () => {
                // Update active filter button
                filterButtons.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                
                const filter = button.getAttribute('data-filter');
                filterImagesTable(filter, images);
            });
        });
    }

    // Filter images table based on selected filter
    function filterImagesTable(filter, images) {
        let filteredImages = images;
        
        switch (filter) {
            case 'no-alt':
                filteredImages = images.filter(img => !img.alt || img.alt.trim() === '');
                break;
            case 'no-title':
                filteredImages = images.filter(img => !img.title || img.title.trim() === '');
                break;
            case 'resolution-mismatch':
                filteredImages = images.filter(img => img.resolutionMismatch);
                break;
            case 'have-srcset':
                filteredImages = images.filter(img => img.srcset && img.srcset.trim() !== '');
                break;
            case 'all':
            default:
                // Show all images
                break;
        }
        
        const tableBody = document.getElementById('imagesTableBody');
        if (tableBody) {
            tableBody.innerHTML = generateImagesTableRows(filteredImages);
        }
    }

    // Initialize CSV export functionality
    function initializeCSVExport(images) {
        const exportButton = document.getElementById('exportImagesCSV');
        if (!exportButton) return;

        exportButton.addEventListener('click', () => {
            exportImagesToCSV(images);
        });
    }

    // Export images to CSV
    function exportImagesToCSV(images) {
        if (!Array.isArray(images) || images.length === 0) {
            alert('Нет данных для экспорта');
            return;
        }
        
        // Create CSV content
        const headers = ['URL', 'Alt', 'Title', 'Natural Width', 'Natural Height', 'Display Width', 'Display Height', 'Srcset', 'Resolution Mismatch'];
        const csvContent = [
            headers.join(','),
            ...images.map(image => [
                `"${(image.src || '').replace(/"/g, '""')}"`,
                `"${(image.alt || '').replace(/"/g, '""')}"`,
                `"${(image.title || '').replace(/"/g, '""')}"`,
                image.naturalWidth || '',
                image.naturalHeight || '',
                image.displayWidth || '',
                image.displayHeight || '',
                `"${(image.srcset || '').replace(/"/g, '""')}"`,
                image.resolutionMismatch ? 'Yes' : 'No'
            ].join(','))
        ].join('\n');

        // Create and download file
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        
        link.setAttribute('href', url);
        link.setAttribute('download', `images-analysis-${new Date().toISOString().split('T')[0]}.csv`);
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

    // Cache management
    function setImagesDataCache(data) {
        imagesDataCache = data;
    }

    function getImagesDataCache() {
        return imagesDataCache;
    }

    function hasImagesData() {
        return imagesDataCache && Array.isArray(imagesDataCache.images) && imagesDataCache.images.length > 0;
    }

    // Export module API
    window.ImagesModule = {
        initImagesModule: initImagesModule,
        displayImagesAnalysis: displayImagesAnalysis,
        analyzeImagesData: analyzeImagesData,
        setImagesDataCache: setImagesDataCache,
        getImagesDataCache: getImagesDataCache,
        hasImagesData: hasImagesData,
        filterImagesTable: filterImagesTable,
        exportImagesToCSV: exportImagesToCSV
    };

})(); // End of IIFE
