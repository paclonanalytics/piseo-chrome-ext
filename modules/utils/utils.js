// Utils Module - contains helper/utility functions used across the extension

// HTML escaping function
function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// User ID management functions
function generateUserId() {
    // Generate a unique user ID using timestamp and random number
    const timestamp = Date.now().toString(36);
    const randomPart = Math.random().toString(36).substr(2, 9);
    return `lsi_${timestamp}_${randomPart}`;
}

async function getUserId() {
    try {
        const result = await chrome.storage.local.get(['user_id']);
        if (result.user_id) {
            return result.user_id;
        } else {
            // Generate new user ID if it doesn't exist
            const newUserId = generateUserId();
            await chrome.storage.local.set({ user_id: newUserId });
            console.log('Generated new user ID:', newUserId);
            return newUserId;
        }
    } catch (error) {
        console.error('Error getting user ID:', error);
        // Fallback to session-based ID if storage fails
        return generateUserId();
    }
}

// Function to log API usage with user_id
function logApiUsage(apiEndpoint, userId) {
    console.log(`API Call: ${apiEndpoint} | User ID: ${userId}`);
}

// Text expansion toggle function
function toggleTextExpansion(button) {
    const textContainer = button.previousElementSibling;
    const fullText = textContainer.dataset.fullText;
    
    if (button.textContent === 'Show more') {
        textContainer.textContent = fullText;
        button.textContent = 'Show less';
    } else {
        textContainer.textContent = fullText.substring(0, 200) + '...';
        button.textContent = 'Show more';
    }
}

// URL validation function
function isValidUrl(string) {
    try {
        new URL(string);
        return true;
    } catch (_) {
        return false;
    }
}

// Function to make URLs clickable with special handling for images
function makeUrlClickable(value) {
    if (!value) return '';
    if (isValidUrl(value)) {
        // Проверяем, является ли URL изображением и не является favicon или иконкой
        const isImage = (/\.(jpg|jpeg|png|gif|webp)$/i.test(value) || 
                        value.includes('og:image') || 
                        value.includes('twitter:image')) &&
                        !value.includes('favicon') &&
                        !value.includes('icon') &&
                        !value.includes('apple-touch-icon') &&
                        !value.includes('mask-icon');
        
        if (isImage) {
            return `<a href="${value}" target="_blank" class="metadata-link" data-image="${value}" style="--image-url: url('${value}')">${value}</a>`;
        }
        return `<a href="${value}" target="_blank" class="metadata-link">${value}</a>`;
    }
    return value;
}

