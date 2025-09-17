// Function to extract text content from the page
function extractText() {
    const textContent = document.body.innerText;
    return textContent;
}

// Analyze CSR vs SSR by comparing server-fetched HTML against current DOM snapshot
async function analyzeCSRvsSSR(options = {}) {
    const result = { ssrBytes: 0, csrBytes: 0, ssrPercent: 0, csrPercent: 0, outlinedCount: 0 };
    try {
        // Skip non-http(s)
        if (!location.href.startsWith('http')) return result;

        // Get server HTML (raw) via fetch; use GET and text
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        let serverHtml = '';
        try {
            const res = await fetch(location.href, { method: 'GET', cache: 'no-store', signal: controller.signal, credentials: 'include' });
            clearTimeout(timeout);
            serverHtml = await res.text();
        } catch (e) {
            clearTimeout(timeout);
            // If fetch fails, return zeros silently
            return result;
        }

        // Parse server HTML to DOM and extract text content
        const parser = new DOMParser();
        const serverDoc = parser.parseFromString(serverHtml, 'text/html');

        // Heuristic: build a Set of SSR text chunks (normalized) from meaningful blocks
        const meaningfulTags = ['H1','H2','H3','H4','H5','H6','P','LI','A','SPAN','DIV'];
        const normalize = (s) => (s || '')
          .replace(/\s+/g, ' ')
          .replace(/[\u200B-\u200D\uFEFF]/g, '')
          .trim()
          .toLowerCase();

        const ssrTexts = new Set();
        meaningfulTags.forEach(tag => {
            serverDoc.querySelectorAll(tag.toLowerCase()).forEach(el => {
                const t = normalize(el.textContent);
                if (t && t.length >= 10) ssrTexts.add(t);
            });
        });

        // Clean previous markings
        try {
            document.querySelectorAll('.lsi-csr-node').forEach(el => {
                el.classList.remove('lsi-csr-node');
                if (el.style) {
                    el.style.outline = '';
                    el.style.outlineOffset = '';
                }
            });
        } catch (_) {}

        // Walk current DOM and classify nodes: if text exists in SSR set ⇒ SSR; else CSR
        let ssrBytes = 0;
        let csrBytes = 0;
        let outlined = 0;

        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, null);
        const seen = new WeakSet();
        while (walker.nextNode()) {
            const el = walker.currentNode;
            if (seen.has(el)) continue;
            seen.add(el);
            // Skip hidden
            if (isElementHidden(el)) continue;

            const text = normalize(el.textContent);
            if (!text || text.length < 10) continue;

            const bytes = new TextEncoder().encode(text).length;
            // If any substring of the element's text matches a SSR block, consider it SSR.
            // For simplicity, direct full-text lookup; if not found, try contains for long SSR chunks.
            let isSSR = ssrTexts.has(text);
            if (!isSSR) {
                for (const t of ssrTexts) {
                    if (text.includes(t) && t.length >= 20) { isSSR = true; break; }
                }
            }

            if (isSSR) {
                ssrBytes += bytes;
            } else {
                csrBytes += bytes;
                // Mark as CSR; highlighting is controlled by toggle
                el.classList.add('lsi-csr-node');
                outlined++;
            }
        }

        const total = ssrBytes + csrBytes;
        result.ssrBytes = ssrBytes;
        result.csrBytes = csrBytes;
        result.ssrPercent = total > 0 ? Math.round((ssrBytes / total) * 100) : 0;
        result.csrPercent = total > 0 ? 100 - result.ssrPercent : 0;
        result.outlinedCount = outlined;

        // If interactions option provided, observe DOM mutations for a short period to catch late CSR
        if (options.observeMs && options.observeMs > 0) {
            await new Promise(resolve => setTimeout(resolve, options.observeMs));
        }

        return result;
    } catch (e) {
        return result;
    }
}
// List of common English words to exclude from N-grams analysis
if (!window.LSIAnalyzer) {
    window.LSIAnalyzer = {};
}

if (!window.LSIAnalyzer.commonWords) {
    window.LSIAnalyzer.commonWords = new Set([
        // English
        // Articles
        'a', 'an', 'the',
        // Prepositions
        'about', 'above', 'across', 'after', 'against', 'along', 'among', 'around', 'at', 'before', 'behind', 'below', 'beneath', 'beside', 'between', 'beyond', 'by', 'down', 'during', 'except', 'for', 'from', 'in', 'inside', 'into', 'like', 'near', 'of', 'off', 'on', 'onto', 'out', 'outside', 'over', 'through', 'to', 'toward', 'under', 'underneath', 'until', 'up', 'upon', 'with', 'within', 'without',
        // Conjunctions
        'and', 'or', 'but', 'nor', 'for', 'yet', 'so', 'although', 'because', 'since', 'unless', 'while', 'where', 'whether',
        // Pronouns
        'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its', 'our', 'their', 'mine', 'yours', 'hers', 'ours', 'theirs',
        // Common auxiliary verbs
        'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'can', 'could',
        
        // Russian
        // Предлоги
        'в', 'на', 'к', 'с', 'у', 'от', 'по', 'из', 'за', 'о', 'об', 'под', 'над', 'для', 'при', 'про', 'без', 'до', 'через', 'около', 'между', 'перед', 'после', 'кроме', 'вместо',
        // Союзы
        'и', 'а', 'но', 'или', 'да', 'как', 'что', 'чтобы', 'если', 'потому', 'хотя', 'поскольку', 'когда', 'где', 'который',
        // Местоимения
        'я', 'ты', 'он', 'она', 'оно', 'мы', 'вы', 'они', 'меня', 'тебя', 'его', 'её', 'нас', 'вас', 'их', 'мой', 'твой', 'его', 'её', 'наш', 'ваш', 'их', 'этот', 'тот', 'такой', 'весь', 'каждый', 'кто', 'что', 'какой', 'чей', 'где', 'куда', 'сколько',
        // Частицы
        'бы', 'ли', 'же', 'не', 'ни', 'только', 'именно', 'даже', 'ведь', 'вот', 'лишь', 'уже', 'ещё',
        // Вспомогательные глаголы и краткие формы
        'быть', 'был', 'было', 'была', 'были', 'буду', 'будет', 'будут', 'есть', 'нет', 'можно', 'нужно', 'надо'
    ]);
}

// Function to extract metadata
function extractMetadata() {
    const metaTags = document.getElementsByTagName('meta');
    let metadata = '';
    
    for (let meta of metaTags) {
        if (meta.getAttribute('name') === 'description' || 
            meta.getAttribute('name') === 'keywords' ||
            meta.getAttribute('property') === 'og:description' ||
            meta.getAttribute('property') === 'og:title') {
            metadata += (meta.getAttribute('content') || '') + ' ';
        }
    }
    
    return metadata.trim();
}

// Function to extract headers
function extractHeaders() {
    const headers = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    let headerText = '';
    
    headers.forEach(header => {
        headerText += header.innerText + ' ';
    });
    
    return headerText.trim();
}

// Function to clean and normalize text
function cleanText(text) {
    return text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, '') // Preserve all Unicode letters and numbers
        .replace(/\s+/g, ' ')
        .trim();
}

// Function to find LSI phrases (2-3 word combinations)
function findLSIPhrases(text, source) {
    if (!text) return [];
    
    const words = text.split(' ');
    const phrases = {};
    
    // Find 2-word phrases
    for (let i = 0; i < words.length - 1; i++) {
        const phrase = `${words[i]} ${words[i + 1]}`;
        phrases[phrase] = (phrases[phrase] || 0) + 1;
    }
    
    // Find 3-word phrases
    for (let i = 0; i < words.length - 2; i++) {
        const phrase = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
        phrases[phrase] = (phrases[phrase] || 0) + 1;
    }
    
    return Object.entries(phrases)
        .map(([phrase, frequency]) => ({ phrase, frequency, source }));
}

