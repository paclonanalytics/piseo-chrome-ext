// Map для хранения информации о редиректах для каждой вкладки
const redirectsMap = new Map();

// Функция для нормализации URL
function normalizeUrl(url) {
    try {
        // Если URL начинается с '/', считаем его относительным и не преобразуем
        if (url.startsWith('/')) {
            return url;
        }
        
        // Добавляем протокол, если его нет
        let normalizedUrl = url;
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            normalizedUrl = 'http://' + url;
        }
        
        const urlObj = new URL(normalizedUrl);
        
        // Нормализуем хост (убираем www.)
        const host = urlObj.hostname.replace(/^www\./, '');
        
        // Нормализуем путь (убираем лишние слеши и добавляем / если пусто)
        let path = urlObj.pathname;
        if (path === '') {
            path = '/';
        } else {
            // Убираем trailing slash, но оставляем / для корневого пути
            path = path.replace(/\/$/, '') || '/';
        }
        
        // Собираем нормализованный URL из компонентов
        // Игнорируем протокол, т.к. он может меняться (http -> https)
        const normalizedString = host + path.toLowerCase() + urlObj.search + urlObj.hash;
        
        return normalizedString;
    } catch (e) {
        console.error('Error normalizing URL:', e, url);
        return url;
    }
}

// Функция для проверки, является ли один URL редиректом другого
function isUrlRedirectOf(sourceUrl, targetUrl) {
    try {
        const normalizedSource = normalizeUrl(sourceUrl);
        const normalizedTarget = normalizeUrl(targetUrl);
        
        // Проверяем изменение протокола (http -> https)
        const sourceWithoutProtocol = normalizedSource.replace(/^https?:\/\//, '');
        const targetWithoutProtocol = normalizedTarget.replace(/^https?:\/\//, '');
        
        return sourceWithoutProtocol === targetWithoutProtocol;
    } catch (e) {
        console.error('Error checking redirect:', e);
        return false;
    }
}

// Отслеживаем навигацию
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    if (details.frameId === 0) { // Только для основного фрейма
        const tabId = details.tabId;
        
        // Инициализируем данные для новой вкладки
        if (!redirectsMap.has(tabId)) {
            redirectsMap.set(tabId, {
                redirects: [],
                finalUrl: null,
                headers: {},
                seenUrls: new Set(),
                pageLoadTime: null
            });
        }
        
        // Очищаем старые данные при новой навигации
        redirectsMap.set(tabId, {
            redirects: [],
            finalUrl: null,
            headers: {},
            seenUrls: new Set(),
            pageLoadTime: null
        });
    }
});

// Отслеживаем завершение загрузки страницы
chrome.webNavigation.onCompleted.addListener((details) => {
    if (details.frameId === 0) { // Только для основного фрейма
        const tabId = details.tabId;
        const tabData = redirectsMap.get(tabId);
        
        if (tabData) {
            // Сохраняем время загрузки страницы
            tabData.pageLoadTime = Date.now();
            // Сохраняем финальный URL
            tabData.finalUrl = details.url;
            
            // Добавляем финальный URL в цепочку редиректов, если его там еще нет
            const finalUrlExists = tabData.redirects.some(r => r.url === details.url);
            if (!finalUrlExists) {
                tabData.redirects.push({
                    url: details.url,
                    statusCode: 200, // Предполагаем, что финальная страница загрузилась успешно
                    timestamp: tabData.pageLoadTime,
                    responseHeaders: tabData.headers[details.url] || [],
                    type: 'main_frame'
                });
            }
            
            console.log('Page load completed:', details.url, 'at', tabData.pageLoadTime);
        }
    }
});

