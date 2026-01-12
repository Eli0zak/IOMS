/**
 * نظام التراجع والإعادة
 * Undo/Redo Manager with History Tracking
 */

class UndoRedoManager {
    constructor() {
        this.history = [];
        this.currentIndex = -1;
        this.maxHistorySize = 50;
        this.enabled = true;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadHistory();
    }

    loadHistory() {
        const saved = localStorage.getItem('ioms_undo_history');
        if (saved) {
            try {
                const data = JSON.parse(saved);
                this.history = data.history || [];
                this.currentIndex = data.currentIndex || -1;
            } catch (error) {
                console.error('Error loading undo history:', error);
            }
        }
    }

    saveHistory() {
        try {
            localStorage.setItem('ioms_undo_history', JSON.stringify({
                history: this.history.slice(-this.maxHistorySize),
                currentIndex: this.currentIndex
            }));
        } catch (error) {
            console.error('Error saving undo history:', error);
        }
    }

    setupEventListeners() {
        // الاستماع لأحداث التغيير في النماذج
        document.addEventListener('change', (e) => {
            if (this.shouldTrack(e.target)) {
                this.trackChange(e.target);
            }
        });

        // الاستماع لأحداث الإدخال في حقول النص
        let inputTimeout;
        document.addEventListener('input', (e) => {
            if (this.shouldTrack(e.target)) {
                clearTimeout(inputTimeout);
                inputTimeout = setTimeout(() => {
                    this.trackChange(e.target);
                }, 1000); // تتبع التغيير بعد ثانية من التوقف عن الكتابة
            }
        });
    }

    shouldTrack(element) {
        // تجاهل عناصر معينة
        if (element.hasAttribute('data-no-undo')) return false;
        if (element.closest('.search-input, .filter-input')) return false;

        return element.tagName === 'INPUT' ||
            element.tagName === 'TEXTAREA' ||
            element.tagName === 'SELECT' ||
            element.isContentEditable;
    }

    trackChange(element) {
        if (!this.enabled) return;

        const action = {
            type: 'input',
            timestamp: Date.now(),
            element: this.getElementIdentifier(element),
            oldValue: element.getAttribute('data-old-value') || '',
            newValue: this.getElementValue(element),
            elementType: element.tagName.toLowerCase()
        };

        // حفظ القيمة القديمة للمرة القادمة
        element.setAttribute('data-old-value', action.newValue);

        this.addAction(action);
    }

    addAction(action) {
        // إزالة جميع الإجراءات بعد الموضع الحالي
        if (this.currentIndex < this.history.length - 1) {
            this.history = this.history.slice(0, this.currentIndex + 1);
        }

        // إضافة الإجراء الجديد
        this.history.push(action);
        this.currentIndex++;

        // الحفاظ على حجم السجل
        if (this.history.length > this.maxHistorySize) {
            this.history.shift();
            this.currentIndex--;
        }

        this.saveHistory();
        this.updateUI();
    }

    // إضافة إجراء مخصص
    addCustomAction(type, data, undoCallback, redoCallback) {
        const action = {
            type,
            timestamp: Date.now(),
            data,
            undo: undoCallback,
            redo: redoCallback,
            custom: true
        };

        this.addAction(action);
    }

    undo() {
        if (!this.canUndo()) {
            console.log('لا يوجد ما يمكن التراجع عنه');
            return false;
        }

        const action = this.history[this.currentIndex];

        if (action.custom && typeof action.undo === 'function') {
            action.undo(action.data);
        } else {
            this.revertAction(action);
        }

        this.currentIndex--;
        this.saveHistory();
        this.updateUI();
        this.showNotification('تم التراجع ✅');

        return true;
    }

    redo() {
        if (!this.canRedo()) {
            console.log('لا يوجد ما يمكن إعادته');
            return false;
        }

        this.currentIndex++;
        const action = this.history[this.currentIndex];

        if (action.custom && typeof action.redo === 'function') {
            action.redo(action.data);
        } else {
            this.applyAction(action);
        }

        this.saveHistory();
        this.updateUI();
        this.showNotification('تمت الإعادة ✅');

        return true;
    }

