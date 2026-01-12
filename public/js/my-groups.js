// My Groups JavaScript - إدارة المجموعات للموظف
let currentUser = null;
let myGroups = [];

// تهيئة الصفحة
async function initMyGroups() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  // التحقق من أن المستخدم موظف
  if (currentUser.role !== 'Agent') {
    window.location.href = 'admin.html';
    return;
  }

  updateUserInfo();
  await loadMyGroups();
}

function updateUserInfo() {
  const avatar = document.getElementById('user-avatar');
  const name = document.getElementById('user-name');
  const role = document.getElementById('user-role');

  if (avatar) avatar.textContent = currentUser.username.charAt(0).toUpperCase();
  if (name) name.textContent = currentUser.username;
  if (role) role.textContent = 'وكيل';
}

// ============================================
// تحميل المجموعات
// ============================================

async function loadMyGroups() {
  const container = document.getElementById('groups-container');
  showLoading(container);

  try {
    myGroups = await api.getGroups();

    if (myGroups.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">📚</div>
          <div class="empty-state-text">لا توجد مجموعات مسندة إليك</div>
          <div class="empty-state-subtext">سيتم عرض المجموعات هنا عندما يقوم المسؤول بتعيينها لك</div>
        </div>
      `;
      return;
    }

    container.innerHTML = myGroups.map(group => renderGroupCard(group)).join('');

  } catch (error) {
    console.error('خطأ في تحميل المجموعات:', error);
    showError(container, 'فشل تحميل المجموعات');
  }
}

function renderGroupCard(group) {
  return `
    <div class="card" style="animation: fadeIn 0.3s ease-out;">
      <div class="card-header">
        <h3 style="margin: 0; font-size: var(--font-size-lg);">${group.name}</h3>
        <span class="badge badge-${group.is_active ? 'success' : 'danger'}">
          ${group.is_active ? 'نشط' : 'منتهي'}
        </span>
      </div>
      
      <div class="card-body">
        <div style="display: flex; flex-direction: column; gap: var(--spacing-sm); margin-bottom: var(--spacing-lg);">
          <div style="display: flex; align-items: center; gap: var(--spacing-sm);">
            <span style="opacity: 0.7;">📚</span>
            <span><strong>المسار:</strong> ${group.track}</span>
          </div>
          
          ${group.round ? `
            <div style="display: flex; align-items: center; gap: var(--spacing-sm);">
              <span style="opacity: 0.7;">🔄</span>
              <span><strong>الدورة:</strong> ${group.round}</span>
            </div>
          ` : ''}
          
          <div style="display: flex; align-items: center; gap: var(--spacing-sm);">
            <span style="opacity: 0.7;">💻</span>
            <span><strong>النظام:</strong> ${group.system_type === 'Online' ? 'أونلاين' : 'حضوري'}</span>
          </div>
          
          ${group.zoom_account_id ? `
            <div style="display: flex; align-items: center; gap: var(--spacing-sm);">
              <span style="opacity: 0.7;">🎥</span>
              <span><strong>حساب Zoom:</strong> <span class="badge badge-zoom">${group.zoom_account_id}</span></span>
            </div>
          ` : ''}
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: var(--spacing-xs); margin-bottom: var(--spacing-md);">
          ${group.whatsapp_link ? `
            <button class="btn btn-secondary btn-sm" onclick="window.open('${group.whatsapp_link}', '_blank')" title="فتح WhatsApp">
              💬 واتساب
            </button>
          ` : ''}
          ${group.drive_link ? `
            <button class="btn btn-secondary btn-sm" onclick="window.open('${group.drive_link}', '_blank')" title="فتح Drive">
              📁 Drive
            </button>
          ` : ''}
          ${group.classroom_link ? `
            <button class="btn btn-secondary btn-sm" onclick="window.open('${group.classroom_link}', '_blank')" title="فتح Classroom">
              🎓 Classroom
            </button>
          ` : ''}
        </div>

        <div style="display: flex; gap: var(--spacing-sm); margin-top: var(--spacing-md); padding-top: var(--spacing-md); border-top: 1px solid var(--border-color);">
          <button class="btn btn-primary btn-sm" onclick="openEditGroupModal(${group.id})" style="flex: 1;">
            ✏️ تعديل المعلومات
          </button>
          <button class="btn btn-secondary btn-sm" onclick="openSchedulesModal(${group.id})" style="flex: 1;">
            📅 إدارة المواعيد
          </button>
        </div>
      </div>
    </div>
  `;
}

// ============================================
// تعديل معلومات المجموعة
// ============================================

async function openEditGroupModal(groupId) {
  const group = myGroups.find(g => g.id === groupId);
  if (!group) return;

  const modalContent = `
    <form id="edit-group-form">
      <div class="form-group">
        <label for="group-name" class="form-label">اسم المجموعة *</label>
        <input type="text" id="group-name" class="form-input" value="${group.name}" required>
      </div>

      <div class="grid grid-2">
        <div class="form-group">
          <label for="group-track" class="form-label">المسار *</label>
          <input type="text" id="group-track" class="form-input" value="${group.track}" required>
        </div>

        <div class="form-group">
          <label for="group-round" class="form-label">الدورة</label>
          <input type="text" id="group-round" class="form-input" value="${group.round || ''}">
        </div>
      </div>

      <div class="grid grid-2">
        <div class="form-group">
          <label for="group-system" class="form-label">نوع النظام *</label>
          <select id="group-system" class="form-select" required>
            <option value="Online" ${group.system_type === 'Online' ? 'selected' : ''}>أونلاين</option>
            <option value="Offline" ${group.system_type === 'Offline' ? 'selected' : ''}>حضوري</option>
          </select>
        </div>

        <div class="form-group">
          <label for="group-zoom-account" class="form-label">حساب Zoom</label>
          <input type="text" id="group-zoom-account" class="form-input" value="${group.zoom_account_id || ''}" placeholder="مثال: FMR111">
        </div>
      </div>

      <div class="form-group">
        <label for="group-whatsapp" class="form-label">رابط واتساب</label>
        <input type="url" id="group-whatsapp" class="form-input" value="${group.whatsapp_link || ''}" placeholder="https://wa.me/group/...">
      </div>

      <div class="form-group">
        <label for="group-drive" class="form-label">رابط Google Drive</label>
        <input type="url" id="group-drive" class="form-input" value="${group.drive_link || ''}" placeholder="https://drive.google.com/...">
      </div>

      <div class="form-group">
        <label for="group-classroom" class="form-label">رابط Google Classroom</label>
        <input type="url" id="group-classroom" class="form-input" value="${group.classroom_link || ''}" placeholder="https://classroom.google.com/...">
      </div>
    </form>
  `;

  const modalFooter = `
    <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
    <button type="button" class="btn btn-primary" onclick="saveGroupChanges(${groupId})">
      💾 حفظ التغييرات
    </button>
  `;

  createModal(`تعديل: ${group.name}`, modalContent, modalFooter);
}

async function saveGroupChanges(groupId) {
  const formData = {
    name: document.getElementById('group-name').value.trim(),
    track: document.getElementById('group-track').value.trim(),
    round: document.getElementById('group-round').value.trim(),
    system_type: document.getElementById('group-system').value,
    zoom_account_id: document.getElementById('group-zoom-account').value.trim() || null,
    whatsapp_link: document.getElementById('group-whatsapp').value.trim(),
    drive_link: document.getElementById('group-drive').value.trim(),
    classroom_link: document.getElementById('group-classroom').value.trim(),
    is_active: myGroups.find(g => g.id === groupId).is_active,
    agent_id: currentUser.id
  };

  if (!formData.name || !formData.track || !formData.system_type) {
    showNotification('الرجاء ملء جميع الحقول المطلوبة', 'error');
    return;
  }

  try {
    await api.updateGroup(groupId, formData);
    showNotification('تم حفظ التغييرات بنجاح!', 'success');
    closeModal(document.getElementById('edit-group-form'));
    await loadMyGroups();
  } catch (error) {
    console.error('خطأ في حفظ التغييرات:', error);
    showNotification('فشل حفظ التغييرات', 'error');
  }
}

// ============================================
// إدارة المواعيد
// ============================================

async function openSchedulesModal(groupId) {
  const group = myGroups.find(g => g.id === groupId);
  if (!group) return;

  try {
    const schedules = await api.getGroupSchedules(groupId);

    const modalContent = `
      <div style="margin-bottom: var(--spacing-lg);">
        <button class="btn btn-primary btn-sm" onclick="openAddScheduleModal(${groupId})">
          ➕ إضافة موعد جديد
        </button>
      </div>

      <div id="schedules-list">
        ${schedules.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-icon">📅</div>
            <div class="empty-state-text">لا توجد مواعيد محددة</div>
            <div class="empty-state-subtext">أضف موعداً لبدء ظهور المهام تلقائياً</div>
          </div>
        ` : schedules.map(schedule => renderScheduleItem(schedule, groupId)).join('')}
      </div>
    `;

    const modalFooter = `
      <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إغلاق</button>
    `;

    createModal(`📅 مواعيد: ${group.name}`, modalContent, modalFooter);
  } catch (error) {
    console.error('خطأ في تحميل المواعيد:', error);
    showNotification('فشل تحميل المواعيد', 'error');
  }
}

function renderScheduleItem(schedule, groupId) {
  const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const sessionTypes = {
    'Instructor': 'جلسة محاضر',
    'Mentor': 'جلسة تمرين'
  };

  return `
    <div class="session-item" style="margin-bottom: var(--spacing-md);">
      <div style="display: flex; justify-content: space-between; align-items: start;">
        <div style="flex: 1;">
          <div style="display: flex; align-items: center; gap: var(--spacing-md); margin-bottom: var(--spacing-sm);">
            <span class="badge badge-${schedule.session_type === 'Mentor' ? 'info' : 'primary'}">
              ${sessionTypes[schedule.session_type]}
            </span>
            <strong style="font-size: var(--font-size-lg);">${days[schedule.day_of_week]}</strong>
            <span style="font-size: var(--font-size-lg); color: var(--text-primary);">
              ⏰ ${formatTime(schedule.start_time)}${schedule.end_time ? ` - ${formatTime(schedule.end_time)}` : ''}
            </span>
          </div>
          
          <div style="font-size: var(--font-size-sm); color: var(--text-secondary); margin-bottom: var(--spacing-xs);">
            <strong>المحاضر:</strong> ${schedule.host_name}
          </div>
          
          ${schedule.zoom_link ? `
            <div style="font-size: var(--font-size-sm); color: var(--text-secondary); margin-bottom: var(--spacing-xs);">
              <strong>رابط Zoom:</strong> 
              <a href="${schedule.zoom_link}" target="_blank" style="color: #667eea; text-decoration: underline;">
                ${schedule.zoom_link.substring(0, 40)}...
              </a>
            </div>
          ` : ''}
          
          ${schedule.registration_form_link ? `
            <div style="font-size: var(--font-size-sm); color: var(--text-secondary);">
              <strong>نموذج التسجيل:</strong> 
              <a href="${schedule.registration_form_link}" target="_blank" style="color: #667eea; text-decoration: underline;">
                فتح النموذج
              </a>
            </div>
          ` : ''}
        </div>
        
        <div class="action-buttons">
          <button class="btn btn-secondary btn-sm" onclick="openEditScheduleModal(${schedule.id}, ${groupId})" title="تعديل">
            ✏️
          </button>
          <button class="btn btn-danger btn-sm" onclick="deleteSchedule(${schedule.id}, ${groupId})" title="حذف">
            🗑️
          </button>
        </div>
      </div>
    </div>
  `;
}

// ============================================
// إضافة موعد جديد
// ============================================

async function openAddScheduleModal(groupId) {
  const modalContent = `
    <form id="add-schedule-form">
      <div class="form-group">
        <label class="form-label">الأيام * (اختر يوم أو أكثر)</label>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--spacing-sm); padding: var(--spacing-md); background: var(--bg-tertiary); border-radius: var(--radius-md);">
          <label class="form-checkbox">
            <input type="checkbox" name="schedule-days" value="0">
            <span>الأحد</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="schedule-days" value="1">
            <span>الإثنين</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="schedule-days" value="2">
            <span>الثلاثاء</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="schedule-days" value="3">
            <span>الأربعاء</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="schedule-days" value="4">
            <span>الخميس</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="schedule-days" value="5">
            <span>الجمعة</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="schedule-days" value="6">
            <span>السبت</span>
          </label>
        </div>
      </div>

      <div class="form-group">
        <label for="schedule-type" class="form-label">نوع الجلسة *</label>
        <select id="schedule-type" class="form-select" required>
          <option value="Instructor">جلسة محاضر</option>
          <option value="Mentor">جلسة تمرين</option>
        </select>
      </div>

      <div class="grid grid-2">
        <div class="form-group">
          <label for="schedule-start-time" class="form-label">وقت البداية *</label>
          <input type="time" id="schedule-start-time" class="form-input" required>
        </div>

        <div class="form-group">
          <label for="schedule-end-time" class="form-label">وقت النهاية</label>
          <input type="time" id="schedule-end-time" class="form-input">
          <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
            اختياري - مدة الجلسة
          </small>
        </div>
      </div>

      <div class="form-group">
        <label for="schedule-zoom-account" class="form-label">Zoom Account ID *</label>
        <input type="text" id="schedule-zoom-account" class="form-input" placeholder="FMR111" required>
        <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
          مثال: FMR111, FMR65, FMR42
        </small>
      </div>

      <div class="form-group">
        <label for="schedule-host" class="form-label">اسم المحاضر/المعيد *</label>
        <input type="text" id="schedule-host" class="form-input" placeholder="مثال: د. أحمد حسن" required>
      </div>

      <div class="form-group">
        <label for="schedule-zoom" class="form-label">رابط Zoom *</label>
        <input type="url" id="schedule-zoom" class="form-input" placeholder="https://zoom.us/j/..." required>
      </div>

      <div class="form-group">
        <label for="schedule-form" class="form-label">رابط نموذج التسجيل (اختياري)</label>
        <input type="url" id="schedule-form" class="form-input" placeholder="https://forms.gle/...">
        <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
          يُستخدم عادة لجلسات التمرين
        </small>
      </div>
    </form>
  `;

  const modalFooter = `
    <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
    <button type="button" class="btn btn-primary" onclick="saveNewSchedule(${groupId})">
      ➕ إضافة الموعد
    </button>
  `;

  createModal('➕ إضافة موعد جديد', modalContent, modalFooter);
}

async function saveNewSchedule(groupId) {
  // الحصول على الأيام المحددة
  const selectedDays = Array.from(document.querySelectorAll('input[name="schedule-days"]:checked'))
    .map(cb => parseInt(cb.value));

  if (selectedDays.length === 0) {
    showNotification('الرجاء اختيار يوم واحد على الأقل', 'error');
    return;
  }

  const startTime = document.getElementById('schedule-start-time').value;
  const endTime = document.getElementById('schedule-end-time').value || null;
  const sessionType = document.getElementById('schedule-type').value;
  const zoomAccountId = document.getElementById('schedule-zoom-account').value.trim();
  const hostName = document.getElementById('schedule-host').value.trim();
  const zoomLink = document.getElementById('schedule-zoom').value.trim();
  const registrationFormLink = document.getElementById('schedule-form').value.trim() || null;

  if (!startTime || !zoomAccountId || !hostName || !zoomLink) {
    showNotification('الرجاء ملء جميع الحقول المطلوبة', 'error');
    return;
  }

  // فحص التعارض لكل يوم محدد
  if (zoomAccountId && endTime) {
    for (const day of selectedDays) {
      const canProceed = await checkZoomConflict(zoomAccountId, day, startTime, endTime);
      if (!canProceed) {
        return; // المستخدم ألغى العملية
      }
    }
  }

  try {
    // إنشاء موعد لكل يوم محدد
    const promises = selectedDays.map(day => {
      const formData = {
        group_id: groupId,
        day_of_week: day,
        start_time: startTime,
        end_time: endTime,
        session_type: sessionType,
        zoom_account_id: zoomAccountId,
        host_name: hostName,
        zoom_link: zoomLink,
        registration_form_link: registrationFormLink
      };
      return api.createSchedule(formData);
    });

    await Promise.all(promises);

    const daysText = selectedDays.length === 1 ? 'الموعد' : `${selectedDays.length} مواعيد`;
    showNotification(`تم إضافة ${daysText} بنجاح!`, 'success');
    closeModal(document.getElementById('add-schedule-form'));
    await openSchedulesModal(groupId);
  } catch (error) {
    console.error('خطأ في إضافة الموعد:', error);
    showNotification('فشل إضافة الموعد', 'error');
  }
}

// ============================================
// تعديل موعد
// ============================================

async function openEditScheduleModal(scheduleId, groupId) {
  try {
    const schedules = await api.getGroupSchedules(groupId);
    const schedule = schedules.find(s => s.id === scheduleId);
    if (!schedule) return;

    const modalContent = `
      <form id="edit-schedule-form">
        <div class="grid grid-2">
          <div class="form-group">
            <label for="schedule-day" class="form-label">اليوم *</label>
            <select id="schedule-day" class="form-select" required>
              <option value="0" ${schedule.day_of_week === 0 ? 'selected' : ''}>الأحد</option>
              <option value="1" ${schedule.day_of_week === 1 ? 'selected' : ''}>الإثنين</option>
              <option value="2" ${schedule.day_of_week === 2 ? 'selected' : ''}>الثلاثاء</option>
              <option value="3" ${schedule.day_of_week === 3 ? 'selected' : ''}>الأربعاء</option>
              <option value="4" ${schedule.day_of_week === 4 ? 'selected' : ''}>الخميس</option>
              <option value="5" ${schedule.day_of_week === 5 ? 'selected' : ''}>الجمعة</option>
              <option value="6" ${schedule.day_of_week === 6 ? 'selected' : ''}>السبت</option>
            </select>
          </div>

          <div class="form-group">
            <label for="schedule-type" class="form-label">نوع الجلسة *</label>
            <select id="schedule-type" class="form-select" required>
              <option value="Instructor" ${schedule.session_type === 'Instructor' ? 'selected' : ''}>جلسة محاضر</option>
              <option value="Mentor" ${schedule.session_type === 'Mentor' ? 'selected' : ''}>جلسة تمرين</option>
            </select>
          </div>
        </div>

        <div class="grid grid-2">
          <div class="form-group">
            <label for="schedule-start-time" class="form-label">وقت البداية *</label>
            <input type="time" id="schedule-start-time" class="form-input" value="${schedule.start_time}" required>
          </div>

          <div class="form-group">
            <label for="schedule-end-time" class="form-label">وقت النهاية</label>
            <input type="time" id="schedule-end-time" class="form-input" value="${schedule.end_time || ''}">
            <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
              اختياري - مدة الجلسة
            </small>
          </div>
        </div>

        <div class="form-group">
          <label for="schedule-zoom-account" class="form-label">Zoom Account ID *</label>
          <input type="text" id="schedule-zoom-account" class="form-input" value="${schedule.zoom_account_id || ''}" placeholder="FMR111" required>
          <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
            مثال: FMR111, FMR65, FMR42
          </small>
        </div>

        <div class="form-group">
          <label for="schedule-host" class="form-label">اسم المحاضر/المعيد *</label>
          <input type="text" id="schedule-host" class="form-input" value="${schedule.host_name}" required>
        </div>

        <div class="form-group">
          <label for="schedule-zoom" class="form-label">رابط Zoom *</label>
          <input type="url" id="schedule-zoom" class="form-input" value="${schedule.zoom_link}" required>
        </div>

        <div class="form-group">
          <label for="schedule-form" class="form-label">رابط نموذج التسجيل (اختياري)</label>
          <input type="url" id="schedule-form" class="form-input" value="${schedule.registration_form_link || ''}">
        </div>
      </form>
    `;

    const modalFooter = `
      <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
      <button type="button" class="btn btn-primary" onclick="saveScheduleChanges(${scheduleId}, ${groupId})">
        💾 حفظ التغييرات
      </button>
    `;

    createModal('✏️ تعديل الموعد', modalContent, modalFooter);
  } catch (error) {
    console.error('خطأ في تحميل بيانات الموعد:', error);
    showNotification('فشل تحميل بيانات الموعد', 'error');
  }
}

async function saveScheduleChanges(scheduleId, groupId) {
  const formData = {
    day_of_week: parseInt(document.getElementById('schedule-day').value),
    start_time: document.getElementById('schedule-start-time').value,
    end_time: document.getElementById('schedule-end-time').value || null,
    session_type: document.getElementById('schedule-type').value,
    zoom_account_id: document.getElementById('schedule-zoom-account').value.trim(),
    host_name: document.getElementById('schedule-host').value.trim(),
    zoom_link: document.getElementById('schedule-zoom').value.trim(),
    registration_form_link: document.getElementById('schedule-form').value.trim() || null
  };

  if (!formData.start_time || !formData.zoom_account_id || !formData.host_name || !formData.zoom_link) {
    showNotification('Please fill in all required fields', 'error');
    return;
  }

  // فحص التعارض (مع استثناء الموعد الحالي)
  if (formData.zoom_account_id && formData.end_time) {
    const canProceed = await checkZoomConflict(
      formData.zoom_account_id,
      formData.day_of_week,
      formData.start_time,
      formData.end_time,
      scheduleId // استثناء الموعد الحالي من الفحص
    );
    if (!canProceed) {
      return; // المستخدم ألغى العملية
    }
  }

  try {
    await api.updateSchedule(scheduleId, formData);
    showNotification('تم حفظ التغييرات بنجاح!', 'success');
    closeModal(document.getElementById('edit-schedule-form'));
    await openSchedulesModal(groupId);
  } catch (error) {
    console.error('خطأ في حفظ التغييرات:', error);
    showNotification('فشل حفظ التغييرات', 'error');
  }
}

// ============================================
// حذف موعد
// ============================================

async function deleteSchedule(scheduleId, groupId) {
  if (!confirm('هل أنت متأكد من حذف هذا الموعد؟\n\nسيؤدي ذلك إلى إيقاف ظهور المهام التلقائية لهذا الموعد.')) {
    return;
  }

  try {
    await api.deleteSchedule(scheduleId);
    showNotification('تم حذف الموعد بنجاح!', 'success');
    await openSchedulesModal(groupId);
  } catch (error) {
    console.error('خطأ في حذف الموعد:', error);
    showNotification('فشل حذف الموعد', 'error');
  }
}

// تهيئة الصفحة عند التحميل
document.addEventListener('DOMContentLoaded', initMyGroups);
