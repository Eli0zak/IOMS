// Dashboard JavaScript - النسخة العربية
let currentUser = null;

// تهيئة لوحة التحكم
async function initDashboard() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  // تحديث معلومات المستخدم في شريط التنقل
  updateUserInfo();

  // تحميل جميع بيانات لوحة التحكم
  await Promise.all([
    loadAdminTasks(),
    loadTodaySessions(),
    loadPendingClosures(),
    loadActivityHistory()
  ]);

  // إعداد التحديث التلقائي كل 30 ثانية
  setInterval(async () => {
    await Promise.all([
      loadAdminTasks(),
      loadTodaySessions(),
      loadPendingClosures(),
      loadActivityHistory()
    ]);
  }, 30000);
}

function updateUserInfo() {
  const avatar = document.getElementById('user-avatar');
  const name = document.getElementById('user-name');
  const role = document.getElementById('user-role');

  if (avatar) avatar.textContent = currentUser.username.charAt(0).toUpperCase();
  if (name) name.textContent = currentUser.username;
  if (role) role.textContent = currentUser.role === 'Admin' ? 'مسؤول' : 'وكيل';
}

// ============================================
// المنطقة أ: المهام الإدارية
// ============================================

async function loadAdminTasks() {
  const container = document.getElementById('admin-tasks-container');
  const countBadge = document.getElementById('admin-tasks-count');

  try {
    const tasks = await api.getTasks();
    const pendingTasks = tasks.filter(t => !t.is_completed);

    if (countBadge) {
      countBadge.textContent = pendingTasks.length;
    }

    if (tasks.length === 0) {
      showEmpty(container, '✅', 'كل شيء على ما يرام!', 'لا توجد مهام مخصصة في الوقت الحالي');
      return;
    }

    container.innerHTML = tasks.map(task => renderTaskItem(task)).join('');

  } catch (error) {
    console.error('خطأ في تحميل المهام الإدارية:', error);
    showError(container, 'فشل تحميل المهام الإدارية');
  }
}

function renderTaskItem(task) {
  const priorityClass = task.priority.toLowerCase();
  const isCompleted = task.is_completed;
  const priorityText = {
    'High': 'عالية',
    'Medium': 'متوسطة',
    'Low': 'منخفضة'
  }[task.priority] || task.priority;

  return `
    <div class="task-item ${isCompleted ? 'completed' : ''}" data-task-id="${task.id}">
      <div class="task-checkbox ${isCompleted ? 'checked' : ''}" onclick="toggleTask(${task.id}, ${isCompleted})">
      </div>
      <div class="task-content">
        <div class="task-description">${task.description}</div>
        <div class="task-meta">
          <span class="task-priority">
            <span class="priority-dot ${priorityClass}"></span>
            ${priorityText}
          </span>
          <span>•</span>
          <span>تم التعيين بواسطة ${task.created_by_name}</span>
          <span>•</span>
          <span>${formatDateTime(task.created_at)}</span>
        </div>
      </div>
    </div>
  `;
}

async function toggleTask(taskId, isCompleted) {
  if (isCompleted) return; // لا يمكن إلغاء إكمال المهمة

  try {
    await api.completeTask(taskId);
    showNotification('تم إكمال المهمة!', 'success');
    await loadAdminTasks();
  } catch (error) {
    console.error('خطأ في إكمال المهمة:', error);
    showNotification('فشل إكمال المهمة', 'error');
  }
}

// ============================================
// المنطقة ب: عمليات اليوم
// ============================================

async function loadTodaySessions() {
  const container = document.getElementById('today-sessions-container');
  const countBadge = document.getElementById('today-sessions-count');

  try {
    const sessions = await api.getTodaySessions();

    if (countBadge) {
      countBadge.textContent = sessions.length;
    }

    if (sessions.length === 0) {
      showEmpty(container, '🌙', 'لا توجد جلسات اليوم', 'استمتع بيومك!');
      return;
    }

    container.innerHTML = sessions.map(session => renderTodaySession(session)).join('');

  } catch (error) {
    console.error('خطأ في تحميل جلسات اليوم:', error);
    showError(container, 'فشل تحميل جلسات اليوم');
  }
}

