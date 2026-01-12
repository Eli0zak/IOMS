// Admin Panel JavaScript
let currentUser = null;
let groups = [];
let tasks = [];
let agents = [];

// Initialize admin panel
async function initAdmin() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  // Check if user is admin
  if (currentUser.role !== 'Admin') {
    window.location.href = 'dashboard.html';
    return;
  }

  updateUserInfo();
  await loadOverview();
}

function updateUserInfo() {
  const avatar = document.getElementById('user-avatar');
  const name = document.getElementById('user-name');
  const role = document.getElementById('user-role');

  if (avatar) avatar.textContent = currentUser.username.charAt(0).toUpperCase();
  if (name) name.textContent = currentUser.username;
  if (role) role.textContent = 'مسؤول';
}

// ============================================
// Tab Switching
// ============================================

function switchTab(tabName) {
  // Remove active class from all tabs
  document.querySelectorAll('.admin-tab').forEach(tab => {
    tab.classList.remove('active');
  });

  // Hide all tab panes
  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.add('hidden');
    pane.classList.remove('active');
  });

  // Activate selected tab
  const selectedTab = document.querySelector(`[data-tab="${tabName}"]`);
  if (selectedTab) {
    selectedTab.classList.add('active');
  }

  // Show selected pane
  const selectedPane = document.getElementById(`${tabName}-tab`);
  if (selectedPane) {
    selectedPane.classList.remove('hidden');
    selectedPane.classList.add('active');
  }

  // Load data for the selected tab
  switch (tabName) {
    case 'overview':
      loadOverview();
      break;
    case 'groups':
      loadGroups();
      break;
    case 'tasks':
      loadTasks();
      break;
    case 'reports':
      loadReports();
      break;
    case 'daily-reports':
      loadDailyReportsTab();
      break;
  }
}

// ============================================
// Overview Tab
// ============================================

async function loadOverview() {
  try {
    // Load stats
    groups = await api.getGroups();
    tasks = await api.getTasks();
    agents = await api.getAgents(); // تحميل قائمة الموظفين

    // Update stats
    document.getElementById('stat-total-groups').textContent = groups.filter(g => g.is_active).length;

    // Get unique agents
    const uniqueAgents = new Set(groups.map(g => g.agent_id).filter(id => id));
    document.getElementById('stat-total-agents').textContent = uniqueAgents.size;

    document.getElementById('stat-pending-tasks').textContent = tasks.filter(t => t.status === 'Pending').length;

    // Try to load daily logs, but don't fail if it doesn't work
    try {
      const dailyLogs = await api.getDailyLogs();
      const pendingClosures = dailyLogs.filter(log => log.status === 'Pending').length;
      document.getElementById('stat-pending-closures').textContent = pendingClosures;

      // Load today's sessions
      loadTodaySessions(dailyLogs);
    } catch (error) {
      console.warn('Daily logs not available:', error);
      document.getElementById('stat-pending-closures').textContent = '0';
      const container = document.getElementById('overview-today-sessions');
      if (container) {
        container.innerHTML = '<p class="text-muted">No sessions data available</p>';
      }
    }

  } catch (error) {
    console.error('Error loading overview:', error);
    showNotification('Failed to load overview', 'error');
  }
}

// دالة لتحديث الإحصائيات في Overview بدون إعادة تحميل كامل
async function updateOverviewStats() {
  try {
    tasks = await api.getTasks();
    const pendingTasksElement = document.getElementById('stat-pending-tasks');
    if (pendingTasksElement) {
      pendingTasksElement.textContent = tasks.filter(t => t.status === 'Pending').length;
    }
  } catch (error) {
    console.error('Error updating overview stats:', error);
  }
}

async function loadTodaySessions(dailyLogs = null) {
  const container = document.getElementById('overview-today-sessions');
  if (!container) return;

  try {
    if (!dailyLogs) {
      dailyLogs = await api.getDailyLogs();
    }

    const today = new Date().toISOString().split('T')[0];
    const todaySessions = dailyLogs.filter(log => log.session_date === today);

    if (todaySessions.length === 0) {
      container.innerHTML = '<p class="text-muted">No sessions scheduled for today</p>';
      return;
    }

    container.innerHTML = todaySessions.slice(0, 5).map(session => `
      <div style="padding: var(--spacing-sm); border-bottom: 1px solid var(--border-color);">
        <strong>${session.group_name || 'Unknown Group'}</strong><br>
        <small class="text-muted">${session.session_time} - ${session.session_type}</small>
      </div>
    `).join('');
  } catch (error) {
    container.innerHTML = '<p class="text-muted">No sessions data available</p>';
  }
}

// ============================================
// Groups Tab
// ============================================

async function loadGroups() {
  const tbody = document.getElementById('groups-table-body');
  showLoading(tbody);

  try {
    groups = await api.getGroups();

    if (groups.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No groups found</td></tr>';
      return;
    }

    tbody.innerHTML = groups.map(group => `
      <tr>
        <td><strong>${group.name}</strong></td>
        <td>${group.track}</td>
        <td>${group.round || '-'}</td>
        <td><span class="badge badge-${group.system_type === 'Online' ? 'primary' : 'info'}">${group.system_type}</span></td>
        <td>${group.agent_name || 'Unassigned'}</td>
        <td><span class="badge badge-${group.is_active ? 'success' : 'danger'}">${group.is_active ? 'Active' : 'Ended'}</span></td>
        <td>
          <div class="action-buttons">
            <button class="btn btn-primary btn-sm" onclick="openAdminSchedulesModal(${group.id})" title="إدارة المواعيد">
              📅
            </button>
            <button class="btn btn-secondary btn-sm" onclick="editGroup(${group.id})" title="Edit">
              ✏️
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteGroup(${group.id})" title="Delete">
              🗑️
            </button>
          </div>
        </td>
      </tr>
    `).join('');

  } catch (error) {
    console.error('Error loading groups:', error);
    showError(tbody, 'Failed to load groups');
  }
}

