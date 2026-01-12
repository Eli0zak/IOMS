/**
 * نظام اختصارات لوحة المفاتيح
 * Keyboard Shortcuts Manager
 */

class KeyboardShortcutsManager {
    constructor() {
        this.shortcuts = {
            // اختصارات عامة
            'ctrl+k': {
                name: 'فتح البحث',
                description: 'فتح نافذة البحث المتقدم',
                action: () => searchManager?.showSearchModal(),
                global: true
            },
            'ctrl+shift+d': {
                name: 'تبديل الوضع الداكن',
                description: 'التبديل بين الوضع الفاتح والداكن',
                action: () => themeManager?.toggleTheme(),
                global: true
            },
            'ctrl+shift+p': {
                name: 'لوحة التخصيص',
                description: 'فتح لوحة تخصيص الواجهة',
                action: () => themeManager?.showCustomizationPanel(),
                global: true
            },
            'ctrl+shift+h': {
                name: 'عرض الاختصارات',
                description: 'عرض قائمة جميع الاختصارات',
                action: () => this.showShortcutsPanel(),
                global: true
            },
            'esc': {
                name: 'إغلاق',
                description: 'إغلاق النوافذ المنبثقة',
                action: () => this.closeAllModals(),
                global: true
            },
            'ctrl+z': {
                name: 'تراجع',
                description: 'التراجع عن آخر عملية',
                action: () => undoRedoManager?.undo(),
                global: true
            },
            'ctrl+y': {
                name: 'إعادة',
                description: 'إعادة آخر عملية تم التراجع عنها',
                action: () => undoRedoManager?.redo(),
                global: true
            },

            // اختصارات التنقل
            'alt+1': {
                name: 'لوحة المعلومات',
                description: 'الانتقال إلى لوحة المعلومات',
                action: () => window.location.href = '/dashboard.html',
                global: true
            },
            'alt+2': {
                name: 'مجموعاتي',
                description: 'الانتقال إلى صفحة مجموعاتي',
                action: () => window.location.href = '/my-groups.html',
                global: true
            },
            'alt+3': {
                name: 'الجدول الأسبوعي',
                description: 'الانتقال إلى الجدول الأسبوعي',
                action: () => window.location.href = '/weekly-schedule.html',
                global: true
            },
            'alt+4': {
                name: 'لوحة الإدارة',
                description: 'الانتقال إلى لوحة الإدارة (للمسؤولين)',
                action: () => window.location.href = '/admin.html',
                global: true
            },

            // اختصارات الإجراءات
            'ctrl+n': {
                name: 'جديد',
                description: 'إنشاء عنصر جديد',
                action: () => this.triggerNewAction(),
                global: false
            },
            'ctrl+s': {
                name: 'حفظ',
                description: 'حفظ التغييرات الحالية',
                action: (e) => {
                    e.preventDefault();
                    this.triggerSaveAction();
                },
                global: false
            },
            'ctrl+e': {
                name: 'تعديل',
                description: 'تعديل العنصر المحدد',
                action: () => this.triggerEditAction(),
                global: false
            },
            'delete': {
                name: 'حذف',
                description: 'حذف العنصر المحدد',
                action: () => this.triggerDeleteAction(),
                global: false
            },

            // اختصارات التحديد
            'ctrl+a': {
                name: 'تحديد الكل',
                description: 'تحديد جميع العناصر',
                action: (e) => {
                    if (this.isInTable()) {
                        e.preventDefault();
                        this.selectAllItems();
                    }
                },
                global: false
            },

            // اختصارات التنسيق
            'ctrl+=': {
                name: 'تكبير',
                description: 'تكبير حجم الخط',
                action: (e) => {
                    e.preventDefault();
                    this.increaseFontSize();
                },
                global: true
            },
            'ctrl+-': {
                name: 'تصغير',
                description: 'تصغير حجم الخط',
                action: (e) => {
                    e.preventDefault();
                    this.decreaseFontSize();
                },
                global: true
            },
            'ctrl+0': {
                name: 'إعادة تعيين الحجم',
                description: 'إعادة حجم الخط للحجم الافتراضي',
                action: (e) => {
                    e.preventDefault();
                    themeManager?.setFontSize('medium');
                },
                global: true
            }
        };

        this.customShortcuts = this.loadCustomShortcuts();
        this.enabled = true;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadUserPreferences();
    }