function renderTodaySession(session) {
  const isPractice = session.session_type === 'Mentor';
  const sessionTypeText = isPractice ? 'جلسة تمرين' : 'جلسة محاضر';

  return `
    <div class="session-item">
      <div class="session-header">
        <div class="session-info">
          <h4>${session.group_name}</h4>
          <div class="session-details">
            <span class="session-detail">
              <span>🕐</span>
              ${formatTime(session.start_time)}
            </span>
            <span class="session-detail">
              <span>👤</span>
              ${session.host_name}
            </span>
            <span class="session-detail">
              <span class="badge badge-${isPractice ? 'info' : 'primary'}">${sessionTypeText}</span>
            </span>
            ${session.zoom_account_id ? `
              <span class="session-detail">
                <span class="badge badge-zoom">🎥 Zoom: ${session.zoom_account_id}</span>
              </span>
            ` : ''}
          </div>
        </div>
      </div>

      <div class="session-actions">
        <button class="btn btn-primary btn-sm" onclick="copyToClipboard('${session.zoom_link}')">
          📋 نسخ رابط Zoom
        </button>
        ${isPractice && session.registration_form_link ? `
          <button class="btn btn-secondary btn-sm" onclick="window.open('${session.registration_form_link}', '_blank')">
            📝 نموذج التمرين
          </button>
        ` : ''}
        <button class="btn btn-secondary btn-sm" onclick="window.open('${session.zoom_link}', '_blank')">
          🚀 فتح Zoom
        </button>
      </div>

      ${isPractice ? `
        <div class="session-alert">
          ⚠️ تذكر التحقق من إرسال رابط التمرين!
        </div>
      ` : ''}
    </div>
  `;
}

// ============================================
// المنطقة ج: الإغلاقات المعلقة
// ============================================

async function loadPendingClosures() {
  const container = document.getElementById('pending-closures-list');
  const countBadge = document.getElementById('pending-count');

  if (!container) {
    console.error('Element pending-closures-list not found');
    return;
  }

  try {
    const pending = await api.getPendingClosures();

    if (countBadge) {
      countBadge.textContent = pending.length;
    }

    if (pending.length === 0) {
      container.innerHTML = `
        <div class="list-group-item text-center text-muted py-4">
          <div style="font-size: 3rem;">✨</div>
          <div class="fw-bold mt-2">تم الانتهاء من كل شيء!</div>
          <div class="small">لا توجد إغلاقات معلقة</div>
        </div>
      `;
    } else {
      container.innerHTML = pending.map(log => renderPendingClosure(log)).join('');
    }

  } catch (error) {
    console.error('Error loading pending closures:', error);
    if (container) {
      container.innerHTML = '<div class="list-group-item alert alert-danger">فشل تحميل الإغلاقات المعلقة</div>';
    }
  }
}
// تحميل سجل النشاطات (جلسات مغلقة)
let historyLogs = [];