    revertAction(action) {
        const element = this.findElement(action.element);
        if (element) {
            this.setElementValue(element, action.oldValue);
            element.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    applyAction(action) {
        const element = this.findElement(action.element);
        if (element) {
            this.setElementValue(element, action.newValue);
            element.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    getElementIdentifier(element) {
        // إنشاء معرف فريد للعنصر
        if (element.id) {
            return { type: 'id', value: element.id };
        }

        if (element.name) {
            return { type: 'name', value: element.name };
        }

        // استخدام مسار CSS كملاذ أخير
        return { type: 'selector', value: this.getCssPath(element) };
    }

    findElement(identifier) {
        switch (identifier.type) {
            case 'id':
                return document.getElementById(identifier.value);
            case 'name':
                return document.querySelector(`[name="${identifier.value}"]`);
            case 'selector':
                return document.querySelector(identifier.value);
            default:
                return null;
        }
    }

    getCssPath(element) {
        const path = [];
        while (element && element.nodeType === Node.ELEMENT_NODE) {
            let selector = element.nodeName.toLowerCase();
            if (element.id) {
                selector += '#' + element.id;
                path.unshift(selector);
                break;
            } else {
                let sibling = element;
                let nth = 1;
                while (sibling.previousElementSibling) {
                    sibling = sibling.previousElementSibling;
                    if (sibling.nodeName.toLowerCase() === selector) nth++;
                }
                if (nth !== 1) selector += ':nth-of-type(' + nth + ')';
            }
            path.unshift(selector);
            element = element.parentNode;
        }
        return path.join(' > ');
    }

    getElementValue(element) {
        if (element.type === 'checkbox') {
            return element.checked;
        } else if (element.type === 'radio') {
            return element.checked;
        } else if (element.tagName === 'SELECT') {
            return element.value;
        } else {
            return element.value || element.textContent;
        }
    }

    setElementValue(element, value) {
        if (element.type === 'checkbox' || element.type === 'radio') {
            element.checked = value;
        } else if (element.tagName === 'SELECT') {
            element.value = value;
        } else if (element.isContentEditable) {
            element.textContent = value;
        } else {
            element.value = value;
        }
    }

    canUndo() {
        return this.currentIndex >= 0;
    }

    canRedo() {
        return this.currentIndex < this.history.length - 1;
    }

    clear() {
        if (confirm('هل أنت متأكد من مسح سجل التراجع/الإعادة؟')) {
            this.history = [];
            this.currentIndex = -1;
            this.saveHistory();
            this.updateUI();
            this.showNotification('تم مسح السجل');
        }
    }

    updateUI() {
        // تحديث أزرار التراجع/الإعادة
        const undoBtn = document.querySelector('[data-action="undo"]');
        const redoBtn = document.querySelector('[data-action="redo"]');

        if (undoBtn) {
            undoBtn.disabled = !this.canUndo();
            undoBtn.title = this.canUndo()
                ? `تراجع (${this.currentIndex + 1}/${this.history.length})`
                : 'لا يوجد ما يمكن التراجع عنه';
        }

        if (redoBtn) {
            redoBtn.disabled = !this.canRedo();
            redoBtn.title = this.canRedo()
                ? `إعادة (${this.history.length - this.currentIndex - 1} متاح)`
                : 'لا يوجد ما يمكن إعادته';
        }

        // تحديث عداد السجل
        const counter = document.querySelector('.undo-counter');
        if (counter) {
            counter.textContent = `${this.currentIndex + 1}/${this.history.length}`;
        }
    }

    showNotification(message) {
        // إنشاء إشعار مؤقت
        const notification = document.createElement('div');
        notification.className = 'undo-notification';
        notification.textContent = message;
        document.body.appendChild(notification);

        setTimeout(() => {
            notification.classList.add('show');
        }, 10);

        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => {
                notification.remove();
            }, 300);
        }, 2000);
    }

    // عرض سجل التغييرات
    showHistory() {
        let panel = document.getElementById('history-panel');
        if (!panel) {
            panel = this.createHistoryPanel();
            document.body.appendChild(panel);
        }

        panel.classList.add('show');
    }

    closeHistory() {
        const panel = document.getElementById('history-panel');
        if (panel) {
            panel.classList.remove('show');
        }
    }

    createHistoryPanel() {
        const panel = document.createElement('div');
        panel.id = 'history-panel';
        panel.className = 'history-panel';

        let html = `
            <div class="history-panel-overlay" onclick="undoRedoManager.closeHistory()"></div>
            <div class="history-panel-content">
                <div class="history-header">
                    <h3>📜 سجل التغييرات</h3>
                    <div class="history-actions">
                        <button onclick="undoRedoManager.clear()" class="btn-danger">
                            🗑️ مسح السجل
                        </button>
                        <button class="close-btn" onclick="undoRedoManager.closeHistory()">✕</button>
                    </div>
                </div>
                
                <div class="history-body">
                    <div class="history-stats">
                        <span>إجمالي الإجراءات: ${this.history.length}</span>
                        <span>الموضع الحالي: ${this.currentIndex + 1}</span>
                    </div>
                    
                    <div class="history-list">
        `;

        if (this.history.length === 0) {
            html += `
                <div class="history-empty">
                    <span class="empty-icon">📝</span>
                    <p>لا توجد إجراءات في السجل</p>
                </div>
            `;
        } else {
            this.history.forEach((action, index) => {
                const isCurrent = index === this.currentIndex;
                const isPast = index <= this.currentIndex;
                const time = new Date(action.timestamp).toLocaleString('ar-EG');

                html += `
                    <div class="history-item ${isCurrent ? 'current' : ''} ${isPast ? 'past' : 'future'}">
                        <div class="history-item-icon">
                            ${isCurrent ? '👉' : isPast ? '✅' : '⏭️'}
                        </div>
                        <div class="history-item-content">
                            <div class="history-item-type">${this.getActionTypeLabel(action.type)}</div>
                            <div class="history-item-time">${time}</div>
                            ${action.element ? `<div class="history-item-element">${this.getElementLabel(action.element)}</div>` : ''}
                        </div>
                        <div class="history-item-actions">
                            ${index < this.currentIndex ? `
                                <button onclick="undoRedoManager.jumpToState(${index})" class="btn-sm">
                                    الانتقال
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;
            });
        }

        html += `
                    </div>
                </div>
                
                <div class="history-footer">
                    <button class="btn-secondary" onclick="undoRedoManager.closeHistory()">
                        إغلاق
                    </button>
                </div>
            </div>
        `;

        panel.innerHTML = html;
        return panel;
    }

    getActionTypeLabel(type) {
        const labels = {
            'input': '✏️ تعديل حقل',
            'create': '➕ إنشاء',
            'delete': '🗑️ حذف',
            'update': '🔄 تحديث',
            'custom': '⚙️ إجراء مخصص'
        };
        return labels[type] || type;
    }

    getElementLabel(identifier) {
        if (identifier.type === 'id') {
            return `#${identifier.value}`;
        } else if (identifier.type === 'name') {
            return `[name="${identifier.value}"]`;
        } else {
            return 'عنصر';
        }
    }

    jumpToState(targetIndex) {
        while (this.currentIndex > targetIndex && this.canUndo()) {
            this.undo();
        }
        while (this.currentIndex < targetIndex && this.canRedo()) {
            this.redo();
        }
        this.closeHistory();
    }

    // تصدير السجل
    exportHistory() {
        const data = {
            history: this.history,
            currentIndex: this.currentIndex,
            exportDate: new Date().toISOString()
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `undo-history-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }

    // استيراد السجل
    importHistory(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                this.history = data.history || [];
                this.currentIndex = data.currentIndex || -1;
                this.saveHistory();
                this.updateUI();
                this.showNotification('تم استيراد السجل بنجاح ✅');
            } catch (error) {
                console.error('Error importing history:', error);
                alert('حدث خطأ أثناء استيراد السجل');
            }
        };
        reader.readAsText(file);
    }
}

// إنشاء نسخة عامة
const undoRedoManager = new UndoRedoManager();