    loadCustomShortcuts() {
        const saved = localStorage.getItem('ioms_custom_shortcuts');
        return saved ? JSON.parse(saved) : {};
    }

    saveCustomShortcuts() {
        localStorage.setItem('ioms_custom_shortcuts', JSON.stringify(this.customShortcuts));
    }

    loadUserPreferences() {
        const saved = localStorage.getItem('ioms_shortcuts_enabled');
        this.enabled = saved !== null ? JSON.parse(saved) : true;
    }

    setupEventListeners() {
        document.addEventListener('keydown', (e) => {
            if (!this.enabled) return;

            const key = this.getKeyCombo(e);
            const shortcut = this.shortcuts[key] || this.customShortcuts[key];

            if (shortcut) {
                // تجاهل الاختصارات عند الكتابة في حقول الإدخال
                if (this.isTyping(e) && !shortcut.global) {
                    return;
                }

                if (typeof shortcut.action === 'function') {
                    shortcut.action(e);
                }
            }
        });
    }

    getKeyCombo(e) {
        const keys = [];

        if (e.ctrlKey || e.metaKey) keys.push('ctrl');
        if (e.shiftKey) keys.push('shift');
        if (e.altKey) keys.push('alt');

        const key = e.key ? e.key.toLowerCase() : '';
        if (key && !['control', 'shift', 'alt', 'meta'].includes(key)) {
            keys.push(key);
        }

        return keys.join('+');
    }

    isTyping(e) {
        const target = e.target;
        return target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable;
    }

    isInTable() {
        const activeElement = document.activeElement;
        return activeElement.closest('table') !== null;
    }

    closeAllModals() {
        // إغلاق جميع النوافذ المنبثقة
        searchManager?.closeSearchModal();
        themeManager?.closeCustomizationPanel();
        this.closeShortcutsPanel();

        // إغلاق أي modal آخر
        document.querySelectorAll('.modal.show, .panel.show').forEach(modal => {
            modal.classList.remove('show');
        });
    }

    triggerNewAction() {
        const newBtn = document.querySelector('[data-action="new"], .add-btn, .create-btn');
        if (newBtn) {
            newBtn.click();
        }
    }

    triggerSaveAction() {
        const saveBtn = document.querySelector('[data-action="save"], .save-btn, button[type="submit"]');
        if (saveBtn) {
            saveBtn.click();
        }
    }

    triggerEditAction() {
        const editBtn = document.querySelector('[data-action="edit"], .edit-btn');
        if (editBtn) {
            editBtn.click();
        }
    }

    triggerDeleteAction() {
        const deleteBtn = document.querySelector('[data-action="delete"], .delete-btn');
        if (deleteBtn) {
            if (confirm('هل أنت متأكد من الحذف؟')) {
                deleteBtn.click();
            }
        }
    }

    selectAllItems() {
        const checkboxes = document.querySelectorAll('table input[type="checkbox"]');
        const allChecked = Array.from(checkboxes).every(cb => cb.checked);

        checkboxes.forEach(cb => {
            cb.checked = !allChecked;
        });
    }

    increaseFontSize() {
        const sizes = ['small', 'medium', 'large', 'xlarge'];
        const current = themeManager?.preferences.fontSize || 'medium';
        const currentIndex = sizes.indexOf(current);

        if (currentIndex < sizes.length - 1) {
            themeManager?.setFontSize(sizes[currentIndex + 1]);
        }
    }

    decreaseFontSize() {
        const sizes = ['small', 'medium', 'large', 'xlarge'];
        const current = themeManager?.preferences.fontSize || 'medium';
        const currentIndex = sizes.indexOf(current);

        if (currentIndex > 0) {
            themeManager?.setFontSize(sizes[currentIndex - 1]);
        }
    }

    addCustomShortcut(key, action, name, description) {
        this.customShortcuts[key] = {
            name,
            description,
            action,
            custom: true
        };
        this.saveCustomShortcuts();
    }

    removeCustomShortcut(key) {
        delete this.customShortcuts[key];
        this.saveCustomShortcuts();
    }

    toggleShortcuts() {
        this.enabled = !this.enabled;
        localStorage.setItem('ioms_shortcuts_enabled', JSON.stringify(this.enabled));
    }

    showShortcutsPanel() {
        let panel = document.getElementById('shortcuts-panel');
        if (!panel) {
            panel = this.createShortcutsPanel();
            document.body.appendChild(panel);
        }

        panel.classList.add('show');
    }