async function openGroupModal(groupId = null) {
  const group = groupId ? groups.find(g => g.id === groupId) : null;
  const isEdit = !!group;

  // Load agents for dropdown
  try {
    const users = await api.request('/users');
    agents = users.filter(u => u.role === 'Agent');
  } catch (error) {
    console.error('Error loading agents:', error);
  }

  const modalContent = `
    <form id="group-form">
      <div class="form-group">
        <label for="group-name" class="form-label">Group Name *</label>
        <input type="text" id="group-name" class="form-input" value="${group?.name || ''}" required>
      </div>

      <div class="grid grid-2">
        <div class="form-group">
          <label for="group-track" class="form-label">Track *</label>
          <input type="text" id="group-track" class="form-input" value="${group?.track || ''}" required>
        </div>

        <div class="form-group">
          <label for="group-round" class="form-label">Round</label>
          <input type="text" id="group-round" class="form-input" value="${group?.round || ''}">
        </div>
      </div>

      <div class="grid grid-2">
        <div class="form-group">
          <label for="group-system" class="form-label">System Type *</label>
          <select id="group-system" class="form-select" required>
            <option value="Online" ${group?.system_type === 'Online' ? 'selected' : ''}>Online</option>
            <option value="Offline" ${group?.system_type === 'Offline' ? 'selected' : ''}>Offline</option>
          </select>
        </div>

        <div class="form-group">
          <label for="group-agent" class="form-label">Assign to Agent</label>
          <select id="group-agent" class="form-select">
            <option value="">Unassigned</option>
            ${agents.map(agent => `
              <option value="${agent.id}" ${group?.agent_id === agent.id ? 'selected' : ''}>
                ${agent.username}
              </option>
            `).join('')}
          </select>
        </div>
      </div>

      <div class="form-group">
        <label for="group-zoom-account" class="form-label">Zoom Account ID</label>
        <input type="text" id="group-zoom-account" class="form-input" value="${group?.zoom_account_id || ''}" placeholder="e.g., FMR111">
      </div>

      <div class="form-group">
        <label for="group-whatsapp" class="form-label">WhatsApp Link</label>
        <input type="url" id="group-whatsapp" class="form-input" value="${group?.whatsapp_link || ''}" placeholder="https://wa.me/...">
      </div>

      <div class="form-group">
        <label for="group-drive" class="form-label">Google Drive Link</label>
        <input type="url" id="group-drive" class="form-input" value="${group?.drive_link || ''}" placeholder="https://drive.google.com/...">
      </div>

      <div class="form-group">
        <label for="group-classroom" class="form-label">Google Classroom Link</label>
        <input type="url" id="group-classroom" class="form-input" value="${group?.classroom_link || ''}" placeholder="https://classroom.google.com/...">
      </div>

      <div class="form-group">
        <label class="form-checkbox">
          <input type="checkbox" id="group-active" ${group?.is_active !== false ? 'checked' : ''}>
          <span>Active</span>
        </label>
      </div>
    </form>
  `;

  const modalFooter = `
    <button type="button" class="btn btn-secondary" onclick="closeModal(this)">Cancel</button>
    <button type="button" class="btn btn-primary" onclick="saveGroup(${groupId})">
      ${isEdit ? 'Update' : 'Create'} Group
    </button>
  `;

  createModal(isEdit ? 'Edit Group' : 'Create New Group', modalContent, modalFooter);
}

async function saveGroup(groupId = null) {
  const formData = {
    name: document.getElementById('group-name').value.trim(),
    track: document.getElementById('group-track').value.trim(),
    round: document.getElementById('group-round').value.trim(),
    system_type: document.getElementById('group-system').value,
    agent_id: document.getElementById('group-agent').value || null,
    zoom_account_id: document.getElementById('group-zoom-account').value.trim() || null,
    whatsapp_link: document.getElementById('group-whatsapp').value.trim(),
    drive_link: document.getElementById('group-drive').value.trim(),
    classroom_link: document.getElementById('group-classroom').value.trim(),
    is_active: document.getElementById('group-active').checked
  };

  if (!formData.name || !formData.track || !formData.system_type) {
    showNotification('Please fill in all required fields', 'error');
    return;
  }

  try {
    if (groupId) {
      await api.updateGroup(groupId, formData);
      showNotification('Group updated successfully!', 'success');
    } else {
      await api.createGroup(formData);
      showNotification('Group created successfully!', 'success');
    }

    closeModal(document.getElementById('group-form'));
    await loadGroups();
  } catch (error) {
    console.error('Error saving group:', error);
    showNotification('Failed to save group', 'error');
  }
}

function editGroup(groupId) {
  openGroupModal(groupId);
}

async function deleteGroup(groupId) {
  if (!confirm('Are you sure you want to delete this group?')) {
    return;
  }

  try {
    await api.deleteGroup(groupId);
    showNotification('Group deleted successfully!', 'success');
    await loadGroups();
  } catch (error) {
    console.error('Error deleting group:', error);
    showNotification('Failed to delete group', 'error');
  }
}

// ============================================
// Tasks Tab
// ============================================

async function loadTasks() {
  const tbody = document.getElementById('tasks-table-body');
  showLoading(tbody);

  try {
    tasks = await api.getTasks();

    if (tasks.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No tasks found</td></tr>';
      return;
    }

    tbody.innerHTML = tasks.map(task => `
      <tr>
        <td>${task.description}</td>
        <td>${task.agent_name || 'Unassigned'}</td>
        <td><span class="badge badge-${task.priority === 'High' ? 'danger' : task.priority === 'Medium' ? 'warning' : 'info'}">${task.priority}</span></td>
        <td><span class="badge badge-${task.status === 'Completed' ? 'success' : 'warning'}">${task.status}</span></td>
        <td>${new Date(task.created_at).toLocaleDateString()}</td>
        <td>
          <div class="action-buttons">
            <button class="btn btn-secondary btn-sm" onclick="editTask(${task.id})" title="Edit">
              ✏️
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteTask(${task.id})" title="Delete">
              🗑️
            </button>
          </div>
        </td>
      </tr>
    `).join('');

  } catch (error) {
    console.error('Error loading tasks:', error);
    showError(tbody, 'Failed to load tasks');
  }
}

