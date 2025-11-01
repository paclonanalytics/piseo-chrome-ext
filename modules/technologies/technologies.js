// Technologies (BuiltWith) module - fetches BuiltWith Domain API data, caches it, and renders UI

(function() {
  'use strict';

  // Dependencies injected from popup
  let getUserId = null;
  let getFromStorage = null;
  let logApiUsage = null;
  let getCurrentTabUrl = null;

  // Constants
  const API_BASE = 'https://chrome-external-api.onrender.com';
  const API_KEY = 'BONUS300FREESPINS';

  // State
  let cachedLookupKey = null;
  let cachedResponse = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function getHostFromUrl(url) {
    try {
      const u = new URL(url);
      return u.hostname.replace(/^www\./, '');
    } catch (_) {
      return '';
    }
  }

  // Convert timestamp to readable date
  function convertTimestampToDate(timestamp) {
    if (!timestamp) return 'Не указано';
    
    try {
      // Проверяем, является ли это Unix timestamp (число)
      let date;
      if (typeof timestamp === 'number' || /^\d+$/.test(timestamp)) {
        // Unix timestamp (секунды или миллисекунды)
        const ts = parseInt(timestamp);
        date = new Date(ts > 10000000000 ? ts : ts * 1000);
      } else {
        // Строка даты
        date = new Date(timestamp);
      }
      
      if (isNaN(date.getTime())) {
        return timestamp; // Возвращаем оригинальное значение если не удалось распарсить
      }
      
      return date.toLocaleDateString('ru-RU', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (error) {
      console.error('Error converting timestamp:', error);
      return timestamp;
    }
  }

  // Naive base domain extractor adequate for many cases
  function getBaseDomain(hostname) {
    if (!hostname) return '';
    const parts = hostname.split('.');
    if (parts.length <= 2) return hostname;
    const tld = parts[parts.length - 1];
    const sld = parts[parts.length - 2];
    // Heuristic: for ccTLDs like co.uk/org.uk, include three labels
    if (tld.length === 2 && sld.length <= 3) {
      return parts.slice(-3).join('.');
    }
    return parts.slice(-2).join('.');
  }

  // Format technology type name with proper capitalization
  function formatTechTypeName(typeName) {
    if (!typeName) return 'Прочее';
    
    const lowerType = typeName.toLowerCase();
    
    // Специальные случаи - все буквы заглавные
    const allCapsTypes = ['cms', 'ssl', 'cdn', 'cdns', 'mx'];
    if (allCapsTypes.includes(lowerType)) {
      return typeName.toUpperCase();
    }
    
    // Обычные случаи - первая буква заглавная
    return typeName.charAt(0).toUpperCase() + typeName.slice(1).toLowerCase();
  }

  function createLoading(contentEl, text = 'Загрузка технологий...') {
    if (!contentEl) return;
    
    // Если это основная вкладка technologies, показываем индикатор в селекторе
    if (contentEl.id === 'technologies') {
      const domainSelectorWrapper = byId('techDomainSelectorWrapper');
      if (domainSelectorWrapper) {
        domainSelectorWrapper.innerHTML = `<div class="loading-message">${text}</div>`;
      }
      
      // Очищаем остальные контейнеры
      const containers = ['techTechnologiesContainer', 'techMetaContainer'];
      containers.forEach(id => {
        const container = byId(id);
        if (container) container.innerHTML = '';
      });
    } else {
      // Для других элементов используем стандартную логику
      contentEl.innerHTML = '';
      const wrapper = document.createElement('div');
      wrapper.className = 'loading-message';
      wrapper.textContent = text;
      contentEl.appendChild(wrapper);
    }
  }

  async function fetchBuiltWith(lookup, forceRefresh = false) {
    try {
      console.log('fetchBuiltWith called for:', lookup, 'forceRefresh:', forceRefresh);
      
      const cacheKey = `builtwith_${lookup}`;
      if (!forceRefresh) {
        console.log('Checking cache for key:', cacheKey);
        const cached = await getFromStorage(cacheKey);
        if (cached && cached.data) {
          console.log('Found cached data for:', lookup);
          cachedLookupKey = cacheKey;
          cachedResponse = cached.data;
          return cached.data;
        }
        console.log('No cached data found');
      }

      const userId = await getUserId();
      logApiUsage && logApiUsage('builtwith/domain-api', userId);

      console.log('Making API request to BuiltWith for:', lookup);
      const url = `${API_BASE}/builtwith/domain-api?LOOKUP=${encodeURIComponent(lookup)}&is_fresh=false`;
      let token = null;
      try {
        const sess = await new Promise((resolve) => chrome.storage.local.get(['supabase_auth_session'], (r) => resolve(r.supabase_auth_session)));
        token = sess && sess.access_token ? sess.access_token : null;
      } catch(_) {}
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'accept': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      
      if (!res.ok) {
        throw new Error(`API responded with ${res.status}: ${res.statusText}`);
      }
      
      const data = await res.json();
      console.log('BuiltWith API response received:', data);

      // Persist successful responses
      const wrapper = { data, last_updated: new Date().toISOString() };
      const toSave = {}; toSave[cacheKey] = wrapper;
      chrome.storage.local.set(toSave);
      console.log('Data cached with key:', cacheKey);

      cachedLookupKey = cacheKey;
      cachedResponse = data;
      return data;
    } catch (e) {
      console.error('BuiltWith API error:', e);
      return null;
    }
  }

  function renderDomainSelector(paths, currentHost, onChange) {
    const selectorContainer = byId('techDomainSelectorWrapper');
    if (!selectorContainer) return { selectedIndex: 0 };
    selectorContainer.innerHTML = '';

    if (paths.length === 0) {
      selectorContainer.innerHTML = '<div class="no-data">Нет доступных доменов</div>';
      return { selectedIndex: 0 };
    }

    // Заголовок слева от селектора
    const titleEl = document.createElement('div');
    titleEl.className = 'tech-domain-title';
    titleEl.textContent = 'Technologies';

    // Создаем custom selector в стиле расширения
    const customSelector = document.createElement('div');
    customSelector.className = 'custom-selector';

    let defaultIndex = 0;
    const currentDomain = paths.find((p, idx) => {
      const fqdn = p.SubDomain ? `${p.SubDomain}.${p.Domain}` : p.Domain;
      if (fqdn === currentHost) {
        defaultIndex = idx;
        return true;
      }
      return false;
    });

    const selectedDomain = paths[defaultIndex];
    const selectedFqdn = selectedDomain.SubDomain ? `${selectedDomain.SubDomain}.${selectedDomain.Domain}` : selectedDomain.Domain;

    // Selector display
    const selectorDisplay = document.createElement('div');
    selectorDisplay.className = 'selector-display';
    
    // Создаем фавиконку для выбранного домена
    const selectedFavicon = document.createElement('img');
    selectedFavicon.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(selectedFqdn)}&sz=16`;
    selectedFavicon.style.width = '16px';
    selectedFavicon.style.height = '16px';
    selectedFavicon.style.marginRight = '6px';
    selectedFavicon.style.flexShrink = '0';
    selectedFavicon.addEventListener('error', function() {
      this.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJMMTMuMDkgOC4yNkwyMCA5TDEzLjA5IDE1Ljc0TDEyIDIyTDEwLjkxIDE1Ljc0TDQgOUwxMC45MSA4LjI2TDEyIDJaIiBmaWxsPSIjNGRhNmZmIi8+Cjwvc3ZnPgo=';
    });
    
    const selectedText = document.createElement('span');
    selectedText.textContent = selectedFqdn;
    selectedText.id = 'selectedDomainText';
    
    const arrow = document.createElement('span');
    arrow.className = 'selector-arrow';
    arrow.textContent = '▼';
    
    selectorDisplay.appendChild(selectedFavicon);
    selectorDisplay.appendChild(selectedText);
    selectorDisplay.appendChild(arrow);

    // Dropdown
    const dropdown = document.createElement('div');
    dropdown.className = 'selector-dropdown';
    dropdown.style.display = 'none';

    const dropdownList = document.createElement('ul');
    paths.forEach((p, idx) => {
      const fqdn = p.SubDomain ? `${p.SubDomain}.${p.Domain}` : p.Domain;
      const option = document.createElement('li');
      option.className = 'selector-option';
      option.setAttribute('data-index', idx);
      
      // Создаем фавиконку для опции
      const optionFavicon = document.createElement('img');
      optionFavicon.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(fqdn)}&sz=16`;
      optionFavicon.style.width = '16px';
      optionFavicon.style.height = '16px';
      optionFavicon.style.marginRight = '6px';
      optionFavicon.style.flexShrink = '0';
      optionFavicon.addEventListener('error', function() {
        this.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJMMTMuMDkgOC4yNkwyMCA5TDEzLjA5IDE1Ljc0TDEyIDIyTDEwLjkxIDE1Ljc0TDQgOUwxMC45MSA4LjI2TDEyIDJaIiBmaWxsPSIjNGRhNmZmIi8+Cjwvc3ZnPgo=';
      });
      
      const optionText = document.createElement('span');
      optionText.textContent = fqdn;
      
      option.style.display = 'flex';
      option.style.alignItems = 'center';
      option.appendChild(optionFavicon);
      option.appendChild(optionText);
      
      option.addEventListener('click', () => {
        // Update display with new favicon and text
        const displayFavicon = selectorDisplay.querySelector('img');
        const displayText = selectorDisplay.querySelector('#selectedDomainText');
        
        if (displayFavicon) {
          displayFavicon.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(fqdn)}&sz=16`;
          displayFavicon.addEventListener('error', function() {
            this.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJMMTMuMDkgOC4yNkwyMCA5TLEzLjA5IDE1Ljc0TDEyIDIyTDEwLjkxIDE1Ljc0TDQgOUwxMC45MSA4LjI2TDEyIDJaIiBmaWxsPSIjNGRhNmZmIi8+Cjwvc3ZnPgo=';
          });
        }
        if (displayText) {
          displayText.textContent = fqdn;
        }
        
        dropdown.style.display = 'none';
        customSelector.classList.remove('open');
        
        // Call onChange callback
        if (onChange) onChange(idx);
      });
      
      dropdownList.appendChild(option);
    });

    dropdown.appendChild(dropdownList);

    // Click handler for display
    selectorDisplay.addEventListener('click', (e) => {
      e.stopPropagation();
      customSelector.classList.toggle('open');
      dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!customSelector.contains(e.target)) {
        customSelector.classList.remove('open');
        dropdown.style.display = 'none';
      }
    });

    customSelector.appendChild(selectorDisplay);
    customSelector.appendChild(dropdown);
    
    // Добавляем заголовок и селектор в контейнер
    selectorContainer.appendChild(titleEl);
    selectorContainer.appendChild(customSelector);
    return { selectedIndex: defaultIndex };
  }

  function renderTechnologiesByType(pathObj) {
    const container = byId('techTechnologiesContainer');
    if (!container) return;
    container.innerHTML = '';

    const technologies = Array.isArray(pathObj?.Technologies) ? pathObj.Technologies : [];
    if (!technologies.length) {
      container.innerHTML = '<div class="no-data">Нет данных о технологиях для выбранного домена</div>';
      return;
    }

    // Group by Tag (type)
    const groups = technologies.reduce((acc, t) => {
      const key = t.Tag || 'Прочее';
      if (!acc[key]) acc[key] = [];
      acc[key].push(t);
      return acc;
    }, {});

    // Определяем приоритетный порядок групп
    const priorityOrder = [
      'cms', 
      'framework', 
      'hosting', 
      'cdn', 
      'widgets', 
      'Web Server', 
      'javascript'
    ];

    // Сортируем группы: сначала приоритетные, потом остальные по алфавиту
    const sortedGroupKeys = Object.keys(groups).sort((a, b) => {
      const aIndex = priorityOrder.findIndex(p => p.toLowerCase() === a.toLowerCase());
      const bIndex = priorityOrder.findIndex(p => p.toLowerCase() === b.toLowerCase());
      
      // Если обе группы в приоритетном списке
      if (aIndex !== -1 && bIndex !== -1) {
        return aIndex - bIndex;
      }
      
      // Если только одна группа в приоритетном списке
      if (aIndex !== -1) return -1; // a идет первой
      if (bIndex !== -1) return 1;  // b идет первой
      
      // Если обе группы не в приоритетном списке, сортируем по алфавиту
      return a.localeCompare(b);
    });

    sortedGroupKeys.forEach(tag => {
      const metaGroup = document.createElement('div');
      metaGroup.className = 'meta-group';

      const title = document.createElement('div');
      title.className = 'meta-group-title';
      title.textContent = formatTechTypeName(tag);
      metaGroup.appendChild(title);

      const list = document.createElement('div');
      list.className = 'meta-section';

      const techList = groups[tag];
      // Sort technologies by LastDetected (most recent first)
      const getLastDetectedTs = (t) => {
        const v = t && t.LastDetected;
        if (v == null) return -Infinity;
        if (typeof v === 'number') return v > 10000000000 ? v : v * 1000; // sec->ms
        if (/^\d+$/.test(String(v))) {
          const n = parseInt(v, 10);
          return n > 10000000000 ? n : n * 1000;
        }
        const d = Date.parse(v);
        return isNaN(d) ? -Infinity : d;
      };
      const sortedTechs = techList.slice().sort((a, b) => getLastDetectedTs(b) - getLastDetectedTs(a));
      const maxVisible = 10;
      const hasMore = sortedTechs.length > maxVisible;
      
      // Показываем первые 10 технологий
      const visibleTechs = sortedTechs.slice(0, maxVisible);
      const hiddenTechs = sortedTechs.slice(maxVisible);

      visibleTechs.forEach(tech => {
        const item = document.createElement('div');
        item.className = 'meta-item tech-item';
        
        // Создаем тултип с подробной информацией (как в PageSpeed)
        const tooltipParts = [];
        
        if (Array.isArray(tech.Categories) && tech.Categories.length) {
          tooltipParts.push(`<span style="color: #b0b0b0;">Категории:</span> ${tech.Categories.join(', ')}`);
        }
        
        if (tech.Description) {
          tooltipParts.push(`<span style="color: #b0b0b0;">Описание:</span> ${tech.Description}`);
        }
        
        if (tech.FirstDetected) {
          // Конвертируем timestamp в дату
          const firstDate = convertTimestampToDate(tech.FirstDetected);
          tooltipParts.push(`<span style="color: #b0b0b0;">Первое обнаружение:</span> ${firstDate}`);
        }
        
        if (tech.LastDetected) {
          // Конвертируем timestamp в дату
          const lastDate = convertTimestampToDate(tech.LastDetected);
          tooltipParts.push(`<span style="color: #b0b0b0;">Последнее обнаружение:</span> ${lastDate}`);
        }
        
        // Добавляем data-tooltip атрибут для JS тултипа
        if (tooltipParts.length > 0) {
          item.setAttribute('data-tooltip', tooltipParts.join('<br>'));
        }

        const label = document.createElement('div');
        label.className = 'meta-label';
        
        // Создаем контейнер для фавиконки и названия
        const labelContent = document.createElement('div');
        labelContent.style.display = 'flex';
        labelContent.style.alignItems = 'center';
        labelContent.style.gap = '6px';
        
        // Добавляем фавиконку технологии
        const favicon = document.createElement('img');
        favicon.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(tech.Link || tech.Name)}&sz=16`;
        favicon.style.width = '16px';
        favicon.style.height = '16px';
        favicon.style.flexShrink = '0';
        favicon.onerror = function() {
          // Fallback to generic tech icon if favicon fails
          this.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJMMTMuMDkgOC4yNkwyMCA5TDEzLjA5IDE1Ljc0TDEyIDIyTDEwLjkxIDE1Ljc0TDQgOUwxMC45MSA4LjI2TDEyIDJaIiBmaWxsPSIjNGRhNmZmIi8+Cjwvc3ZnPgo=';
        };
        
        const link = document.createElement('a');
        link.href = tech.Link || '#';
        link.target = '_blank';
        link.textContent = tech.Name || 'Без названия';
        link.style.textDecoration = 'none';
        link.style.color = 'inherit';
        
        labelContent.appendChild(favicon);
        labelContent.appendChild(link);
        label.appendChild(labelContent);

        // Убираем meta-value, оставляем только label
        item.appendChild(label);
        list.appendChild(item);
      });

      // Добавляем скрытые технологии
      if (hasMore) {
        const hiddenContainer = document.createElement('div');
        hiddenContainer.className = 'hidden-techs';
        hiddenContainer.style.display = 'none';

        hiddenTechs.forEach(tech => {
          const item = document.createElement('div');
          item.className = 'meta-item tech-item';
          
          // Создаем тултип с подробной информацией
          const tooltipParts = [];
          
          if (Array.isArray(tech.Categories) && tech.Categories.length) {
            tooltipParts.push(`<span style="color: #b0b0b0;">Категории:</span> ${tech.Categories.join(', ')}`);
          }
          
          if (tech.Description) {
            tooltipParts.push(`<span style="color: #b0b0b0;">Описание:</span> ${tech.Description}`);
          }
          
          if (tech.FirstDetected) {
            const firstDate = convertTimestampToDate(tech.FirstDetected);
            tooltipParts.push(`<span style="color: #b0b0b0;">Первое обнаружение:</span> ${firstDate}`);
          }
          
          if (tech.LastDetected) {
            const lastDate = convertTimestampToDate(tech.LastDetected);
            tooltipParts.push(`<span style="color: #b0b0b0;">Последнее обнаружение:</span> ${lastDate}`);
          }
          
          if (tooltipParts.length > 0) {
            item.setAttribute('data-tooltip', tooltipParts.join('<br>'));
          }

          const label = document.createElement('div');
          label.className = 'meta-label';
          
          const labelContent = document.createElement('div');
          labelContent.style.display = 'flex';
          labelContent.style.alignItems = 'center';
          labelContent.style.gap = '6px';
          
          const favicon = document.createElement('img');
          favicon.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(tech.Link || tech.Name)}&sz=16`;
          favicon.style.width = '16px';
          favicon.style.height = '16px';
          favicon.style.flexShrink = '0';
          favicon.onerror = function() {
            this.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTEyIDJMMTMuMDkgOC4yNkwyMCA5TDEzLjA5IDE1Ljc0TDEyIDIyTDEwLjkxIDE1Ljc0TDQgOUwxMC45MSA4LjI2TDEyIDJaIiBmaWxsPSIjNGRhNmZmIi8+Cjwvc3ZnPgo=';
          };
          
          const link = document.createElement('a');
          link.href = tech.Link || '#';
          link.target = '_blank';
          link.textContent = tech.Name || 'Без названия';
          link.style.textDecoration = 'none';
          link.style.color = 'inherit';
          
          labelContent.appendChild(favicon);
          labelContent.appendChild(link);
          label.appendChild(labelContent);

          item.appendChild(label);
          hiddenContainer.appendChild(item);
        });

        list.appendChild(hiddenContainer);

        // Добавляем кнопку "Show more"
        const showMoreButton = document.createElement('button');
        showMoreButton.className = 'show-more-button-subtle';
        showMoreButton.textContent = `Show ${hiddenTechs.length} more`;
        showMoreButton.addEventListener('click', () => {
          const isHidden = hiddenContainer.style.display === 'none';
          hiddenContainer.style.display = isHidden ? 'block' : 'none';
          showMoreButton.textContent = isHidden ? 'Show less' : `Show ${hiddenTechs.length} more`;
        });

        list.appendChild(showMoreButton);
      }

      metaGroup.appendChild(list);
      container.appendChild(metaGroup);
    });
  }

  function renderMetaInfo(meta, attributes) {
    const container = byId('techMetaContainer');
    if (!container) return;
    container.innerHTML = '';
    
    // Создаем meta-group для основной информации
    const metaGroup = document.createElement('div');
    metaGroup.className = 'meta-group';

    const title = document.createElement('div');
    title.className = 'meta-group-title';
    title.textContent = 'Company Info';
    metaGroup.appendChild(title);

    const metaSection = document.createElement('div');
    metaSection.className = 'meta-section';

    let hasData = false;

    // Обрабатываем Meta данные в логичном порядке
    if (meta) {
      // 1. Основная информация о компании
      const companyInfo = [
        ['Компания', meta.CompanyName],
        ['Описание', meta.Description]
      ];

      // 2. Географическая информация (без региона)
      const locationInfo = [
        ['Страна', meta.Country],
        ['Город', meta.City],
        ['Индекс', meta.Postcode]
      ];

      // 3. Контактная информация
      const contactInfo = [
        ['Вертикаль', meta.Vertical],
        ['Телефоны', Array.isArray(meta.Telephones) ? meta.Telephones.join(', ') : meta.Telephones],
        ['Ключевые слова', meta.Keywords]
      ];

      // 4. Рейтинги и метрики (в конце)
      const rankingInfo = [
        ['Majestic', meta.Majestic],
        ['QRank', meta.QRank],
        ['ARank', meta.ARank]
      ];

      // Объединяем все в логичном порядке
      const allEntries = [...companyInfo, ...locationInfo, ...contactInfo, ...rankingInfo];

      allEntries.forEach(([label, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          const item = document.createElement('div');
          item.className = 'meta-item';

          const l = document.createElement('div');
          l.className = 'meta-label';
          l.textContent = label + ':';

          const v = document.createElement('div');
          v.className = 'meta-value';
          v.textContent = String(val);

          item.appendChild(l);
          item.appendChild(v);
          metaSection.appendChild(item);
          hasData = true;
        }
      });

      // Обрабатываем Names (Персоны)
      if (Array.isArray(meta.Names) && meta.Names.length) {
        const item = document.createElement('div');
        item.className = 'meta-item';
        
        const l = document.createElement('div');
        l.className = 'meta-label';
        l.textContent = 'Персоны:';
        
        const v = document.createElement('div');
        v.className = 'meta-value';
        
        // Извлекаем имена из объектов персон
        const personNames = meta.Names
          .filter(person => person && typeof person === 'object' && person.Name)
          .map(person => {
            let displayName = person.Name;
            // Добавляем email если есть и он не пустой
            if (person.Email && person.Email.trim() !== '') {
              displayName += ` (${person.Email})`;
            }
            return displayName;
          });
        
        if (personNames.length > 0) {
          v.textContent = personNames.join(', ');
          
          item.appendChild(l);
          item.appendChild(v);
          metaSection.appendChild(item);
          hasData = true;
        }
      }

      // Emails
      if (Array.isArray(meta.Emails) && meta.Emails.length) {
        const item = document.createElement('div');
        item.className = 'meta-item';
        
        const l = document.createElement('div');
        l.className = 'meta-label';
        l.textContent = 'Email:';
        
        const v = document.createElement('div');
        v.className = 'meta-value';
        v.textContent = meta.Emails.join(', ');
        
        item.appendChild(l);
        item.appendChild(v);
        metaSection.appendChild(item);
        hasData = true;
      }

      // Social links с иконками
      if (Array.isArray(meta.Social) && meta.Social.length) {
        const item = document.createElement('div');
        item.className = 'meta-item';
        
        const l = document.createElement('div');
        l.className = 'meta-label';
        l.textContent = 'Соцсети:';
        
        const v = document.createElement('div');
        v.className = 'meta-value social-links';
        v.style.display = 'flex';
        v.style.gap = '8px';
        v.style.flexWrap = 'wrap';
        
        meta.Social.forEach(url => {
          const socialLink = document.createElement('a');
          socialLink.href = url;
          socialLink.target = '_blank';
          socialLink.className = 'social-link';
          socialLink.title = url;
          
          // Создаем фавиконку соцсети
          const socialIcon = document.createElement('img');
          socialIcon.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(url)}&sz=16`;
          socialIcon.style.width = '16px';
          socialIcon.style.height = '16px';
          socialIcon.style.display = 'block';
          socialIcon.onerror = function() {
            // Fallback to generic social icon
            this.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTIzIDNhMTAuOSAxMC45IDAgMCAxLTMuMTQgMS41MyA0LjQ4IDQuNDggMCAwIDAtNy44NiAzdjFBMTAuNjYgMTAuNjYgMCAwIDEgMyA0cy00IDktNSAxM2E3LjcyIDcuNzIgMCAwIDAgNS4yIDIuNzRjMCAwLTMuNzIgMi4zNS05LjItMi43NEMyIDEwIDkgNyAyMCA3YTguOTMgOC45MyAwIDAgMSAxIDMuOTRBNi43MyA2LjczIDAgMCAwIDIzIDN6IiBmaWxsPSIjNGRhNmZmIi8+Cjwvc3ZnPgo=';
          };
          
          socialLink.appendChild(socialIcon);
          v.appendChild(socialLink);
        });
        
        item.appendChild(l);
        item.appendChild(v);
        metaSection.appendChild(item);
        hasData = true;
      }
    }

    // Обрабатываем Attributes данные (ненулевые значения)
    if (attributes && typeof attributes === 'object') {
      Object.entries(attributes).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '' && value !== 0 && value !== false) {
          const item = document.createElement('div');
          item.className = 'meta-item';

          const l = document.createElement('div');
          l.className = 'meta-label';
          l.textContent = key + ':';

          const v = document.createElement('div');
          v.className = 'meta-value';
          v.textContent = String(value);

          item.appendChild(l);
          item.appendChild(v);
          metaSection.appendChild(item);
          hasData = true;
        }
      });
    }

    if (hasData) {
      metaGroup.appendChild(metaSection);
      container.appendChild(metaGroup);
    } else {
      container.innerHTML = '<div class="no-data">Company Info отсутствует</div>';
    }
  }

  function renderOtherDomains(paths, selectedIdx) {
    const container = byId('techOtherDomainsContainer');
    if (!container) return;
    container.innerHTML = '';

    if (!Array.isArray(paths) || !paths.length) {
      container.innerHTML = '<div class="no-data">Других доменов не найдено</div>';
      return;
    }

    const otherDomains = paths.filter((p, idx) => idx !== selectedIdx);
    
    if (otherDomains.length === 0) {
      container.innerHTML = '<div class="no-data">Других доменов не найдено</div>';
      return;
    }

    // Компактное отображение - показываем только количество
    const item = document.createElement('div');
    item.className = 'meta-item';

    const l = document.createElement('div');
    l.className = 'meta-label';
    l.textContent = 'Связанные домены';

    const v = document.createElement('div');
    v.className = 'meta-value';
    
    if (otherDomains.length <= 3) {
      // Если доменов мало, показываем их все
      const domainNames = otherDomains.map(p => {
        return p.SubDomain ? `${p.SubDomain}.${p.Domain}` : p.Domain;
      });
      v.textContent = domainNames.join(', ');
    } else {
      // Если доменов много, показываем количество
      v.textContent = `${otherDomains.length} доменов`;
      
      // Добавляем тултип со всеми доменами
      const allDomains = otherDomains.map(p => {
        return p.SubDomain ? `${p.SubDomain}.${p.Domain}` : p.Domain;
      });
      item.title = allDomains.join('\n');
    }

    item.appendChild(l);
    item.appendChild(v);
    container.appendChild(item);
  }

  function renderAll(data, currentHost) {
    console.log('renderAll called with data:', data, 'currentHost:', currentHost);
    
    const techTab = byId('technologies');
    if (!techTab) {
      console.error('technologies tab element not found');
      return;
    }

    try {
      const resultObj = Array.isArray(data?.Results) && data.Results[0] ? data.Results[0] : null;
      const paths = resultObj?.Result?.Paths || [];
      
      console.log('Processing data - resultObj:', !!resultObj, 'paths count:', paths.length);

      // Filter valid paths (exclude url = "dd")
      const validPaths = paths.filter(p => p.Url !== 'dd');
      
      // Domain selector
      const { selectedIndex } = renderDomainSelector(validPaths, currentHost, (idx) => {
        const meta = resultObj?.Meta || null;
        const attributes = resultObj?.Attributes || null;
        renderTechnologiesByType(validPaths[idx] || {});
        renderMetaInfo(meta, attributes);
      });

      // Initial render based on default selection
      const initialIdx = selectedIndex || 0;
      console.log('Rendering with selectedIndex:', initialIdx);
      renderTechnologiesByType(validPaths[initialIdx] || {});
      renderMetaInfo(resultObj?.Meta || null, resultObj?.Attributes || null);
      
      // Setup floating tooltip like in PageSpeed
      setupTechnologiesTooltips();
    } catch (e) {
      console.error('Technologies render error:', e);
      // Показываем ошибку в селекторе
      const domainSelectorWrapper = byId('techDomainSelectorWrapper');
      if (domainSelectorWrapper) {
        domainSelectorWrapper.innerHTML = '<div class="no-data">Ошибка при отображении данных BuiltWith</div>';
      }
    }
  }
  
  // Setup floating tooltips for technologies (like in PageSpeed)
  function setupTechnologiesTooltips() {
    const techItems = document.querySelectorAll('.tech-item[data-tooltip]');
    let tooltip = null;
    
    function showTooltip(text, x, y) {
      if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.className = 'pagespeed-float-tooltip'; // Используем тот же класс что и в PageSpeed
        document.body.appendChild(tooltip);
      }
      
      // Устанавливаем HTML напрямую (уже отформатирован с <br> и цветами)
      tooltip.innerHTML = text;
      tooltip.style.display = 'block';
      
      // Position tooltip within viewport
      const rect = tooltip.getBoundingClientRect();
      let left = x + 10;
      let top = y - rect.height - 10;
      
      if (left + rect.width > window.innerWidth) {
        left = x - rect.width - 10;
      }
      if (top < 0) {
        top = y + 10;
      }
      
      tooltip.style.left = left + 'px';
      tooltip.style.top = top + 'px';
    }
    
    function hideTooltip() {
      if (tooltip) tooltip.style.display = 'none';
    }
    
    techItems.forEach(el => {
      el.addEventListener('mouseenter', (e) => {
        showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY);
      });
      el.addEventListener('mousemove', (e) => {
        showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY);
      });
      el.addEventListener('mouseleave', hideTooltip);
    });
    
    // Настраиваем тултипы для элементов, которые добавляются динамически
    const observer = new MutationObserver(() => {
      const newTechItems = document.querySelectorAll('.tech-item[data-tooltip]:not([data-tooltip-setup])');
      newTechItems.forEach(el => {
        el.setAttribute('data-tooltip-setup', 'true');
        el.addEventListener('mouseenter', (e) => {
          showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY);
        });
        el.addEventListener('mousemove', (e) => {
          showTooltip(el.getAttribute('data-tooltip') || '', e.clientX, e.clientY);
        });
        el.addEventListener('mouseleave', hideTooltip);
      });
    });
    
    observer.observe(document.getElementById('techTechnologiesContainer'), {
      childList: true,
      subtree: true
    });
  }

  async function initializeTechnologiesTab(forceRefresh = false) {
    const techTab = byId('technologies');
    if (!techTab) return;
    createLoading(techTab);

    try {
      const currentUrl = getCurrentTabUrl ? await getCurrentTabUrl() : '';
      const host = getHostFromUrl(currentUrl);
      const lookup = getBaseDomain(host) || host;

      const data = await fetchBuiltWith(lookup, !!forceRefresh);
      if (!data) {
              const domainSelectorWrapper = byId('techDomainSelectorWrapper');
      if (domainSelectorWrapper) {
        domainSelectorWrapper.innerHTML = '<div class="no-data">Не удалось получить данные BuiltWith</div>';
      }
        return;
      }
      renderAll(data, host);
    } catch (e) {
      console.error('Failed to initialize Technologies tab:', e);
      const domainSelectorWrapper = byId('techDomainSelectorWrapper');
      if (domainSelectorWrapper) {
        domainSelectorWrapper.innerHTML = '<div class="no-data">Ошибка при инициализации вкладки технологий</div>';
      }
    }
  }

  function initTechnologiesModule(deps) {
    getUserId = deps.getUserId;
    getFromStorage = deps.getFromStorage;
    logApiUsage = deps.logApiUsage;
    getCurrentTabUrl = deps.getCurrentTabUrl;
  }

  window.TechnologiesModule = {
    initTechnologiesModule: initTechnologiesModule,
    initializeTechnologiesTab: initializeTechnologiesTab
  };
})();