// Function to merge and sort phrases from different sources
function mergeAndSortPhrases(phrasesArrays) {
    const mergedPhrases = {};
    
    phrasesArrays.forEach(phrases => {
        phrases.forEach(({ phrase, frequency, source }) => {
            if (!mergedPhrases[phrase]) {
                mergedPhrases[phrase] = {
                    phrase,
                    frequency: 0,
                    sources: new Set()
                };
            }
            mergedPhrases[phrase].frequency += frequency;
            mergedPhrases[phrase].sources.add(source);
        });
    });
    
    return Object.values(mergedPhrases)
        .map(({ phrase, frequency, sources }) => ({
            phrase,
            frequency,
            source: Array.from(sources).join(', ')
        }))
        .sort((a, b) => b.frequency - a.frequency);
}

// Function to extract schema information with hierarchy
function extractSchemaInfo(data, level = 0) {
    if (!data || typeof data !== 'object') return null;

    const schemaInfo = {
        type: data['@type'],
        children: []
    };

    // Process nested objects
    Object.entries(data).forEach(([key, value]) => {
        if (key.startsWith('@')) return;
        if (typeof value === 'object' && value !== null) {
            if (Array.isArray(value)) {
                value.forEach(item => {
                    if (typeof item === 'object' && item['@type']) {
                        const childInfo = extractSchemaInfo(item, level + 1);
                        if (childInfo) {
                            schemaInfo.children.push(childInfo);
                        }
                    }
                });
            } else if (value['@type']) {
                const childInfo = extractSchemaInfo(value, level + 1);
                if (childInfo) {
                    schemaInfo.children.push(childInfo);
                }
            }
        }
    });

    return schemaInfo;
}

// Function to format schema information for display
function formatSchemaInfo(schemaInfo, level = 0) {
    if (!schemaInfo) return '';

    const indent = '  '.repeat(level);
    let output = '';

    // Add type
    if (schemaInfo.type) {
        output += `${indent}@type: ${schemaInfo.type}\n`;
    }

    // Add children
    schemaInfo.children.forEach(child => {
        output += formatSchemaInfo(child, level + 1);
    });

    return output;
}

// Function to format JSON-LD for display
function formatJsonLd(data) {
    if (typeof data !== 'object' || data === null) {
        return JSON.stringify(data, null, 2);
    }

    let result = '';
    const indent = '  ';
    let level = 0;

    function formatValue(value) {
        if (typeof value === 'string') return `"${value}"`;
        if (typeof value === 'number') return value.toString();
        if (typeof value === 'boolean') return value.toString();
        if (value === null) return 'null';
        if (Array.isArray(value)) {
            return '[\n' + value.map(item => indent.repeat(level + 1) + formatValue(item)).join(',\n') + '\n' + indent.repeat(level) + ']';
        }
        if (typeof value === 'object') {
            return '{\n' + Object.entries(value)
                .map(([key, val]) => indent.repeat(level + 1) + `"${key}": ${formatValue(val)}`)
                .join(',\n') + '\n' + indent.repeat(level) + '}';
        }
        return value.toString();
    }

    return formatValue(data);
}

// Function to analyze heading structure
function analyzeHeadings() {
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    const counts = {
        h1: 0,
        h2: 0,
        h3: 0,
        h4: 0,
        h5: 0,
        h6: 0
    };
    const structure = [];

    headings.forEach(heading => {
        const level = heading.tagName.toLowerCase();
        counts[level]++;
        structure.push({
            level,
            text: heading.textContent.trim(),
            id: heading.id
        });
    });

    return { counts, structure };
}


// SHARED HELPER: Finds the closest meaningful structural parent element.
function findStructuralParent(node) {
    if (!node) return null;

    // If we get a text node, start from its parent. Otherwise, start from the node itself.
    const startElement = (node.nodeType === Node.TEXT_NODE) ? node.parentElement : node;
    
    if (!startElement) return null;

    let currentElement = startElement;

    // Tags that don't provide structural context and should be skipped.
    const inlineTags = ['A', 'SPAN', 'B', 'I', 'EM', 'STRONG', 'FONT', 'U', 'S', 'STRIKE', 'SUB', 'SUP', 'MARK', 'CODE', 'KBD', 'SAMP', 'VAR', 'SMALL', 'BIG', 'TT', 'Q', 'CITE', 'DFN', 'ABBR', 'TIME', 'WBR'];

    // Climb up the DOM tree until we find a non-inline, non-body element.
    while (currentElement && currentElement.tagName !== 'BODY') {
        if (!inlineTags.includes(currentElement.tagName.toUpperCase())) {
            // Found a structural element. Return it.
            return currentElement;
        }
        currentElement = currentElement.parentElement;
    }
    
    // If we've bubbled all the way up to the body without finding a better structural parent,
    // return the element we started with. It's the most specific context we have.
    return startElement;
}

// Helper function to contain the actual n-gram counting logic
function processText(text, n, ngrams) {
    if (!text) return;
    
    const cleanTextValue = text.toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const words = cleanTextValue.split(' ').filter(Boolean);
    
    if (words.length < n) return;

    for (let i = 0; i <= words.length - n; i++) {
        const ngramWords = words.slice(i, i + n);
        if (ngramWords.some(word => window.LSIAnalyzer.commonWords.has(word) || word.length <= 2)) {
            continue;
        }
        const ngram = ngramWords.join(' ');
        if (ngram.trim().length > 0) {
        ngrams[ngram] = (ngrams[ngram] || 0) + 1;
        }
    }
}

// REWRITTEN N-GRAM COUNTER: This version prevents overcounting by tracking individual text nodes.
// It can now accept a specific text source for scoped analysis (e.g., headings).
function countNGrams(n, scopeText = null) {
    const ngrams = {};

    // If a specific text scope is provided, use a simple counting method on that text.
    if (scopeText !== null) {
        processText(scopeText, n, ngrams);
    } else {
        // Otherwise, use the robust TreeWalker method for the entire document body.
        const processedTextNodes = new WeakSet();
        const mainTreeWalker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode: function(node) {
                    // Standard visibility and type checks
                    if (node.nodeValue.trim().length === 0) return NodeFilter.FILTER_REJECT;
                    const parent = node.parentElement;
                    if (!parent) return NodeFilter.FILTER_REJECT;
                    const style = window.getComputedStyle(parent);
                    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
                        return NodeFilter.FILTER_REJECT;
                    }
                    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'HEAD', 'META'].includes(parent.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        let currentNode;
        while (currentNode = mainTreeWalker.nextNode()) {
            // If this text node has been included in a previous block, skip it.
            if (processedTextNodes.has(currentNode)) {
                continue;
            }

            // Find the structural block this node belongs to.
            const structuralParent = findStructuralParent(currentNode);
            if (!structuralParent) {
                // Should be rare, but if so, just process this single node.
                processText(currentNode.nodeValue, n, ngrams);
                processedTextNodes.add(currentNode);
                continue;
            }

            // Now, find all visible text nodes within this structural block that haven't been processed yet.
            const blockTextNodes = [];
            const blockWalker = document.createTreeWalker(structuralParent, NodeFilter.SHOW_TEXT, null, false);
            let textToProcess = '';
            
            while(blockWalker.nextNode()) {
                const blockNode = blockWalker.currentNode;
                // Check visibility for each node inside the block too
                const parentStyle = window.getComputedStyle(blockNode.parentElement);
                 if (parentStyle.display !== 'none' && parentStyle.visibility !== 'hidden' && !processedTextNodes.has(blockNode)) {
                    textToProcess += blockNode.nodeValue + ' ';
                    blockTextNodes.push(blockNode);
                 }
            }
            
            // Process the collected text from the block.
            processText(textToProcess, n, ngrams);

            // Mark all nodes from this block as processed so they aren't double-counted.
            blockTextNodes.forEach(node => processedTextNodes.add(node));
        }
    }
    
    const totalCountedNgramOccurrences = Object.values(ngrams).reduce((sum, frequency) => sum + frequency, 0);
    
    return Object.entries(ngrams)
        .map(([phrase, frequency]) => ({
            phrase,
            frequency,
            percentage: totalCountedNgramOccurrences > 0 ? ((frequency / totalCountedNgramOccurrences) * 100).toFixed(2) : "0.00"
        }))
        .sort((a, b) => b.frequency - a.frequency);
}

