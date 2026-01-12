import Database from './database.js';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🗄️  جاري تهيئة قاعدة بيانات IOMS...\n');

const db = await new Database(join(__dirname, 'ioms.db')).init();

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Drop existing tables
const tables = ['activity_logs', 'custom_tasks', 'daily_logs', 'schedules', 'groups', 'users'];
tables.forEach(table => {
  db.prepare(`DROP TABLE IF EXISTS ${table}`).run();
});

// Create Users table
db.prepare(`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT CHECK(role IN ('Admin', 'Agent')) NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

// Create Groups table
db.prepare(`
  CREATE TABLE groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    track TEXT NOT NULL,
    round TEXT,
    system_type TEXT CHECK(system_type IN ('Online', 'Offline')) NOT NULL,
    agent_id INTEGER,
    zoom_account_id TEXT,
    whatsapp_link TEXT,
    drive_link TEXT,
    classroom_link TEXT,
    is_active BOOLEAN DEFAULT 1,
    total_due_amount DECIMAL(10, 2) DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (agent_id) REFERENCES users(id)
  )
`).run();

// Create Schedules table
db.prepare(`
  CREATE TABLE schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL,
    day_of_week INTEGER CHECK(day_of_week >= 0 AND day_of_week <= 6) NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT,
    session_type TEXT CHECK(session_type IN ('Instructor', 'Mentor')) NOT NULL,
    zoom_account_id TEXT,
    zoom_link TEXT NOT NULL,
    host_name TEXT NOT NULL,
    registration_form_link TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
  )
`).run();

// Create Daily_Logs table
db.prepare(`
  CREATE TABLE daily_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL,
    schedule_id INTEGER NOT NULL,
    session_date DATE NOT NULL,
    session_type TEXT NOT NULL,
    attendance_count INTEGER,
    total_due_amount DECIMAL(10, 2),
    checklist_uploaded BOOLEAN DEFAULT 0,
    checklist_contacted BOOLEAN DEFAULT 0,
    checklist_practice_sent BOOLEAN DEFAULT 0,
    notes TEXT,
    status TEXT CHECK(status IN ('Pending', 'Closed')) DEFAULT 'Pending',
    closed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
    FOREIGN KEY (schedule_id) REFERENCES schedules(id)
  )
`).run();

// Create Custom_Tasks table
db.prepare(`
  CREATE TABLE custom_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assigned_to INTEGER NOT NULL,
    created_by INTEGER NOT NULL,
    description TEXT NOT NULL,
    priority TEXT CHECK(priority IN ('Low', 'Medium', 'High')) DEFAULT 'Medium',
    is_completed BOOLEAN DEFAULT 0,
    completed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (assigned_to) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  )
`).run();

// Create Activity_Logs table - للتقارير اليومية
db.prepare(`
  CREATE TABLE activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    user_name TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    activity_description TEXT NOT NULL,
    entity_type TEXT,
    entity_id INTEGER,
    entity_name TEXT,
    metadata TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )
`).run();

console.log('✅ تم إنشاء الجداول بنجاح\n');

// Insert default users
const hashedPassword = bcrypt.hashSync('password123', 10);

const adminId = db.prepare(`
  INSERT INTO users (username, password, role)
  VALUES (?, ?, 'Admin')
`).run('admin', hashedPassword).lastInsertRowid;

const moatazId = db.prepare(`
  INSERT INTO users (username, password, role)
  VALUES (?, ?, 'Agent')
`).run('معتز', hashedPassword).lastInsertRowid;

const sarahId = db.prepare(`
  INSERT INTO users (username, password, role)
  VALUES (?, ?, 'Agent')
`).run('سارة', hashedPassword).lastInsertRowid;

const ahmedId = db.prepare(`
  INSERT INTO users (username, password, role)
  VALUES (?, ?, 'Agent')