async function openTaskModal(taskId = null) {
  const task = taskId ? tasks.find(t => t.id === taskId) : null;
  const isEdit = !!task;

  const modalContent = `
    <form id="task-form">
      <div class="form-group">
        <label for="task-description" class="form-label">Description *</label>
        <textarea id="task-description" class="form-input" rows="3" required>${task?.description || ''}</textarea>
      </div>

      <div class="grid grid-2">
        <div class="form-group">
          <label for="task-agent" class="form-label">Assign to Agent</label>
          <select id="task-agent" class="form-select">
            <option value="">Unassigned</option>
            ${agents.map(agent => `
              <option value="${agent.id}" ${task?.agent_id === agent.id ? 'selected' : ''}>
                ${agent.username}
              </option>
            `).join('')}
          </select>
        </div>

        <div class="form-group">
          <label for="task-priority" class="form-label">Priority *</label>
          <select id="task-priority" class="form-select" required>
            <option value="Low" ${task?.priority === 'Low' ? 'selected' : ''}>Low</option>
            <option value="Medium" ${task?.priority === 'Medium' ? 'selected' : ''}>Medium</option>
            <option value="High" ${task?.priority === 'High' ? 'selected' : ''}>High</option>
          </select>
        </div>
      </div>
    </form>
  `;

  const modalFooter = `
    <button type="button" class="btn btn-secondary" onclick="closeModal(this)">Cancel</button>
    <button type="button" class="btn btn-primary" onclick="saveTask(${taskId})">
      ${isEdit ? 'Update' : 'Create'} Task
    </button>
  `;

  createModal(isEdit ? 'Edit Task' : 'Create New Task', modalContent, modalFooter);
}

async function saveTask(taskId = null) {
  const formData = {
    description: document.getElementById('task-description').value.trim(),
    assigned_to: document.getElementById('task-agent').value || null,
    priority: document.getElementById('task-priority').value
  };

  if (!formData.description) {
    showNotification('Please enter a description', 'error');
    return;
  }

  try {
    if (taskId) {
      await api.updateTask(taskId, formData);
      showNotification('Task updated successfully!', 'success');
    } else {
      await api.createTask(formData);
      showNotification('Task created successfully!', 'success');
    }

    closeModal(document.getElementById('task-form'));
    await loadTasks();
    await updateOverviewStats(); // تحديث عدد المهام المعلقة
  } catch (error) {
    console.error('Error saving task:', error);
    showNotification('Failed to save task', 'error');
  }
}

function editTask(taskId) {
  openTaskModal(taskId);
}

async function deleteTask(taskId) {
  if (!confirm('Are you sure you want to delete this task?')) {
    return;
  }

  try {
    await api.deleteTask(taskId);
    showNotification('Task deleted successfully!', 'success');
    await loadTasks();
    await updateOverviewStats(); // تحديث عدد المهام المعلقة
  } catch (error) {
    console.error('Error deleting task:', error);
    showNotification('Failed to delete task', 'error');
  }
}

// ============================================
// Reports Tab
// ============================================

async function loadReports() {
  try {
    // Load all reports in parallel
    const [adherenceData, uploadLagData, financialData] = await Promise.all([
      api.getAdherenceReport(),
      api.getUploadLagReport(),
      api.getFinancialWatchlist()
    ]);

    // Render Adherence Report
    renderAdherenceReport(adherenceData);

    // Render Upload Lag Report
    renderUploadLagReport(uploadLagData);

    // Render Financial Watchlist
    renderFinancialWatchlist(financialData);

  } catch (error) {
    console.error('Error loading reports:', error);
    showNotification('فشل تحميل التقارير', 'error');
  }
}

// ============================================
// Report Rendering Functions
// ============================================

function renderAdherenceReport(data) {
  const container = document.getElementById('adherence-report');
  if (!container) return;

  if (!data || data.length === 0) {
    container.innerHTML = '<p class="text-muted">لا توجد بيانات متاحة</p>';
    return;
  }

  // Sort by adherence percentage (lowest first - needs attention)
  const sortedData = [...data].sort((a, b) => a.adherence_percentage - b.adherence_percentage);

  container.innerHTML = `
    <div style="max-height: 400px; overflow-y: auto;">
      ${sortedData.map(agent => {
    const percentage = agent.adherence_percentage || 0;
    const status = percentage >= 80 ? 'success' : percentage >= 60 ? 'warning' : 'danger';
    const icon = percentage >= 80 ? '✅' : percentage >= 60 ? '⚠️' : '❌';

    return `
          <div style="padding: var(--spacing-md); border-bottom: 1px solid var(--border-color);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--spacing-sm);">
              <strong>${agent.username}</strong>
              <span class="badge badge-${status}">${icon} ${percentage.toFixed(1)}%</span>
            </div>
            <div style="font-size: var(--font-size-sm); color: var(--text-secondary);">
              <span>مغلقة: ${agent.closed_count}</span> / 
              <span>إجمالي: ${agent.total_count}</span>
            </div>
            <div style="margin-top: var(--spacing-sm); background: var(--bg-tertiary); border-radius: var(--radius-sm); height: 8px; overflow: hidden;">
              <div style="width: ${percentage}%; height: 100%; background: var(--${status}); transition: width 0.3s ease;"></div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
}