// Function to get all N-grams statistics
function getAllNGramsStats() {
    const text = document.body.innerText;
    return {
        unigrams: countNGrams(1),
        bigrams: countNGrams(2),
        trigrams: countNGrams(3)
    };
}

// Function to perform LSI analysis
async function performLSIAnalysis(options) {
    const results = [];
    
    if (options.meta) {
        const metadata = await extractPageMetadata();
        // Анализ метаданных
        if (metadata.title) {
            results.push({
                phrase: metadata.title,
                frequency: 1,
                source: 'Title'
            });
        }
        if (metadata.description) {
            results.push({
                phrase: metadata.description,
                frequency: 1,
                source: 'Description'
            });
        }
    }
    
    if (options.headers) {
        const headings = analyzeHeadings();
        // Анализ заголовков
        headings.structure.forEach(heading => {
            results.push({
                phrase: heading.text,
                frequency: 1,
                source: `Heading ${heading.level}`
            });
        });
    }
    
    if (options.content) {
        const content = extractText();
        // Анализ контента - используем регулярное выражение, которое сохраняет Unicode символы
        const words = content.toLowerCase().split(/[^\p{L}\p{N}]+/gu).filter(word => word.length > 0);
        const wordCount = {};
        words.forEach(word => {
            // Skip common words from both English and Russian and words that are too short
            if (word.length > 2 && !window.LSIAnalyzer.commonWords.has(word)) {
                wordCount[word] = (wordCount[word] || 0) + 1;
            }
        });
        
        Object.entries(wordCount)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 20)
            .forEach(([word, count]) => {
                results.push({
                    phrase: word,
                    frequency: count,
                    source: 'Content'
                });
            });
    }
    
    return results;
}

// Function to count text statistics
function countTextStatistics() {
    // Elements to exclude from text analysis
    const excludedElements = ['footer', 'aside', 'nav', 'header', 'script', 'style', 'noscript', 'iframe'];
    
    // To avoid srcset parsing warnings, get HTML as a string, clean it, then parse it.
    const parser = new DOMParser();
    const srcsetRegex = /srcset\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

    // --- Process body for text stats ---
    const cleanBodyHtml = document.body.outerHTML.replace(srcsetRegex, '');
    const bodyDoc = parser.parseFromString(cleanBodyHtml, 'text/html');
    const bodyClone = bodyDoc.body;

    // Remove all script tags to exclude JSON-LD and JS code
    bodyClone.querySelectorAll('script').forEach(el => el.remove());
    
    // Remove title and alt attributes to prevent them from being counted
    bodyClone.querySelectorAll('[title]').forEach(el => el.removeAttribute('title'));
    bodyClone.querySelectorAll('[alt]').forEach(el => el.removeAttribute('alt'));
    
    // Remove excluded elements
    excludedElements.forEach(tag => {
        const elements = bodyClone.getElementsByTagName(tag);
        while (elements.length > 0) {
            elements[0].parentNode.removeChild(elements[0]);
        }
    });

    // Get text content
    const text = bodyClone.textContent;
    
    // Count characters (including whitespace)
    const charCount = text.length;
    
    // Count words - use Unicode-aware splitting
    const wordCount = text.trim().split(/[^\p{L}\p{N}]+/gu).filter(word => word.length > 0).length;
    
    // Count sentences (multilingual approach)
    // This considers standard sentence ending punctuation for most languages
    const sentenceCount = text.split(/[.!?。？！؟।।၊]+/u).filter(sentence => sentence.trim().length > 0).length;
    
    // --- Process document for HTML ratio ---
    const cleanDocHtml = document.documentElement.outerHTML.replace(srcsetRegex, '');
    const totalHtmlSize = cleanDocHtml.length;

    const textRatio = totalHtmlSize > 0 ? ((charCount / totalHtmlSize) * 100).toFixed(2) : 0;
    
    return {
        charCount,
        wordCount,
        sentenceCount,
        htmlRatio: textRatio
    };
}

