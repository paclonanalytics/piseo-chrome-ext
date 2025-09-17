# N-grams Module

Модуль для работы с N-граммами (однограммы, биграммы, триграммы) в LSI Chrome Extension.

## Описание

Этот модуль предоставляет полный функционал для анализа и отображения N-грамм на веб-странице:
- Извлечение однограмм, биграмм и триграмм
- Фильтрация по всему контенту или только заголовкам
- Постраничное отображение результатов
- Экспорт данных в CSV
- Поиск предложений с конкретными фразами

## Структура файлов

```
modules/ngrams/
├── ngrams.js     # Основной модуль с функционалом N-грамм
└── README.md     # Документация модуля
```

## Основные компоненты

### Переменные состояния

- `ngramsNgramsDataCache` - кэш данных N-грамм с фильтрами
- `ngramsDataInitialized` - флаг инициализации данных
- `ngramsActiveTabId` - ID активной вкладки

### Основные функции

#### Управление данными
- `updateNgramsDataCache(ngramsStats)` - обновление кэша данных
- `hasNgramsData()` - проверка наличия данных

#### UI и отображение
- `updateNGramsContent()` - создание интерфейса с табами и фильтрами
- `switchNGramsTab(tabName)` - переключение между типами N-грамм
- `updateNgramView(ngramType, filterType)` - обновление отображения с учетом фильтров
- `initializePagination(type, data)` - настройка постраничного отображения

#### Взаимодействие
- `handleNgramFilterClick(event)` - обработка кликов по фильтрам
- `handleNgramDownload(event)` - экспорт данных в CSV
- `showSentencesWithPhrase(phrase, ngramType, filter)` - поиск предложений с фразой

#### Инициализация
- `initNgramsModule(dependencies)` - инициализация модуля с зависимостями
- `initializeNGramsAccordion()` - настройка аккордеона N-грамм

## Зависимости

Модуль получает зависимости через функцию `initNgramsModule()`:

```javascript
window.NgramsModule.initNgramsModule({
    activeTabId: () => activeTabId  // Функция для получения ID активной вкладки
});
```

## Интеграция с popup.js

### Подключение модуля

В `popup.html`:
```html
<script src="modules/ngrams/ngrams.js"></script>
<script src="popup.js"></script>
```

### Инициализация в loadContentTabData()

```javascript
// Загрузка данных N-грамм
if (window.NgramsModule && !window.NgramsModule.hasNgramsData()) {
    const ngramsResponse = await chrome.tabs.sendMessage(tab.id, { action: 'getNGrams' });
    if (ngramsResponse && ngramsResponse.ngramsStats) {
        window.NgramsModule.updateNgramsDataCache(ngramsResponse.ngramsStats);
    }
}

// Инициализация модуля
if (window.NgramsModule) {
    window.NgramsModule.initNgramsModule({
        activeTabId: () => activeTabId
    });
    window.NgramsModule.initializeNGramsAccordion();
}
```

## Функционал

### Фильтрация данных
- **Весь контент** - анализ всего текста страницы
- **В заголовках** - анализ только заголовков (H1-H6)

### Экспорт данных
- Формат CSV с полями: Фраза, Частота, Процент
- Автоматическое именование файлов по типу и фильтру
- Экранирование специальных символов

### Интерактивность
- Клик по строке N-граммы показывает предложения с этой фразой
- Контекстное выделение фраз в предложениях
- Скролл к элементам на странице при клике на предложение
- Постраничная навигация для больших объемов данных

## Экспорт

Модуль экспортирует функции через `window.NgramsModule`:

```javascript
window.NgramsModule = {
    initNgramsModule,
    initializeNGramsAccordion,
    updateNgramsDataCache,
    hasNgramsData,
    updateNGramsContent,
    handleNgramDownload,
    updateNgramView,
    handleNgramFilterClick,
    switchNGramsTab,
    initializePagination,
    showSentencesWithPhrase
};
```

## Изолированность

Модуль полностью изолирован от основного кода:
- Все переменные имеют префикс `ngrams`
- Нет конфликтов с глобальными переменными
- Использует dependency injection для внешних зависимостей
- Может работать независимо от других модулей 