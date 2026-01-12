// Weekly Schedule JavaScript - الجدول الأسبوعي
let currentUser = null;
let allSchedules = [];

// تهيئة الصفحة
async function initWeeklySchedule() {
    currentUser = await requireAuth();
    if (!currentUser) return;

    // التحقق من أن المستخدم موظف
    if (currentUser.role !== 'Agent') {
        window.location.href = 'admin.html';
        return;
    }

    updateUserInfo();
    await loadWeeklySchedule();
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
// تحميل الجدول الأسبوعي
// ============================================

async function loadWeeklySchedule() {
    const container = document.getElementById('weekly-schedule-container');
    showLoading(container);

    try {
        // الحصول على جميع المجموعات
        const groups = await api.getGroups();

        if (groups.length === 0) {
            container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📚</div>
          <div class="empty-state-text">لا توجد مجموعات مسندة إليك</div>
          <div class="empty-state-subtext">سيتم عرض المجموعات هنا عندما يقوم المسؤول بتعيينها لك</div>
        </div>
      `;
            return;
        }

        // الحصول على جميع المواعيد لكل مجموعة
        const schedulesPromises = groups.map(group =>
            api.getGroupSchedules(group.id).then(schedules => ({
                group,
                schedules
            }))
        );

        const groupsWithSchedules = await Promise.all(schedulesPromises);

        // تنظيم المواعيد حسب اليوم
        const schedulesByDay = organizeSchedulesByDay(groupsWithSchedules);

        // عرض الجدول
        container.innerHTML = renderWeeklySchedule(schedulesByDay);

    } catch (error) {
        console.error('خطأ في تحميل الجدول الأسبوعي:', error);
        showError(container, 'فشل تحميل الجدول الأسبوعي');
    }
}

function organizeSchedulesByDay(groupsWithSchedules) {
    const days = {
        6: [], // السبت
        0: [], // الأحد
        1: [], // الإثنين
        2: [], // الثلاثاء
        3: [], // الأربعاء
        4: [], // الخميس
        5: []  // الجمعة
    };

    groupsWithSchedules.forEach(({ group, schedules }) => {
        schedules.forEach(schedule => {
            days[schedule.day_of_week].push({
                ...schedule,
                group_name: group.name,
                group_track: group.track,
                group_round: group.round,
                zoom_account_id: group.zoom_account_id
            });
        });
    });

    // ترتيب المواعيد في كل يوم حسب الوقت
    Object.keys(days).forEach(day => {
        days[day].sort((a, b) => a.start_time.localeCompare(b.start_time));
    });

    return days;
}

function renderWeeklySchedule(schedulesByDay) {
    const dayNames = {
        6: 'السبت',
        0: 'الأحد',
        1: 'الإثنين',
        2: 'الثلاثاء',
        3: 'الأربعاء',
        4: 'الخميس',
        5: 'الجمعة'
    };

    const dayIcons = {
        6: '🌙',
        0: '☀️',
        1: '🌟',
        2: '⭐',
        3: '💫',
        4: '✨',
        5: '🌙'
    };

    // ترتيب الأيام من السبت إلى الجمعة
    const orderedDays = [6, 0, 1, 2, 3, 4, 5];

    return orderedDays.map(day => {
        const daySchedules = schedulesByDay[day];
        const dayName = dayNames[day];
        const dayIcon = dayIcons[day];

        return `
      <div class="day-section animate-fade-in">
        <div class="day-header">
          <div class="day-name">
            <span>${dayIcon}</span>
            <span>${dayName}</span>
          </div>
          <div class="day-count">${daySchedules.length} ${daySchedules.length === 1 ? 'جلسة' : 'جلسات'}</div>
        </div>

        ${daySchedules.length === 0 ? `
          <div class="empty-day">
            لا توجد جلسات مجدولة في هذا اليوم
          </div>
        ` : `
          <div class="sessions-grid">
            ${daySchedules.map(schedule => renderSessionCard(schedule)).join('')}
          </div>
        `}
      </div>
    `;
    }).join('');
}

function renderSessionCard(schedule) {
    const sessionTypes = {
        'Instructor': { text: 'جلسة محاضر', badge: 'primary' },
        'Mentor': { text: 'جلسة تمرين', badge: 'info' }
    };

    const sessionType = sessionTypes[schedule.session_type];
    const timeRange = schedule.end_time
        ? `${formatTime(schedule.start_time)} - ${formatTime(schedule.end_time)}`
        : formatTime(schedule.start_time);

    return `
    <div class="session-card">
      <div class="session-time">
        <span>⏰</span>
        <span>${timeRange}</span>
      </div>

      <div class="session-group">${schedule.group_name}</div>

      <div class="session-details">
        <div style="display: flex; align-items: center; gap: var(--spacing-xs); flex-wrap: wrap;">
          <span class="badge badge-${sessionType.badge}">${sessionType.text}</span>
          ${schedule.zoom_account_id ? `
            <span class="badge badge-zoom">🎥 ${schedule.zoom_account_id}</span>
          ` : ''}
        </div>

        <div>
          <strong>المحاضر:</strong> ${schedule.host_name}
        </div>

        ${schedule.group_track ? `
          <div>
            <strong>المسار:</strong> ${schedule.group_track}${schedule.group_round ? ` - ${schedule.group_round}` : ''}
          </div>
        ` : ''}

        <div style="display: flex; gap: var(--spacing-xs); margin-top: var(--spacing-sm);">
          <button class="btn btn-primary btn-sm" onclick="copyToClipboard('${schedule.zoom_link}')" style="flex: 1;">
            📋 نسخ Zoom
          </button>
          <button class="btn btn-secondary btn-sm" onclick="window.open('${schedule.zoom_link}', '_blank')" style="flex: 1;">
            🚀 فتح
          </button>
        </div>

        ${schedule.session_type === 'Mentor' && schedule.registration_form_link ? `
          <button class="btn btn-secondary btn-sm" onclick="window.open('${schedule.registration_form_link}', '_blank')" style="width: 100%; margin-top: var(--spacing-xs);">
            📝 نموذج التمرين
          </button>
        ` : ''}
      </div>
    </div>
  `;
}

// تهيئة الصفحة عند التحميل
document.addEventListener('DOMContentLoaded', initWeeklySchedule);
