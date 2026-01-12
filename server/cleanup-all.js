import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('═══════════════════════════════════════════════════════');
console.log('🧹 تنظيف شامل لقاعدة البيانات');
console.log('═══════════════════════════════════════════════════════\n');

(async () => {
    try {
        const db = new Database(join(__dirname, 'ioms.db'));
        await db.init();

        let totalCleaned = 0;

        // ============================================
        // 1. Clean orphan schedules
        // ============================================
        console.log('📅 1. تنظيف الجداول الزمنية اليتيمة...\n');

        const orphanSchedules = db.prepare(`
            SELECT COUNT(*) as count FROM schedules s
            LEFT JOIN groups g ON s.group_id = g.id
            WHERE g.id IS NULL
        `).get().count;

        if (orphanSchedules > 0) {
            const result1 = db.prepare(`
                DELETE FROM schedules 
                WHERE id IN (
                    SELECT s.id FROM schedules s
                    LEFT JOIN groups g ON s.group_id = g.id
                    WHERE g.id IS NULL
                )
            `).run();
            console.log(`   ✅ تم حذف ${result1.changes} جدول زمني يتيم`);
            totalCleaned += result1.changes;
        } else {
            console.log('   ✅ لا توجد جداول زمنية يتيمة');
        }

        // ============================================
        // 2. Clean orphan daily logs
        // ============================================
        console.log('\n📝 2. تنظيف السجلات اليومية اليتيمة...\n');

        const orphanLogs = db.prepare(`
            SELECT COUNT(*) as count FROM daily_logs dl
            LEFT JOIN groups g ON dl.group_id = g.id
            WHERE g.id IS NULL
        `).get().count;

        if (orphanLogs > 0) {
            const result2 = db.prepare(`
                DELETE FROM daily_logs 
                WHERE id IN (
                    SELECT dl.id FROM daily_logs dl
                    LEFT JOIN groups g ON dl.group_id = g.id
                    WHERE g.id IS NULL
                )
            `).run();
            console.log(`   ✅ تم حذف ${result2.changes} سجل يومي يتيم`);
            totalCleaned += result2.changes;
        } else {
            console.log('   ✅ لا توجد سجلات يومية يتيمة');
        }

        // ============================================
        // 3. Clean orphan tasks
        // ============================================
        console.log('\n✅ 3. تنظيف المهام اليتيمة...\n');

        const orphanTasks = db.prepare(`
            SELECT COUNT(*) as count FROM custom_tasks ct
            LEFT JOIN users u ON ct.assigned_to = u.id
            WHERE u.id IS NULL
        `).get().count;

        if (orphanTasks > 0) {
            const result3 = db.prepare(`
                DELETE FROM custom_tasks 
                WHERE id IN (
                    SELECT ct.id FROM custom_tasks ct
                    LEFT JOIN users u ON ct.assigned_to = u.id
                    WHERE u.id IS NULL
                )
            `).run();
            console.log(`   ✅ تم حذف ${result3.changes} مهمة يتيمة`);
            totalCleaned += result3.changes;
        } else {
            console.log('   ✅ لا توجد مهام يتيمة');
        }

        // ============================================
        // 4. Clean orphan activity logs
        // ============================================
        console.log('\n📊 4. تنظيف سجلات النشاطات اليتيمة...\n');

        const orphanActivities = db.prepare(`
            SELECT COUNT(*) as count FROM activity_logs al
            LEFT JOIN users u ON al.user_id = u.id
            WHERE u.id IS NULL
        `).get().count;

        if (orphanActivities > 0) {
            const result4 = db.prepare(`
                DELETE FROM activity_logs 
                WHERE id IN (
                    SELECT al.id FROM activity_logs al
                    LEFT JOIN users u ON al.user_id = u.id
                    WHERE u.id IS NULL
                )
            `).run();
            console.log(`   ✅ تم حذف ${result4.changes} سجل نشاط يتيم`);
            totalCleaned += result4.changes;
        } else {
            console.log('   ✅ لا توجد سجلات نشاطات يتيمة');
        }

        // ============================================
        // SUMMARY
        // ============================================
        console.log('\n═══════════════════════════════════════════════════════');
        console.log('📊 ملخص التنظيف');
        console.log('═══════════════════════════════════════════════════════\n');

        if (totalCleaned > 0) {
            console.log(`✅ تم حذف ${totalCleaned} سجل يتيم إجمالاً\n`);
        } else {
            console.log('✅ قاعدة البيانات نظيفة! لا توجد سجلات يتيمة.\n');
        }

        // Final statistics
        console.log('═══════════════════════════════════════════════════════');
        console.log('📈 الإحصائيات النهائية');
        console.log('═══════════════════════════════════════════════════════\n');

        const stats = {
            'المستخدمين': db.prepare('SELECT COUNT(*) as count FROM users').get().count,
            'المجموعات': db.prepare('SELECT COUNT(*) as count FROM groups').get().count,
            'الجداول الزمنية': db.prepare('SELECT COUNT(*) as count FROM schedules').get().count,
            'السجلات اليومية': db.prepare('SELECT COUNT(*) as count FROM daily_logs').get().count,
            'المهام': db.prepare('SELECT COUNT(*) as count FROM custom_tasks').get().count,
            'سجل النشاطات': db.prepare('SELECT COUNT(*) as count FROM activity_logs').get().count,
        };

        Object.entries(stats).forEach(([key, value]) => {
            console.log(`${key.padEnd(25)}: ${value}`);
        });

        console.log('\n═══════════════════════════════════════════════════════\n');

        db.close();

    } catch (error) {
        console.error('\n❌ خطأ:', error);
        process.exit(1);
    }
})();
