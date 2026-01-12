/**
 * نظام إدارة الثيمات والتخصيص - IOMS v4.0
 * Theme Manager - Dark/Light Mode & UI Customization
 */

class ThemeManager {
    constructor() {
        this.currentTheme = 'dark'; // Default theme
        this.preferences = this.loadPreferences();
        this.init();
    }

    init() {
        // تطبيق الثيم المحفوظ
        const savedTheme = this.preferences.theme || 'dark';
        this.applyTheme(savedTheme);

        // تطبيق التفضيلات الأخرى
        if (this.preferences.fontSize) {
            this.setFontSize(this.preferences.fontSize);
        }
        if (this.preferences.compactMode) {
            document.body.classList.add('compact-mode');
        }
        if (!this.preferences.animations) {
            document.body.classList.add('no-animations');
        }

        // إضافة مستمعي الأحداث
        this.setupEventListeners();
    }

    loadPreferences() {
        const saved = localStorage.getItem('ioms_theme_preferences');
        return saved ? JSON.parse(saved) : {
            theme: 'dark',
            animations: true,
            compactMode: false,
            fontSize: 'medium'
        };
    }

    savePreferences() {
        localStorage.setItem('ioms_theme_preferences', JSON.stringify(this.preferences));
    }

    applyTheme(themeName) {
        // الثيمات المتاحة
        const validThemes = ['light', 'dark', 'blue', 'green', 'purple'];

        if (!validThemes.includes(themeName)) {
            console.error('Theme not found:', themeName);
            return;
        }

        this.currentTheme = themeName;
        this.preferences.theme = themeName;
        this.savePreferences();

        // تطبيق الثيم عبر data-theme attribute
        document.documentElement.setAttribute('data-theme', themeName);

        // إضافة class للجسم
        document.body.className = document.body.className
            .replace(/theme-\w+/g, '')
            .trim();
        document.body.classList.add(`theme-${themeName}`);

        // إطلاق حدث تغيير الثيم
        window.dispatchEvent(new CustomEvent('themeChanged', {
            detail: { theme: themeName }
        }));

        // إضافة تأثير انتقالي سلس
        this.addTransitionEffect();

        // تحديث أيقونة الزر إذا كانت موجودة
        this.updateThemeIcon();
    }

    toggleTheme() {
        // التبديل بين Light و Dark فقط
        const newTheme = this.currentTheme === 'light' ? 'dark' : 'light';
        this.applyTheme(newTheme);
    }

    addTransitionEffect() {
        document.documentElement.style.transition = 'background-color 0.3s ease, color 0.3s ease';
        setTimeout(() => {
            document.documentElement.style.transition = '';
        }, 300);
    }

    updateThemeIcon() {
        // تحديث أيقونة الزر في الـ navbar
        const themeButtons = document.querySelectorAll('[onclick*="toggleTheme"]');
        themeButtons.forEach(btn => {
            btn.textContent = this.currentTheme === 'light' ? '🌙' : '☀️';
            btn.title = this.currentTheme === 'light'
                ? 'تبديل إلى الوضع الداكن'
                : 'تبديل إلى الوضع الفاتح';
        });
    }

