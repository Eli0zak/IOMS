// API Configuration
const API_BASE_URL = 'http://localhost:3000/api';

// API Client Class
class APIClient {
    constructor() {
        this.token = localStorage.getItem('token');
    }

    setToken(token) {
        this.token = token;
        localStorage.setItem('token', token);
    }

    clearToken() {
        this.token = null;
        localStorage.removeItem('token');
    }

    getHeaders() {
        const headers = {
            'Content-Type': 'application/json'
        };

        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        return headers;
    }

    async request(endpoint, options = {}) {
        const url = `${API_BASE_URL}${endpoint}`;
        const config = {
            ...options,
            headers: this.getHeaders()
        };

        try {
            const response = await fetch(url, config);

            // Check if response has content
            const contentType = response.headers.get('content-type');
            let data = null;

            if (contentType && contentType.includes('application/json')) {
                const text = await response.text();
                if (text) {
                    try {
                        data = JSON.parse(text);
                    } catch (e) {
                        console.error('JSON Parse Error:', e);
                        throw new Error('استجابة غير صالحة من السيرفر');
                    }
                }
            }

            if (!response.ok) {
                const errorMessage = data?.error || `خطأ في الطلب: ${response.status}`;
                if (data?.details) {
                    console.error('Server Error Details:', data.details);
                }
                throw new Error(errorMessage);
            }

            return data;
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    }

    // Auth endpoints
    async login(username, password) {
        const data = await this.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
        this.setToken(data.token);
        return data;
    }

    async getCurrentUser() {
        return this.request('/auth/me');
    }

    logout() {
        this.clearToken();
        window.location.href = '/login.html';
    }

    // User endpoints
    async getUsers() {
        return this.request('/users');
    }

    async getAgents() {
        return this.request('/users/agents');
    }

    // Group endpoints
    async getGroups() {
        return this.request('/groups');
    }

    async getGroup(id) {
        return this.request(`/groups/${id}`);
    }

    async createGroup(groupData) {
        return this.request('/groups', {
            method: 'POST',
            body: JSON.stringify(groupData)
        });
    }

    async batchCreateGroups(data) {
        return this.request('/groups/batch', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }

    async exportGroups() {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_BASE_URL}/groups/export`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error('Failed to export groups');
        }

        return response.blob();
    }

    async updateGroup(id, groupData) {
        return this.request(`/groups/${id}`, {
            method: 'PUT',
            body: JSON.stringify(groupData)
        });
    }

    async deleteGroup(id) {
        return this.request(`/groups/${id}`, {
            method: 'DELETE'
        });
    }

    // Schedule endpoints
    async getGroupSchedules(groupId) {
        return this.request(`/schedules/group/${groupId}`);
    }

    async createSchedule(scheduleData) {
        return this.request('/schedules', {
            method: 'POST',
            body: JSON.stringify(scheduleData)
        });
    }

    async updateSchedule(id, scheduleData) {
        return this.request(`/schedules/${id}`, {
            method: 'PUT',
            body: JSON.stringify(scheduleData)
        });
    }

    async deleteSchedule(id) {
        return this.request(`/schedules/${id}`, {
            method: 'DELETE'
        });
    }

    // Dashboard endpoints
    async getTodaySessions() {
        return this.request('/dashboard/today');
    }

    async getPendingClosures() {
        return this.request('/dashboard/pending-closures');
    }

    // Daily log endpoints
    async getDailyLog(id) {
        return this.request(`/daily-logs/${id}`);
    }

    async createDailyLog(logData) {
        return this.request('/daily-logs', {
            method: 'POST',
            body: JSON.stringify(logData)
        });
    }

    async closeDailyLog(id, closureData) {
        return this.request(`/daily-logs/${id}/close`, {
            method: 'PUT',
            body: JSON.stringify(closureData)
        });
    }

    async getGroupLogs(groupId) {
        return this.request(`/daily-logs/group/${groupId}`);
    }

    // Task endpoints
    async getTasks() {
        return this.request('/tasks');
    }

    async createTask(taskData) {
        return this.request('/tasks', {
            method: 'POST',
            body: JSON.stringify(taskData)
        });
    }

    async completeTask(id) {
        return this.request(`/tasks/${id}/complete`, {
            method: 'PUT'
        });
    }

    async updateTask(id, taskData) {
        return this.request(`/tasks/${id}`, {
            method: 'PUT',
            body: JSON.stringify(taskData)
        });
    }

    async deleteTask(id) {
        return this.request(`/tasks/${id}`, {
            method: 'DELETE'
        });
    }

    // Daily Logs - Get all
    async getDailyLogs() {
        return this.request('/daily-logs');
    }

    async getActivityHistory() {
        return this.request('/activities/history');
    }

    async updateDailyLog(id, data) {
        return this.request(`/daily-logs/${id}/update`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
    }

    // Reporting endpoints
    async getAdherenceReport() {
        return this.request('/reports/adherence');
    }

    async getUploadLagReport() {
        return this.request('/reports/upload-lag');
    }

    async getFinancialWatchlist() {
        return this.request('/reports/financial-watchlist');
    }

    // Daily Reports / Activity Logs endpoints
    async getActivitiesByDate(date) {
        return this.request(`/activity-logs/date/${date}`);
    }

    async getDailySummary(date) {
        return this.request(`/reports/daily-summary/${date}`);
    }

    async getAvailableDates() {
        return this.request('/reports/available-dates');
    }

    // ============================================
    // CAPACITY-BASED CONFLICT DETECTION 🛡️
    // ============================================

    /**
     * فحص سعة أكونت Zoom في وقت محدد
     * @param {string} zoom_account_id - معرف أكونت Zoom
     * @param {number} day_of_week - يوم الأسبوع (0-6)
     * @param {string} start_time - وقت البداية (HH:MM)
     * @param {string} end_time - وقت النهاية (HH:MM)
     * @param {number} exclude_schedule_id - معرف الجدول المراد استثناؤه (عند التعديل)
     * @returns {Promise} - يحتوي على count, status, canBook, conflictingSessions
     */
    async checkZoomAccountCapacity(zoom_account_id, day_of_week, start_time, end_time, exclude_schedule_id = null) {
        return this.request('/zoom-accounts/check-capacity', {
            method: 'POST',
            body: JSON.stringify({
                zoom_account_id,
                day_of_week,
                start_time,
                end_time,
                exclude_schedule_id
            })
        });
    }

    /**
     * الحصول على قائمة الأكونتات المتاحة في وقت محدد (Smart Availability Finder)
     * @param {number} day_of_week - يوم الأسبوع (0-6)
     * @param {string} start_time - وقت البداية (HH:MM)
     * @param {string} end_time - وقت النهاية (HH:MM)
     * @param {number} exclude_schedule_id - معرف الجدول المراد استثناؤه (عند التعديل)
     * @returns {Promise} - قائمة الأكونتات مع حالة التوفر
     */
    async getAvailableZoomAccounts(day_of_week, start_time, end_time, exclude_schedule_id = null) {
        return this.request('/zoom-accounts/available', {
            method: 'POST',
            body: JSON.stringify({
                day_of_week,
                start_time,
                end_time,
                exclude_schedule_id
            })
        });
    }

    // ============================================
    // FINANCIAL TRAFFIC LIGHTS 🚦
    // ============================================

    /**
     * تحديث المستحقات المالية للمجموعة
     * @param {number} id - معرف المجموعة
     * @param {number} total_due_amount - إجمالي المستحقات
     * @returns {Promise} - المجموعة مع حالة الإشارة الضوئية
     */
    async updateGroupDues(id, total_due_amount) {
        return this.request(`/groups/${id}/update-dues`, {
            method: 'PUT',
            body: JSON.stringify({ total_due_amount })
        });
    }

    /**
     * الحصول على المجموعات مع حالة الإشارة الضوئية المالية
     * يتم ترتيبها حسب الأولوية (الأحمر أولاً)
     * @returns {Promise} - قائمة المجموعات مع financialStatus و priority
     */
    async getGroupsWithFinancialStatus() {
        return this.request('/groups/with-financial-status');
    }
}

// Create global API instance
const api = new APIClient();

// Authentication guard
async function requireAuth() {
    if (!api.token) {
        window.location.href = '/login.html';
        return null;
    }

    try {
        const user = await api.getCurrentUser();
        return user;
    } catch (error) {
        console.error('Authentication failed:', error);
        api.clearToken();
        window.location.href = '/login.html';
        return null;
    }
}

// Notification system
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 16px 24px;
        border-radius: 8px;
        color: white;
        font-weight: 500;
        z-index: 10000;
        animation: slideInRight 0.3s ease-out;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    `;

    // Set background color based on type
    const colors = {
        success: '#10b981',
        error: '#ef4444',
        warning: '#f59e0b',
        info: '#3b82f6'
    };
    notification.style.backgroundColor = colors[type] || colors.info;

    document.body.appendChild(notification);

    // Auto remove after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s ease-out';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Empty state helper
function showEmptyState(container, icon, title, subtitle) {
    container.innerHTML = `
        <div class="empty-state">
            <div class="empty-state-icon">${icon}</div>
            <div class="empty-state-text">${title}</div>
            <div class="empty-state-subtext">${subtitle}</div>
        </div>
    `;
}

// Modal management
function createModal(title, content, footer = '') {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal">
            <div class="modal-header">
                <h3 class="modal-title">${title}</h3>
                <button class="modal-close" onclick="closeModal(this)">×</button>
            </div>
            <div class="modal-body">
                ${content}
            </div>
            ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
        </div>
    `;

    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            closeModal(overlay);
        }
    });

    document.body.appendChild(overlay);
    return overlay;
}

function closeModal(element) {
    const overlay = element.closest('.modal-overlay');
    if (overlay) {
        overlay.remove();
    }
}

// Role checking utility
function requireRole(user, requiredRole) {
    if (user.role !== requiredRole) {
        showNotification('ليس لديك صلاحية للوصول إلى هذه الصفحة', 'error');
        setTimeout(() => {
            window.location.href = user.role === 'Admin' ? '/admin.html' : '/dashboard.html';
        }, 1500);
        return false;
    }
    return true;
}

// Loading state helper
function showLoading(container) {
    if (container.tagName === 'TBODY') {
        container.innerHTML = `
            <tr>
                <td colspan="10" class="text-center" style="padding: 2rem;">
                    <div class="spinner" style="margin: 0 auto;"></div>
                    <p style="margin-top: 1rem; color: var(--text-secondary);">جاري التحميل...</p>
                </td>
            </tr>
        `;
    } else {
        container.innerHTML = `
            <div style="text-align: center; padding: 2rem;">
                <div class="spinner" style="margin: 0 auto;"></div>
                <p style="margin-top: 1rem; color: var(--text-secondary);">جاري التحميل...</p>
            </div>
        `;
    }
}

// Error state helper
function showError(container, message) {
    if (container.tagName === 'TBODY') {
        container.innerHTML = `
            <tr>
                <td colspan="10" class="text-center" style="padding: 2rem; color: var(--danger);">
                    ❌ ${message}
                </td>
            </tr>
        `;
    } else {
        container.innerHTML = `
            <div style="text-align: center; padding: 2rem; color: var(--danger);">
                ❌ ${message}
            </div>
        `;
    }
}

// Empty state with custom message
function showEmpty(container, iconOrMessage = 'لا توجد بيانات', title = null, subtitle = null) {
    // If title is provided, use detailed empty state
    if (title !== null) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">${iconOrMessage}</div>
                <div class="empty-state-text">${title}</div>
                <div class="empty-state-subtext">${subtitle || ''}</div>
            </div>
        `;
    } else {
        // Simple empty state
        const message = iconOrMessage;
        if (container.tagName === 'TBODY') {
            container.innerHTML = `
                <tr>
                    <td colspan="10" class="text-center text-muted" style="padding: 2rem;">
                        ${message}
                    </td>
                </tr>
            `;
        } else {
            container.innerHTML = `
                <p class="text-muted" style="text-align: center; padding: 2rem;">
                    ${message}
                </p>
            `;
        }
    }
}

// Date/Time formatting utilities
function formatTime(timeString) {
    if (!timeString) return '-';
    return timeString.substring(0, 5); // HH:MM
}

function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function formatDateTime(dateTimeString) {
    if (!dateTimeString) return '-';
    const date = new Date(dateTimeString);
    return date.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function isOverdue(dateString) {
    if (!dateString) return false;
    const sessionDate = new Date(dateString);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return sessionDate < today;
}

// Copy to clipboard utility
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showNotification('تم النسخ إلى الحافظة!', 'success');
    }).catch(err => {
        console.error('فشل النسخ:', err);
        showNotification('فشل النسخ إلى الحافظة', 'error');
    });
}

// Add CSS animations for notifications
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }

    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);
