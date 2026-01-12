/**
 * نظام البحث المتقدم
 * Advanced Search System with Filters and Saved Searches
 */

class SearchManager {
    constructor() {
        this.searchHistory = this.loadSearchHistory();
        this.savedSearches = this.loadSavedSearches();
        this.searchableData = [];
        this.currentResults = [];
        this.filters = {};
        this.init();
    }

    init() {
        this.setupEventListeners();
        // لا نحمل البيانات فوراً - سيتم التحميل عند فتح modal البحث
    }

    loadSearchHistory() {
        const saved = localStorage.getItem('ioms_search_history');
        return saved ? JSON.parse(saved) : [];
    }

    loadSavedSearches() {
        const saved = localStorage.getItem('ioms_saved_searches');
        return saved ? JSON.parse(saved) : [];
    }

    saveSearchHistory() {
        // الاحتفاظ بآخر 50 بحث فقط
        const history = this.searchHistory.slice(0, 50);
        localStorage.setItem('ioms_search_history', JSON.stringify(history));
    }

    saveSavedSearches() {
        localStorage.setItem('ioms_saved_searches', JSON.stringify(this.savedSearches));
    }

    async loadSearchableData() {
        try {
            // جمع البيانات من مصادر مختلفة
            const [groups, schedules, activities] = await Promise.all([
                this.fetchGroups(),
                this.fetchSchedules(),
                this.fetchActivities()
            ]);

            this.searchableData = [
                ...this.formatGroupsData(groups),
                ...this.formatSchedulesData(schedules),
                ...this.formatActivitiesData(activities)
            ];
        } catch (error) {
            console.error('Error loading searchable data:', error);
        }
    }

    async fetchGroups() {
        try {
            // التحقق من وجود token
            if (!api || !api.token) {
                return [];
            }
            const response = await fetch('/api/groups', {
                headers: api.getHeaders()
            });
            if (!response.ok) return [];
            return await response.json();
        } catch (error) {
            console.error('Error fetching groups:', error);
            return [];
        }
    }

    async fetchSchedules() {
        try {
            // لا يوجد endpoint لجميع الجداول - نتجاهل هذا
            return [];
        } catch (error) {
            console.error('Error fetching schedules:', error);
            return [];
        }
    }

    async fetchActivities() {
        try {
            // لا يوجد endpoint لجميع الأنشطة - نتجاهل هذا
            return [];
        } catch (error) {
            console.error('Error fetching activities:', error);
            return [];
        }
    }

    formatGroupsData(groups) {
        return groups.map(group => ({
            type: 'group',
            id: group.id,
            title: group.name,
            description: group.description || '',
            tags: ['مجموعة', group.status],
            data: group
        }));
    }

    formatSchedulesData(schedules) {
        return schedules.map(schedule => ({
            type: 'schedule',
            id: schedule.id,
            title: `جلسة ${schedule.group_name}`,
            description: `${schedule.day_of_week} - ${schedule.start_time}`,
            tags: ['جدول', schedule.day_of_week],
            data: schedule
        }));
    }

    formatActivitiesData(activities) {
        return activities.map(activity => ({
            type: 'activity',
            id: activity.id,
            title: activity.activity_type,
            description: activity.description || '',
            tags: ['نشاط', activity.activity_type],
            data: activity
        }));
    }

    search(query, filters = {}) {
        if (!query || query.trim().length < 2) {
            return [];
        }

        const normalizedQuery = this.normalizeArabic(query.toLowerCase());
        this.filters = filters;

        // إضافة إلى سجل البحث
        this.addToHistory(query, filters);

        // البحث في البيانات
        this.currentResults = this.searchableData.filter(item => {
            // تطبيق الفلاتر
            if (filters.type && item.type !== filters.type) {
                return false;
            }

            if (filters.tags && filters.tags.length > 0) {
                const hasTag = filters.tags.some(tag =>
                    item.tags.some(itemTag =>
                        this.normalizeArabic(itemTag.toLowerCase()).includes(
                            this.normalizeArabic(tag.toLowerCase())
                        )
                    )
                );
                if (!hasTag) return false;
            }

            // البحث في العنوان والوصف
            const titleMatch = item.title ? this.normalizeArabic(item.title.toLowerCase()).includes(normalizedQuery) : false;
            const descMatch = item.description ? this.normalizeArabic(item.description.toLowerCase()).includes(normalizedQuery) : false;
            const tagsMatch = item.tags && item.tags.length > 0 ? item.tags.some(tag =>
                tag ? this.normalizeArabic(tag.toLowerCase()).includes(normalizedQuery) : false
            ) : false;

            return titleMatch || descMatch || tagsMatch;
        });

        // ترتيب النتائج حسب الأهمية
        this.currentResults.sort((a, b) => {
            const aScore = this.calculateRelevanceScore(a, normalizedQuery);
            const bScore = this.calculateRelevanceScore(b, normalizedQuery);
            return bScore - aScore;
        });

        return this.currentResults;
    }