    setupEventListeners() {
        // مستمع لاختصار لوحة المفاتيح للتبديل بين الأوضاع
        document.addEventListener('keydown', (e) => {
            // Ctrl/Cmd + Shift + D للتبديل بين الأوضاع
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'D') {
                e.preventDefault();
                this.toggleTheme();
            }
            // Ctrl/Cmd + Shift + P لفتح لوحة التخصيص
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'P') {
                e.preventDefault();
                this.showCustomizationPanel();
            }
        });
    }

    // تبديل الرسوم المتحركة
    toggleAnimations() {
        this.preferences.animations = !this.preferences.animations;
        this.savePreferences();

        if (this.preferences.animations) {
            document.body.classList.remove('no-animations');
        } else {
            document.body.classList.add('no-animations');
        }
    }

    // تبديل الوضع المضغوط
    toggleCompactMode() {
        this.preferences.compactMode = !this.preferences.compactMode;
        this.savePreferences();

        if (this.preferences.compactMode) {
            document.body.classList.add('compact-mode');
        } else {
            document.body.classList.remove('compact-mode');
        }
    }

    // تغيير حجم الخط
    setFontSize(size) {
        const sizes = {
            small: '14px',
            medium: '16px',
            large: '18px',
            xlarge: '20px'
        };

        if (sizes[size]) {
            document.documentElement.style.fontSize = sizes[size];
            this.preferences.fontSize = size;
            this.savePreferences();
        }
    }

    // إنشاء واجهة التخصيص
    createCustomizationPanel() {
        const themes = {
            light: { name: 'فاتح', icon: '☀️', color: '#4F46E5' },
            dark: { name: 'داكن', icon: '🌙', color: '#667eea' },
            blue: { name: 'أزرق', icon: '💙', color: '#0EA5E9' },
            green: { name: 'أخضر', icon: '💚', color: '#059669' },
            purple: { name: 'بنفسجي', icon: '💜', color: '#7C3AED' }
        };

        const panel = document.createElement('div');
        panel.id = 'customization-panel';
        panel.className = 'customization-panel';
        panel.innerHTML = `
            <div class="customization-header">
                <h3>⚙️ تخصيص الواجهة</h3>
                <button class="close-btn" onclick="themeManager.closeCustomizationPanel()">✕</button>
            </div>
            
            <div class="customization-content">
                <!-- اختيار الثيم -->
                <div class="setting-group">
                    <label>🎨 اختر الثيم:</label>
                    <div class="theme-selector">
                        ${Object.entries(themes).map(([key, theme]) => `
                            <button 
                                class="theme-btn ${this.currentTheme === key ? 'active' : ''}"
                                onclick="themeManager.applyTheme('${key}')"
                                data-theme="${key}">
                                <span class="theme-icon">${theme.icon}</span>
                                <span class="theme-name">${theme.name}</span>
                                <span class="theme-preview" style="background: ${theme.color}"></span>
                            </button>
                        `).join('')}
                    </div>
                </div>

                <!-- حجم الخط -->
                <div class="setting-group">
                    <label>📏 حجم الخط:</label>
                    <div class="font-size-selector">
                        <button onclick="themeManager.setFontSize('small')" 
                                class="${this.preferences.fontSize === 'small' ? 'active' : ''}">صغير</button>
                        <button onclick="themeManager.setFontSize('medium')" 
                                class="${this.preferences.fontSize === 'medium' ? 'active' : ''}">متوسط</button>
                        <button onclick="themeManager.setFontSize('large')" 
                                class="${this.preferences.fontSize === 'large' ? 'active' : ''}">كبير</button>
                        <button onclick="themeManager.setFontSize('xlarge')" 
                                class="${this.preferences.fontSize === 'xlarge' ? 'active' : ''}">كبير جداً</button>
                    </div>
                </div>

                <!-- الرسوم المتحركة -->
                <div class="setting-group">
                    <label class="toggle-label">
                        <input type="checkbox" 
                               ${this.preferences.animations ? 'checked' : ''} 
                               onchange="themeManager.toggleAnimations()">
                        <span>✨ تفعيل الرسوم المتحركة</span>
                    </label>
                </div>

                <!-- الوضع المضغوط -->
                <div class="setting-group">
                    <label class="toggle-label">
                        <input type="checkbox" 
                               ${this.preferences.compactMode ? 'checked' : ''} 
                               onchange="themeManager.toggleCompactMode()">
                        <span>📦 الوضع المضغوط</span>
                    </label>
                </div>

                <!-- اختصارات لوحة المفاتيح -->
                <div class="setting-group">
                    <label>⌨️ اختصارات لوحة المفاتيح:</label>
                    <div class="keyboard-shortcuts">
                        <div class="shortcut-item">
                            <span>تبديل الوضع:</span>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>D</kbd>
                        </div>
                        <div class="shortcut-item">
                            <span>لوحة التخصيص:</span>
                            <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>
                        </div>
                    </div>
                </div>

                <!-- زر إعادة التعيين -->
                <div class="setting-group">
                    <button class="btn btn-secondary" onclick="themeManager.resetToDefaults()">
                        🔄 إعادة تعيين الإعدادات
                    </button>
                </div>
            </div>
        `;

        return panel;
    }

    showCustomizationPanel() {
        let panel = document.getElementById('customization-panel');
        if (!panel) {
            panel = this.createCustomizationPanel();
            document.body.appendChild(panel);
        }

        setTimeout(() => {
            panel.classList.add('show');
        }, 10);
    }

    closeCustomizationPanel() {
        const panel = document.getElementById('customization-panel');
        if (panel) {
            panel.classList.remove('show');
            setTimeout(() => {
                panel.remove();
            }, 300);
        }
    }

    // إعادة تعيين إلى الإعدادات الافتراضية
    resetToDefaults() {
        if (confirm('هل أنت متأكد من إعادة تعيين جميع الإعدادات؟')) {
            this.preferences = {
                theme: 'dark',
                animations: true,
                compactMode: false,
                fontSize: 'medium'
            };
            this.savePreferences();
            this.applyTheme('dark');
            this.setFontSize('medium');
            document.body.classList.remove('compact-mode', 'no-animations');
            location.reload();
        }
    }
}

// إنشاء نسخة عامة
const themeManager = new ThemeManager();