function renderUploadLagReport(data) {
  const container = document.getElementById('upload-lag-report');
  if (!container) return;

  if (!data || data.length === 0) {
    container.innerHTML = '<p class="text-muted" style="color: var(--success);">✅ جميع الجلسات تم رفعها!</p>';
    return;
  }

  container.innerHTML = `
    <div style="max-height: 400px; overflow-y: auto;">
      <div style="margin-bottom: var(--spacing-md); padding: var(--spacing-sm); background: var(--warning-light, #fef3c7); border-radius: var(--radius-sm);">
        <strong style="color: var(--warning);">⚠️ ${data.length} جلسة لم يتم رفعها</strong>
      </div>
      ${data.map(item => {
    const sessionDate = new Date(item.session_date);
    const daysAgo = Math.floor((new Date() - sessionDate) / (1000 * 60 * 60 * 24));
    const urgency = daysAgo > 3 ? 'danger' : daysAgo > 1 ? 'warning' : 'info';

    return `
          <div style="padding: var(--spacing-md); border-bottom: 1px solid var(--border-color); border-right: 3px solid var(--${urgency});">
            <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: var(--spacing-xs);">
              <strong>${item.group_name}</strong>
              <span class="badge badge-${urgency}">${daysAgo} يوم</span>
            </div>
            <div style="font-size: var(--font-size-sm); color: var(--text-secondary);">
              <div>📚 ${item.track}</div>
              <div>📅 ${formatDate(item.session_date)} - ${item.session_type === 'Instructor' ? 'محاضر' : 'تمرين'}</div>
              <div>👤 ${item.agent_name}</div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
}

function renderFinancialWatchlist(data) {
  const container = document.getElementById('financial-report');
  if (!container) return;

  if (!data || data.length === 0) {
    container.innerHTML = '<p class="text-muted" style="color: var(--success);">✅ لا توجد مستحقات معلقة</p>';
    return;
  }

  // Calculate total
  const totalDue = data.reduce((sum, item) => sum + (item.total_due || 0), 0);

  container.innerHTML = `
    <div style="max-height: 400px; overflow-y: auto;">
      <div style="margin-bottom: var(--spacing-md); padding: var(--spacing-md); background: var(--danger-light, #fee2e2); border-radius: var(--radius-sm); text-align: center;">
        <div style="font-size: var(--font-size-sm); color: var(--text-secondary); margin-bottom: var(--spacing-xs);">إجمالي المستحقات</div>
        <div style="font-size: var(--font-size-xl); font-weight: bold; color: var(--danger);">
          ${totalDue.toLocaleString('ar-EG')} ريال
        </div>
      </div>
      ${data.map(item => {
    const amount = item.total_due || 0;
    const urgency = amount > 1000 ? 'danger' : amount > 500 ? 'warning' : 'info';

    return `
          <div style="padding: var(--spacing-md); border-bottom: 1px solid var(--border-color);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--spacing-sm);">
              <strong>${item.group_name}</strong>
              <span class="badge badge-${urgency}" style="font-size: var(--font-size-md);">
                ${amount.toLocaleString('ar-EG')} ريال
              </span>
            </div>
            <div style="font-size: var(--font-size-sm); color: var(--text-secondary);">
              <div>📚 ${item.track}${item.round ? ` - ${item.round}` : ''}</div>
              <div>👤 ${item.agent_name || 'غير مسند'}</div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
}

// ============================================
// Schedule Management for Admin
// ============================================

async function openAdminSchedulesModal(groupId) {
  const group = groups.find(g => g.id === groupId);
  if (!group) return;

  try {
    const schedules = await api.getGroupSchedules(groupId);

    const modalContent = `
      <div style="margin-bottom: var(--spacing-lg);">
        <button class="btn btn-primary btn-sm" onclick="openAdminAddScheduleModal(${groupId})">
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
        ` : schedules.map(schedule => renderAdminScheduleItem(schedule, groupId)).join('')}
      </div>
    `;

    const modalFooter = `
      <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إغلاق</button>
    `;

    createModal(`📅 مواعيد: ${group.name}`, modalContent, modalFooter);
  } catch (error) {
    console.error('خطأ في تحميل المواعيد:', error);
    showNotification('Failed to load schedules', 'error');
  }
}

function renderAdminScheduleItem(schedule, groupId) {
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
          <button class="btn btn-secondary btn-sm" onclick="openAdminEditScheduleModal(${schedule.id}, ${groupId})" title="تعديل">
            ✏️
          </button>
          <button class="btn btn-danger btn-sm" onclick="deleteAdminSchedule(${schedule.id}, ${groupId})" title="حذف">
            🗑️
          </button>
        </div>
      </div>
    </div>
  `;
}

async function openAdminAddScheduleModal(groupId) {
  const modalContent = `
    <form id="admin-add-schedule-form">
      <div class="form-group">
        <label class="form-label">الأيام * (اختر يوم أو أكثر)</label>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--spacing-sm); padding: var(--spacing-md); background: var(--bg-tertiary); border-radius: var(--radius-md);">
          <label class="form-checkbox">
            <input type="checkbox" name="admin-schedule-days" value="0">
            <span>الأحد</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="admin-schedule-days" value="1">
            <span>الإثنين</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="admin-schedule-days" value="2">
            <span>الثلاثاء</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="admin-schedule-days" value="3">
            <span>الأربعاء</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="admin-schedule-days" value="4">
            <span>الخميس</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="admin-schedule-days" value="5">
            <span>الجمعة</span>
          </label>
          <label class="form-checkbox">
            <input type="checkbox" name="admin-schedule-days" value="6">
            <span>السبت</span>
          </label>
        </div>
      </div>

      <div class="form-group">
        <label for="admin-schedule-type" class="form-label">نوع الجلسة *</label>
        <select id="admin-schedule-type" class="form-select" required>
          <option value="Instructor">جلسة محاضر</option>
          <option value="Mentor">جلسة تمرين</option>
        </select>
      </div>

      <div class="grid grid-2">
        <div class="form-group">
          <label for="admin-schedule-start-time" class="form-label">وقت البداية *</label>
          <input type="time" id="admin-schedule-start-time" class="form-input" required>
        </div>

        <div class="form-group">
          <label for="admin-schedule-end-time" class="form-label">وقت النهاية</label>
          <input type="time" id="admin-schedule-end-time" class="form-input">
          <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
            اختياري - مدة الجلسة
          </small>
        </div>
      </div>

      <div class="form-group">
        <label for="admin-schedule-zoom-account" class="form-label">Zoom Account ID *</label>
        <input type="text" id="admin-schedule-zoom-account" class="form-input" placeholder="FMR111" required>
        <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
          مثال: FMR111, FMR65, FMR42
        </small>
      </div>

      <div class="form-group">
        <label for="admin-schedule-host" class="form-label">اسم المحاضر/المعيد *</label>
        <input type="text" id="admin-schedule-host" class="form-input" placeholder="مثال: د. أحمد حسن" required>
      </div>

      <div class="form-group">
        <label for="admin-schedule-zoom" class="form-label">رابط Zoom *</label>
        <input type="url" id="admin-schedule-zoom" class="form-input" placeholder="https://zoom.us/j/..." required>
      </div>

      <div class="form-group">
        <label for="admin-schedule-form" class="form-label">رابط نموذج التسجيل (اختياري)</label>
        <input type="url" id="admin-schedule-form" class="form-input" placeholder="https://forms.gle/...">
        <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
          يُستخدم عادة لجلسات التمرين
        </small>
      </div>
    </form>
  `;

  const modalFooter = `
    <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
    <button type="button" class="btn btn-primary" onclick="saveAdminNewSchedule(${groupId})">
      ➕ إضافة الموعد
    </button>
  `;

  createModal('➕ إضافة موعد جديد', modalContent, modalFooter);
}