// Функция для отслеживания редиректов
chrome.webRequest.onBeforeRedirect.addListener(
    function(details) {
        console.log('Redirect detected:', details);
        
        // Пропускаем запросы к JS библиотекам и CSS стилям
        if (details.type === 'script' || details.type === 'stylesheet' || 
            details.url.endsWith('.js') || details.url.endsWith('.css') || details.type === 'xmlhttprequest' || details.type === 'image') {
            console.log('Skipping resource redirect:', details.url);
            return;
        }
        
        // Получаем данные для текущей вкладки
        let tabData = redirectsMap.get(details.tabId);
        if (!tabData) {
            tabData = {
                redirects: [],
                finalUrl: null,
                headers: {},
                seenUrls: new Set(),
                pageLoadTime: null
            };
            redirectsMap.set(details.tabId, tabData);
        }
        
        // Сохраняем заголовки для URL редиректа
        if (details.responseHeaders) {
            tabData.headers[details.url] = details.responseHeaders;
            console.log('Saved headers for redirect URL:', details.url, details.responseHeaders);
        }
        
        // Создаем объект редиректа
        const redirect = {
            url: details.url,
            statusCode: details.statusCode,
            timestamp: details.timeStamp,
            responseHeaders: tabData.headers[details.url] || [],
            redirectUrl: details.redirectUrl,
            type: details.type
        };
        
        // Добавляем редирект в цепочку
        tabData.redirects.push(redirect);
        console.log('Added redirect:', redirect);
        
        // Сохраняем URL в seenUrls для отслеживания
        tabData.seenUrls.add(details.url);
        
        console.log('Updated redirects for tab:', details.tabId, tabData.redirects);
    },
    { urls: ["<all_urls>"] },
    ["responseHeaders"]
);

// Функция для отслеживания заголовков ответа
chrome.webRequest.onHeadersReceived.addListener(
    function(details) {
        
        // Пропускаем запросы к JS библиотекам и CSS стилям
        if (details.type === 'script' || details.type === 'stylesheet' || 
            details.url.endsWith('.js') || details.url.endsWith('.css')) {
            console.log('Skipping resource headers:', details.url);
            return;
        }
        
        // Получаем данные для текущей вкладки
        let tabData = redirectsMap.get(details.tabId);
        if (!tabData) {
            tabData = {
                redirects: [],
                finalUrl: null,
                headers: {},
                seenUrls: new Set(),
                pageLoadTime: null
            };
            redirectsMap.set(details.tabId, tabData);
        }
        
        // Сохраняем заголовки для URL
        tabData.headers[details.url] = details.responseHeaders;
        
    },
    { urls: ["<all_urls>"] },
    ["responseHeaders"]
);