`).run('أحمد', hashedPassword).lastInsertRowid;

console.log('✅ تم إنشاء المستخدمين الافتراضيين:');
console.log('   👤 admin / password123 (مسؤول)');
console.log('   👤 معتز / password123 (وكيل)');
console.log('   👤 سارة / password123 (وكيل)');
console.log('   👤 أحمد / password123 (وكيل)\n');

// Insert realistic groups
const groups = [
  {
    name: 'برمجة بايثون - المجموعة الأولى',
    track: 'البرمجة',
    round: 'الدورة الخامسة',
    system_type: 'Online',
    agent_id: moatazId,
    zoom_account_id: 'FMR111',
    whatsapp_link: 'https://wa.me/group/python-g1',
    drive_link: 'https://drive.google.com/drive/folders/python-g1',
    classroom_link: 'https://classroom.google.com/c/python-g1'
  },
  {
    name: 'علوم البيانات - المجموعة المتقدمة',
    track: 'علوم البيانات',
    round: 'الدورة الثالثة',
    system_type: 'Online',
    agent_id: moatazId,
    zoom_account_id: 'FMR65',
    whatsapp_link: 'https://wa.me/group/ds-advanced',
    drive_link: 'https://drive.google.com/drive/folders/ds-advanced',
    classroom_link: 'https://classroom.google.com/c/ds-advanced'
  },
  {
    name: 'تطوير الويب - Full Stack',
    track: 'تطوير الويب',
    round: 'الدورة السابعة',
    system_type: 'Offline',
    agent_id: sarahId,
    zoom_account_id: 'FMR42',
    whatsapp_link: 'https://wa.me/group/fullstack-g7',
    drive_link: 'https://drive.google.com/drive/folders/fullstack-g7',
    classroom_link: 'https://classroom.google.com/c/fullstack-g7'
  },
  {
    name: 'الذكاء الاصطناعي - للمبتدئين',
    track: 'الذكاء الاصطناعي',
    round: 'الدورة الثانية',
    system_type: 'Online',
    agent_id: sarahId,
    zoom_account_id: 'FMR111',
    whatsapp_link: 'https://wa.me/group/ai-beginners',
    drive_link: 'https://drive.google.com/drive/folders/ai-beginners',
    classroom_link: 'https://classroom.google.com/c/ai-beginners'
  },
  {
    name: 'تطوير تطبيقات الموبايل - Flutter',
    track: 'تطوير التطبيقات',
    round: 'الدورة الرابعة',
    system_type: 'Online',
    agent_id: ahmedId,
    zoom_account_id: 'FMR88',
    whatsapp_link: 'https://wa.me/group/flutter-g4',
    drive_link: 'https://drive.google.com/drive/folders/flutter-g4',
    classroom_link: 'https://classroom.google.com/c/flutter-g4'
  },
  {
    name: 'أمن المعلومات - المستوى المتقدم',
    track: 'الأمن السيبراني',
    round: 'الدورة الأولى',
    system_type: 'Offline',
    agent_id: ahmedId,
    zoom_account_id: 'FMR65',
    whatsapp_link: 'https://wa.me/group/cybersec-adv',
    drive_link: 'https://drive.google.com/drive/folders/cybersec-adv',
    classroom_link: 'https://classroom.google.com/c/cybersec-adv'
  },
  {
    name: 'تحليل البيانات - Excel & Power BI',
    track: 'تحليل البيانات',
    round: 'الدورة السادسة',
    system_type: 'Online',
    agent_id: moatazId,
    zoom_account_id: 'FMR42',
    whatsapp_link: 'https://wa.me/group/data-analysis',
    drive_link: 'https://drive.google.com/drive/folders/data-analysis',
    classroom_link: 'https://classroom.google.com/c/data-analysis'
  },
  {
    name: 'التسويق الرقمي - المستوى الأول',
    track: 'التسويق الرقمي',
    round: 'الدورة الثامنة',
    system_type: 'Online',
    agent_id: sarahId,
    zoom_account_id: 'FMR88',
    whatsapp_link: 'https://wa.me/group/digital-marketing',
    drive_link: 'https://drive.google.com/drive/folders/digital-marketing',
    classroom_link: 'https://classroom.google.com/c/digital-marketing'
  }
];

const groupIds = [];
const dueAmounts = [0, 1500, 2500, 0, 800, 3200, 1200, 2800]; // مستحقات متنوعة لاختبار الإشارات الضوئية

groups.forEach((group, index) => {
  const result = db.prepare(`
    INSERT INTO groups (name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link, is_active, total_due_amount)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    group.name,
    group.track,
    group.round,
    group.system_type,
    group.agent_id,
    group.zoom_account_id,
    group.whatsapp_link,
    group.drive_link,
    group.classroom_link,
    dueAmounts[index]
  );
  groupIds.push(result.lastInsertRowid);
});

console.log('✅ تم إنشاء المجموعات التجريبية\n');