async function saveAdminNewSchedule(groupId) {
  const selectedDays = Array.from(document.querySelectorAll('input[name="admin-schedule-days"]:checked'))
    .map(cb => parseInt(cb.value));

  if (selectedDays.length === 0) {
    showNotification('الرجاء اختيار يوم واحد على الأقل', 'error');
    return;
  }

  const startTime = document.getElementById('admin-schedule-start-time').value;
  const endTime = document.getElementById('admin-schedule-end-time').value || null;
  const sessionType = document.getElementById('admin-schedule-type').value;
  const zoomAccountId = document.getElementById('admin-schedule-zoom-account').value.trim();
  const hostName = document.getElementById('admin-schedule-host').value.trim();
  const zoomLink = document.getElementById('admin-schedule-zoom').value.trim();
  const registrationFormLink = document.getElementById('admin-schedule-form').value.trim() || null;

  if (!startTime || !zoomAccountId || !hostName || !zoomLink) {
    showNotification('Please fill in all required fields', 'error');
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

    const daysText = selectedDays.length === 1 ? 'schedule' : `${selectedDays.length} schedules`;
    showNotification(`Added ${daysText} successfully!`, 'success');
    closeModal(document.getElementById('admin-add-schedule-form'));
    await openAdminSchedulesModal(groupId);
  } catch (error) {
    console.error('Error adding schedule:', error);
    showNotification('Failed to add schedule', 'error');
  }
}

async function openAdminEditScheduleModal(scheduleId, groupId) {
  try {
    const schedules = await api.getGroupSchedules(groupId);
    const schedule = schedules.find(s => s.id === scheduleId);
    if (!schedule) return;

    const modalContent = `
      <form id="admin-edit-schedule-form">
        <div class="grid grid-2">
          <div class="form-group">
            <label for="admin-schedule-day" class="form-label">اليوم *</label>
            <select id="admin-schedule-day" class="form-select" required>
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
            <label for="admin-schedule-type" class="form-label">نوع الجلسة *</label>
            <select id="admin-schedule-type" class="form-select" required>
              <option value="Instructor" ${schedule.session_type === 'Instructor' ? 'selected' : ''}>جلسة محاضر</option>
              <option value="Mentor" ${schedule.session_type === 'Mentor' ? 'selected' : ''}>جلسة تمرين</option>
            </select>
          </div>
        </div>

        <div class="grid grid-2">
          <div class="form-group">
            <label for="admin-schedule-start-time" class="form-label">وقت البداية *</label>
            <input type="time" id="admin-schedule-start-time" class="form-input" value="${schedule.start_time}" required>
          </div>

          <div class="form-group">
            <label for="admin-schedule-end-time" class="form-label">وقت النهاية</label>
            <input type="time" id="admin-schedule-end-time" class="form-input" value="${schedule.end_time || ''}">
            <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
              اختياري - مدة الجلسة
            </small>
          </div>
        </div>

        <div class="form-group">
          <label for="admin-schedule-zoom-account" class="form-label">Zoom Account ID *</label>
          <input type="text" id="admin-schedule-zoom-account" class="form-input" value="${schedule.zoom_account_id || ''}" placeholder="FMR111" required>
          <small style="color: var(--text-muted); font-size: var(--font-size-xs); display: block; margin-top: 0.25rem;">
            مثال: FMR111, FMR65, FMR42
          </small>
        </div>

        <div class="form-group">
          <label for="admin-schedule-host" class="form-label">اسم المحاضر/المعيد *</label>
          <input type="text" id="admin-schedule-host" class="form-input" value="${schedule.host_name}" required>
        </div>

        <div class="form-group">
          <label for="admin-schedule-zoom" class="form-label">رابط Zoom *</label>
          <input type="url" id="admin-schedule-zoom" class="form-input" value="${schedule.zoom_link}" required>
        </div>

        <div class="form-group">
          <label for="admin-schedule-form" class="form-label">رابط نموذج التسجيل (اختياري)</label>
          <input type="url" id="admin-schedule-form" class="form-input" value="${schedule.registration_form_link || ''}">
        </div>
      </form>
    `;

    const modalFooter = `
      <button type="button" class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
      <button type="button" class="btn btn-primary" onclick="saveAdminScheduleChanges(${scheduleId}, ${groupId})">
        💾 حفظ التغييرات
      </button>
    `;

    createModal('✏️ تعديل الموعد', modalContent, modalFooter);
  } catch (error) {
    console.error('Error loading schedule:', error);
    showNotification('Failed to load schedule', 'error');
  }
}