// Function to extract page metadata
function extractPageMetadata() {
    // Возвращаем Promise, который разрешится после загрузки всех данных
    return new Promise(async (resolve) => {
        const metadata = {
            title: document.title,
            description: '',
            keywords: '',
            canonical: '',
            currentUrl: window.location.href,
            robots: '',
            og: {},
            article: {},
            fb: {},
            twitter: {},
            jsonld: [],
            schemas: [],
            favicon: '',
            appleTouchIcon: '',
            manifest: '',
            themeColor: '',
            colorScheme: '',
            icons: [],
            amphtml: null,
            hreflangs: [],
            headings: [],
            htmlLang: document.documentElement.lang || 'not specified',
            doctype: document.doctype ? document.doctype.name + ' ' + document.doctype.publicId + ' ' + document.doctype.systemId : 'not specified',
            textStats: countTextStatistics(),
            rssFeeds: [],
            pageSize: '',
            serverResponse: {}
        };

        // Get meta description
        const metaDescription = document.querySelector('meta[name="description"]');
        if (metaDescription) {
            metadata.description = metaDescription.getAttribute('content');
        }

        // Get meta keywords
        const metaKeywords = document.querySelector('meta[name="keywords"]');
        if (metaKeywords) {
            metadata.keywords = metaKeywords.getAttribute('content');
        }

        // Get canonical URL
        const canonicalLink = document.querySelector('link[rel="canonical"]');
        if (canonicalLink) {
            metadata.canonical = canonicalLink.getAttribute('href');
        }

        // Get meta robots
        const metaRobots = document.querySelector('meta[name="robots"]');
        if (metaRobots) {
            metadata.robots = metaRobots.getAttribute('content');
        }

        // Get X-Robots-Tag header from server response
        if (window.performance && window.performance.getEntries) {
            const entries = window.performance.getEntries();
            if (entries.length > 0) {
                const lastEntry = entries[entries.length - 1];
                if (lastEntry.responseHeaders) {
                    metadata.serverResponse = lastEntry.responseHeaders;
                }
            }
        }

        // Extract Open Graph metadata
        const ogTags = document.querySelectorAll('meta[property^="og:"]');
        ogTags.forEach(tag => {
            const property = tag.getAttribute('property').replace('og:', '');
            metadata.og[property] = tag.getAttribute('content');
        });

        // Extract article metadata
        const articleTags = document.querySelectorAll('meta[property^="article:"]');
        articleTags.forEach(tag => {
            const property = tag.getAttribute('property').replace('article:', '');
            metadata.article[property] = tag.getAttribute('content');
        });

        // Extract Facebook metadata
        const fbTags = document.querySelectorAll('meta[property^="fb:"]');
        fbTags.forEach(tag => {
            const property = tag.getAttribute('property').replace('fb:', '');
            metadata.fb[property] = tag.getAttribute('content');
        });

        // Extract Twitter Card metadata
        const twitterTags = document.querySelectorAll('meta[name^="twitter:"]');
        twitterTags.forEach(tag => {
            const name = tag.getAttribute('name').replace('twitter:', '');
            metadata.twitter[name] = tag.getAttribute('content');
        });

        // Get JSON-LD data
        const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
        
        // Sanitizer for JSON-LD strings: escape newlines/tabs/control chars only inside quoted strings
        function sanitizeJsonLdString(input) {
            try {
                if (typeof input !== 'string' || input.length === 0) return input;
                let result = '';
                let inString = false;
                let escaped = false;
                for (let i = 0; i < input.length; i++) {
                    const ch = input[i];
                    if (inString) {
                        if (escaped) {
                            result += ch;
                            escaped = false;
                            continue;
                        }
                        if (ch === '\\') {
                            result += ch;
                            escaped = true;
                            continue;
                        }
                        if (ch === '"') {
                            result += ch;
                            inString = false;
                            continue;
                        }
                        const code = ch.charCodeAt(0);
                        if (ch === '\n') { result += '\\n'; continue; }
                        if (ch === '\r') { result += '\\r'; continue; }
                        if (ch === '\t') { result += '\\t'; continue; }
                        if (code >= 0 && code <= 31) {
                            result += '\\u' + code.toString(16).padStart(4, '0');
                            continue;
                        }
                        result += ch;
                    } else {
                        if (ch === '"' && !escaped) {
                            inString = true;
                        }
                        // Outside of strings we don't transform whitespace/control characters
                        // to avoid altering JSON structure.
                        result += ch;
                        escaped = false;
                    }
                }
                return result;
            } catch (_) {
                return input;
            }
        }

        jsonLdScripts.forEach((script, index) => {
            try {
                let cleanContent = script.textContent
                    .replace(/<!--[\s\S]*?-->/g, '') // Remove HTML comments
                    .replace(/^\s+|\s+$/g, ''); // Trim whitespace

                // Pre-sanitize to escape control characters that appear inside strings
                cleanContent = sanitizeJsonLdString(cleanContent);

                if (!cleanContent) return;

                // First, try to parse the JSON as-is
                let jsonData;
                try {
                    jsonData = JSON.parse(cleanContent);
                } catch (initialError) {
                    console.debug(`Initial JSON-LD parse failed for script ${index}:`, initialError.message);
                    diagnoseJsonLdError(cleanContent, initialError);
                    
                    // Fix common JSON syntax errors
                    cleanContent = cleanContent
                        // Fix trailing commas in arrays
                        .replace(/,(\s*[}\]])/g, '$1')
                        // Fix trailing commas in objects
                        .replace(/,(\s*})/g, '$1')
                        // Fix missing quotes around property names
                        .replace(/([{,]\s*)([a-zA-Z0-9_]+)(\s*:)/g, '$1"$2"$3')
                        // Fix single quotes
                        .replace(/'/g, '"');

                    // Try to parse the cleaned JSON
                    try {
                        jsonData = JSON.parse(cleanContent);
                    } catch (parseError) {
                        console.debug(`Failed to parse JSON-LD after cleaning for script ${index}:`, parseError.message);
                        
                        // More aggressive cleaning for common issues
                        cleanContent = cleanContent
                            // Remove any control characters
                            .replace(/[\x00-\x1F\x7F-\x9F]/g, '')
                            // Fix missing commas between array items
                            .replace(/}(\s*){/g, '},{')
                            .replace(/](\s*)\[/g, '],[')
                            // Fix common date format issues
                            .replace(/([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})\+([0-9]{2}):([0-9]{2})/g, '$1-$2-$3T$4:$5:$6+$7:$8');
                        
                        try {
                            jsonData = JSON.parse(cleanContent);
                        } catch (finalError) {
                            console.debug(`Failed to parse JSON-LD even after aggressive cleaning for script ${index}:`, finalError.message);
                            
                            // Additional cleaning for specific issues
                            let finalCleanContent = cleanContent
                                // Fix Unicode issues
                                .replace(/\u2013/g, '-')
                                .replace(/\u2014/g, '-')
                                .replace(/\u2018/g, "'")
                                .replace(/\u2019/g, "'")
                                .replace(/\u201c/g, '"')
                                .replace(/\u201d/g, '"')
                                .replace(/\u00A0/g, ' ')
                                // Fix potential HTML entities
                                .replace(/&amp;/g, '&')
                                .replace(/&lt;/g, '<')
                                .replace(/&gt;/g, '>')
                                .replace(/&quot;/g, '"')
                                .replace(/&#39;/g, "'")
                                // Remove zero-width characters
                                .replace(/[\u200B-\u200D\uFEFF]/g, '')
                                // Fix potential newlines in strings
                                .replace(/\n/g, '\\n')
                                .replace(/\r/g, '\\r')
                                .replace(/\t/g, '\\t');
                            
                            try {
                                jsonData = JSON.parse(finalCleanContent);
                            } catch (lastError) {
                                console.debug(`Final JSON-LD parse attempt failed for script ${index}:`, lastError.message);
                                
                                // Log position information for debugging
                                const positionMatch = lastError.message.match(/position (\d+)/);
                                if (positionMatch) {
                                    const position = parseInt(positionMatch[1]);
                                    const start = Math.max(0, position - 100);
                                    const end = Math.min(finalCleanContent.length, position + 100);
                                    const snippet = finalCleanContent.substring(start, end);
                                    console.error(`Problematic content around position ${position}:`, snippet);
                                    console.error('Character at position:', finalCleanContent[position]);
                                }
                                
                                // Try to identify the specific character causing issues
                                for (let i = 0; i < finalCleanContent.length; i++) {
                                    const char = finalCleanContent[i];
                                    if (char.charCodeAt(0) > 127) {
                                        console.debug(`Non-ASCII character at position ${i}:`, char, char.charCodeAt(0));
                                    }
                                }
                                
                                // If we still can't parse it, try to extract what we can
                                const extractedData = extractJsonLdManually(finalCleanContent);
                                if (extractedData) {
                                    jsonData = extractedData;
                                } else {
                                    return; // Skip this script if we can't parse it
                                }
                            }
                        }
                    }
                }
                
                // Function to extract all @type values recursively
                function extractTypes(obj) {
                    if (!obj || typeof obj !== 'object') return;
                    
                    if (obj['@type']) {
                        if (Array.isArray(obj['@type'])) {
                            metadata.schemas.push(...obj['@type']);
                        } else {
                            metadata.schemas.push(obj['@type']);
                        }
                    }

                    // Recursively check all object properties
                    Object.values(obj).forEach(value => {
                        if (typeof value === 'object' && value !== null) {
                            if (Array.isArray(value)) {
                                value.forEach(item => extractTypes(item));
                            } else {
                                extractTypes(value);
                            }
                        }
                    });
                }

                if (Array.isArray(jsonData)) {
                    jsonData.forEach(item => {
                        extractTypes(item);
                        metadata.jsonld.push(item);
                    });
                } else {
                    extractTypes(jsonData);
                    metadata.jsonld.push(jsonData);
                }
            } catch (error) {
                console.debug('Error parsing JSON-LD:', error);
            }
        });

        // Helper function to manually extract JSON-LD data when parsing fails
        function extractJsonLdManually(content) {
            try {
                // Try to extract @type values using regex
                const typeMatches = content.match(/"@type"\s*:\s*"([^"]+)"/g) || 
                                   content.match(/"@type"\s*:\s*\[([^\]]+)\]/g);
                
                if (typeMatches) {
                    // Create a minimal valid JSON object with the extracted types
                    const types = typeMatches.map(match => {
                        const typeMatch = match.match(/"([^"]+)"/);
                        return typeMatch ? typeMatch[1] : null;
                    }).filter(Boolean);
                    
                    if (types.length > 0) {
                        // Add the types to schemas
                        metadata.schemas.push(...types);
                        
                        // Create a minimal JSON-LD object
                        return {
                            "@type": types.length === 1 ? types[0] : types,
                            "@context": "https://schema.org"
                        };
                    }
                }
                
                return null;
            } catch (e) {
                console.error('Error in manual JSON-LD extraction:', e);
                return null;
            }
        }

        // Helper function to diagnose JSON-LD parsing issues
        function diagnoseJsonLdError(content, error) {
            console.groupCollapsed('JSON-LD Parsing Diagnosis');
            console.debug('Content length:', content.length);
            console.debug('Error message:', error.message);
            
            // Check for common problematic patterns
            const commonIssues = [
                { pattern: /\u2013|\u2014/, description: 'Em/En dashes found' },
                { pattern: /\u2018|\u2019|\u201c|\u201d/, description: 'Curly quotes found' },
                { pattern: /\u00A0/, description: 'Non-breaking spaces found' },
                { pattern: /[\x00-\x1F\x7F-\x9F]/, description: 'Control characters found' },
                { pattern: /&[a-z]+;/, description: 'HTML entities found' },
                { pattern: /[\u200B-\u200D\uFEFF]/, description: 'Zero-width characters found' },
                { pattern: /\n|\r|\t/, description: 'Unescaped newlines/tabs found' }
            ];
            
            commonIssues.forEach(issue => {
                if (issue.pattern.test(content)) {
                    console.debug(issue.description);
                }
            });
            
            console.groupEnd();
        }

        // Remove duplicates from schemas
        metadata.schemas = [...new Set(metadata.schemas)];

        // Get favicon
        const favicon = document.querySelector('link[rel="icon"]') || 
                       document.querySelector('link[rel="shortcut icon"]');
        if (favicon) {
            metadata.favicon = favicon.href;
        }

        // Get Apple Touch Icon
        const appleTouchIcon = document.querySelector('link[rel="apple-touch-icon"]');
        if (appleTouchIcon) {
            metadata.appleTouchIcon = appleTouchIcon.href;
        }

        // Get Web App Manifest
        const manifest = document.querySelector('link[rel="manifest"]');
        if (manifest) {
            metadata.manifest = manifest.href;
        }

        // Get theme color
        const themeColor = document.querySelector('meta[name="theme-color"]');
        if (themeColor) {
            metadata.themeColor = themeColor.content;
        }

        // Get color scheme
        const colorScheme = document.querySelector('meta[name="color-scheme"]');
        if (colorScheme) {
            metadata.colorScheme = colorScheme.content;
        }

        // Get all icons
        const icons = document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"], link[rel="maskicon"], link[rel="shortcut icon"]');
        icons.forEach(icon => {
            metadata.icons.push({
                rel: icon.rel,
                href: icon.href,
                sizes: icon.sizes ? icon.sizes.value : '',
                type: icon.type || ''
            });
        });

        // Get AMP version
        const ampLink = document.querySelector('link[rel="amphtml"]');
        const amphtml = ampLink ? ampLink.href : null;

        // Get hreflang tags
        const hreflangTags = document.querySelectorAll('link[rel="alternate"][hreflang]');
        const hreflangs = Array.from(hreflangTags).map(tag => ({
            lang: tag.getAttribute('hreflang'),
            href: tag.getAttribute('href')
        }));

        // Get headings
        const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(heading => ({
            tag: heading.tagName,
            text: heading.textContent.trim()
        }));

        // Add detailed debug logging
        console.log('AMP link element:', ampLink);
        console.log('AMP version found:', amphtml);
        console.log('Hreflang tags found:', hreflangs);
        console.log('Headings found:', headings);

        metadata.amphtml = amphtml;
        metadata.hreflangs = hreflangs;
        metadata.headings = headings;

        // Get RSS feeds
        metadata.rssFeeds = getRssFeeds();

        // Get page size
        const pageSize = document.documentElement.outerHTML.length;
        const pageSizeFormatted = formatFileSize(pageSize);
        
        // Get server response info
        let serverResponse = {
            status: '200 OK',
            headers: {}
        };
        
        // Асинхронно получаем информацию о серверном ответе
        try {
            // Сначала пытаемся получить статус из API производительности
            const performanceEntries = window.performance.getEntriesByType('navigation');
            if (performanceEntries.length > 0) {
                const navigationEntry = performanceEntries[0];
                if (navigationEntry.responseStatus) {
                    serverResponse.status = navigationEntry.responseStatus + ' ' + 
                        (navigationEntry.responseStatus === 200 ? 'OK' : 
                         navigationEntry.responseStatus === 404 ? 'Not Found' : 
                         navigationEntry.responseStatus === 500 ? 'Internal Server Error' : 
                         navigationEntry.responseStatus === 301 ? 'Moved Permanently' :
                         navigationEntry.responseStatus === 302 ? 'Found' : 'Unknown');
                }
            }
            
            // Если статус не получен из Performance API, пытаемся fetch (только если это не chrome:// или file://)
            if (serverResponse.status === '200 OK' && 
                !window.location.href.startsWith('chrome://') && 
                !window.location.href.startsWith('file://') &&
                !window.location.href.startsWith('about:') &&
                !window.location.href.startsWith('chrome-extension://')) {
                
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout
                
                try {
                    const response = await fetch(window.location.href, { 
                        method: 'HEAD',
                        signal: controller.signal 
                    });
                    clearTimeout(timeoutId);
                    
                    serverResponse.status = response.status + ' ' + response.statusText;
                    // Получаем заголовки, если они доступны
                    response.headers.forEach((value, key) => {
                        serverResponse.headers[key] = value;
                    });
                } catch (fetchError) {
                    clearTimeout(timeoutId);
                    // Игнорируем ошибки fetch, используем данные из Performance API
                    console.debug('Fetch failed, using Performance API data:', fetchError.message);
                }
            }
        } catch (error) {
            console.debug('Error getting server response, using defaults:', error.message);
            // Используем значения по умолчанию
        }
        
        // Формируем финальный объект с метаданными
        const result = {
            title: metadata.title,
            description: metadata.description,
            keywords: metadata.keywords,
            canonical: metadata.canonical,
            robots: metadata.robots,
            amphtml: metadata.amphtml,
            hreflangs: metadata.hreflangs,
            currentUrl: window.location.href,
            og: metadata.og,
            article: metadata.article,
            fb: metadata.fb,
            twitter: metadata.twitter,
            jsonld: metadata.jsonld,
            schemas: metadata.schemas,
            favicon: metadata.favicon,
            appleTouchIcon: metadata.appleTouchIcon,
            manifest: metadata.manifest,
            themeColor: metadata.themeColor,
            colorScheme: metadata.colorScheme,
            icons: metadata.icons,
            headings: metadata.headings,
            htmlLang: metadata.htmlLang,
            doctype: metadata.doctype,
            textStats: metadata.textStats,
            rssFeeds: metadata.rssFeeds,
            pageSize: pageSizeFormatted,
            serverResponse: serverResponse
        };

        console.log('Final metadata object:', result);
        resolve(result);
    });
}

