# Topics Module

Модуль для обработки функционала аккордеона "Топики интересов" в расширении LSI Analyzer.

## Структура

- `modules/topics/topics.js` - основной файл модуля
- `modules/topics/README.md` - документация

## Основные возможности

### Анализ топиков
- Загрузка и кэширование данных топиков из Diffbot API
- Отображение категорий контента (IAB v2)
- Анализ сущностей (entities) с фильтрацией по типам
- Анализ фактов (facts) с детализацией источников

### Интерактивные элементы
- Аккордеон с ленивой загрузкой данных
- Табы для переключения между сущностями и фактами
- Фильтрация сущностей по типам
- Детализация сущностей с контекстом упоминаний
- Кнопка принудительного обновления данных

### Кэширование
- Автоматическое сохранение данных в `chrome.storage.local`
- Загрузка из кэша при повторном открытии
- Кэш привязан к URL страницы

## API модуля

### Инициализация
```javascript
window.TopicsModule.initTopicsModule({
    metadataCache: () => metadataCache,
    getUserId: getUserId,
    logApiUsage: logApiUsage,
    activeTabId: () => activeTabId,
    getFromStorage: getFromStorage,
    addRefreshButton: addRefreshButton
});
```

### Публичные методы
- `initTopicsModule(dependencies)` - инициализация с зависимостями
- `initializeTopicsAccordion()` - настройка аккордеона
- `fetchAndDisplayTopics(isInitialLoad)` - принудительная загрузка данных

## Зависимости

### Функции из popup.js
- `metadataCache()` - доступ к кэшу метаданных страницы
- `getUserId()` - получение ID пользователя
- `logApiUsage(endpoint, userId)` - логирование API вызовов
- `activeTabId()` - получение ID активной вкладки
- `getFromStorage(key)` - чтение из chrome.storage.local
- `addRefreshButton(header, type)` - добавление кнопки обновления

### Внешние API
- Diffbot Natural Language API - анализ топиков и сущностей
- Chrome Extension APIs (tabs, storage)

## Состояние модуля

### Переменные состояния
- `topicsEntitiesCache` - кэш сущностей для фильтрации
- `topicsHasEntities` - флаг наличия сущностей
- `topicsHasFacts` - флаг наличия фактов  
- `topicsLastApiTextPayload` - последний текст для контекста
- `topicsDataInitialized` - флаг инициализации данных

## Интеграция с popup.js

### HTML элементы
- `#topicsOfInterestAccordionContent` - контейнер аккордеона
- `#topicsOfInterestContainer` - контейнер контента

### Инициализация
Модуль инициализируется в `loadContentTabData()` при первом открытии таба "Контент":

```javascript
if (window.TopicsModule) {
    window.TopicsModule.initTopicsModule({
        metadataCache: () => metadataCache,
        getUserId: getUserId,
        logApiUsage: logApiUsage,
        activeTabId: () => activeTabId,
        getFromStorage: getFromStorage,
        addRefreshButton: addRefreshButton
    });
    window.TopicsModule.initializeTopicsAccordion();
}
```

## Структура данных

### Категории
```javascript
{
    categories: {
        iabv2: [
            {
                name: "Technology",
                confidence: 0.95
            }
        ]
    }
}
```

### Сущности
```javascript
{
    entities: [
        {
            name: "Apple Inc.",
            allTypes: [{ name: "Organization" }],
            mentions: [
                {
                    text: "Apple",
                    beginOffset: 0,
                    endOffset: 5,
                    confidence: 0.98
                }
            ],
            confidence: 0.95,
            salience: 0.8,
            allUris: ["https://www.wikidata.org/entity/Q312"]
        }
    ]
}
```

### Факты
```javascript
{
    facts: [
        {
            entity: { name: "Apple Inc." },
            property: { name: "founded" },
            value: { name: "1976" },
            qualifiers: [],
            evidence: [
                {
                    passage: "Apple was founded in 1976...",
                    entityMentions: [...],
                    valueMentions: [...]
                }
            ]
        }
    ]
}
```

## Пример использования

```javascript
// Модуль автоматически инициализируется при загрузке таба "Контент"
// Пользователь кликает на аккордеон "Топики интересов"
// Модуль загружает данные из кэша или API
// Отображает категории, сущности и факты
// Обеспечивает интерактивность (фильтрация, детализация)
```

## Стили CSS

Модуль использует существующие стили из `popup.css`:
- `.topics-list`, `.topic-item` - для категорий
- `.topics-tabs-container`, `.topics-tab-button` - для табов
- `.entities-table`, `.facts-table` - для таблиц
- `.entity-filter-button` - для фильтров
- `.context-passage`, `.evidence-passage` - для контекста 