async function loadActivityHistory() {
  const tableBody = document.getElementById('history-list');
  if (!tableBody) return; // قد لا يكون العنصر موجوداً في الصفحة الحالية

  tableBody.innerHTML = '<tr><td colspan="9" class="text-center py-4"><div class="spinner-border text-primary" role="status"></div><p class="mt-2 text-secondary">جاري تحميل السجل...</p></td></tr>';

  try {
    historyLogs = await api.getActivityHistory();

    if (historyLogs.length === 0) {
      tableBody.innerHTML = '<tr><td colspan="9" class="text-center py-4 text-muted">لا يوجد سجلات نشاط متاحة</td></tr>';
      return;
    }

    tableBody.innerHTML = historyLogs.map((log, index) => `
            <tr>
                <td>${formatDate(log.session_date)}</td>
                <td>
                    <div class="fw-bold">${log.group_name}</div>
                    <small class="text-muted">${log.agent_name || ''}</small>
                </td>
                <td>
                    <span class="badge bg-light text-dark border">${log.session_type === 'Instructor' ? 'محاضرة' : 'تمرين'}</span>
                </td>
                <td class="text-center fw-bold">${log.attendance_count || '-'}</td>
                <td class="text-center">${log.total_due_amount ? log.total_due_amount + ' ج.م' : '-'}</td>
                <td class="text-center">
                    <span class="mx-1" title="رفع الكشف">${log.checklist_uploaded ? '📄 ✅' : '📄 ❌'}</span>
                    <span class="mx-1" title="تواصل">${log.checklist_contacted ? '📞 ✅' : '📞 ❌'}</span>
                    <span class="mx-1" title="تمرين">${log.checklist_practice_sent ? '📝 ✅' : '📝 ❌'}</span>
                </td>
                <td class="text-truncate" style="max-width: 150px;" title="${log.notes || ''}">${log.notes || '-'}</td>
                <td class="text-muted small">${new Date(log.closed_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</td>
                <td class="text-center">
                    <button class="btn btn-sm btn-outline-primary" onclick="openEditHistoryModal(${log.id})" title="تعديل">
                        ✏️
                    </button>
                </td>
            </tr>
        `).join('');

  } catch (error) {
    console.error('Error loading activity history:', error);
    tableBody.innerHTML = '<tr><td colspan="9" class="text-center text-danger py-3">فشل تحميل السجل</td></tr>';
  }
}

function openEditHistoryModal(logId) {
  const log = historyLogs.find(l => l.id === logId);
  if (!log) return;

  const isPractice = log.session_type === 'Mentor';
  const modalContent = `
        <form id="edit-history-form">
            <div class="row mb-3">
                <div class="col-md-6">
                   <label class="form-label">الحضور</label>
                   <input type="number" class="form-control" name="attendance_count" value="${log.attendance_count || 0}" required>
                </div>
                <div class="col-md-6">
                   <label class="form-label">المستحقات (ج.م)</label>
                   <input type="number" class="form-control" name="total_due_amount" value="${log.total_due_amount || 0}" required>
                </div>
            </div>
            
            <div class="mb-3">
                <label class="form-label fw-bold">قائمة التحقق</label>
                <div class="form-check">
                    <input class="form-check-input" type="checkbox" name="checklist_uploaded" id="edit_check_uploaded" ${log.checklist_uploaded ? 'checked' : ''}>
                    <label class="form-check-label" for="edit_check_uploaded">تم رفع التسجيل</label>
                </div>
                <div class="form-check">
                    <input class="form-check-input" type="checkbox" name="checklist_contacted" id="edit_check_contacted" ${log.checklist_contacted ? 'checked' : ''}>
                    <label class="form-check-label" for="edit_check_contacted">تم التواصل مع الغياب</label>
                </div>
                ${isPractice ? `
                <div class="form-check">
                    <input class="form-check-input" type="checkbox" name="checklist_practice_sent" id="edit_check_practice" ${log.checklist_practice_sent ? 'checked' : ''}>
                    <label class="form-check-label" for="edit_check_practice">تم إرسال التمرين</label>
                </div>
                ` : ''}
            </div>

            <div class="mb-3">
                <label class="form-label">ملاحظات</label>
                <textarea class="form-control" name="notes" rows="2">${log.notes || ''}</textarea>
            </div>
        </form>
    `;

  const modalFooter = `
        <button class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
        <button class="btn btn-primary" onclick="updateClosedSession(${log.id}, ${isPractice})">حفظ التعديلات</button>
    `;

  createModal(`تعديل سجل: ${log.group_name} (${formatDate(log.session_date)})`, modalContent, modalFooter);
}

async function updateClosedSession(logId, isPractice) {
  const form = document.getElementById('edit-history-form');
  const formData = new FormData(form);
  const data = {
    attendance_count: parseInt(formData.get('attendance_count')),
    total_due_amount: parseFloat(formData.get('total_due_amount')),
    checklist_uploaded: formData.get('checklist_uploaded') === 'on',
    checklist_contacted: formData.get('checklist_contacted') === 'on',
    checklist_practice_sent: isPractice ? (formData.get('checklist_practice_sent') === 'on') : false,
    notes: formData.get('notes')
  };

  try {
    await api.updateDailyLog(logId, data);
    showNotification('تم تحديث السجل بنجاح', 'success');
    closeModal(form);
    await loadActivityHistory(); // Reload table
  } catch (error) {
    console.error('Update failed:', error);
    showNotification('فشل التحديث: ' + error.message, 'error');
  }
}

