import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('═══════════════════════════════════════════════════════');
console.log('🧹 تنظيف السجلات اليومية اليتيمة');
console.log('═══════════════════════════════════════════════════════\n');

(async () => {
    try {
        const db = new Database(join(__dirname, 'ioms.db'));
        await db.init();

        // Find orphan daily logs
        const orphans = db.prepare(`
            SELECT dl.* 
            FROM daily_logs dl
            LEFT JOIN groups g ON dl.group_id = g.id
            WHERE g.id IS NULL
        `).all();

        console.log(`🔍 تم العثور على ${orphans.length} سجل يومي يتيم\n`);

        if (orphans.length === 0) {
            console.log('✅ لا توجد سجلات يومية يتيمة. قاعدة البيانات نظيفة!\n');
            db.close();
            return;
        }

        console.log('📋 السجلات اليومية اليتيمة:\n');
        orphans.forEach((orphan, index) => {
            console.log(`${index + 1}. Log ID: ${orphan.id}`);
            console.log(`   Group ID: ${orphan.group_id} (غير موجودة)`);
            console.log(`   Date: ${orphan.session_date}`);
            console.log(`   Type: ${orphan.session_type}`);
            console.log(`   Status: ${orphan.status}`);
            console.log('');
        });

        // Delete orphan daily logs
        console.log('🗑️  جاري حذف السجلات اليومية اليتيمة...\n');

        const result = db.prepare(`
            DELETE FROM daily_logs 
            WHERE id IN (
                SELECT dl.id 
                FROM daily_logs dl
                LEFT JOIN groups g ON dl.group_id = g.id
                WHERE g.id IS NULL
            )
        `).run();

        console.log(`✅ تم حذف ${result.changes} سجل يومي يتيم\n`);

        // Verify cleanup
        const remaining = db.prepare(`
            SELECT COUNT(*) as count
            FROM daily_logs dl
            LEFT JOIN groups g ON dl.group_id = g.id
            WHERE g.id IS NULL
        `).get();

        if (remaining.count === 0) {
            console.log('✅ تم التنظيف بنجاح! جميع السجلات اليومية الآن مرتبطة بمجموعات صحيحة.\n');
        } else {
            console.log(`⚠️  لا يزال هناك ${remaining.count} سجل يومي يتيم\n`);
        }

        // Show current statistics
        console.log('═══════════════════════════════════════════════════════');
        console.log('📊 الإحصائيات الحالية');
        console.log('═══════════════════════════════════════════════════════\n');

        const stats = {
            'إجمالي المجموعات': db.prepare('SELECT COUNT(*) as count FROM groups').get().count,
            'إجمالي السجلات اليومية': db.prepare('SELECT COUNT(*) as count FROM daily_logs').get().count,
            'السجلات المعلقة': db.prepare('SELECT COUNT(*) as count FROM daily_logs WHERE status = "Pending"').get().count,
            'السجلات المغلقة': db.prepare('SELECT COUNT(*) as count FROM daily_logs WHERE status = "Closed"').get().count,
            'السجلات الصحيحة': db.prepare(`
                SELECT COUNT(*) as count 
                FROM daily_logs dl
                INNER JOIN groups g ON dl.group_id = g.id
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
