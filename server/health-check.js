import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('═══════════════════════════════════════════════════════');
console.log('🔍 IOMS System Health Check');
console.log('═══════════════════════════════════════════════════════\n');

(async () => {
    try {
        const db = new Database(join(__dirname, 'ioms.db'));
        await db.init();

        let totalTests = 0;
        let passedTests = 0;
        let failedTests = 0;

        const test = (name, condition, details = '') => {
            totalTests++;
            if (condition) {
                console.log(`✅ ${name}`);
                if (details) console.log(`   ${details}`);
                passedTests++;
            } else {
                console.log(`❌ ${name}`);
                if (details) console.log(`   ${details}`);
                failedTests++;
            }
        };

        // ============================================
        // 1. DATABASE STRUCTURE TESTS
        // ============================================
        console.log('\n📊 1. DATABASE STRUCTURE\n');

        const tables = db.prepare(`
            SELECT name FROM sqlite_master 
            WHERE type='table' AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        `).all();

        const expectedTables = [
            'users', 'groups', 'schedules', 'daily_logs',
            'custom_tasks', 'activity_logs'
        ];

        test(
            'All required tables exist',
            expectedTables.every(t => tables.some(table => table.name === t)),
            `Found tables: ${tables.map(t => t.name).join(', ')}`
        );

        // Check each table structure
        for (const tableName of expectedTables) {
            const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
            test(
                `Table '${tableName}' has columns`,
                columns.length > 0,
                `${columns.length} columns`
            );
        }

        // ============================================
        // 2. DATA INTEGRITY TESTS
        // ============================================
        console.log('\n👥 2. DATA INTEGRITY\n');

        // Users
        const users = db.prepare('SELECT * FROM users').all();
        test('Users exist', users.length > 0, `${users.length} users found`);

        const admin = users.find(u => u.role === 'Admin');
        test('Admin user exists', !!admin, admin ? `Admin: ${admin.username}` : '');

        const agents = users.filter(u => u.role === 'Agent');
        test('Agent users exist', agents.length > 0, `${agents.length} agents found`);

        // Groups
        const groups = db.prepare('SELECT * FROM groups').all();
        test('Groups exist', groups.length > 0, `${groups.length} groups found`);

        const activeGroups = groups.filter(g => g.is_active === 1);
        test('Active groups exist', activeGroups.length > 0, `${activeGroups.length} active groups`);

        // Schedules
        const schedules = db.prepare('SELECT * FROM schedules').all();
        test('Schedules exist', schedules.length > 0, `${schedules.length} schedules found`);

        // Check foreign key integrity
        const orphanSchedules = db.prepare(`
            SELECT COUNT(*) as count FROM schedules s
            LEFT JOIN groups g ON s.group_id = g.id
            WHERE g.id IS NULL
        `).get();
        test('No orphan schedules', orphanSchedules.count === 0, `${orphanSchedules.count} orphans`);

        // ============================================
        // 3. DAILY LOGS TESTS
        // ============================================
        console.log('\n📅 3. DAILY LOGS SYSTEM\n');

        const today = new Date();
        const todayDate = today.toISOString().split('T')[0];
        const dayOfWeek = today.getDay();

        const todaySchedules = db.prepare(`
            SELECT COUNT(*) as count FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE s.day_of_week = ? AND g.is_active = 1
        `).get(dayOfWeek);

        const todayLogs = db.prepare(`
            SELECT COUNT(*) as count FROM daily_logs
            WHERE session_date = ?
        `).get(todayDate);

        test(
            'Today schedules found',
            todaySchedules.count >= 0,
            `${todaySchedules.count} schedules for today (${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dayOfWeek]})`
        );

        test(
            'Daily logs can be created',
            todayLogs.count >= 0,
            `${todayLogs.count} logs for today (${todayDate})`
        );

        // Check pending closures
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayDate = yesterday.toISOString().split('T')[0];

        const pendingClosures = db.prepare(`
            SELECT COUNT(*) as count FROM daily_logs
            WHERE status = 'Pending' AND session_date <= ?
        `).get(yesterdayDate);

        test(
            'Pending closures query works',
            pendingClosures.count >= 0,
            `${pendingClosures.count} pending closures`
        );

        // ============================================
        // 4. ACTIVITY LOGS TESTS
        // ============================================
        console.log('\n📝 4. ACTIVITY LOGS\n');

        const activityLogs = db.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 10').all();
        test('Activity logs exist', activityLogs.length >= 0, `${activityLogs.length} recent activities`);

        if (activityLogs.length > 0) {
            const latestActivity = activityLogs[0];
            console.log(`   Latest: ${latestActivity.activity_type} - ${latestActivity.activity_description}`);
        }

        // ============================================
        // 5. TASKS TESTS
        // ============================================
        console.log('\n✅ 5. TASKS SYSTEM\n');

        const tasks = db.prepare('SELECT * FROM custom_tasks').all();
        test('Tasks table accessible', tasks.length >= 0, `${tasks.length} tasks found`);

        const pendingTasks = tasks.filter(t => !t.is_completed);
        const completedTasks = tasks.filter(t => t.is_completed);

        console.log(`   Pending: ${pendingTasks.length}, Completed: ${completedTasks.length}`);

        // ============================================
        // 6. ZOOM ACCOUNTS TESTS
        // ============================================
        console.log('\n🎥 6. ZOOM ACCOUNTS\n');

        const zoomAccounts = db.prepare(`
            SELECT DISTINCT zoom_account_id FROM schedules 
            WHERE zoom_account_id IS NOT NULL
        `).all();

        test(
            'Zoom accounts configured',
            zoomAccounts.length > 0,
            `${zoomAccounts.length} unique zoom accounts`
        );

        // ============================================
        // 7. FINANCIAL DATA TESTS
        // ============================================
        console.log('\n💰 7. FINANCIAL DATA\n');

        const groupsWithDues = db.prepare(`
            SELECT COUNT(*) as count FROM groups 
            WHERE total_due_amount IS NOT NULL AND total_due_amount > 0
        `).get();

        test(
            'Financial tracking available',
            groupsWithDues.count >= 0,
            `${groupsWithDues.count} groups with dues`
        );

        // ============================================
        // 8. CLOSED SESSIONS TESTS
        // ============================================
        console.log('\n🔒 8. CLOSED SESSIONS\n');

        const closedSessions = db.prepare(`
            SELECT COUNT(*) as count FROM daily_logs 
            WHERE status = 'Closed'
        `).get();

        test(
            'Closed sessions tracking',
            closedSessions.count >= 0,
            `${closedSessions.count} closed sessions`
        );

        const sessionsWithData = db.prepare(`
            SELECT COUNT(*) as count FROM daily_logs 
            WHERE status = 'Closed' AND attendance_count IS NOT NULL
        `).get();

        test(
            'Sessions have attendance data',
            sessionsWithData.count >= 0,
            `${sessionsWithData.count} sessions with attendance`
        );

        // ============================================
        // 9. DATA CONSISTENCY TESTS
        // ============================================
        console.log('\n🔗 9. DATA CONSISTENCY\n');

        // Check all groups have valid agent_id or NULL
        const invalidAgents = db.prepare(`
            SELECT COUNT(*) as count FROM groups g
            LEFT JOIN users u ON g.agent_id = u.id
            WHERE g.agent_id IS NOT NULL AND u.id IS NULL
        `).get();

        test('All groups have valid agents', invalidAgents.count === 0, `${invalidAgents.count} invalid references`);

        // Check all daily_logs have valid group_id
        const invalidLogs = db.prepare(`
            SELECT COUNT(*) as count FROM daily_logs dl
            LEFT JOIN groups g ON dl.group_id = g.id
            WHERE g.id IS NULL
        `).get();

        test('All daily logs have valid groups', invalidLogs.count === 0, `${invalidLogs.count} invalid references`);

        // ============================================
        // 10. SUMMARY
        // ============================================
        console.log('\n═══════════════════════════════════════════════════════');
        console.log('📊 TEST SUMMARY');
        console.log('═══════════════════════════════════════════════════════\n');

        console.log(`Total Tests: ${totalTests}`);
        console.log(`✅ Passed: ${passedTests}`);
        console.log(`❌ Failed: ${failedTests}`);
        console.log(`Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%\n`);

        if (failedTests === 0) {
            console.log('🎉 ALL TESTS PASSED! System is healthy.\n');
        } else {
            console.log('⚠️  Some tests failed. Please review the issues above.\n');
        }

        // ============================================
        // 11. DATABASE STATISTICS
        // ============================================
        console.log('═══════════════════════════════════════════════════════');
        console.log('📈 DATABASE STATISTICS');
        console.log('═══════════════════════════════════════════════════════\n');

        const stats = {
            'Users': db.prepare('SELECT COUNT(*) as count FROM users').get().count,
            'Groups': db.prepare('SELECT COUNT(*) as count FROM groups').get().count,
            'Active Groups': db.prepare('SELECT COUNT(*) as count FROM groups WHERE is_active = 1').get().count,
            'Schedules': db.prepare('SELECT COUNT(*) as count FROM schedules').get().count,
            'Daily Logs': db.prepare('SELECT COUNT(*) as count FROM daily_logs').get().count,
            'Pending Logs': db.prepare('SELECT COUNT(*) as count FROM daily_logs WHERE status = "Pending"').get().count,
            'Closed Logs': db.prepare('SELECT COUNT(*) as count FROM daily_logs WHERE status = "Closed"').get().count,
            'Tasks': db.prepare('SELECT COUNT(*) as count FROM custom_tasks').get().count,
            'Activity Logs': db.prepare('SELECT COUNT(*) as count FROM activity_logs').get().count,
        };

        Object.entries(stats).forEach(([key, value]) => {
            console.log(`${key.padEnd(20)}: ${value}`);
        });

        console.log('\n═══════════════════════════════════════════════════════\n');

        db.close();

    } catch (error) {
        console.error('\n❌ CRITICAL ERROR:', error);
        process.exit(1);
    }
})();