async function saveAdminScheduleChanges(scheduleId, groupId) {
  const formData = {
    day_of_week: parseInt(document.getElementById('admin-schedule-day').value),
    start_time: document.getElementById('admin-schedule-start-time').value,
    end_time: document.getElementById('admin-schedule-end-time').value || null,
    session_type: document.getElementById('admin-schedule-type').value,
    zoom_account_id: document.getElementById('admin-schedule-zoom-account').value.trim(),
    host_name: document.getElementById('admin-schedule-host').value.trim(),
    zoom_link: document.getElementById('admin-schedule-zoom').value.trim(),
    registration_form_link: document.getElementById('admin-schedule-form').value.trim() || null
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
    showNotification('Schedule updated successfully!', 'success');
    closeModal(document.getElementById('admin-edit-schedule-form'));
    await openAdminSchedulesModal(groupId);
  } catch (error) {
    console.error('Error updating schedule:', error);
    showNotification('Failed to update schedule', 'error');
  }
}

async function deleteAdminSchedule(scheduleId, groupId) {
  if (!confirm('Are you sure you want to delete this schedule?\n\nThis will stop automatic task generation for this schedule.')) {
    return;
  }

  try {
    await api.deleteSchedule(scheduleId);
    showNotification('Schedule deleted successfully!', 'success');
    await openAdminSchedulesModal(groupId);
  } catch (error) {
    console.error('Error deleting schedule:', error);
    showNotification('Failed to delete schedule', 'error');
  }
}

// ============================================
// DAILY REPORTS
// ============================================

async function loadDailyReportsTab() {
  // Set today's date as default
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('report-date').value = today;

  // Load available dates for quick access
  try {
    const dates = await api.getAvailableDates();
    renderQuickDates(dates);
  } catch (error) {
    console.error('Error loading available dates:', error);
  }
}