// Insert schedules for each group
const scheduleData = [
  // Python Group - Sunday & Tuesday
  { groupIdx: 0, day: 0, start: '18:00', end: '20:00', type: 'Instructor', zoomAccount: 'FMR111', zoom: 'https://zoom.us/j/python-main', host: 'د. أحمد حسن' },
  { groupIdx: 0, day: 2, start: '19:00', end: '20:30', type: 'Mentor', zoomAccount: 'FMR111', zoom: 'https://zoom.us/j/python-mentor', host: 'المعيد علي محمد', form: 'https://forms.gle/python-practice' },

  // Data Science - Monday & Wednesday
  { groupIdx: 1, day: 1, start: '20:00', end: '22:00', type: 'Instructor', zoomAccount: 'FMR65', zoom: 'https://zoom.us/j/ds-main', host: 'د. سارة محمد' },
  { groupIdx: 1, day: 3, start: '18:30', end: '20:00', type: 'Mentor', zoomAccount: 'FMR65', zoom: 'https://zoom.us/j/ds-mentor', host: 'المعيدة فاطمة أحمد', form: 'https://forms.gle/ds-practice' },

  // Full Stack - Saturday & Thursday
  { groupIdx: 2, day: 6, start: '16:00', end: '18:00', type: 'Instructor', zoomAccount: 'FMR42', zoom: 'https://zoom.us/j/fullstack-main', host: 'م. عمر خالد' },
  { groupIdx: 2, day: 4, start: '17:00', end: '18:30', type: 'Mentor', zoomAccount: 'FMR42', zoom: 'https://zoom.us/j/fullstack-mentor', host: 'المعيدة ليلى حسن', form: 'https://forms.gle/fullstack-practice' },

  // AI - Sunday & Wednesday
  { groupIdx: 3, day: 0, start: '19:30', end: '21:30', type: 'Instructor', zoomAccount: 'FMR111', zoom: 'https://zoom.us/j/ai-main', host: 'د. محمود إبراهيم' },
  { groupIdx: 3, day: 3, start: '20:00', end: '21:30', type: 'Mentor', zoomAccount: 'FMR111', zoom: 'https://zoom.us/j/ai-mentor', host: 'المعيد كريم سعيد', form: 'https://forms.gle/ai-practice' },

  // Flutter - Monday & Thursday
  { groupIdx: 4, day: 1, start: '18:00', end: '20:00', type: 'Instructor', zoomAccount: 'FMR88', zoom: 'https://zoom.us/j/flutter-main', host: 'م. ياسمين علي' },
  { groupIdx: 4, day: 4, start: '19:00', end: '20:30', type: 'Mentor', zoomAccount: 'FMR88', zoom: 'https://zoom.us/j/flutter-mentor', host: 'المعيد حسام الدين', form: 'https://forms.gle/flutter-practice' },

  // Cybersecurity - Tuesday & Friday
  { groupIdx: 5, day: 2, start: '17:00', end: '19:00', type: 'Instructor', zoomAccount: 'FMR65', zoom: 'https://zoom.us/j/cyber-main', host: 'د. خالد عبدالله' },
  { groupIdx: 5, day: 5, start: '18:00', end: '19:30', type: 'Mentor', zoomAccount: 'FMR65', zoom: 'https://zoom.us/j/cyber-mentor', host: 'المعيدة نورا سمير', form: 'https://forms.gle/cyber-practice' },

  // Data Analysis - Saturday & Tuesday
  { groupIdx: 6, day: 6, start: '19:00', end: '21:00', type: 'Instructor', zoomAccount: 'FMR42', zoom: 'https://zoom.us/j/analysis-main', host: 'م. رانيا فؤاد' },
  { groupIdx: 6, day: 2, start: '20:00', end: '21:30', type: 'Mentor', zoomAccount: 'FMR42', zoom: 'https://zoom.us/j/analysis-mentor', host: 'المعيد طارق يوسف', form: 'https://forms.gle/analysis-practice' },

  // Digital Marketing - Sunday & Thursday
  { groupIdx: 7, day: 0, start: '17:00', end: '19:00', type: 'Instructor', zoomAccount: 'FMR88', zoom: 'https://zoom.us/j/marketing-main', host: 'أ. منى صلاح' },
  { groupIdx: 7, day: 4, start: '18:00', end: '19:30', type: 'Mentor', zoomAccount: 'FMR88', zoom: 'https://zoom.us/j/marketing-mentor', host: 'المعيدة دينا وليد', form: 'https://forms.gle/marketing-practice' }
];