    calculateRelevanceScore(item, query) {
        let score = 0;
        const normalizedTitle = this.normalizeArabic(item.title.toLowerCase());
        const normalizedDesc = this.normalizeArabic(item.description.toLowerCase());

        // العنوان يبدأ بالبحث (أعلى أهمية)
        if (normalizedTitle.startsWith(query)) score += 100;
        // العنوان يحتوي على البحث
        else if (normalizedTitle.includes(query)) score += 50;

        // الوصف يحتوي على البحث
        if (normalizedDesc.includes(query)) score += 25;

        // التاغات تحتوي على البحث
        item.tags.forEach(tag => {
            if (this.normalizeArabic(tag.toLowerCase()).includes(query)) {
                score += 10;
            }
        });

        return score;
    }

    normalizeArabic(text) {
        // توحيد الأحرف العربية للبحث الأفضل
        return text
            .replace(/[أإآ]/g, 'ا')
            .replace(/[ى]/g, 'ي')
            .replace(/[ة]/g, 'ه')
            .replace(/[ؤ]/g, 'و');
    }

    addToHistory(query, filters) {
        const historyItem = {
            query,
            filters,
            timestamp: Date.now()
        };

        // إزالة البحث المكرر إن وجد
        this.searchHistory = this.searchHistory.filter(item =>
            item.query !== query || JSON.stringify(item.filters) !== JSON.stringify(filters)
        );

        // إضافة في البداية
        this.searchHistory.unshift(historyItem);
        this.saveSearchHistory();
    }

    saveSearch(name, query, filters) {
        const savedSearch = {
            id: Date.now(),
            name,
            query,
            filters,
            createdAt: Date.now()
        };

        this.savedSearches.push(savedSearch);
        this.saveSavedSearches();
        return savedSearch;
    }

    deleteSavedSearch(id) {
        this.savedSearches = this.savedSearches.filter(s => s.id !== id);
        this.saveSavedSearches();
    }

    clearHistory() {
        this.searchHistory = [];
        this.saveSearchHistory();
    }