    closeShortcutsPanel() {
        const panel = document.getElementById('shortcuts-panel');
        if (panel) {
            panel.classList.remove('show');
        }
    }

    createShortcutsPanel() {
        const panel = document.createElement('div');
        panel.id = 'shortcuts-panel';
        panel.className = 'shortcuts-panel';

        const categories = {
            'عام': ['ctrl+k', 'ctrl+shift+d', 'ctrl+shift+p', 'ctrl+shift+h', 'esc'],
            'التنقل': ['alt+1', 'alt+2', 'alt+3', 'alt+4'],
            'الإجراءات': ['ctrl+n', 'ctrl+s', 'ctrl+e', 'delete', 'ctrl+z', 'ctrl+y'],
            'التنسيق': ['ctrl+=', 'ctrl+-', 'ctrl+0']
        };

        let html = `
            <div class="shortcuts-panel-overlay" onclick="keyboardShortcuts.closeShortcutsPanel()"></div>
            <div class="shortcuts-panel-content">
                <div class="shortcuts-header">
                    <h3>⌨️ اختصارات لوحة المفاتيح</h3>
                    <button class="close-btn" onclick="keyboardShortcuts.closeShortcutsPanel()">✕</button>
                </div>
                
                <div class="shortcuts-body">
                    <div class="shortcuts-toggle">
                        <label class="toggle-label">
                            <input type="checkbox" 
                                   ${this.enabled ? 'checked' : ''} 
                                   onchange="keyboardShortcuts.toggleShortcuts()">
                            <span>تفعيل اختصارات لوحة المفاتيح</span>
                        </label>
                    </div>
        `;

        Object.entries(categories).forEach(([category, keys]) => {
            html += `
                <div class="shortcuts-category">
                    <h4>${category}</h4>
                    <div class="shortcuts-list">
            `;

            keys.forEach(key => {
                const shortcut = this.shortcuts[key];
                if (shortcut) {
                    html += `
                        <div class="shortcut-item">
                            <div class="shortcut-keys">
                                ${this.formatKeyCombo(key)}
                            </div>
                            <div class="shortcut-info">
                                <div class="shortcut-name">${shortcut.name}</div>
                                <div class="shortcut-description">${shortcut.description}</div>
                            </div>
                        </div>
                    `;
                }
            });

            html += `
                    </div>
                </div>
            `;
        });

        // عرض الاختصارات المخصصة
        if (Object.keys(this.customShortcuts).length > 0) {
            html += `
                <div class="shortcuts-category">
                    <h4>اختصارات مخصصة</h4>
                    <div class="shortcuts-list">
            `;

            Object.entries(this.customShortcuts).forEach(([key, shortcut]) => {
                html += `
                    <div class="shortcut-item">
                        <div class="shortcut-keys">
                            ${this.formatKeyCombo(key)}
                        </div>
                        <div class="shortcut-info">
                            <div class="shortcut-name">${shortcut.name}</div>
                            <div class="shortcut-description">${shortcut.description}</div>
                        </div>
                        <button class="remove-shortcut-btn" 
                                onclick="keyboardShortcuts.removeCustomShortcut('${key}')">
                            ✕
                        </button>
                    </div>
                `;
            });

            html += `
                    </div>
                </div>
            `;
        }

        html += `
                </div>
                
                <div class="shortcuts-footer">
                    <button class="btn-secondary" onclick="keyboardShortcuts.closeShortcutsPanel()">
                        إغلاق
                    </button>
                </div>
            </div>
        `;

        panel.innerHTML = html;
        return panel;
    }

    formatKeyCombo(combo) {
        return combo.split('+').map(key => {
            const keyNames = {
                'ctrl': 'Ctrl',
                'shift': 'Shift',
                'alt': 'Alt',
                'esc': 'Esc',
                'delete': 'Del',
                '=': '+',
                '-': '-',
                '0': '0'
            };

            const displayKey = keyNames[key] || key.toUpperCase();
            return `<kbd>${displayKey}</kbd>`;
        }).join(' + ');
    }

    // دالة مساعدة للحصول على جميع الاختصارات
    getAllShortcuts() {
        return {
            ...this.shortcuts,
            ...this.customShortcuts
        };
    }
}

// إنشاء نسخة عامة
const keyboardShortcuts = new KeyboardShortcutsManager();