// Function to get RSS feeds
function getRssFeeds() {
    const feeds = new Set(); // Используем Set для автоматического исключения дубликатов
    const rssTypes = ['application/rss+xml', 'application/atom+xml', 'application/feed+json', 'application/xml', 'text/xml'];
    
    // Собираем все возможные RSS фиды
    const links = document.getElementsByTagName('link');
    
    for (const link of links) {
        const href = link.href;
        const type = link.type;
        const rel = link.rel;
        const title = link.title || 'RSS Feed';
        
        // Проверяем различные комбинации атрибутов, которые могут указывать на RSS
        if (href && (
            // По типу контента
            rssTypes.includes(type) ||
            // По rel="alternate" и type
            (rel === 'alternate' && rssTypes.includes(type)) ||
            // По rel="alternate" и href содержит типичные окончания RSS
            (rel === 'alternate' && /\/(rss|feed|atom|xml)\/?$/i.test(href)) ||
            // По специальным rel для RSS
            rel === 'feed' || rel === 'rss'
        )) {
            const feedObject = {
                title: title,
                href: href,
                type: type || 'application/rss+xml' // Если тип не указан, предполагаем RSS
            };
            
            // Преобразуем объект в строку для сравнения в Set
            feeds.add(JSON.stringify(feedObject));
        }
    }
    
    // Преобразуем обратно в массив объектов
    return Array.from(feeds).map(feed => JSON.parse(feed));
}

// Helper function to format file size
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// NEW HELPER: Finds all occurrences of a phrase in a text with proximity matching.
function findPhraseOccurrences(cleanTextWords, phrase, maxWordsBetween = 3) {
    const phraseWords = phrase.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

    if (phraseWords.length === 0 || cleanTextWords.length === 0) return [];
    const occurrences = [];

    for (let i = 0; i < cleanTextWords.length; i++) {
        // Find the start of a potential match
        if (cleanTextWords[i] === phraseWords[0]) {
            let currentTextIndex = i;
            let currentPhraseIndex = 1;
            let matchIndices = [i];

            while (currentTextIndex < cleanTextWords.length && currentPhraseIndex < phraseWords.length) {
                let nextWordFound = false;
                // Search for the next phrase word within the allowed window
                for (let j = 1; j <= maxWordsBetween + 1; j++) {
                    const nextTextIndex = currentTextIndex + j;
                    if (nextTextIndex < cleanTextWords.length && cleanTextWords[nextTextIndex] === phraseWords[currentPhraseIndex]) {
                        currentTextIndex = nextTextIndex;
                        currentPhraseIndex++;
                        matchIndices.push(currentTextIndex);
                        nextWordFound = true;
                    break;
                }
                }
                if (!nextWordFound) {
                    break; // The sequence is broken
                }
            }

            // If we found all words in the phrase in the correct order and proximity
            if (currentPhraseIndex === phraseWords.length) {
                const startIndex = matchIndices[0];
                const endIndex = matchIndices[matchIndices.length - 1];
                occurrences.push({ startIndex, endIndex });
                // Move the main loop index past this found occurrence to avoid re-matching subsets
                i = endIndex;
            }
        }
    }
    return occurrences;
}

