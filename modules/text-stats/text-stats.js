// Text Stats Module - handles text statistics display functionality

// Module state variables
let textStatsDataInitialized = false;

// Dependencies - no external dependencies needed for basic functionality

// Initialize the module with dependencies
function initTextStatsModule(dependencies = {}) {
    console.log('Text Stats module initialized');
}

// Display text statistics in Metadata tab
function displayMetadataTextStats(metadata) {
    const textStatsContent = document.getElementById('textStatsContent');
    if (!textStatsContent) return;

    const stats = metadata.textStats || {};
    textStatsContent.innerHTML = `
        <div class="text-stats">
            <div class="meta-item">
                <div class="meta-label">Text metrics</div>
                <div class="meta-value">
                    <div class="stat-item">
                        <div class="stat-value">${stats.charCount || 0}</div>
                        <div class="stat-label">Characters</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${stats.wordCount || 0}</div>
                        <div class="stat-label">Words</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${stats.sentenceCount || 0}</div>
                        <div class="stat-label">Sentences</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${stats.htmlRatio || 0}%</div>
                        <div class="stat-label">HTML Ratio</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value" id="uniquenessValueContainerMeta">
                            <span class="refresh-icon" title="Check Plagiarism">&#x21bb;</span>
                        </div>
                        <div class="stat-label">Plagiarism</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value" id="humanScoreValueContainerMeta">
                            <span class="refresh-icon" title="Проверить на ИИ">&#x21bb;</span>
                        </div>
                        <div class="stat-label">Human Score</div>
                    </div>
                </div>
            </div>
        </div>
    `;

    // Initialize checks after rendering
    initializeMetadataTextStatsChecks();
}

// Initialize uniqueness and AI checks for metadata tab
function initializeMetadataTextStatsChecks() {
    if (window.UniquenessModule) {
        window.UniquenessModule.checkInitialUniqueness();
        
        // Add click handler for uniqueness refresh icon on metadata tab
        const uniquenessRefreshIcon = document.getElementById('uniquenessValueContainerMeta')?.querySelector('.refresh-icon');
        if (uniquenessRefreshIcon) {
            uniquenessRefreshIcon.addEventListener('click', () => {
                if (window.UniquenessModule) {
                    window.UniquenessModule.handleUniquenessCheck(true);
                }
            });
        }
    }
    if (window.AiDetectionModule) {
        window.AiDetectionModule.checkInitialAiScore();
        
        // Add click handler for AI refresh icon on metadata tab
        const aiRefreshIcon = document.getElementById('humanScoreValueContainerMeta')?.querySelector('.refresh-icon');
        if (aiRefreshIcon) {
            aiRefreshIcon.addEventListener('click', () => {
                if (window.AiDetectionModule) {
                    window.AiDetectionModule.handleAiCheck(true);
                }
            });
        }
    }
}

// Update text statistics in Content tab
function updateContentTextStats(textStats) {
    const contentTextStats = document.getElementById('contentTextStats');
    if (!contentTextStats) return;

    const stats = textStats || {};
    const charCount = stats.charCount || 0;
    const wordCount = stats.wordCount || 0;
    const sentenceCount = stats.sentenceCount || 0;
    const htmlRatio = stats.htmlRatio || 0;

    const uniquenessValueHtml = (window.UniquenessModule && window.UniquenessModule.isUniquenessCheckInProgress())
        ? '<div class="loader-small"></div>'
        : '<span class="refresh-icon" title="Check Plagiarism">&#x21bb;</span>';
    
    const aiScoreValueHtml = (window.AiDetectionModule && window.AiDetectionModule.isAiCheckInProgress())
        ? '<div class="loader-small"></div>'
        : '<span class="refresh-icon" title="Проверить на ИИ">&#x21bb;</span>';

    contentTextStats.innerHTML = `
        <div class="meta-item">
            <div class="meta-label">Text metrics</div>
            <div class="meta-value">
                <div class="stat-item">
                    <div class="stat-value">${charCount}</div>
                    <div class="stat-label">Characters</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value">${wordCount}</div>
                    <div class="stat-label">Words</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value">${sentenceCount}</div>
                    <div class="stat-label">Sentences</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value">${htmlRatio}%</div>
                    <div class="stat-label">HTML Ratio</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value" id="uniquenessValueContainerContent">
                        ${uniquenessValueHtml}
                    </div>
                    <div class="stat-label">Plagiarism</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value" id="humanScoreValueContainerContent">
                        ${aiScoreValueHtml}
                    </div>
                    <div class="stat-label">Human Score</div>
                </div>
            </div>
        </div>
    `;

    // Initialize event handlers and checks for content tab
    initializeContentTextStatsInteractions();
}

// Initialize interactions for content tab text stats
function initializeContentTextStatsInteractions() {
    // Initialize uniqueness check and click handler
    if (!(window.UniquenessModule && window.UniquenessModule.isUniquenessCheckInProgress())) {
        if (window.UniquenessModule) {
            window.UniquenessModule.checkInitialUniqueness();
        }
        const uniquenessRefreshIcon = document.getElementById('uniquenessValueContainerContent')?.querySelector('.refresh-icon');
        if (uniquenessRefreshIcon) {
            uniquenessRefreshIcon.addEventListener('click', () => {
                if (window.UniquenessModule) {
                    window.UniquenessModule.handleUniquenessCheck(true);
                }
            });
        }
    }

    // Initialize AI detection check and click handler
    if (!(window.AiDetectionModule && window.AiDetectionModule.isAiCheckInProgress())) {
        if (window.AiDetectionModule) {
            window.AiDetectionModule.checkInitialAiScore();
        }
        const aiRefreshIcon = document.getElementById('humanScoreValueContainerContent')?.querySelector('.refresh-icon');
        if (aiRefreshIcon) {
            aiRefreshIcon.addEventListener('click', () => {
                if (window.AiDetectionModule) {
                    window.AiDetectionModule.handleAiCheck(true);
                }
            });
        }
    }
}

// Get formatted stats for display
function getFormattedStats(stats) {
    return {
        charCount: stats.charCount || 0,
        wordCount: stats.wordCount || 0,
        sentenceCount: stats.sentenceCount || 0,
        htmlRatio: stats.htmlRatio || 0
    };
}

// Check if text stats are available
function hasTextStats(metadata) {
    return metadata && metadata.textStats && Object.keys(metadata.textStats).length > 0;
}

// Export module API
window.TextStatsModule = {
    initTextStatsModule: initTextStatsModule,
    displayMetadataTextStats: displayMetadataTextStats,
    updateContentTextStats: updateContentTextStats,
    initializeMetadataTextStatsChecks: initializeMetadataTextStatsChecks,
    initializeContentTextStatsInteractions: initializeContentTextStatsInteractions,
    getFormattedStats: getFormattedStats,
    hasTextStats: hasTextStats
}; 