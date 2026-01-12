/**
 * نظام السحب والإفلات
 * Drag and Drop Manager for File Uploads and Element Reordering
 */

class DragDropManager {
    constructor() {
        this.dropZones = new Map();
        this.draggableElements = new Map();
        this.currentDragElement = null;
        this.uploadCallbacks = new Map();
        this.reorderCallbacks = new Map();
        this.init();
    }

    init() {
        this.setupGlobalListeners();
        this.createDropZoneOverlay();
    }

    setupGlobalListeners() {
        // منع السلوك الافتراضي للسحب والإفلات على المستند بأكمله
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            document.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            }, false);
        });

        // إظهار overlay عند سحب ملفات
        document.addEventListener('dragenter', (e) => {
            if (this.hasFiles(e)) {
                this.showDropOverlay();
            }
        });

        document.addEventListener('dragleave', (e) => {
            if (e.target === document.body || e.target === document.documentElement) {
                this.hideDropOverlay();
            }
        });

        document.addEventListener('drop', (e) => {
            this.hideDropOverlay();
        });
    }

    hasFiles(e) {
        if (e.dataTransfer.types) {
            for (let i = 0; i < e.dataTransfer.types.length; i++) {
                if (e.dataTransfer.types[i] === 'Files') {
                    return true;
                }
            }
        }
        return false;
    }

    createDropZoneOverlay() {
        const overlay = document.createElement('div');
        overlay.id = 'drop-zone-overlay';
        overlay.className = 'drop-zone-overlay';
        overlay.innerHTML = `
            <div class="drop-zone-content">
                <div class="drop-zone-icon">📁</div>
                <div class="drop-zone-text">اسحب الملفات هنا للرفع</div>
                <div class="drop-zone-hint">يمكنك رفع عدة ملفات في نفس الوقت</div>
            </div>
        `;
        document.body.appendChild(overlay);

        // إضافة مستمع للإفلات على الـ overlay
        overlay.addEventListener('drop', (e) => {
            e.preventDefault();
            this.handleGlobalDrop(e);
            this.hideDropOverlay();
        });

        overlay.addEventListener('dragover', (e) => {
            e.preventDefault();
            overlay.classList.add('drag-over');
        });

        overlay.addEventListener('dragleave', (e) => {
            overlay.classList.remove('drag-over');
        });
    }

    showDropOverlay() {
        const overlay = document.getElementById('drop-zone-overlay');
        if (overlay) {
            overlay.classList.add('show');
        }
    }

    hideDropOverlay() {
        const overlay = document.getElementById('drop-zone-overlay');
        if (overlay) {
            overlay.classList.remove('show', 'drag-over');
        }
    }

    handleGlobalDrop(e) {
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) {
            // البحث عن منطقة الإفلات النشطة
            const activeZone = Array.from(this.dropZones.keys()).find(zone => {
                const rect = zone.getBoundingClientRect();
                return e.clientX >= rect.left && e.clientX <= rect.right &&
                    e.clientY >= rect.top && e.clientY <= rect.bottom;
            });

            if (activeZone) {
                const callback = this.uploadCallbacks.get(activeZone);
                if (callback) {
                    callback(files);
                }
            } else {
                // استخدام منطقة الإفلات الافتراضية
                this.handleDefaultDrop(files);
            }
        }
    }

    handleDefaultDrop(files) {
        console.log('Files dropped:', files);
        this.showNotification(`تم اختيار ${files.length} ملف(ات)`);
    }

    // تسجيل منطقة إفلات للملفات
    registerDropZone(element, callback, options = {}) {
        if (typeof element === 'string') {
            element = document.querySelector(element);
        }

        if (!element) {
            console.error('Drop zone element not found');
            return;
        }

        const config = {
            accept: options.accept || '*',
            multiple: options.multiple !== false,
            maxSize: options.maxSize || 10 * 1024 * 1024, // 10MB default
            maxFiles: options.maxFiles || 10,
            ...options
        };

        this.dropZones.set(element, config);
        this.uploadCallbacks.set(element, callback);

        element.classList.add('drop-zone');

        // إضافة مستمعي الأحداث
        element.addEventListener('dragenter', (e) => {
            e.preventDefault();
            element.classList.add('drag-over');
        });

        element.addEventListener('dragover', (e) => {
            e.preventDefault();
            element.classList.add('drag-over');
        });

        element.addEventListener('dragleave', (e) => {
            e.preventDefault();
            if (e.target === element) {
                element.classList.remove('drag-over');
            }
        });

        element.addEventListener('drop', (e) => {
            e.preventDefault();
            element.classList.remove('drag-over');

            const files = Array.from(e.dataTransfer.files);
            this.handleFileDrop(files, config, callback);
        });

        // إضافة زر اختيار الملفات
        if (options.showButton !== false) {
            this.addFileInputButton(element, config, callback);
        }
    }

    handleFileDrop(files, config, callback) {
        // التحقق من عدد الملفات
        if (!config.multiple && files.length > 1) {
            this.showNotification('يمكنك رفع ملف واحد فقط', 'error');
            return;
        }

        if (files.length > config.maxFiles) {
            this.showNotification(`يمكنك رفع ${config.maxFiles} ملف(ات) كحد أقصى`, 'error');
            return;
        }

        // التحقق من نوع وحجم الملفات
        const validFiles = files.filter(file => {
            // التحقق من النوع
            if (config.accept !== '*') {
                const acceptedTypes = config.accept.split(',').map(t => t.trim());
                const fileType = file.type;
                const fileExt = '.' + file.name.split('.').pop();

                const isAccepted = acceptedTypes.some(type => {
                    if (type.startsWith('.')) {
                        return fileExt === type;
                    } else if (type.endsWith('/*')) {
                        return fileType.startsWith(type.replace('/*', ''));
                    } else {
                        return fileType === type;
                    }
                });

                if (!isAccepted) {
                    this.showNotification(`نوع الملف ${file.name} غير مدعوم`, 'error');
                    return false;
                }
            }

            // التحقق من الحجم
            if (file.size > config.maxSize) {
                const maxSizeMB = (config.maxSize / 1024 / 1024).toFixed(2);
                this.showNotification(`حجم الملف ${file.name} يتجاوز الحد الأقصى (${maxSizeMB}MB)`, 'error');
                return false;
            }

            return true;
        });

        if (validFiles.length > 0) {
            callback(validFiles);
        }
    }

    addFileInputButton(dropZone, config, callback) {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = config.multiple;
        input.accept = config.accept;
        input.style.display = 'none';

        input.addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            this.handleFileDrop(files, config, callback);
            input.value = ''; // إعادة تعيين الإدخال
        });

        const button = document.createElement('button');
        button.className = 'file-select-btn';
        button.innerHTML = '📁 اختر ملفات';
        button.onclick = () => input.click();

        dropZone.appendChild(input);
        dropZone.appendChild(button);
    }

    // تسجيل عناصر قابلة لإعادة الترتيب
    registerSortable(container, callback, options = {}) {
        if (typeof container === 'string') {
            container = document.querySelector(container);
        }

        if (!container) {
            console.error('Sortable container not found');
            return;
        }

        const config = {
            handle: options.handle || null,
            items: options.items || '> *',
            placeholder: options.placeholder !== false,
            animation: options.animation !== false,
            ...options
        };

        this.reorderCallbacks.set(container, callback);
        container.classList.add('sortable-container');

        this.makeSortable(container, config);
    }

    makeSortable(container, config) {
        const items = container.querySelectorAll(config.items);

        items.forEach(item => {
            item.draggable = true;
            item.classList.add('sortable-item');

            const handle = config.handle ? item.querySelector(config.handle) : item;
            if (handle) {
                handle.style.cursor = 'move';
                handle.classList.add('drag-handle');
            }

            item.addEventListener('dragstart', (e) => {
                this.currentDragElement = item;
                item.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/html', item.innerHTML);

                // إنشاء placeholder
                if (config.placeholder) {
                    setTimeout(() => {
                        const placeholder = item.cloneNode(true);
                        placeholder.classList.add('drag-placeholder');
                        placeholder.style.opacity = '0.5';
                        item.parentNode.insertBefore(placeholder, item);
                    }, 0);
                }
            });

            item.addEventListener('dragend', (e) => {
                item.classList.remove('dragging');
                this.currentDragElement = null;

                // إزالة placeholder
                const placeholder = container.querySelector('.drag-placeholder');
                if (placeholder) {
                    placeholder.remove();
                }

                // استدعاء callback مع الترتيب الجديد
                const callback = this.reorderCallbacks.get(container);
                if (callback) {
                    const newOrder = Array.from(container.querySelectorAll(config.items))
                        .map((el, index) => ({
                            element: el,
                            index,
                            id: el.dataset.id || el.id
                        }));
                    callback(newOrder);
                }
            });

            item.addEventListener('dragover', (e) => {
                e.preventDefault();

                if (this.currentDragElement && this.currentDragElement !== item) {
                    const rect = item.getBoundingClientRect();
                    const midpoint = rect.top + rect.height / 2;

                    if (e.clientY < midpoint) {
                        item.parentNode.insertBefore(this.currentDragElement, item);
                    } else {
                        item.parentNode.insertBefore(this.currentDragElement, item.nextSibling);
                    }
                }
            });
        });

        // مراقبة التغييرات في الحاوية
        const observer = new MutationObserver(() => {
            this.makeSortable(container, config);
        });

        observer.observe(container, {
            childList: true,
            subtree: false
        });
    }

    // إلغاء تسجيل منطقة إفلات
    unregisterDropZone(element) {
        if (typeof element === 'string') {
            element = document.querySelector(element);
        }

        if (element) {
            this.dropZones.delete(element);
            this.uploadCallbacks.delete(element);
            element.classList.remove('drop-zone', 'drag-over');
        }
    }

    // إلغاء تسجيل حاوية قابلة للترتيب
    unregisterSortable(container) {
        if (typeof container === 'string') {
            container = document.querySelector(container);
        }

        if (container) {
            this.reorderCallbacks.delete(container);
            container.classList.remove('sortable-container');

            const items = container.querySelectorAll('.sortable-item');
            items.forEach(item => {
                item.draggable = false;
                item.classList.remove('sortable-item', 'dragging');
            });
        }
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `drag-drop-notification ${type}`;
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
        }, 3000);
    }

    // دالة مساعدة لرفع الملفات
    async uploadFiles(files, endpoint, options = {}) {
        const formData = new FormData();

        files.forEach((file, index) => {
            formData.append(options.fieldName || 'files', file);
        });

        // إضافة بيانات إضافية
        if (options.data) {
            Object.entries(options.data).forEach(([key, value]) => {
                formData.append(key, value);
            });
        }

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                body: formData,
                headers: options.headers || {}
            });

            if (!response.ok) {
                throw new Error('Upload failed');
            }

            const result = await response.json();
            this.showNotification('تم رفع الملفات بنجاح ✅', 'success');
            return result;
        } catch (error) {
            console.error('Upload error:', error);
            this.showNotification('فشل رفع الملفات ❌', 'error');
            throw error;
        }
    }

    // معاينة الصور قبل الرفع
    previewImages(files, container) {
        if (typeof container === 'string') {
            container = document.querySelector(container);
        }

        if (!container) return;

        container.innerHTML = '';

        files.forEach(file => {
            if (file.type.startsWith('image/')) {
                const reader = new FileReader();

                reader.onload = (e) => {
                    const preview = document.createElement('div');
                    preview.className = 'image-preview';
                    preview.innerHTML = `
                        <img src="${e.target.result}" alt="${file.name}">
                        <div class="image-info">
                            <span class="image-name">${file.name}</span>
                            <span class="image-size">${this.formatFileSize(file.size)}</span>
                        </div>
                        <button class="remove-preview" onclick="this.parentElement.remove()">✕</button>
                    `;
                    container.appendChild(preview);
                };

                reader.readAsDataURL(file);
            }
        });
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    }
}

// إنشاء نسخة عامة
const dragDropManager = new DragDropManager();

// مثال على الاستخدام:
/*
// لرفع الملفات:
dragDropManager.registerDropZone('#upload-area', (files) => {
    console.log('Files dropped:', files);
    dragDropManager.uploadFiles(files, '/api/upload');
}, {
    accept: 'image/*',
    multiple: true,
    maxSize: 5 * 1024 * 1024 // 5MB
});

// لإعادة ترتيب العناصر:
dragDropManager.registerSortable('#sortable-list', (newOrder) => {
    console.log('New order:', newOrder);
    // حفظ الترتيب الجديد
}, {
    items: '.list-item',
    handle: '.drag-handle'
});
*/
