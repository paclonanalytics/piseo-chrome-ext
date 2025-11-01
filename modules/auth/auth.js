// Auth Module - Supabase email/password and Google OAuth using Chrome Identity
;(function() {
    const SUPABASE_URL = 'https://vsahrrlbebtnvelsrsaa.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZzYWhycmxiZWJ0bnZlbHNyc2FhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwMjc0NjksImV4cCI6MjA3MzYwMzQ2OX0.-iylD630_z5dFSEoRYFYfjInSakF1uX5DWVj7rZU4e0';

    const STORAGE_SESSION_KEY = 'supabase_auth_session';
    const EVENT_AUTH_CHANGED = 'auth:changed';

    let currentSession = null;
    let isInitializing = false;
    let authChangedListeners = [];
    let creditsPollTimer = null;
    let currentCredits = null;

    function base64UrlEncode(bytes) {
        let binary = '';
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
        return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    }

    async function sha256Base64Url(input) {
        const data = new TextEncoder().encode(input);
        const hash = await crypto.subtle.digest('SHA-256', data);
        return base64UrlEncode(new Uint8Array(hash));
    }

    function randomStringUrlSafe(length = 64) {
        const array = new Uint8Array(length);
        crypto.getRandomValues(array);
        return base64UrlEncode(array).slice(0, length);
    }

    function getRedirectUri() {
        // Chrome Identity requires this special redirect URL
        return `https://${chrome.runtime.id}.chromiumapp.org/`; 
    }

    async function saveSession(session) {
        currentSession = session || null;
        return new Promise((resolve) => {
            const toSave = { [STORAGE_SESSION_KEY]: currentSession };
            try {
                if (session && session.user && session.user.id) {
                    toSave.user_id = session.user.id;
                }
            } catch (_) {}
            chrome.storage.local.set(toSave, () => {
                notifyAuthChanged();
                resolve(true);
            });
        });
    }

    async function loadSession() {
        return new Promise((resolve) => {
            chrome.storage.local.get([STORAGE_SESSION_KEY], async (res) => {
                currentSession = res[STORAGE_SESSION_KEY] || null;
                resolve(currentSession);
            });
        });
    }

    function getAccessToken() {
        return currentSession && currentSession.access_token ? currentSession.access_token : null;
    }

    function getRefreshToken() {
        return currentSession && currentSession.refresh_token ? currentSession.refresh_token : null;
    }

    function getUserSafe() {
        if (!currentSession || !currentSession.user) return null;
        return currentSession.user;
    }

    function onAuthChanged(cb) {
        if (typeof cb === 'function') authChangedListeners.push(cb);
    }

    function notifyAuthChanged() {
        try {
            authChangedListeners.forEach((cb) => {
                try { cb(getUserSafe()); } catch (_) {}
            });
            document.dispatchEvent(new CustomEvent(EVENT_AUTH_CHANGED, { detail: { user: getUserSafe() } }));
        } catch (_) {}
    }

    function stopCreditsPolling() {
        try { if (creditsPollTimer) clearInterval(creditsPollTimer); } catch(_) {}
        creditsPollTimer = null;
    }

    function updateProfileCreditsUI() {
        try {
            const el = document.getElementById('profileCreditsValue');
            if (el && currentCredits != null) el.textContent = String(currentCredits);
            // also update badge in header
            updateAuthTriggerUI();
        } catch (_) {}
    }

    async function fetchUserCreditsOnce() {
        const user = getUserSafe();
        const token = getAccessToken();
        if (!user || !token) return;
        try {
            const url = `${SUPABASE_URL}/rest/v1/profiles?user_id=eq.${encodeURIComponent(user.id)}&select=credits,credits_last_renewed`;
            let res = await fetch(url, {
                method: 'GET',
                headers: {
                    'Accept': 'application/json',
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${token}`
                }
            });
            if (!res.ok) throw new Error('Failed to fetch credits');
            let rows = await res.json();
            if (Array.isArray(rows) && rows.length === 0) {
                // Create profile row if missing (first login)
                const displayName = (user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)) || (user.email || '');
                const createRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'Prefer': 'return=representation',
                        'apikey': SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ user_id: user.id, display_name: displayName })
                });
                if (createRes.ok) {
                    rows = await createRes.json();
                } else {
                    rows = [];
                }
            }
            if (Array.isArray(rows) && rows.length > 0) {
                currentCredits = rows[0].credits != null ? rows[0].credits : currentCredits;
                updateProfileCreditsUI();
            }
        } catch (_) {}
    }

    function startCreditsPolling() {
        stopCreditsPolling();
        fetchUserCreditsOnce();
        creditsPollTimer = setInterval(fetchUserCreditsOnce, 5000);
    }

    async function refreshSessionIfNeeded() {
        try {
            if (!currentSession) return null;
            const expiresAt = currentSession.expires_at ? Number(currentSession.expires_at) : null;
            const nowSec = Math.floor(Date.now() / 1000);
            if (expiresAt && expiresAt - nowSec > 60) return currentSession; // still valid
            const refreshToken = getRefreshToken();
            if (!refreshToken) return currentSession;
            const url = `${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`;
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
                },
                body: JSON.stringify({ refresh_token: refreshToken })
            });
            if (!res.ok) return currentSession;
            const data = await res.json();
            // Align structure to store consistently
            const session = {
                access_token: data.access_token,
                refresh_token: data.refresh_token || refreshToken,
                expires_in: data.expires_in,
                token_type: data.token_type,
                expires_at: nowSec + (data.expires_in || 3600),
                user: data.user || currentSession.user || null
            };
            await saveSession(session);
            return session;
        } catch (_) {
            return currentSession;
        }
    }

    async function signUpWithEmail(email, password) {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error_description || data.error || 'Registration failed');
        // If email confirmation is enabled, session may be null; still update UI
        if (data && (data.access_token || data.user)) {
            const nowSec = Math.floor(Date.now() / 1000);
            const session = {
                access_token: data.access_token || null,
                refresh_token: data.refresh_token || null,
                expires_in: data.expires_in || 3600,
                token_type: data.token_type || 'bearer',
                expires_at: nowSec + (data.expires_in || 3600),
                user: data.user || null
            };
            await saveSession(session);
        }
        return data;
    }

    async function signInWithPassword(email, password) {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error_description || data.error || 'Authentication failed');
        const nowSec = Math.floor(Date.now() / 1000);
        const session = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_in: data.expires_in,
            token_type: data.token_type,
            expires_at: nowSec + (data.expires_in || 3600),
            user: data.user || null
        };
        await saveSession(session);
        return data;
    }

    async function signInWithGoogle() {
        const codeVerifier = randomStringUrlSafe(64);
        const codeChallenge = await sha256Base64Url(codeVerifier);
        const redirectUri = getRedirectUri();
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
        try { console.debug('Starting OAuth at:', authUrl); } catch(_) {}

        // Delegate complete flow to background to survive popup close
        const bgResp = await new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({ type: 'auth_start_google', supabaseUrl: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY }, (resp) => {
                if (chrome.runtime.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
                if (!resp) { reject(new Error('No response from background')); return; }
                if (resp.error) { reject(new Error(resp.error)); return; }
                resolve(resp);
            });
        });
        // Background already saved session; reload it
        await loadSession();
        notifyAuthChanged();
        return currentSession;

        // legacy path removed – background handles tokens

        const tokenUrl = `${SUPABASE_URL}/auth/v1/token?grant_type=authorization_code`;
        const tokenRes = await fetch(tokenUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            },
            body: JSON.stringify({
                code: code,
                code_verifier: codeVerifier,
                redirect_uri: redirectUri
            })
        });
        const tokenData = await tokenRes.json();
        if (!tokenRes.ok) throw new Error(tokenData.error_description || tokenData.error || 'OAuth exchange failed');
        const nowSec = Math.floor(Date.now() / 1000);
        let session = {
            access_token: tokenData.access_token,
            refresh_token: tokenData.refresh_token,
            expires_in: tokenData.expires_in,
            token_type: tokenData.token_type,
            expires_at: nowSec + (tokenData.expires_in || 3600),
            user: tokenData.user || null
        };
        // Fallback: fetch user if not included in token response
        if (!session.user && session.access_token) {
            try {
                const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
                    method: 'GET',
                    headers: {
                        'apikey': SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${session.access_token}`
                    }
                });
                if (userRes.ok) {
                    const userData = await userRes.json();
                    session.user = userData || null;
                }
            } catch (_) {}
        }
        await saveSession(session);
        try { chrome.runtime.sendMessage({ type: 'auth_session_updated' }); } catch (_) {}
        return session;
    }

    async function signOut() {
        try {
            const token = getAccessToken();
            if (token) {
                await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'apikey': SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${token}`
                    }
                });
            }
        } catch (_) {}
        await saveSession(null);
    }

    async function sendPasswordRecovery(email) {
        const redirectTo = getRedirectUri();
        const res = await fetch(`${SUPABASE_URL}/auth/v1/recover`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
            },
            body: JSON.stringify({ email, redirect_to: redirectTo })
        });
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error_description || data.error || 'Не удалось отправить ссылку');
        }
        return true;
    }

    async function updateUserProfile({ full_name, avatar_url }) {
        try {
            // Update auth user metadata
            const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${getAccessToken()}`
                },
                body: JSON.stringify({ data: { full_name, avatar_url } })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error_description || data.error || 'Не удалось обновить профиль');

            // Merge into current session
            const session = currentSession ? { ...currentSession } : null;
            if (session && session.user) {
                session.user.user_metadata = { ...(session.user.user_metadata || {}), full_name, avatar_url };
                await saveSession(session);
                updateAuthTriggerUI();
            }
            return true;
        } catch (e) {
            throw e;
        }
    }

    function ensureAuthControls() {
        const tabs = document.querySelector('.tabs');
        if (!tabs) return null;
        let right = tabs.querySelector('#authControlsRight');
        if (!right) {
            right = document.createElement('div');
            right.id = 'authControlsRight';
            right.className = 'auth-controls-right';
            right.style.marginLeft = 'auto';
            right.style.display = 'flex';
            right.style.alignItems = 'center';
            right.style.gap = '6px';
            tabs.appendChild(right);
        }
        return right;
    }

    function renderLoggedOut() {
        const area = ensureAuthControls();
        if (!area) return;
        area.innerHTML = '';
        const btn = document.createElement('button');
        btn.id = 'btnLoginOpen';
        btn.className = 'auth-btn-login';
        btn.textContent = 'Login';
        btn.addEventListener('click', () => showAuthPanel('signin'));
        area.appendChild(btn);
    }

    function getDisplayName(user) {
        if (!user) return '';
        const meta = user.user_metadata || {};
        return meta.full_name || meta.name || user.email || 'User';
    }

    function getAvatarUrl(user) {
        try {
            const meta = (user && user.user_metadata) || {};
            return meta.avatar_url || '';
        } catch (_) { return ''; }
    }

    function updateAuthTriggerUI() {
        try {
            const trigger = document.querySelector('.user-trigger');
            if (!trigger) return;
            const user = getUserSafe();
            if (!user) return;
            const avatarUrl = getAvatarUrl(user);
            const img = trigger.querySelector('img.user-avatar');
            const creditsEl = trigger.querySelector('#authCreditsBadge');
            if (img) {
                if (avatarUrl) img.src = avatarUrl;
                img.onerror = function() { this.style.display = 'none'; };
            }
            if (creditsEl) {
                const val = (currentCredits != null) ? String(currentCredits) : '—';
                creditsEl.textContent = val;
            }
        } catch (_) {}
    }

    function renderLoggedIn(user) {
        const area = ensureAuthControls();
        if (!area) return;
        area.innerHTML = '';
        const wrapper = document.createElement('div');
        wrapper.className = 'user-menu-wrapper';

        const trigger = document.createElement('button');
        trigger.className = 'user-trigger';
        const avatarUrl = getAvatarUrl(user);
        const creditsVal = (currentCredits != null) ? String(currentCredits) : '—';
        trigger.innerHTML = `
            <img class="user-avatar" src="${avatarUrl || ''}" alt="avatar" style="width:22px;height:22px;border-radius:50%;object-fit:cover;vertical-align:middle;${avatarUrl ? '' : 'display:none;'}" />
            <span id="authCreditsBadge" class="user-credits-badge" style="margin-left:6px;">${creditsVal}</span>
        `;

        const menu = document.createElement('div');
        menu.className = 'user-dropdown hidden';
        menu.innerHTML = `
            <div class="dropdown-item" data-action="profile">Профиль</div>
            <div class="dropdown-item" data-action="settings">Настройки</div>
            <div class="dropdown-sep"></div>
            <div class="dropdown-item" data-action="logout">Выйти</div>
        `;

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            menu.classList.toggle('hidden');
        });
        document.addEventListener('click', () => { menu.classList.add('hidden'); });

        menu.addEventListener('click', async (e) => {
            const item = e.target.closest('.dropdown-item');
            if (!item) return;
            const action = item.getAttribute('data-action');
            if (action === 'logout') {
                await signOut();
                renderLoggedOut();
            } else if (action === 'profile') {
                showProfileTab();
            } else if (action === 'settings') {
                showInfoToast('Настройки скоро появятся');
            }
            menu.classList.add('hidden');
        });

        wrapper.appendChild(trigger);
        wrapper.appendChild(menu);
        area.appendChild(wrapper);
        // sync UI with latest avatar/credits
        updateAuthTriggerUI();
    }

    function showInfoToast(text) {
        try {
            const el = document.createElement('div');
            el.className = 'auth-toast';
            el.textContent = text;
            document.body.appendChild(el);
            setTimeout(() => { try { el.remove(); } catch(_) {} }, 1800);
        } catch (_) {}
    }

    function ensureAuthTab() {
        const tabs = document.querySelector('.tabs');
        if (!tabs) return null;

        // Ensure content container
        let authContent = document.getElementById('auth');
        if (!authContent) {
            authContent = document.createElement('div');
            authContent.id = 'auth';
            authContent.className = 'tab-content';
            const container = document.querySelector('.container');
            if (container) {
                container.appendChild(authContent);
            }
        }

        // Ensure tab button
        let authBtn = tabs.querySelector('.tab-button[data-tab="auth"]') || document.getElementById('authTabButton');
        if (!authBtn) {
            authBtn = document.createElement('button');
            authBtn.className = 'tab-button';
            authBtn.setAttribute('data-tab', 'auth');
            authBtn.id = 'authTabButton';
            authBtn.textContent = 'Login';

            const right = tabs.querySelector('#authControlsRight');
            if (right) tabs.insertBefore(authBtn, right); else tabs.appendChild(authBtn);

            authBtn.addEventListener('click', () => switchToTab('auth'));
        }
        return { authBtn, authContent };
    }

    function ensureProfileTab() {
        const tabs = document.querySelector('.tabs');
        if (!tabs) return null;

        // Ensure content container
        let profileContent = document.getElementById('profile');
        if (!profileContent) {
            profileContent = document.createElement('div');
            profileContent.id = 'profile';
            profileContent.className = 'tab-content';
            const container = document.querySelector('.container');
            if (container) {
                container.appendChild(profileContent);
            }
        }

        // Ensure tab button
        let profileBtn = tabs.querySelector('.tab-button[data-tab="profile"]') || document.getElementById('profileTabButton');
        if (!profileBtn) {
            profileBtn = document.createElement('button');
            profileBtn.className = 'tab-button';
            profileBtn.setAttribute('data-tab', 'profile');
            profileBtn.id = 'profileTabButton';
            profileBtn.textContent = 'Профиль';

            const right = tabs.querySelector('#authControlsRight');
            if (right) tabs.insertBefore(profileBtn, right); else tabs.appendChild(profileBtn);

            profileBtn.addEventListener('click', () => switchToTab('profile'));
        }
        return { profileBtn, profileContent };
    }

    function renderProfilePanel() {
        const ensured = ensureProfileTab();
        if (!ensured) return;
        const { profileContent } = ensured;
        const user = getUserSafe();
        const notLoggedHtml = `
            <div class="auth-card">
                <div class="auth-header"><div class="auth-title">Профиль</div></div>
                <div class="auth-body">
                    <div class="no-data">Вы не авторизованы. Пожалуйста, войдите.</div>
                </div>
            </div>
        `;
        if (!user) { profileContent.innerHTML = notLoggedHtml; return; }

        const meta = user.user_metadata || {};
        const displayName = meta.full_name || meta.name || (user.email || '');
        const avatar = meta.avatar_url || '';
        const email = user.email || '';
        const userId = user.id || '';

        profileContent.innerHTML = `
            <div class="auth-card">
                <div class="auth-header"><div class="auth-title">Профиль</div></div>
                <div class="auth-body auth-grid">
                    <div class="auth-left">
                        <div id="profileViewBlock">
                            <div class="meta-group">
                                <div class="meta-group-title">Основное</div>
                                <div class="meta-section">
                                    <div class="meta-item"><div class="meta-label">Имя</div><div class="meta-value">${displayName}</div></div>
                                    <div class="meta-item"><div class="meta-label">Email</div><div class="meta-value">${email}</div></div>
                                    <div class="meta-item"><div class="meta-label">User ID</div><div class="meta-value">${userId}</div></div>
                                    <div class="meta-item"><div class="meta-label">Токены</div><div class="meta-value"><span id="profileCreditsValue">${currentCredits != null ? currentCredits : '—'}</span></div></div>
                                </div>
                            </div>
                            <div class="recovery-actions" style="display:flex;gap:6px;align-items:center;margin-top:6px;">
                                <button id="profileEditBtn" class="auth-submit" type="button">Редактировать</button>
                            </div>
                        </div>

                        <div id="profileEditBlock" class="hidden">
                            <div class="meta-group">
                                <div class="meta-group-title">Редактирование</div>
                                <div class="meta-section">
                                    <div class="meta-item"><div class="meta-label">Имя</div><div class="meta-value"><input id="profileName" class="auth-input" type="text" value="${displayName}"></div></div>
                                    <div class="meta-item"><div class="meta-label">Avatar URL</div><div class="meta-value"><input id="profileAvatar" class="auth-input" type="text" value="${avatar}"></div></div>
                                </div>
                            </div>
                            <div class="recovery-actions" style="display:flex;gap:6px;align-items:center;margin-top:6px;">
                                <button id="profileSaveBtn" class="auth-submit" type="button">Сохранить</button>
                                <button id="profileCancelBtn" class="auth-link" type="button">Отмена</button>
                                <span id="profileSaveIndicator" class="password-match"></span>
                            </div>
                        </div>
                    </div>
                    <div class="auth-right">
                        <div class="auth-right-title">Аккаунт</div>
                        ${avatar ? `<img src="${avatar}" alt="avatar" style="width:72px;height:72px;border-radius:50%;border:1px solid #333;" />` : '<div class="no-data">Аватар отсутствует</div>'}
                    </div>
                </div>
            </div>
        `;

        try {
            const btnEdit = profileContent.querySelector('#profileEditBtn');
            const blockView = profileContent.querySelector('#profileViewBlock');
            const blockEdit = profileContent.querySelector('#profileEditBlock');
            const btnSave = profileContent.querySelector('#profileSaveBtn');
            const btnCancel = profileContent.querySelector('#profileCancelBtn');
            const ind = profileContent.querySelector('#profileSaveIndicator');
            const inputName = profileContent.querySelector('#profileName');
            const inputAvatar = profileContent.querySelector('#profileAvatar');

            if (btnEdit && blockView && blockEdit) {
                btnEdit.addEventListener('click', () => {
                    blockView.classList.add('hidden');
                    blockEdit.classList.remove('hidden');
                });
            }
            if (btnCancel && blockView && blockEdit) {
                btnCancel.addEventListener('click', () => {
                    blockEdit.classList.add('hidden');
                    blockView.classList.remove('hidden');
                    if (ind) { ind.textContent = ''; ind.classList.remove('pw-indicator-ok','pw-indicator-bad'); }
                });
            }
            if (btnSave) {
                btnSave.addEventListener('click', async () => {
                    try {
                        btnSave.disabled = true;
                        if (ind) { ind.textContent = 'Сохранение...'; ind.classList.remove('pw-indicator-ok','pw-indicator-bad'); }
                        const updates = {
                            full_name: inputName ? (inputName.value || '').trim() : '',
                            avatar_url: inputAvatar ? (inputAvatar.value || '').trim() : ''
                        };
                        await updateUserProfile(updates);
                        if (ind) { ind.textContent = 'Изменения сохранены'; ind.classList.add('pw-indicator-ok'); ind.classList.remove('pw-indicator-bad'); }
                        // re-render panel with updated data
                        renderProfilePanel();
                    } catch (e) {
                        if (ind) { ind.textContent = e.message || 'Ошибка сохранения'; ind.classList.add('pw-indicator-bad'); ind.classList.remove('pw-indicator-ok'); }
                    } finally {
                        btnSave.disabled = false;
                    }
                });
            }
        } catch (_) {}
        // Update credits UI (if available) and keep polling
        updateProfileCreditsUI();
        startCreditsPolling();
    }

    function showProfileTab() {
        const ensured = ensureProfileTab();
        if (ensured) {
            switchToTab('profile');
            renderProfilePanel();
        }
    }

    function ensureAuthPanelContainer() {
        const ensured = ensureAuthTab();
        if (!ensured) return null;
        const { authContent } = ensured;
        let panel = document.getElementById('authPanel');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'authPanel';
            panel.className = 'auth-panel hidden';
            authContent.innerHTML = '';
            authContent.appendChild(panel);
        }
        return panel;
    }

    function switchToTab(tabId) {
        const tabButtons = document.querySelectorAll('.tab-button');
        const tabContents = document.querySelectorAll('.tab-content');
        const button = Array.from(tabButtons).find(b => b.getAttribute('data-tab') === tabId);
        const content = document.getElementById(tabId);
        if (button && content) {
            tabButtons.forEach(btn => btn.classList.remove('active'));
            tabContents.forEach(tab => tab.classList.remove('active'));
            button.classList.add('active');
            content.classList.add('active');
        }
    }

    function showAuthPanel(mode) {
        const ensured = ensureAuthTab();
        if (ensured) switchToTab('auth');
        const panel = ensureAuthPanelContainer();
        if (!panel) return;
        const isSignUp = mode === 'signup';
        panel.innerHTML = `
            <div class="auth-card">
                <div class="auth-header">
                    <div class="auth-title">${isSignUp ? 'Регистрация' : 'Вход'}</div>
                </div>
                <div class="auth-body auth-grid">
                    <div class="auth-left">
                        <form id="emailAuthForm" class="auth-form">
                            <input type="email" id="authEmail" class="auth-input" placeholder="Email" required />
                            <input type="password" id="authPassword" class="auth-input" placeholder="Пароль" required />
                            ${isSignUp ? '<input type="password" id="authPasswordConfirm" class="auth-input" placeholder="Повторите пароль" required />' : ''}
                            ${isSignUp ? '<div id="passwordMatchIndicator" class="password-match"></div>' : ''}
                            <button type="submit" class="auth-submit">${isSignUp ? 'Зарегистрироваться' : 'Войти'}</button>
                        </form>
                        ${!isSignUp ? `
                        <div class="auth-footer" style="margin-top:6px;">
                            <button id="forgotPasswordLink" class="auth-link" type="button">Забыли пароль?</button>
                        </div>
                        <div id="forgotPasswordBox" class="forgot-box hidden">
                            <input type="email" id="recoveryEmail" class="auth-input" placeholder="Ваш email для восстановления" />
                            <div class="recovery-actions" style="display:flex;gap:6px;align-items:center;">
                                <button id="sendRecoveryBtn" class="auth-submit" type="button">Отправить ссылку</button>
                                <span id="recoveryIndicator" class="password-match"></span>
                            </div>
                        </div>
                        ` : ''}
                        <div class="auth-or">или</div>
                        <button id="googleAuthBtn" class="auth-google">Войти через Google</button>
                        <div class="auth-footer">
                            ${isSignUp ? 'Уже есть аккаунт?' : 'Нет аккаунта?'}
                            <button id="toggleAuthMode" class="auth-link">${isSignUp ? 'Войти' : 'Зарегистрироваться'}</button>
                        </div>
                    </div>
                    <div class="auth-right">
                        <div class="auth-right-title">Получи доступ</div>
                        <ul class="auth-benefits">
                            <li>Проверки на плагиат</li>
                            <li>Проверку на AI</li>
                            <li>Проверку позиций</li>
                            <li>Анализу трафика</li>
                        </ul>
                    </div>
                </div>
            </div>
        `;
        panel.classList.remove('hidden');

        // Ensure auth panel hides when switching away from auth tab
        try {
            const onTabClick = (e) => {
                const target = e.currentTarget;
                const tabId = target && target.getAttribute && target.getAttribute('data-tab');
                if (tabId && tabId !== 'auth') {
                    const p = document.getElementById('authPanel');
                    if (p) p.classList.add('hidden');
                }
            };
            document.querySelectorAll('.tab-button').forEach(btn => {
                // avoid multiple listeners
                btn.removeEventListener('click', onTabClick);
                btn.addEventListener('click', onTabClick, { once: false });
            });
        } catch (_) {}

        // close button removed per requirements
        panel.querySelector('#toggleAuthMode').addEventListener('click', () => {
            showAuthPanel(isSignUp ? 'signin' : 'signup');
        });
        // Forgot password (signin only)
        if (!isSignUp) {
            const forgotLink = panel.querySelector('#forgotPasswordLink');
            const box = panel.querySelector('#forgotPasswordBox');
            const authEmail = panel.querySelector('#authEmail');
            const recEmail = panel.querySelector('#recoveryEmail');
            const btnSend = panel.querySelector('#sendRecoveryBtn');
            const indicator = panel.querySelector('#recoveryIndicator');
            if (recEmail && authEmail) recEmail.value = authEmail.value;
            if (forgotLink && box) {
                forgotLink.addEventListener('click', () => {
                    box.classList.toggle('hidden');
                    if (!box.classList.contains('hidden') && recEmail && authEmail && !recEmail.value) {
                        recEmail.value = authEmail.value;
                    }
                });
            }
            if (btnSend) {
                btnSend.addEventListener('click', async () => {
                    try {
                        const email = (recEmail && recEmail.value.trim()) || (authEmail && authEmail.value.trim()) || '';
                        if (!email) { alert('Укажите email'); return; }
                        btnSend.disabled = true;
                        if (indicator) { indicator.textContent = 'Отправка...'; indicator.classList.remove('pw-indicator-ok','pw-indicator-bad'); }
                        await sendPasswordRecovery(email);
                        if (indicator) { indicator.textContent = 'Ссылка отправлена'; indicator.classList.add('pw-indicator-ok'); indicator.classList.remove('pw-indicator-bad'); }
                    } catch (e) {
                        if (indicator) { indicator.textContent = e.message || 'Ошибка отправки'; indicator.classList.add('pw-indicator-bad'); indicator.classList.remove('pw-indicator-ok'); }
                    } finally {
                        btnSend.disabled = false;
                    }
                });
            }
        }
        // Password match indicator for signup
        if (isSignUp) {
            const pw = panel.querySelector('#authPassword');
            const pwc = panel.querySelector('#authPasswordConfirm');
            const ind = panel.querySelector('#passwordMatchIndicator');
            const submitBtn = panel.querySelector('.auth-submit');
            function updatePwMatch() {
                const p = pw.value || '';
                const c = pwc.value || '';
                const hasBoth = p.length > 0 && c.length > 0;
                const ok = hasBoth && p === c;
                if (ind) {
                    ind.textContent = hasBoth ? (ok ? 'Пароли совпадают' : 'Пароли не совпадают') : '';
                    ind.classList.toggle('pw-indicator-ok', !!ok);
                    ind.classList.toggle('pw-indicator-bad', hasBoth && !ok);
                }
                if (submitBtn) submitBtn.disabled = !ok;
            }
            if (submitBtn) submitBtn.disabled = true;
            pw.addEventListener('input', updatePwMatch);
            pwc.addEventListener('input', updatePwMatch);
            updatePwMatch();
        }
        panel.querySelector('#googleAuthBtn').addEventListener('click', async () => {
            const btn = panel.querySelector('#googleAuthBtn');
            btn.disabled = true;
            btn.textContent = 'Ожидайте...';
            try {
                await signInWithGoogle();
                const user = getUserSafe();
                renderLoggedIn(user);
                showInfoToast('Успешный вход');
                panel.classList.add('hidden');
            } catch (e) {
                alert(e.message || 'Ошибка входа через Google');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Войти через Google';
            }
        });

        panel.querySelector('#emailAuthForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = panel.querySelector('#authEmail').value.trim();
            const password = panel.querySelector('#authPassword').value;
            const submitBtn = panel.querySelector('.auth-submit');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Ожидайте...';
            try {
                if (isSignUp) {
                    // final guard for password match
                    const pw = panel.querySelector('#authPassword');
                    const pwc = panel.querySelector('#authPasswordConfirm');
                    if (pw && pwc && pw.value !== pwc.value) {
                        alert('Пароли не совпадают');
                        return;
                    }
                    await signUpWithEmail(email, password);
                    showInfoToast('Проверьте почту для подтверждения');
                    // If session returned, update UI
                    const user = getUserSafe();
                    if (user) { renderLoggedIn(user); panel.classList.add('hidden'); }
                } else {
                    await signInWithPassword(email, password);
                    const user = getUserSafe();
                    renderLoggedIn(user);
                    showInfoToast('Успешный вход');
                    panel.classList.add('hidden');
                }
            } catch (err) {
                alert(err.message || 'Ошибка аутентификации');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = isSignUp ? 'Зарегистрироваться' : 'Войти';
            }
        });
    }

    async function initialize() {
        if (isInitializing) return;
        isInitializing = true;
        try {
            await loadSession();
            await refreshSessionIfNeeded();
            const user = getUserSafe();
            if (user) {
                try { chrome.storage.local.set({ user_id: user.id }); } catch(_) {}
                renderLoggedIn(user);
                startCreditsPolling();
            } else {
                renderLoggedOut();
                stopCreditsPolling();
            }
        } finally {
            isInitializing = false;
        }
    }

    window.AuthModule = {
        initialize: initialize,
        onAuthChanged: onAuthChanged,
        getUser: getUserSafe,
        signOut: signOut,
        showAuthPanel: showAuthPanel
    };
})();