function formatDate(dateString) {
  const options = { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' };
  return new Date(dateString).toLocaleDateString('ar-EG', options);
}

function renderPendingClosure(log) {
  const overdue = isOverdue(log.session_date);
  const sessionTypeText = log.session_type === 'Mentor' ? 'تمرين' : 'محاضرة';
  const sessionTypeIcon = log.session_type === 'Mentor' ? '💪' : '📚';
  const trackIcon = log.track === 'Frontend' ? '🎨' : log.track === 'Backend' ? '⚙️' : '📱';

  // حساب عدد الأيام المتأخرة
  const today = new Date();
  const sessionDate = new Date(log.session_date);
  const diffTime = today - sessionDate;
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  return `
    <div class="pending-item ${overdue ? 'pending-item-overdue' : ''} animate-fade-in-up">
      <div class="pending-item-header">
        <div class="pending-item-info">
          <div class="pending-item-title">
            <span class="track-icon">${trackIcon}</span>
            <h4>${log.group_name}</h4>
            ${overdue ? `<span class="overdue-badge">⚠️ متأخر ${diffDays} ${diffDays === 1 ? 'يوم' : 'أيام'}</span>` : ''}
          </div>
          <div class="pending-item-meta">
            <span class="meta-item">
              <span class="meta-icon">📅</span>
              <span class="meta-text">${formatDate(log.session_date)}</span>
            </span>
            <span class="meta-item">
              <span class="meta-icon">${sessionTypeIcon}</span>
              <span class="meta-text">${sessionTypeText}</span>
            </span>
            ${log.track ? `
              <span class="meta-item">
                <span class="meta-icon">🎯</span>
                <span class="meta-text">${log.track}</span>
              </span>
            ` : ''}
            ${log.zoom_account_id ? `
              <span class="meta-item meta-item-zoom">
                <span class="meta-icon">📹</span>
                <span class="meta-text">Zoom ${log.zoom_account_id}</span>
              </span>
            ` : ''}
          </div>
        </div>
        <button class="btn btn-warning btn-close-session" onclick="openClosingModal(${log.id})">
          <span class="btn-icon">✅</span>
          <span class="btn-text">إغلاق الجلسة</span>
        </button>
      </div>
      ${overdue ? `
        <div class="pending-item-alert">
          <span class="alert-icon">⏰</span>
          <span class="alert-text">هذه الجلسة تحتاج إلى إغلاق عاجل!</span>
        </div>
      ` : ''}
    </div>
  `;
}

// ============================================
// نافذة الإغلاق
// ============================================

async function openClosingModal(logId) {
  try {
    const log = await api.getDailyLog(logId);
    const isPractice = log.session_type === 'Mentor';

    const modalContent = `
      <form id="closing-form" data-log-id="${logId}">
        <!-- قائمة التحقق الثنائية -->
        <div class="checklist-group">
          <h4 class="checklist-title">📋 قائمة تحقق الجلسة</h4>
          <div class="checklist-items">
            <div class="checklist-item">
              <input type="checkbox" id="check-uploaded" name="checklist_uploaded">
              <label for="check-uploaded">هل تم رفع التسجيل على Drive؟</label>
            </div>
            <div class="checklist-item">
              <input type="checkbox" id="check-contacted" name="checklist_contacted">
              <label for="check-contacted">هل تم الاتصال بالعملاء بخصوص الغياب؟</label>
            </div>
            ${isPractice ? `
              <div class="checklist-item">
                <input type="checkbox" id="check-practice" name="checklist_practice_sent">
                <label for="check-practice">هل تم إرسال رابط التمرين؟</label>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- الإحصائيات اليدوية -->
        <div class="stats-grid">
          <div class="stat-input-group">
            <label for="attendance-count">عدد الحضور *</label>
            <input 
              type="number" 
              id="attendance-count" 
              name="attendance_count" 
              min="0" 
              placeholder="0"
              required
            >
          </div>
          <div class="stat-input-group">
            <label for="total-due">إجمالي المستحقات (جنيه)</label>
            <input 
              type="number" 
              id="total-due" 
              name="total_due_amount" 
              min="0" 
              step="0.01" 
              placeholder="0.00"
            >
          </div>
        </div>

        <!-- الملاحظات الداخلية -->
        <div class="form-group">
          <label for="notes" class="form-label">الملاحظات الداخلية</label>
          <textarea 
            id="notes" 
            name="notes" 
            class="form-textarea" 
            placeholder="أضف أي ملاحظات تشغيلية أو مشاكل..."
          ></textarea>
        </div>
      </form>
    `;

    const modalFooter = `
      <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
      <button type="button" class="btn btn-success" onclick="submitClosing()">
        ✅ إغلاق الجلسة
      </button>
    `;

    createModal(
      `إغلاق جلسة: ${log.group_name} - ${formatDate(log.session_date)}`,
      modalContent,
      modalFooter
    );

  } catch (error) {
    console.error('خطأ في فتح نافذة الإغلاق:', error);
    showNotification('فشل تحميل تفاصيل الجلسة', 'error');
  }
}

async function submitClosing() {
  const form = document.getElementById('closing-form');
  const logId = form.dataset.logId;

  const formData = new FormData(form);
  const data = {
    attendance_count: parseInt(formData.get('attendance_count')),
    total_due_amount: parseFloat(formData.get('total_due_amount')) || 0,
    checklist_uploaded: formData.get('checklist_uploaded') === 'on',
    checklist_contacted: formData.get('checklist_contacted') === 'on',
    checklist_practice_sent: formData.get('checklist_practice_sent') === 'on',
    notes: formData.get('notes') || ''
  };

  // التحقق من الصحة
  if (isNaN(data.attendance_count) || data.attendance_count < 0) {
    showNotification('الرجاء إدخال عدد حضور صحيح', 'error');
    return;
  }

  try {
    await api.closeDailyLog(logId, data);
    showNotification('تم إغلاق الجلسة بنجاح!', 'success');
    closeModal(form);
    await loadPendingClosures();
  } catch (error) {
    console.error('خطأ في إغلاق الجلسة:', error);
    showNotification('فشل إغلاق الجلسة', 'error');
  }
}

// ============================================
// Helper Functions
// ============================================

function showEmpty(container, icon, title, message) {
  container.innerHTML = `
    <div class="empty-state">
      <div class="empty-state-icon">${icon}</div>
      <div class="empty-state-text">${title}</div>
      <div class="empty-state-subtext">${message}</div>
    </div>
  `;
}

function showError(container, message) {
  container.innerHTML = `
    <div class="error-state">
      <div class="error-icon">❌</div>
      <div class="error-text">${message}</div>
    </div>
  `;
}

function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type} animate-slide-in`;
  notification.textContent = message;

  document.body.appendChild(notification);

  // Remove after 3 seconds
  setTimeout(() => {
    notification.classList.add('animate-slide-out');
    notification.addEventListener('animationend', () => {
      notification.remove();
    });
  }, 3000);
}

function createModal(title, content, footer) {
  // Remove existing modal if any
  const existingModal = document.querySelector('.modal-overlay');
  if (existingModal) {
    existingModal.remove();
  }

  const modalHtml = `
    <div class="modal-overlay">
      <div class="modal animate-scale-in">
        <div class="modal-header">
          <h3 class="modal-title">${title}</h3>
          <button class="btn-icon" onclick="closeModal(this)">✕</button>
        </div>
        <div class="modal-body">
          ${content}
        </div>
        <div class="modal-footer">
          ${footer}
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHtml);

  // Add ESC key listener
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  }, { once: true });
}

function closeModal(element) {
  const modal = element ? element.closest('.modal-overlay') : document.querySelector('.modal-overlay');
  if (modal) {
    modal.remove();
  }
}

// تهيئة لوحة التحكم عند تحميل الصفحة
document.addEventListener('DOMContentLoaded', initDashboard);