// Function to add refresh button to headers
function addRefreshButton(header, type) {
    const buttonId = `refresh${type.charAt(0).toUpperCase() + type.slice(1)}Button`;
    const button = document.createElement('button');
    button.id = buttonId;
    button.className = 'action-button-header';
    button.title = 'Force refresh data from API';
    button.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 4v6h-6"></path>
            <path d="M1 20v-6h6"></path>
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
        </svg>
    `;
    button.addEventListener('click', (e) => {
        e.stopPropagation();
        if (type === 'uniqueness') {
            if (window.UniquenessModule) {
                window.UniquenessModule.handleUniquenessCheck(true);
            }
        } else if (type === 'topics') {
            if (window.TopicsModule) {
                window.TopicsModule.fetchAndDisplayTopics(true);
            }
        }
    });
    header.appendChild(button);
}

// Chrome storage helper function
async function getFromStorage(key) {
    return new Promise((resolve) => {
        chrome.storage.local.get([key], (result) => {
            resolve(result[key]);
        });
    });
}

// Utility function to format bytes
function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// Utility function to truncate text with ellipsis
function truncateText(text, maxLength = 100) {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
}

// Utility function to debounce function calls
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Utility function to create loading spinner element
function createLoader(className = 'loader') {
    const loader = document.createElement('div');
    loader.className = className;
    return loader;
}

// Utility function to show/hide elements
function toggleElementVisibility(element, show) {
    if (!element) return;
    
    if (show) {
        element.classList.remove('hidden');
        element.style.display = '';
    } else {
        element.classList.add('hidden');
        element.style.display = 'none';
    }
}

// Utility function to sanitize HTML content
function sanitizeHtml(html) {
    const div = document.createElement('div');
    div.textContent = html;
    return div.innerHTML;
}

// Utility function to copy text to clipboard
async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (err) {
        console.error('Failed to copy text: ', err);
        return false;
    }
}

// Storage cleanup functionality
async function checkStorageUsage() {
    try {
        const QUOTA_BYTES = 10 * 1024 * 1024; // 10MB limit for chrome.storage.local
        const allData = await chrome.storage.local.get();
        
        let totalSize = 0;
        const dataWithTimestamps = [];
        
        // Calculate total size and collect items with timestamps
        for (const [key, value] of Object.entries(allData)) {
            const itemSize = JSON.stringify(value).length;
            totalSize += itemSize;
            
            // Check if item has timestamp
            if (value && typeof value === 'object' && value.last_updated) {
                dataWithTimestamps.push({
                    key,
                    size: itemSize,
                    timestamp: new Date(value.last_updated),
                    lastUpdated: value.last_updated
                });
            }
        }
        
        const usagePercentage = (totalSize / QUOTA_BYTES) * 100;
        
        console.log('STORAGE USAGE CHECK:', {
            totalSize: `${(totalSize / 1024).toFixed(2)} KB`,
            usagePercentage: `${usagePercentage.toFixed(1)}%`,
            itemsWithTimestamps: dataWithTimestamps.length,
            totalItems: Object.keys(allData).length,
            quotaLimit: `${(QUOTA_BYTES / 1024 / 1024).toFixed(1)} MB`
        });
        
        // If usage > 80%, cleanup old items
        if (usagePercentage > 80) {
            await cleanupOldStorageData(dataWithTimestamps, totalSize, QUOTA_BYTES);
        }
        
        return {
            totalSize,
            usagePercentage,
            needsCleanup: usagePercentage > 80
        };
    } catch (error) {
        console.error('Storage usage check failed:', error);
        return { totalSize: 0, usagePercentage: 0, needsCleanup: false };
    }
}

async function cleanupOldStorageData(dataWithTimestamps, currentSize, quotaBytes) {
    try {
        const targetSize = quotaBytes * 0.7; // Clean up to 70% usage
        const sizeToFree = currentSize - targetSize;
        
        // Sort by timestamp (oldest first)
        dataWithTimestamps.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        
        let freedSize = 0;
        const keysToDelete = [];
        
        console.log('STORAGE CLEANUP STARTING:', {
            currentSize: `${(currentSize / 1024).toFixed(2)} KB`,
            targetSize: `${(targetSize / 1024).toFixed(2)} KB`,
            sizeToFree: `${(sizeToFree / 1024).toFixed(2)} KB`,
            itemsAvailableForCleanup: dataWithTimestamps.length
        });
        
        // Select oldest items to delete
        for (const item of dataWithTimestamps) {
            if (freedSize >= sizeToFree) break;
            
            keysToDelete.push(item.key);
            freedSize += item.size;
            
            console.log('MARKING FOR DELETION:', {
                key: item.key,
                size: `${(item.size / 1024).toFixed(2)} KB`,
                lastUpdated: item.lastUpdated,
                freedSoFar: `${(freedSize / 1024).toFixed(2)} KB`
            });
        }
        
        // Delete selected items
        if (keysToDelete.length > 0) {
            await chrome.storage.local.remove(keysToDelete);
            
            console.log('STORAGE CLEANUP COMPLETED:', {
                deletedItems: keysToDelete.length,
                freedSize: `${(freedSize / 1024).toFixed(2)} KB`,
                newUsageEstimate: `${(((currentSize - freedSize) / quotaBytes) * 100).toFixed(1)}%`
            });
        } else {
            console.log('STORAGE CLEANUP: No items to delete');
        }
        
        return keysToDelete.length;
    } catch (error) {
        console.error('Storage cleanup failed:', error);
        return 0;
    }
}

// Export all utility functions
window.Utils = {
    escapeHtml: escapeHtml,
    generateUserId: generateUserId,
    getUserId: getUserId,
    logApiUsage: logApiUsage,
    toggleTextExpansion: toggleTextExpansion,
    isValidUrl: isValidUrl,
    makeUrlClickable: makeUrlClickable,
    addRefreshButton: addRefreshButton,
    getFromStorage: getFromStorage,
    formatBytes: formatBytes,
    truncateText: truncateText,
    debounce: debounce,
    createLoader: createLoader,
    toggleElementVisibility: toggleElementVisibility,
    sanitizeHtml: sanitizeHtml,
    copyToClipboard: copyToClipboard,
    checkStorageUsage: checkStorageUsage,
    cleanupOldStorageData: cleanupOldStorageData
}; 