// REWRITTEN MAIN FUNCTION: Finds sentences containing a phrase based on new requirements.
function findSentencesWithPhrase(phrase, scope = 'all') {
    if (!phrase) return [];
    
    let sentenceCounter = 0; // To generate unique IDs
    const results = [];
    const processedContextElements = new WeakSet();

    const treeWalker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        {
            acceptNode: function(node) {
                if (node.nodeValue.trim().length === 0) return NodeFilter.FILTER_REJECT;
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;

                // If scope is 'headings', find the structural parent and check if IT is a heading.
                // This correctly handles cases like <h2><a>text</a></h2>
                if (scope === 'headings') {
                    const structuralParent = findStructuralParent(node);
                    if (!structuralParent || !['H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(structuralParent.tagName.toUpperCase())) {
                        return NodeFilter.FILTER_REJECT;
                    }
                }
                
                if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'HEAD', 'META'].includes(parent.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            }
        }
    );

    let currentNode;
    while (currentNode = treeWalker.nextNode()) {
        const contextElement = currentNode.parentElement;
        if (!contextElement) continue;

        // Find the structural block this node belongs to. This will be our target.
        const targetElement = findStructuralParent(contextElement) || contextElement;

        // If we have already processed this structural block, skip to avoid duplicate sentences.
        if (processedContextElements.has(targetElement)) {
            continue;
        }

        // Clone the element to get a clean text version for analysis.
        const contextClone = targetElement.cloneNode(true);
        contextClone.querySelectorAll('[title]').forEach(el => el.removeAttribute('title'));
        contextClone.querySelectorAll('[alt]').forEach(el => el.removeAttribute('alt'));
        const textContent = contextClone.innerText;

        if (!textContent) continue;

        const cleanTextWords = textContent.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
        const occurrences = findPhraseOccurrences(cleanTextWords, phrase, 3);
        
        if (occurrences.length > 0) {
            // This block contains the phrase. Mark it as processed.
            processedContextElements.add(targetElement);
            
            // Assign the ID to the REAL element on the page for scrolling.
            const elementId = `lsi-sentence-${Date.now()}-${sentenceCounter++}`;
            targetElement.setAttribute('data-lsi-sentence-id', elementId);

            const parentTag = targetElement.tagName.toLowerCase();
            const resultText = textContent.trim().replace(/\s+/g, ' ');
            const isHidden = isElementHidden(targetElement);

            results.push({
                text: resultText,
                parentTag: parentTag,
                originalText: resultText, // Kept for potential future use
                elementId: elementId,
                isHidden: isHidden
            });
        }
    }
    
    // The `processedContextElements` WeakSet handles deduplication of sentences
    // by ensuring we only process each structural block once.
    return results.slice(0, 20);
}

// Helper function to scroll to an element and highlight it
function scrollToAndHighlight(elementId) {
    const element = document.querySelector(`[data-lsi-sentence-id="${elementId}"]`);
    if (element) {
        // A small delay can help if the page is still rendering or scripts are running.
        setTimeout(() => {
            if (isElementHidden(element)) {
                console.warn('Cannot scroll to hidden element with ID:', elementId);
                // Optionally, we could try to make it visible, but that can break page layout.
                // For now, we just log a warning.
                return;
            }

            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            
            // Temporarily highlight the element
            const originalStyle = element.style.transition;
            element.style.transition = 'background-color 0.5s ease';
            element.style.backgroundColor = '#fff3cd'; // Highlight color
            
            setTimeout(() => {
                element.style.backgroundColor = ''; // Revert to original
                // Restore original transition property after the highlight fades
                setTimeout(() => {
                    element.style.transition = originalStyle;
                }, 500);
            }, 2000); // Highlight for 2 seconds
        }, 100);
    }
}

// Function to analyze links on the page
function analyzePageLinks() {
    const links = document.querySelectorAll('a[href]');
    const currentDomain = window.location.hostname;
    const currentProtocol = window.location.protocol;
    
    // Get text statistics for ratio calculation - use same method as text stats
    const textStats = countTextStatistics();
    const textCharacters = textStats.charCount;
    
    const linkData = {
        links: [],
        currentDomain: currentDomain,
        currentUrl: window.location.href,
        textCharacters: textCharacters
    };
    
    links.forEach(link => {
        const href = link.getAttribute('href');
        if (!href) return;
        
        // Skip javascript:, tel:, mailto:, and other non-navigational links
        const hrefLower = href.toLowerCase().trim();
        if (hrefLower.startsWith('javascript:') || 
            hrefLower.startsWith('tel:') || 
            hrefLower.startsWith('mailto:') ||
            hrefLower.startsWith('sms:') ||
            hrefLower.startsWith('skype:') ||
            hrefLower.startsWith('viber:') ||
            hrefLower.startsWith('whatsapp:') ||
            hrefLower === '#' ||
            hrefLower === '') {
            return;
        }
        
        // Get full URL
        let fullUrl;
        try {
            fullUrl = new URL(href, window.location.href).href;
        } catch (e) {
            // Skip invalid URLs
            return;
        }
        
        const url = new URL(fullUrl);
        const isInternal = url.hostname === currentDomain;
        const anchorText = link.textContent ? link.textContent.trim() : '';
        const title = link.getAttribute('title') || '';
        const rel = link.getAttribute('rel') || '';
        const nofollow = rel.toLowerCase().includes('nofollow');
        
        // Check for images inside the link
        const images = link.querySelectorAll('img');
        const hasImage = images.length > 0;
        let imageData = null;
        
        if (hasImage && images[0]) {
            const firstImage = images[0];
            imageData = {
                src: firstImage.src || firstImage.getAttribute('src') || '',
                alt: firstImage.alt || '',
                width: firstImage.offsetWidth || firstImage.width || 0,
                height: firstImage.offsetHeight || firstImage.height || 0
            };
        }
        
        // Check for headings inside the link (h1-h6)
        const headings = link.querySelectorAll('h1, h2, h3, h4, h5, h6');
        const hasHeadings = headings.length > 0;
        const headingTags = Array.from(headings).map(h => h.tagName.toLowerCase());
        
        // Check if link is empty (no text, no images, and no filled title)
        const linkText = link.textContent ? link.textContent.trim() : '';
        const hasTitle = title && title.trim() !== '';
        const isEmpty = !linkText && !hasImage && !hasTitle;
        
        // Check target attribute for external links
        const target = link.getAttribute('target') || '';
        const hasBlankTarget = target.toLowerCase().includes('_blank');
        
        // Check for other HTML tags (paragraphs, lists) - beyond headings
        const otherTags = link.querySelectorAll('p, ul, ol, li');
        const hasOtherTags = otherTags.length > 0;
        const otherTagNames = Array.from(otherTags).map(tag => tag.tagName.toLowerCase());
        
        // Check if image has missing alt (for links with images)
        const hasMissingAlt = hasImage && imageData && (!imageData.alt || imageData.alt.trim() === '');
        
        // Get HTML code of the link element
        const htmlCode = link.outerHTML;
        
        linkData.links.push({
            url: fullUrl,
            anchorText: anchorText,
            title: title,
            type: isInternal ? 'internal' : 'external',
            nofollow: nofollow,
            rel: rel,
            hostname: url.hostname,
            hasImage: hasImage,
            imageData: imageData,
            hasHeadings: hasHeadings,
            headingTags: headingTags,
            hasOtherTags: hasOtherTags,
            otherTagNames: otherTagNames,
            isEmpty: isEmpty,
            target: target,
            hasBlankTarget: hasBlankTarget,
            hasMissingAlt: hasMissingAlt,
            htmlCode: htmlCode
        });
    });
    
    return linkData;
}