function renderQuickDates(dates) {
  const container = document.getElementById('quick-dates');
  if (!dates || dates.length === 0) {
    container.innerHTML = '<p class="text-muted" style="font-size: var(--font-size-sm);">لا توجد تواريخ متاحة</p>';
    return;
  }

  container.innerHTML = `
    <div style="width: 100%;">
      <div style="font-size: var(--font-size-sm); color: var(--text-secondary); margin-bottom: var(--spacing-sm);">
        <strong>الوصول السريع:</strong>
      </div>
      <div style="display: flex; gap: var(--spacing-sm); flex-wrap: wrap;">
        ${dates.slice(0, 10).map(d => `
          <button class="btn btn-sm btn-secondary" onclick="loadReportForDate('${d.date}')" style="font-size: var(--font-size-sm);">
            ${formatDate(d.date)} (${d.activity_count})
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function loadTodayReport() {
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('report-date').value = today;
  loadDailyReport();
}

function loadReportForDate(date) {
  document.getElementById('report-date').value = date;
  loadDailyReport();
}

async function loadDailyReport() {
  const date = document.getElementById('report-date').value;

  if (!date) {
    showNotification('الرجاء اختيار تاريخ', 'warning');
    return;
  }

  const container = document.getElementById('daily-report-content');
  showLoading(container);

  try {
    const summary = await api.getDailySummary(date);
    renderDailySummary(summary);
  } catch (error) {
    console.error('Error loading daily report:', error);
    showError(container, 'فشل تحميل التقرير');
  }
}

function renderDailySummary(summary) {
  const container = document.getElementById('daily-report-content');

  if (!summary || summary.stats.total_activities === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📭</div>
        <div class="empty-state-text">لا توجد أنشطة في هذا اليوم</div>
        <div class="empty-state-subtext">${formatDate(summary.date)}</div>
      </div>
    `;
    return;
  }

  const { stats, activities, activitiesByUser, closedSessions, completedTasks, newGroups, newSchedules } = summary;

  container.innerHTML = `
    <!-- Statistics Cards -->
    <div class="stats-grid mb-4">
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-card-icon primary"><span>📊</span></div>
        </div>
        <div class="stat-card-value">${stats.total_activities}</div>
        <div class="stat-card-label">إجمالي النشاطات</div>
      </div>
      
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-card-icon success"><span>✅</span></div>
        </div>
        <div class="stat-card-value">${stats.closed_sessions}</div>
        <div class="stat-card-label">جلسات مغلقة</div>
      </div>
      
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-card-icon warning"><span>🎯</span></div>
        </div>
        <div class="stat-card-value">${stats.completed_tasks}</div>
        <div class="stat-card-label">مهام منجزة</div>
      </div>
      
      <div class="stat-card">
        <div class="stat-card-header">
          <div class="stat-card-icon info"><span>👥</span></div>
        </div>
        <div class="stat-card-value">${stats.total_attendance}</div>
        <div class="stat-card-label">إجمالي الحضور</div>
      </div>
    </div>
    
    <!-- Activities by User -->
    <div class="card mb-4">
      <div class="card-header">
        <h3 class="card-title">📋 النشاطات حسب المستخدم</h3>
      </div>
      <div class="card-body">
        ${Object.keys(activitiesByUser).length === 0 ?
      '<p class="text-muted">لا توجد نشاطات</p>' :
      Object.entries(activitiesByUser).map(([userName, userActivities]) => `
            <div style="margin-bottom: var(--spacing-lg); padding-bottom: var(--spacing-lg); border-bottom: 1px solid var(--border-color);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--spacing-md);">
                <strong style="font-size: var(--font-size-lg);">👤 ${userName}</strong>
                <span class="badge badge-primary">${userActivities.length} نشاط</span>
              </div>
              <div style="display: flex; flex-direction: column; gap: var(--spacing-sm);">
                ${userActivities.map(activity => renderActivityItem(activity)).join('')}
              </div>
            </div>
          `).join('')
    }
      </div>
    </div>
    
    <!-- Detailed Sections -->
    <div class="grid grid-2">
      ${closedSessions.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">✅ الجلسات المغلقة</h3>
          </div>
          <div class="card-body">
            ${closedSessions.map(session => `
              <div style="padding: var(--spacing-md); border-bottom: 1px solid var(--border-color);">
                <strong>${session.group_name}</strong><br>
                <small class="text-muted">
                  👤 ${session.agent_name} | 
                  📅 ${session.session_date} | 
                  👥 ${session.attendance_count || 0} حاضر
                  ${session.total_due_amount ? ` | 💰 ${session.total_due_amount} ريال` : ''}
                </small>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      
      ${completedTasks.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">🎯 المهام المنجزة</h3>
          </div>
          <div class="card-body">
            ${completedTasks.map(task => `
              <div style="padding: var(--spacing-md); border-bottom: 1px solid var(--border-color);">
                <div style="margin-bottom: var(--spacing-xs);">
                  ${task.description}
                </div>
                <small class="text-muted">
                  ✅ ${task.assigned_to_name}
                </small>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      
      ${newGroups.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">➕ مجموعات جديدة</h3>
          </div>
          <div class="card-body">
            ${newGroups.map(group => `
              <div style="padding: var(--spacing-md); border-bottom: 1px solid var(--border-color);">
                <strong>${group.name}</strong><br>
                <small class="text-muted">
                  📚 ${group.track} | 👤 ${group.agent_name || 'غير مسند'}
                </small>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      
      ${newSchedules.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">📅 مواعيد جديدة</h3>
          </div>
          <div class="card-body">
            ${newSchedules.map(schedule => {
      const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
      return `
                <div style="padding: var(--spacing-md); border-bottom: 1px solid var(--border-color);">
                  <strong>${schedule.group_name}</strong><br>
                  <small class="text-muted">
                    📅 ${days[schedule.day_of_week]} ${formatTime(schedule.start_time)} | 
                    ${schedule.session_type === 'Instructor' ? '📖 محاضر' : '💪 تمرين'}
                  </small>
                </div>
              `;
    }).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderActivityItem(activity) {
  const icons = {
    'CREATE': '➕',
    'UPDATE': '✏️',
    'DELETE': '🗑️',
    'CLOSE': '✅',
    'COMPLETE': '🎯'
  };

  const colors = {
    'CREATE': 'success',
    'UPDATE': 'info',
    'DELETE': 'danger',
    'CLOSE': 'primary',
    'COMPLETE': 'warning'
  };

  const icon = icons[activity.activity_type] || '📝';
  const color = colors[activity.activity_type] || 'secondary';
  const time = new Date(activity.created_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

  return `
    <div style="display: flex; align-items: start; gap: var(--spacing-sm); padding: var(--spacing-sm); background: var(--bg-secondary); border-radius: var(--radius-sm);">
      <span style="font-size: 1.2rem;">${icon}</span>
      <div style="flex: 1;">
        <div style="font-size: var(--font-size-sm);">${activity.activity_description}</div>
        <div style="font-size: var(--font-size-xs); color: var(--text-muted); margin-top: 0.25rem;">
          ⏰ ${time}
          ${activity.entity_type ? ` | 📁 ${activity.entity_type}` : ''}
        </div>
      </div>
      <span class="badge badge-${color}" style="font-size: var(--font-size-xs);">${activity.activity_type}</span>
    </div>
  `;
}

// Initialize admin panel when page loads
document.addEventListener('DOMContentLoaded', initAdmin);
// ============================================
// إدارة المجموعات - استيراد وتصدير Excel
// ============================================

async function exportGroupsExcel() {
  try {
    const blob = await api.exportGroups();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `groups_export_${new Date().toISOString().split('T')[0]}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Export failed:', error);
    showNotification('فشل تصدير البيانات', 'error');
  }
}

function importGroupsExcel() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx, .xls';
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const { groups, schedules } = await readExcelFile(file);
      showImportPreview(groups, schedules);
    } catch (error) {
      console.error('Error reading file:', error);
      showNotification('فشل قراءة الملف', 'error');
    }
  };
  input.click();
}

function readExcelFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });

        // Read Groups Sheet
        const groupsSheet = workbook.Sheets['Groups'] || workbook.Sheets[workbook.SheetNames[0]];
        const groups = XLSX.utils.sheet_to_json(groupsSheet);

        // Read Schedules Sheet (if exists)
        let schedules = [];
        if (workbook.Sheets['Schedules']) {
          schedules = XLSX.utils.sheet_to_json(workbook.Sheets['Schedules']);
        }

        resolve({ groups, schedules });
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

function showImportPreview(groups, schedules) {
  // Basic validation / mapping for Groups
  const validatedGroups = groups.map(row => ({
    name: row['name'] || row['اسم المجموعة'] || row['Name'],
    track: row['track'] || row['المسار'] || row['Track'],
    round: row['round'] || row['الجولة'] || row['Round'] || '',
    system_type: row['system_type'] || row['نظام العمل'] || row['System'] || 'Quarterly',
    agent_name: row['agent_name'] || row['الوكيل'] || row['Agent'],
    zoom_account_id: row['zoom_account_id'] || row['حساب Zoom'] || '',
    whatsapp_link: row['whatsapp_link'] || row['رابط الواتساب'] || '',
    drive_link: row['drive_link'] || row['رابط Drive'] || '',
    classroom_link: row['classroom_link'] || row['رابط Classroom'] || '',
    _original: row
  })).filter(g => g.name); // must have name

  // Basic validation / mapping for Schedules
  const validatedSchedules = schedules.map(row => ({
    group_name: row['group_name'] || row['اسم المجموعة'],
    day: row['day'] || row['اليوم'],
    start_time: row['start_time'] || row['وقت البدء'],
    end_time: row['end_time'] || row['وقت النهاية'] || '',
    type: row['type'] || row['النوع'],
    host_name: row['host_name'] || row['المضيف'] || '',
    zoom_link: row['zoom_link'] || row['رابط Zoom'] || '',
    zoom_account_id: row['zoom_account_id'] || row['حساب Zoom'] || '',
    _original: row
  })).filter(s => s.group_name && s.day);

  const modalContent = `
        <div class="import-preview-wrapper" style="max-height: 60vh; overflow-y: auto;">
            <div class="tabs-header">
                <button class="btn btn-sm btn-primary active" onclick="switchPreviewTab('groups')">المجموعات (${validatedGroups.length})</button>
                <button class="btn btn-sm btn-secondary" onclick="switchPreviewTab('schedules')">المواعيد (${validatedSchedules.length})</button>
            </div>
            
            <div id="preview-tab-groups" class="preview-tab-content">
                <div class="alert alert-info">
                    💡 يمكنك تعديل البيانات مباشرة في الجدول أدناه قبل التأكيد.
                </div>
                <table class="table table-bordered table-sm">
                    <thead>
                        <tr>
                            <th>اسم المجموعة</th>
                            <th>المسار</th>
                            <th>النظام</th>
                            <th>الوكيل</th>
                            <th>حساب Zoom</th>
                        </tr>
                    </thead>
                    <tbody id="preview-groups-body">
                        ${validatedGroups.map((g, index) => `
                            <tr data-index="${index}">
                                <td contenteditable="true" data-field="name">${g.name}</td>
                                <td contenteditable="true" data-field="track">${g.track}</td>
                                <td contenteditable="true" data-field="system_type">${g.system_type}</td>
                                <td contenteditable="true" data-field="agent_name">${g.agent_name || ''}</td>
                                <td contenteditable="true" data-field="zoom_account_id">${g.zoom_account_id || ''}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <div id="preview-tab-schedules" class="preview-tab-content" style="display:none;">
                 <div class="alert alert-info">
                    💡 تأكد من تطابق اسم المجموعة مع قائمة المجموعات.
                </div>
                <table class="table table-bordered table-sm">
                    <thead>
                        <tr>
                            <th>اسم المجموعة</th>
                            <th>اليوم</th>
                            <th>وقت البدء</th>
                            <th>النوع</th>
                            <th>المضيف</th>
                        </tr>
                    </thead>
                    <tbody id="preview-schedules-body">
                        ${validatedSchedules.map((s, index) => `
                            <tr data-index="${index}">
                                <td contenteditable="true" data-field="group_name">${s.group_name}</td>
                                <td contenteditable="true" data-field="day">${s.day}</td>
                                <td contenteditable="true" data-field="start_time">${s.start_time}</td>
                                <td contenteditable="true" data-field="type">${s.type || ''}</td>
                                <td contenteditable="true" data-field="host_name">${s.host_name || ''}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
        <script>
            function switchPreviewTab(tab) {
                document.getElementById('preview-tab-groups').style.display = tab === 'groups' ? 'block' : 'none';
                document.getElementById('preview-tab-schedules').style.display = tab === 'schedules' ? 'block' : 'none';
                // Toggle button classes manually if needed, or rely on simple visibility
            }
        </script>
    `;

  const modalFooter = `
        <button class="btn btn-secondary" onclick="closeModal(this)">إلغاء</button>
        <button class="btn btn-success" onclick="confirmImportGroups()">تأكيد الاستيراد</button>
    `;

  createModal('مراجعة البيانات قبل الاستيراد', modalContent, modalFooter);
}

async function confirmImportGroups() {
  // 1. Gather Data from Groups Table
  const groupsRows = document.querySelectorAll('#preview-groups-body tr');
  const groups = Array.from(groupsRows).map(row => ({
    name: row.querySelector('[data-field="name"]').textContent.trim(),
    track: row.querySelector('[data-field="track"]').textContent.trim(),
    system_type: row.querySelector('[data-field="system_type"]').textContent.trim(),
    agent_name: row.querySelector('[data-field="agent_name"]').textContent.trim(),
    zoom_account_id: row.querySelector('[data-field="zoom_account_id"]').textContent.trim(),
    // Defaults for hidden fields
    round: '', whatsapp_link: '', drive_link: '', classroom_link: ''
  })).filter(g => g.name);

  // 2. Gather Data from Schedules Table
  const scheduleRows = document.querySelectorAll('#preview-schedules-body tr');
  const schedules = Array.from(scheduleRows).map(row => ({
    group_name: row.querySelector('[data-field="group_name"]').textContent.trim(),
    day: row.querySelector('[data-field="day"]').textContent.trim(),
    start_time: row.querySelector('[data-field="start_time"]').textContent.trim(),
    type: row.querySelector('[data-field="type"]').textContent.trim(),
    host_name: row.querySelector('[data-field="host_name"]').textContent.trim(),
  })).filter(s => s.group_name && s.day);

  if (groups.length === 0 && schedules.length === 0) {
    showNotification('لا يوجد بيانات للاستيراد', 'warning');
    return;
  }

  try {
    const result = await api.batchCreateGroups({ groups, schedules });

    let msg = `تم الاستيراد بنجاح! `;
    if (result.successCount > 0) msg += `مجموعات: ${result.successCount} `;
    if (result.scheduleSuccessCount > 0) msg += `مواعيد: ${result.scheduleSuccessCount}`;

    showNotification(msg, 'success');

    if (result.failureCount > 0 || result.scheduleFailureCount > 0) {
      console.warn('Import warnings:', result.errors);
      // alert(`تم الاستيراد مع بعض الأخطاء:\n${result.errors.map(e => `${e.type}: ${e.item} - ${e.error}`).join('\n')}`);
      // Use browser alert or show a modal with errors
      showNotification(`تم الاستيراد مع ${result.failureCount + result.scheduleFailureCount} أخطاء. راجع الكونسول للتفاصيل.`, 'warning');
    }

    closeModal(document.querySelector('.modal')); // Close active modal
    await loadGroups(); // Reload table
  } catch (error) {
    console.error('Import error:', error);
    showNotification('فشل الاستيراد: ' + error.message, 'error');
  }
}
