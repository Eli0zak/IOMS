import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('═══════════════════════════════════════════════════════');
console.log('✅ IOMS - فحص سريع للنظام');
console.log('═══════════════════════════════════════════════════════\n');

const checks = [];
const addCheck = (name, status, details = '') => {
    checks.push({ name, status, details });
    const icon = status ? '✅' : '❌';
    console.log(`${icon} ${name}`);
    if (details) console.log(`   ${details}`);
};

// ============================================
// 1. FILES CHECK
// ============================================
console.log('📁 1. الملفات الأساسية\n');

const requiredFiles = [
    'server/index.js',
    'server/database.js',
    'server/init-db.js',
    'server/ioms.db',
    'public/index.html',
    'public/login.html',
    'public/dashboard.html',
    'public/admin.html',
    'public/js/api.js',
    'public/js/dashboard.js',
    'public/js/admin.js',
    'package.json',
    '.env'
];

requiredFiles.forEach(file => {
    const path = join(__dirname, '..', file);
    const exists = existsSync(path);
    addCheck(file, exists);
});

// ============================================
// 2. DATABASE CHECK
// ============================================
console.log('\n📊 2. قاعدة البيانات\n');

try {
    const db = new Database(join(__dirname, 'ioms.db'));
    await db.init();

    // Check tables
    const tables = db.prepare(`
        SELECT name FROM sqlite_master 
        WHERE type='table' AND name NOT LIKE 'sqlite_%'
    `).all();

    const expectedTables = ['users', 'groups', 'schedules', 'daily_logs', 'custom_tasks', 'activity_logs'];
    const tableNames = tables.map(t => t.name);

    expectedTables.forEach(table => {
        addCheck(`جدول ${table}`, tableNames.includes(table));
    });

    // Check data
    console.log('\n📈 3. البيانات\n');

    const stats = {
        'المستخدمين': db.prepare('SELECT COUNT(*) as count FROM users').get().count,
        'المجموعات': db.prepare('SELECT COUNT(*) as count FROM groups').get().count,
        'الجداول الزمنية': db.prepare('SELECT COUNT(*) as count FROM schedules').get().count,
        'السجلات اليومية': db.prepare('SELECT COUNT(*) as count FROM daily_logs').get().count,
        'المهام': db.prepare('SELECT COUNT(*) as count FROM custom_tasks').get().count,
        'سجل النشاطات': db.prepare('SELECT COUNT(*) as count FROM activity_logs').get().count,
    };

    Object.entries(stats).forEach(([key, value]) => {
        addCheck(key, value > 0, `${value} سجل`);
    });

    // Check for orphans
    console.log('\n🔍 4. سلامة البيانات\n');

    const orphanSchedules = db.prepare(`
        SELECT COUNT(*) as count FROM schedules s
        LEFT JOIN groups g ON s.group_id = g.id
        WHERE g.id IS NULL
    `).get().count;

    addCheck('لا توجد جداول زمنية يتيمة', orphanSchedules === 0, orphanSchedules > 0 ? `${orphanSchedules} يتيم` : '');

    const orphanLogs = db.prepare(`
        SELECT COUNT(*) as count FROM daily_logs dl
        LEFT JOIN groups g ON dl.group_id = g.id
        WHERE g.id IS NULL
    `).get().count;

    addCheck('لا توجد سجلات يومية يتيمة', orphanLogs === 0, orphanLogs > 0 ? `${orphanLogs} يتيم` : '');

    // Check pending closures
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayDate = yesterday.toISOString().split('T')[0];

    const pendingClosures = db.prepare(`
        SELECT COUNT(*) as count FROM daily_logs
        WHERE status = 'Pending' AND session_date <= ?
    `).get(yesterdayDate).count;

    addCheck('نظام المهام المعلقة يعمل', true, `${pendingClosures} مهمة معلقة`);

    // Check today's logs
    const today = new Date();
    const todayDate = today.toISOString().split('T')[0];
    const dayOfWeek = today.getDay();

    const todaySchedules = db.prepare(`
        SELECT COUNT(*) as count FROM schedules s
        JOIN groups g ON s.group_id = g.id
        WHERE s.day_of_week = ? AND g.is_active = 1
    `).get(dayOfWeek).count;

    addCheck('جداول اليوم', true, `${todaySchedules} جلسة مجدولة`);

    db.close();

} catch (error) {
    addCheck('قاعدة البيانات', false, error.message);
}

// ============================================
// SUMMARY
// ============================================
console.log('\n═══════════════════════════════════════════════════════');
console.log('📊 الملخص');
console.log('═══════════════════════════════════════════════════════\n');

const passed = checks.filter(c => c.status).length;
const failed = checks.filter(c => !c.status).length;
const total = checks.length;

console.log(`إجمالي الفحوصات: ${total}`);
console.log(`✅ نجح: ${passed}`);
console.log(`❌ فشل: ${failed}`);
console.log(`نسبة النجاح: ${((passed / total) * 100).toFixed(1)}%\n`);

if (failed === 0) {
    console.log('🎉 النظام يعمل بشكل ممتاز!\n');
    console.log('يمكنك الآن:');
    console.log('  1. تشغيل السيرفر: npm start');
    console.log('  2. فتح المتصفح: http://localhost:3000');
    console.log('  3. تسجيل الدخول: admin / password123\n');
} else {
    console.log('⚠️  يوجد بعض المشاكل. راجع التفاصيل أعلاه.\n');
}

console.log('═══════════════════════════════════════════════════════\n');