// Function to analyze images on the page
function analyzePageImages() {
    const images = document.querySelectorAll('img');
    
    const imageData = {
        images: [],
        currentUrl: window.location.href
    };
    
    // Process each image synchronously for faster analysis
    images.forEach(img => {
        try {
            // Skip if image doesn't have src
            if (!img.src) return;
            
            // Get image properties
            const src = img.src;
            const alt = img.getAttribute('alt') || '';
            const title = img.getAttribute('title') || '';
            const srcset = img.getAttribute('srcset') || '';
            
            // Get displayed dimensions
            const displayWidth = img.offsetWidth || img.clientWidth || 0;
            const displayHeight = img.offsetHeight || img.clientHeight || 0;
            
            // Get natural dimensions (only if image is already loaded)
            let naturalWidth = img.naturalWidth || 0;
            let naturalHeight = img.naturalHeight || 0;
            
            // If image is not loaded or dimensions are 0, try to get them from attributes or use display size
            if (naturalWidth === 0 || naturalHeight === 0) {
                // Try to get from width/height attributes
                naturalWidth = parseInt(img.getAttribute('width')) || displayWidth || 0;
                naturalHeight = parseInt(img.getAttribute('height')) || displayHeight || 0;
                
                // If still no dimensions, mark as unknown
                if (naturalWidth === 0 && naturalHeight === 0) {
                    naturalWidth = displayWidth;
                    naturalHeight = displayHeight;
                }
            }
            
            // Check for resolution mismatch (only if we have valid dimensions)
            let resolutionMismatch = false;
            if (naturalWidth > 0 && naturalHeight > 0 && displayWidth > 0 && displayHeight > 0) {
                const widthRatio = naturalWidth / displayWidth;
                const heightRatio = naturalHeight / displayHeight;
                
                // Consider it a mismatch if the image is significantly scaled (more than 20% difference)
                resolutionMismatch = (widthRatio > 1.2 || widthRatio < 0.8) || 
                                   (heightRatio > 1.2 || heightRatio < 0.8);
            }
            
            imageData.images.push({
                src: src,
                alt: alt,
                title: title,
                srcset: srcset,
                naturalWidth: naturalWidth,
                naturalHeight: naturalHeight,
                displayWidth: displayWidth,
                displayHeight: displayHeight,
                resolutionMismatch: resolutionMismatch
            });
        } catch (error) {
            console.warn('Error analyzing image:', img.src, error);
        }
    });
    
    return imageData;
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // Check if the extension context is still valid.
    // This prevents errors when the popup closes before an async response is sent.
    if (!chrome.runtime?.id) {
        return;
    }

    try {
        if (request.action === 'getBacklinks') {
            // Return true to indicate we will send an asynchronous response
            getBacklinksData(window.location.href)
                .then(data => {
                    if (chrome.runtime?.id) sendResponse({ backlinks: data });
                })
                .catch(error => {
                    if (chrome.runtime?.id) sendResponse({ error: error.message });
                });
            return true; // Keep the message channel open for async response
        }
        
        if (request.action === 'analyzeLSI') {
            // Асинхронно анализируем LSI
            performLSIAnalysis(request.options)
                .then(results => {
                    if (chrome.runtime?.id) sendResponse({ results });
                })
                .catch(error => {
                    console.error('Error analyzing LSI:', error);
                    if (chrome.runtime?.id) sendResponse({ error: error.message });
                });
            return true; // Оставляем канал сообщений открытым для асинхронного ответа
        } else if (request.action === 'getMetadata') {
            // Асинхронно получаем метаданные
            extractPageMetadata()
                .then(metadata => {
                    if (chrome.runtime?.id) sendResponse({ metadata });
                })
                .catch(error => {
                    console.error('Error extracting metadata:', error);
                    if (chrome.runtime?.id) sendResponse({ error: error.message });
                });
            return true; // Оставляем канал сообщений открытым для асинхронного ответа
        } else if (request.action === 'getHeadings') {
            const headings = analyzeHeadings();
            if (chrome.runtime?.id) sendResponse({ headings });
        } else if (request.action === 'getKeywords') {
            const keywords = extractKeywords();
            if (chrome.runtime?.id) sendResponse({ keywords });
        } else if (request.action === 'getNGrams') {
            let textSource = null;
            if (request.scope === 'headings') {
                textSource = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'))
                                  .map(h => h.innerText)
                                  .join(' ');
            }

            const ngramsStats = {
                unigrams: countNGrams(1, textSource),
                bigrams: countNGrams(2, textSource),
                trigrams: countNGrams(3, textSource)
            };
            if (chrome.runtime?.id) sendResponse({ ngramsStats });
            return true; // Indicates asynchronous response
        } else if (request.action === 'findSentencesWithPhrase') {
            const phrase = request.phrase;
            const scope = request.scope;
            
            const sentences = findSentencesWithPhrase(phrase, scope);
            console.log('Found sentences containing phrase:', phrase, sentences.length);
            
            if (chrome.runtime?.id) sendResponse({ sentences });
            return true;
        } else if (request.action === 'scrollToSentence') {
            const { elementId } = request;
            const element = document.querySelector(`[data-sentence-id="${elementId}"]`);
            if (element) {
                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                // Add a temporary highlight effect
                element.classList.add('highlight-scroll');
                setTimeout(() => {
                    element.classList.remove('highlight-scroll');
                }, 2000);
            }
            if (chrome.runtime?.id) sendResponse({status: 'done'});
        } else if (request.action === 'getPageText') {
            const text = getFullText();
            if (chrome.runtime?.id) sendResponse({ text: text });
        } else if (request.action === 'getLinksData') {
            const linksData = analyzePageLinks();
            if (chrome.runtime?.id) sendResponse({ linksData: linksData });
        } else if (request.action === 'getImagesData') {
            const imagesData = analyzePageImages();
            if (chrome.runtime?.id) sendResponse({ imagesData: imagesData });
        } else if (request.action === 'analyzeCSRvsSSR') {
            (async () => {
                try {
                    const result = await analyzeCSRvsSSR(request && request.options ? request.options : {});
                    if (chrome.runtime?.id) sendResponse({ result });
                } catch (e) {
                    if (chrome.runtime?.id) sendResponse({ error: e.message });
                }
            })();
            return true;
        } else if (request.action === 'toggleCsrHighlight') {
            try {
                const enabled = !!(request && request.enabled);
                const nodes = document.querySelectorAll('.lsi-csr-node');
                nodes.forEach(el => {
                    if (enabled) {
                        el.style.outline = '1px solid rgba(239, 83, 80, 0.8)';
                        el.style.outlineOffset = '1px';
                    } else {
                        el.style.outline = '';
                        el.style.outlineOffset = '';
                    }
                });
                if (chrome.runtime?.id) sendResponse({ ok: true, count: nodes.length });
            } catch (e) {
                if (chrome.runtime?.id) sendResponse({ ok: false, error: e.message });
            }
            return true;
        } else if (request.action === 'getPageVitals') {
            (async () => {
                try {
                    const vitals = await getPageVitals();
                    if (chrome.runtime?.id) sendResponse({ vitals });
                } catch (e) {
                    if (chrome.runtime?.id) sendResponse({ error: e.message });
                }
            })();
            return true;
        }
        return true;
    } catch (error) {
        console.error('Error in message listener:', error);
        // Attempt to send an error response if the context is still valid
        try {
            if (chrome.runtime?.id) {
                sendResponse({ error: 'Extension context error: ' + error.message });
            }
        } catch (e) {
            console.error('Failed to send error response:', e);
        }
        return false;
    }
});

// Add text selection handler
document.addEventListener('selectionchange', async () => {
  if (!chrome.runtime?.id) return; // Prevent error on popup close

  const selection = window.getSelection();
  if (selection && selection.toString().trim()) {
    const charCount = selection.toString().length;
    if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({ 
          type: 'updateSelectionBadge', 
          count: charCount 
        });
    }
  } else {
    // When no text is selected, show server status again
    const serverStatus = await extractServerStatus();
    if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({ 
          type: 'updateBadge', 
          serverStatus: serverStatus 
        });
    }
  }
});