scheduleData.forEach(sched => {
  db.prepare(`
    INSERT INTO schedules (group_id, day_of_week, start_time, end_time, session_type, zoom_account_id, zoom_link, host_name, registration_form_link)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    groupIds[sched.groupIdx],
    sched.day,
    sched.start,
    sched.end,
    sched.type,
    sched.zoomAccount,
    sched.zoom,
    sched.host,
    sched.form || null
  );
});

console.log('✅ تم إنشاء الجداول الزمنية\n');

// Insert custom tasks
const tasks = [
  { agent: moatazId, desc: 'الاتصال بمركز التدريب لتأكيد جدول الأسبوع القادم', priority: 'High' },
  { agent: moatazId, desc: 'تحديث ملف المستحقات المالية للربع الرابع', priority: 'Medium' },
  { agent: moatazId, desc: 'إرسال تقرير الحضور الشهري للإدارة', priority: 'Medium' },
  { agent: sarahId, desc: 'تجهيز حقيبة الترحيب للدفعة الجديدة', priority: 'Low' },
  { agent: sarahId, desc: 'مراجعة روابط الفصول الافتراضية وتحديثها', priority: 'High' },
  { agent: ahmedId, desc: 'متابعة الطلاب المتغيبين وإرسال رسائل تذكير', priority: 'Medium' },
  { agent: ahmedId, desc: 'رفع التسجيلات المتأخرة على Google Drive', priority: 'High' }
];

tasks.forEach(task => {
  db.prepare(`
    INSERT INTO custom_tasks (assigned_to, created_by, description, priority, is_completed)
    VALUES (?, ?, ?, ?, 0)
  `).run(task.agent, adminId, task.desc, task.priority);
});

console.log('✅ تم إنشاء المهام المخصصة\n');

// Insert sample daily logs (yesterday's and day before sessions - some pending)
const today = new Date();
const yesterday = new Date(today);
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayStr = yesterday.toISOString().split('T')[0];

const dayBefore = new Date(today);
dayBefore.setDate(dayBefore.getDate() - 2);
const dayBeforeStr = dayBefore.toISOString().split('T')[0];

// Get yesterday's day of week
const yesterdayDay = yesterday.getDay();
const dayBeforeDay = dayBefore.getDay();

// Find schedules for yesterday
const yesterdaySchedules = db.prepare('SELECT * FROM schedules WHERE day_of_week = ?').all(yesterdayDay);
const dayBeforeSchedules = db.prepare('SELECT * FROM schedules WHERE day_of_week = ?').all(dayBeforeDay);

// Create pending logs for yesterday
yesterdaySchedules.forEach(schedule => {
  db.prepare(`
    INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type, status)
    VALUES (?, ?, ?, ?, 'Pending')
  `).run(schedule.group_id, schedule.id, yesterdayStr, schedule.session_type);
});

// Create some closed logs for day before
dayBeforeSchedules.slice(0, 3).forEach((schedule, idx) => {
  db.prepare(`
    INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type, attendance_count, total_due_amount, checklist_uploaded, checklist_contacted, checklist_practice_sent, notes, status, closed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Closed', CURRENT_TIMESTAMP)
  `).run(
    schedule.group_id,
    schedule.id,
    dayBeforeStr,
    schedule.session_type,
    15 + idx * 3, // attendance
    2500 + idx * 500, // dues
    1, // uploaded
    1, // contacted
    schedule.session_type === 'Mentor' ? 1 : 0, // practice sent
    'الجلسة تمت بنجاح، تفاعل الطلاب كان ممتاز'
  );
});

// Create some pending logs for day before (overdue)
dayBeforeSchedules.slice(3, 5).forEach(schedule => {
  db.prepare(`
    INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type, status)
    VALUES (?, ?, ?, ?, 'Pending')
  `).run(schedule.group_id, schedule.id, dayBeforeStr, schedule.session_type);
});

console.log('✅ تم إنشاء سجلات الجلسات التجريبية\n');

db.close();

console.log('🎉 اكتمل تهيئة قاعدة البيانات!\n');
console.log('📍 موقع قاعدة البيانات: server/ioms.db\n');
console.log('🚀 يمكنك الآن تشغيل: npm run dev\n');
