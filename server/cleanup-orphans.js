import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('═══════════════════════════════════════════════════════');
console.log('🧹 تنظيف الجداول الزمنية اليتيمة (Orphan Schedules)');
console.log('═══════════════════════════════════════════════════════\n');

(async () => {
    try {
        const db = new Database(join(__dirname, 'ioms.db'));
        await db.init();

        // Find orphan schedules
        const orphans = db.prepare(`
            SELECT s.* 
            FROM schedules s
            LEFT JOIN groups g ON s.group_id = g.id
            WHERE g.id IS NULL
        `).all();

        console.log(`🔍 تم العثور على ${orphans.length} جدول زمني يتيم\n`);

        if (orphans.length === 0) {
            console.log('✅ لا توجد جداول زمنية يتيمة. قاعدة البيانات نظيفة!\n');
            db.close();
            return;
        }

        console.log('📋 الجداول الزمنية اليتيمة:\n');
        orphans.forEach((orphan, index) => {
            console.log(`${index + 1}. Schedule ID: ${orphan.id}`);
            console.log(`   Group ID: ${orphan.group_id} (غير موجودة)`);
            console.log(`   Day: ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][orphan.day_of_week]}`);
            console.log(`   Time: ${orphan.start_time}`);
            console.log(`   Type: ${orphan.session_type}`);
            console.log('');
        });

        // Delete orphan schedules
        console.log('🗑️  جاري حذف الجداول الزمنية اليتيمة...\n');

        const result = db.prepare(`
            DELETE FROM schedules 
            WHERE id IN (
                SELECT s.id 
                FROM schedules s
                LEFT JOIN groups g ON s.group_id = g.id
                WHERE g.id IS NULL
            )
        `).run();

        console.log(`✅ تم حذف ${result.changes} جدول زمني يتيم\n`);

        // Verify cleanup
        const remaining = db.prepare(`
            SELECT COUNT(*) as count
            FROM schedules s
            LEFT JOIN groups g ON s.group_id = g.id
            WHERE g.id IS NULL
        `).get();

        if (remaining.count === 0) {
            console.log('✅ تم التنظيف بنجاح! جميع الجداول الزمنية الآن مرتبطة بمجموعات صحيحة.\n');
        } else {
            console.log(`⚠️  لا يزال هناك ${remaining.count} جدول زمني يتيم\n`);
        }

        // Show current statistics
        console.log('═══════════════════════════════════════════════════════');
        console.log('📊 الإحصائيات الحالية');
        console.log('═══════════════════════════════════════════════════════\n');

        const stats = {
            'إجمالي المجموعات': db.prepare('SELECT COUNT(*) as count FROM groups').get().count,
            'المجموعات النشطة': db.prepare('SELECT COUNT(*) as count FROM groups WHERE is_active = 1').get().count,
            'إجمالي الجداول الزمنية': db.prepare('SELECT COUNT(*) as count FROM schedules').get().count,
            'الجداول الزمنية الصحيحة': db.prepare(`
                SELECT COUNT(*) as count 
                FROM schedules s
                INNER JOIN groups g ON s.group_id = g.id
            `).get().count,
        };

        Object.entries(stats).forEach(([key, value]) => {
            console.log(`${key.padEnd(30)}: ${value}`);
        });

        console.log('\n═══════════════════════════════════════════════════════\n');

        db.close();

    } catch (error) {
        console.error('\n❌ خطأ:', error);
        process.exit(1);
    }
})();