// Обработчик сообщений от popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  try {
    // Проверяем, что контекст расширения все еще действителен
    if (!chrome.runtime?.id) {
      console.warn('Extension context is no longer valid');
      return false;
    }

    if (message.type === 'getRedirects') {
      const tabId = message.tabId;
      const tabData = redirectsMap.get(tabId) || { redirects: [], headers: {}, seenUrls: new Set() };
      
      // Получаем информацию о текущем URL
      const currentUrl = tabData.redirects.length > 0 ? 
          tabData.redirects[tabData.redirects.length - 1].url : 
          tabData.finalUrl;
      
      // Получаем статус и заголовки для текущего URL
      const currentUrlHeaders = tabData.headers[currentUrl] || [];
      const currentUrlStatus = currentUrlHeaders.find(h => h.name.toLowerCase() === 'status')?.value || '200';
      
      sendResponse({
        redirects: tabData.redirects,
        currentUrlStatus: currentUrlStatus,
        currentUrlHeaders: currentUrlHeaders
      });
    } else if (message.type === 'updateBadge') {
      // Show badge for non-200 responses
      if (message.serverStatus !== 200) {
        try {
          if (sender.tab && sender.tab.id) {
            chrome.action.setBadgeText({ 
                text: message.serverStatus.toString(),
                tabId: sender.tab.id 
            });
            
            let badgeColor = '#4CAF50'; // Green for 200
            
            if (message.serverStatus >= 400 && message.serverStatus < 500) {
                badgeColor = '#F44336'; // Red for 4xx errors
            } else if (message.serverStatus >= 500) {
                badgeColor = '#D32F2F'; // Dark red for 5xx errors
            } else if (message.serverStatus >= 300 && message.serverStatus < 400) {
                badgeColor = '#FFC107'; // Yellow for 3xx redirects
            }
            
            chrome.action.setBadgeBackgroundColor({ 
                color: badgeColor,
                tabId: sender.tab.id 
            });
          }
        } catch (error) {
          console.error('Error updating badge:', error);
        }
      } else {
        // Clear badge for 200 responses
        try {
          if (sender.tab && sender.tab.id) {
            chrome.action.setBadgeText({ 
                text: '',
                tabId: sender.tab.id 
            });
          }
        } catch (error) {
          console.error('Error clearing badge:', error);
        }
      }
    } else if (message.type === 'updateSelectionBadge') {
      // Update badge with selected text count
      if (sender.tab && sender.tab.id) {
        try {
          chrome.action.setBadgeText({ 
              text: message.count.toString(),
              tabId: sender.tab.id 
          });
          
          chrome.action.setBadgeBackgroundColor({ 
              color: '#2196F3', // Blue for text selection
              tabId: sender.tab.id 
          });
        } catch (error) {
          console.error('Error updating selection badge:', error);
        }
      }
    } else if (message.type === 'clearBadge') {
      // Clear badge when selection is removed
      if (sender.tab && sender.tab.id) {
        try {
          chrome.action.setBadgeText({ 
              text: '',
              tabId: sender.tab.id 
          });
        } catch (error) {
          console.error('Error clearing badge:', error);
        }
      }
    } else if (message.type === 'auth_launchWebAuthFlow') {
      try {
        const url = message.url;
        chrome.identity.launchWebAuthFlow({ url, interactive: true }, (responseUrl) => {
          if (chrome.runtime.lastError) {
            try { sendResponse({ error: chrome.runtime.lastError.message }); } catch (_) {}
            return;
          }
          try { sendResponse({ responseUrl }); } catch (_) {}
        });
      } catch (e) {
        try { sendResponse({ error: e.message }); } catch (_) {}
      }
    } else if (message.type === 'auth_openTabOAuth') {
      try {
        const authUrl = message.url;
        const redirectBase = `https://${chrome.runtime.id}.chromiumapp.org/`;
        let createdTabId = null;
        let timeoutId = null;

        const cleanup = () => {
          try { if (timeoutId) clearTimeout(timeoutId); } catch(_) {}
          try { chrome.webNavigation.onCommitted.removeListener(navListener); } catch(_) {}
          try { chrome.tabs.onRemoved.removeListener(onRemoved); } catch(_) {}
        };

        const finish = (payload) => {
          cleanup();
          try { sendResponse(payload); } catch(_) {}
        };

        const onRemoved = (tabId) => {
          if (tabId === createdTabId) {
            finish({ error: 'Auth tab closed by user' });
          }
        };

        const navListener = (details) => {
          if (details.tabId !== createdTabId) return;
          const url = details.url || '';
          if (url.startsWith(redirectBase)) {
            try { chrome.tabs.remove(createdTabId); } catch(_) {}
            finish({ responseUrl: url });
          }
        };

        chrome.tabs.create({ url: authUrl, active: true }, (tab) => {
          if (chrome.runtime.lastError || !tab || !tab.id) {
            finish({ error: chrome.runtime.lastError ? chrome.runtime.lastError.message : 'Failed to create tab' });
            return;
          }
          createdTabId = tab.id;
          chrome.webNavigation.onCommitted.addListener(navListener, { tabId: createdTabId, url: [ { urlPrefix: redirectBase } ] });
          chrome.tabs.onRemoved.addListener(onRemoved);
          timeoutId = setTimeout(() => {
            try { chrome.tabs.remove(createdTabId); } catch(_) {}
            finish({ error: 'Timeout waiting for OAuth redirect' });
          }, 300000); // 5 minutes
        });
      } catch (e) {
        try { sendResponse({ error: e.message }); } catch(_) {}
      }
    } else if (message.type === 'auth_start_google') {
      (async () => {
        try {
          const SUPABASE_URL = message.supabaseUrl;
          const SUPABASE_ANON_KEY = message.anonKey;
          const redirectUri = `https://${chrome.runtime.id}.chromiumapp.org/`;

          function base64UrlEncode(bytes) {
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
            return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
          }
          function randomStringUrlSafe(length = 64) {
            const array = new Uint8Array(length);
            crypto.getRandomValues(array);
            return base64UrlEncode(array).slice(0, length);
          }
          async function sha256Base64Url(input) {
            const data = new TextEncoder().encode(input);
            const hash = await crypto.subtle.digest('SHA-256', data);
            return base64UrlEncode(new Uint8Array(hash));
          }

          const codeVerifier = randomStringUrlSafe(64);
          const codeChallenge = await sha256Base64Url(codeVerifier);
          const params = new URLSearchParams({
            provider: 'google',
            redirect_to: redirectUri,
            response_type: 'code',
            flow_type: 'pkce',
            code_challenge: codeChallenge,
            code_challenge_method: 's256',
            scope: 'email profile'
          });
          const authUrl = `${SUPABASE_URL}/auth/v1/authorize?${params.toString()}`;

          const responseUrl = await new Promise((resolve, reject) => {
            try {
              chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (url) => {
                if (chrome.runtime.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
                if (!url) { reject(new Error('Empty response URL')); return; }
                resolve(url);
              });
            } catch (e) { reject(e); }
          });

          const urlObj = new URL(responseUrl);
          const hashParams = urlObj.hash ? new URLSearchParams(urlObj.hash.replace(/^#/, '')) : null;
          const hashError = hashParams ? (hashParams.get('error') || hashParams.get('error_code') || hashParams.get('error_description')) : null;
          const queryError = urlObj.searchParams.get('error') || urlObj.searchParams.get('error_code') || urlObj.searchParams.get('error_description');
          if (hashError || queryError) {
            sendResponse({ error: hashError || queryError });
            return;
          }

          // If implicit tokens returned
          const accessToken = hashParams ? hashParams.get('access_token') : null;
          const refreshToken = hashParams ? hashParams.get('refresh_token') : null;
          const tokenType = hashParams ? hashParams.get('token_type') : null;
          const expiresInStr = hashParams ? hashParams.get('expires_in') : null;
          const expiresIn = expiresInStr ? Number(expiresInStr) : null;

          let session = null;
          if (accessToken) {
            const nowSec = Math.floor(Date.now() / 1000);
            session = {
              access_token: accessToken,
              refresh_token: refreshToken || null,
              expires_in: expiresIn || 3600,
              token_type: tokenType || 'bearer',
              expires_at: nowSec + (expiresIn || 3600),
              user: null
            };
          } else {
            // PKCE code exchange
            const code = urlObj.searchParams.get('code') || (hashParams ? hashParams.get('code') : null);
            if (!code) { sendResponse({ error: 'OAuth code not returned' }); return; }

            const tokenUrl = `${SUPABASE_URL}/auth/v1/token?grant_type=pkce&apikey=${encodeURIComponent(SUPABASE_ANON_KEY)}`;
            let tokenRes = await fetch(tokenUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'apikey': SUPABASE_ANON_KEY
              },
              body: JSON.stringify({ auth_code: code, code_verifier: codeVerifier })
            });
            let tokenData = await tokenRes.json().catch(() => ({}));
            if (!tokenRes.ok) { sendResponse({ error: tokenData.error_description || tokenData.error || 'OAuth exchange failed' }); return; }
            const nowSec = Math.floor(Date.now() / 1000);
            session = {
              access_token: tokenData.access_token,
              refresh_token: tokenData.refresh_token || null,
              expires_in: tokenData.expires_in || 3600,
              token_type: tokenData.token_type || 'bearer',
              expires_at: nowSec + (tokenData.expires_in || 3600),
              user: tokenData.user || null
            };
          }

          // Fetch user if missing
          if (session && !session.user && session.access_token) {
            try {
              const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
                method: 'GET',
                headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${session.access_token}` }
              });
              if (userRes.ok) {
                session.user = await userRes.json();
              }
            } catch (_) {}
          }

          // Save session and overwrite user_id with authenticated id
          const toSave = { supabase_auth_session: session };
          try { if (session && session.user && session.user.id) toSave.user_id = session.user.id; } catch(_) {}
          await chrome.storage.local.set(toSave);
          sendResponse({ ok: true, user: session ? session.user : null });
        } catch (e) {
          try { sendResponse({ error: e.message }); } catch(_) {}
        }
      })();
    }
    return true;
  } catch (error) {
    console.error('Error in message listener:', error);
    // Пытаемся отправить ответ с ошибкой, если контекст все еще действителен
    try {
      if (chrome.runtime?.id && sendResponse) {
        sendResponse({ error: 'Extension context error: ' + error.message });
      }
    } catch (e) {
      console.error('Failed to send error response:', e);
    }
    return false;
  }
});

// Очищаем данные при закрытии вкладки
chrome.tabs.onRemoved.addListener((tabId) => {
    redirectsMap.delete(tabId);
}); 