    setupEventListeners() {
        // اختصار لوحة المفاتيح لفتح البحث (Ctrl/Cmd + K)
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                this.showSearchModal();
            }
        });
    }

    showSearchModal() {
        let modal = document.getElementById('search-modal');
        if (!modal) {
            modal = this.createSearchModal();
            document.body.appendChild(modal);
        }

        // تحميل البيانات عند فتح modal البحث
        if (this.searchableData.length === 0) {
            this.loadSearchableData();
        }

        modal.classList.add('show');
        const input = modal.querySelector('#search-input');
        if (input) {
            input.focus();
        }
    }

    closeSearchModal() {
        const modal = document.getElementById('search-modal');
        if (modal) {
            modal.classList.remove('show');
        }
    }

    createSearchModal() {
        const modal = document.createElement('div');
        modal.id = 'search-modal';
        modal.className = 'search-modal';
        modal.innerHTML = `
            <div class="search-modal-overlay" onclick="searchManager.closeSearchModal()"></div>
            <div class="search-modal-content">
                <div class="search-header">
                    <div class="search-input-wrapper">
                        <span class="search-icon">🔍</span>
                        <input 
                            type="text" 
                            id="search-input" 
                            placeholder="ابحث في كل شيء... (Ctrl+K)"
                            oninput="searchManager.handleSearchInput(event)">
                        <button class="close-search-btn" onclick="searchManager.closeSearchModal()">✕</button>
                    </div>
                    
                    <div class="search-filters">
                        <button class="filter-btn" data-type="all" onclick="searchManager.setFilter('type', null)">
                            الكل
                        </button>
                        <button class="filter-btn" data-type="group" onclick="searchManager.setFilter('type', 'group')">
                            المجموعات
                        </button>
                        <button class="filter-btn" data-type="schedule" onclick="searchManager.setFilter('type', 'schedule')">
                            الجداول
                        </button>
                        <button class="filter-btn" data-type="activity" onclick="searchManager.setFilter('type', 'activity')">
                            الأنشطة
                        </button>
                    </div>
                </div>

                <div class="search-body">
                    <div id="search-results" class="search-results">
                        ${this.renderInitialView()}
                    </div>
                </div>

                <div class="search-footer">
                    <div class="search-shortcuts">
                        <span><kbd>↑</kbd><kbd>↓</kbd> للتنقل</span>
                        <span><kbd>Enter</kbd> للفتح</span>
                        <span><kbd>Esc</kbd> للإغلاق</span>
                    </div>
                </div>
            </div>
        `;

        return modal;
    }

    renderInitialView() {
        let html = '';

        // عرض عمليات البحث المحفوظة
        if (this.savedSearches.length > 0) {
            html += `
                <div class="search-section">
                    <h4>⭐ عمليات البحث المحفوظة</h4>
                    <div class="saved-searches">
                        ${this.savedSearches.map(search => `
                            <div class="saved-search-item" onclick="searchManager.executeSavedSearch(${search.id})">
                                <span class="saved-search-name">${search.name}</span>
                                <span class="saved-search-query">${search.query}</span>
                                <button class="delete-saved-search" onclick="event.stopPropagation(); searchManager.deleteSavedSearch(${search.id})">✕</button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        // عرض سجل البحث الأخير
        if (this.searchHistory.length > 0) {
            html += `
                <div class="search-section">
                    <h4>🕐 عمليات البحث الأخيرة</h4>
                    <div class="search-history">
                        ${this.searchHistory.slice(0, 5).map(item => `
                            <div class="history-item" onclick="searchManager.executeHistorySearch('${item.query}')">
                                <span class="history-icon">🔍</span>
                                <span class="history-query">${item.query}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        if (html === '') {
            html = `
                <div class="search-empty">
                    <span class="empty-icon">🔍</span>
                    <p>ابدأ البحث في جميع البيانات...</p>
                </div>
            `;
        }

        return html;
    }

    handleSearchInput(event) {
        const query = event.target.value;
        const resultsContainer = document.getElementById('search-results');

        if (query.length < 2) {
            resultsContainer.innerHTML = this.renderInitialView();
            return;
        }

        const results = this.search(query, this.filters);
        resultsContainer.innerHTML = this.renderResults(results, query);
    }

    renderResults(results, query) {
        if (results.length === 0) {
            return `
                <div class="search-empty">
                    <span class="empty-icon">😕</span>
                    <p>لا توجد نتائج لـ "${query}"</p>
                </div>
            `;
        }

        return `
            <div class="search-results-header">
                <span>تم العثور على ${results.length} نتيجة</span>
                <button onclick="searchManager.saveCurrentSearch()">⭐ حفظ البحث</button>
            </div>
            <div class="results-list">
                ${results.map(result => this.renderResultItem(result, query)).join('')}
            </div>
        `;
    }

    renderResultItem(item, query) {
        const icon = this.getTypeIcon(item.type);
        const highlightedTitle = this.highlightText(item.title, query);
        const highlightedDesc = this.highlightText(item.description, query);

        return `
            <div class="result-item" onclick="searchManager.openResult('${item.type}', ${item.id})">
                <span class="result-icon">${icon}</span>
                <div class="result-content">
                    <div class="result-title">${highlightedTitle}</div>
                    <div class="result-description">${highlightedDesc}</div>
                    <div class="result-tags">
                        ${item.tags.map(tag => `<span class="tag">${tag}</span>`).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    getTypeIcon(type) {
        const icons = {
            group: '👥',
            schedule: '📅',
            activity: '📊'
        };
        return icons[type] || '📄';
    }

    highlightText(text, query) {
        if (!query) return text;
        const regex = new RegExp(`(${query})`, 'gi');
        return text.replace(regex, '<mark>$1</mark>');
    }

    setFilter(filterType, value) {
        if (value === null) {
            delete this.filters[filterType];
        } else {
            this.filters[filterType] = value;
        }

        // تحديث الأزرار
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.classList.remove('active');
        });

        const activeBtn = value === null
            ? document.querySelector('[data-type="all"]')
            : document.querySelector(`[data-type="${value}"]`);

        if (activeBtn) {
            activeBtn.classList.add('active');
        }

        // إعادة البحث
        const input = document.getElementById('search-input');
        if (input && input.value) {
            this.handleSearchInput({ target: input });
        }
    }

    saveCurrentSearch() {
        const input = document.getElementById('search-input');
        const query = input ? input.value : '';

        if (!query) return;

        const name = prompt('أدخل اسماً لعملية البحث:');
        if (name) {
            this.saveSearch(name, query, this.filters);
            alert('تم حفظ البحث بنجاح! ✅');
        }
    }

    executeSavedSearch(id) {
        const search = this.savedSearches.find(s => s.id === id);
        if (search) {
            const input = document.getElementById('search-input');
            if (input) {
                input.value = search.query;
                this.filters = search.filters;
                this.handleSearchInput({ target: input });
            }
        }
    }

    executeHistorySearch(query) {
        const input = document.getElementById('search-input');
        if (input) {
            input.value = query;
            this.handleSearchInput({ target: input });
        }
    }

    openResult(type, id) {
        // التوجيه حسب نوع النتيجة
        switch (type) {
            case 'group':
                window.location.href = `/my-groups.html?group=${id}`;
                break;
            case 'schedule':
                window.location.href = `/weekly-schedule.html?schedule=${id}`;
                break;
            case 'activity':
                window.location.href = `/admin.html?tab=reports&activity=${id}`;
                break;
        }
        this.closeSearchModal();
    }
}

// إنشاء نسخة عامة
const searchManager = new SearchManager();