// Function to extract server response status
async function extractServerStatus() {
  if (!chrome.runtime?.id) return 200; // Prevent error on popup close

  try {
    // Проверяем, что контекст расширения все еще действителен
    if (!chrome.runtime?.id) {
      return 200; // Возвращаем значение по умолчанию
    }

    const performanceEntries = window.performance.getEntriesByType('navigation');
    if (performanceEntries.length > 0) {
      const navigationEntry = performanceEntries[0];
      if (navigationEntry.responseStatus) {
        return navigationEntry.responseStatus;
      }
    }
    
    // If performance API fails and it's a valid URL, try to get status from fetch
    if (!window.location.href.startsWith('chrome://') && 
        !window.location.href.startsWith('file://') &&
        !window.location.href.startsWith('about:') &&
        !window.location.href.startsWith('chrome-extension://')) {
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 second timeout
      
      try {
        const response = await fetch(window.location.href, { 
          method: 'HEAD',
          signal: controller.signal 
        });
        clearTimeout(timeoutId);
        if (!chrome.runtime?.id) return 200;
        return response.status;
      } catch (fetchError) {
        clearTimeout(timeoutId);
        console.debug('Fetch failed in extractServerStatus:', fetchError.message);
      }
    }
    
    return 200; // Default status
  } catch (error) {
    console.debug('Error in extractServerStatus:', error.message);
    return 200; // Возвращаем значение по умолчанию в случае ошибки
  }
}

// Send server status when page loads
window.addEventListener('load', async () => {
  if (!chrome.runtime?.id) return; // Prevent error on popup close

  const serverStatus = await extractServerStatus();
  if (chrome.runtime?.id) {
    chrome.runtime.sendMessage({ 
      type: 'updateBadge', 
      serverStatus: serverStatus 
    });
  }
}); 

// Collect vitals from Performance API (last navigation)
async function getPageVitals() {
    try {
        const navEntries = performance.getEntriesByType('navigation');
        const paintEntries = performance.getEntriesByType('paint');
        const res = { lcp: null, cls: null, inp: null, fcp: null, ttfb: null };

        // TTFB from navigation timing
        if (navEntries && navEntries.length) {
            const n = navEntries[0];
            // Prefer Navigation Timing v2 fields when available
            const ttfb = (n.responseStart !== undefined && n.requestStart !== undefined)
                ? (n.responseStart - n.requestStart)
                : (n.responseStart || 0);
            res.ttfb = Math.max(0, Math.round(ttfb));
        }

        // FCP (ms since navigation start)
        const fcpEntry = paintEntries.find(e => e.name === 'first-contentful-paint');
        if (fcpEntry) {
            res.fcp = Math.round(fcpEntry.startTime);
        }

        // Robust CLS/LCP/INP collection with buffered observers + direct reads
        let clsSum = 0;
        let lcpTime = null;
        let maxInp = 0;
        if ('PerformanceObserver' in window) {
            try {
                const clsObserver = new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        if (!entry.hadRecentInput) clsSum += entry.value || 0;
                    }
                });
                clsObserver.observe({ type: 'layout-shift', buffered: true });
            } catch (e) {}
            try {
                const lcpObserver = new PerformanceObserver((list) => {
                    const entries = list.getEntries();
                    if (entries.length) {
                        const last = entries[entries.length - 1];
                        lcpTime = last.startTime;
                    }
                });
                lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
            } catch (e) {}
            try {
                // Try modern 'interaction' type first (for INP measurement)
                const inpObserver = new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        const dur = entry.duration || 0;
                        if (dur > maxInp) maxInp = dur;
                    }
                });

                // Observe only if supported to avoid deprecated entry warnings
                if (PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.includes('interaction')) {
                    inpObserver.observe({ type: 'interaction', buffered: true });
                } else {
                    // Rely on first-input entries fallback below
                    console.debug('INP interaction entries not supported in this browser');
                }
            } catch (e) {
                console.debug('Performance observer for INP failed:', e.message);
            }
        }

        // Removed deprecated direct access to 'layout-shift' entries. We rely on the observer above.
        // Removed deprecated direct access to 'largest-contentful-paint' entries.
        // We rely on the PerformanceObserver with buffered entries above.
        let firstInputDelay = 0;
        // Removed deprecated direct access to 'interaction' entries. We rely on the observer above when supported.
        // Removed deprecated direct access to 'first-input' entries. INP is sourced from 'interaction' entries when available.

        // Give observers a moment to flush buffered entries
        await new Promise(r => setTimeout(r, 50));
        res.cls = Number(clsSum.toFixed(2));
        if (lcpTime != null) res.lcp = Math.round(lcpTime);
        const inpVal = Math.max(maxInp, firstInputDelay);
        if (inpVal > 0) res.inp = Math.round(inpVal);

        return res;
    } catch (e) {
        return { lcp: null, cls: null, inp: null, fcp: null, ttfb: null };
    }
}

// Checks if an element is hidden. This is a comprehensive check.
function isElementHidden(element) {
    if (!element) {
        return true;
    }
    
    // 1. An element with zero dimensions is not visible.
    // This is the most effective check for `display: none` on any parent,
    // as it collapses the dimensions of the children.
    if (element.offsetWidth === 0 || element.offsetHeight === 0) {
        return true;
    }
    
    // 2. Check computed styles that hide elements without affecting layout.
    // We must check the element and all of its parents up to the root,
    // as per the user's robust suggestion.
    let current = element;
    while (current) {
        const style = window.getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
            return true;
        }
        current = current.parentElement;
    }
    
    return false;
} 


function extractStructuredText(node) {
    let result = '';
  
    function walk(current) {
      if (current.nodeType === Node.TEXT_NODE) {
        const text = current.textContent.replace(/\s+/g, ' ');
        result += text;
      } else if (current.nodeType === Node.ELEMENT_NODE) {
        const tag = current.tagName.toLowerCase();
  
        const isBlock = [
          'p', 'div', 'section', 'article', 'header', 'footer',
          'main', 'nav', 'aside', 'li', 'ul', 'ol', 'table', 'tr'
        ].includes(tag);
  
        const isHeading = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag);
  
        if (isHeading) result += '\n\n';
        if (isBlock) result += '\n';
  
        for (const child of current.childNodes) {
          walk(child);
        }
  
        if (tag === 'br') result += '\n';
        else if (tag === 'li') result += '\n';
        else if (isBlock || isHeading) result += '\n';
      }
    }
  
    walk(node);
  
    // Очистка лишних пробелов и пустых строк
    return result
      .replace(/\s+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }
  
function getFullText() {
    // Elements to exclude from text analysis for better quality
    const excludedTags = ['footer', 'aside', 'nav', 'header', 'script', 'style', 'noscript', 'iframe', 'svg', 'form'];
    const excludedClasses = ['recommend', 'carousel', 'comments', 'tags', 'related-posts', 'sidebar__sticky', 'popup', 'advertisement', 'sponsored'];
    const excludedItemprops = ["articleSection", "datePublished", "dateModified", "email", "telephone", "legalName", "copyrightYear", "creator"];

    // To avoid console warnings on malformed srcset, we get the HTML as a string,
    // remove the attributes, and then parse it into a new document.
    const parser = new DOMParser();
    const cleanHtmlString = document.body.outerHTML.replace(/srcset\s*=\s*"[^"]*"/gi, '');
    const doc = parser.parseFromString(cleanHtmlString, 'text/html');
    const bodyClone = doc.body;

    // Удаляем все нежелательные теги
    excludedTags.forEach(tag => {
        bodyClone.querySelectorAll(tag).forEach(el => el.remove());
    });

    // Remove elements with specific classes
    const classSelector = excludedClasses.map(cls => `[class*="${cls}"]`).join(', ');
    bodyClone.querySelectorAll(classSelector).forEach(el => el.remove());

    // Remove elements with specific itemprop attributes
    const itempropSelector = excludedItemprops.map(prop => `[itemprop="${prop}"]`).join(', ');
    bodyClone.querySelectorAll(itempropSelector).forEach(el => el.remove());

    // Выбираем основную область или весь body
    const main = bodyClone.querySelector('main, article, .post, .post-content, .entry-content, .article-content, .article-body, [role="main"], #main, #content, .main, .content') || bodyClone;

    // Получаем текст
    let extractedText = extractStructuredText(main);
    
    // Remove all URLs from the text
    extractedText = extractedText.replace(/https?:\/\/[^\s]+/g, '');
    
    return extractedText;
} 