import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const db = new Database(join(__dirname, 'ioms.db'));

console.log("--- إنشاء سجلات يومية لأمس للاختبار ---\n");

(async () => {
    try {
        await db.init();

        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const dayOfWeek = yesterday.getDay();
        const yesterdayDate = yesterday.toISOString().split('T')[0];

        console.log(`📅 إنشاء سجلات ليوم ${yesterdayDate} (يوم ${dayOfWeek})...`);

        // الحصول على جميع الجلسات المجدولة لأمس
        const schedules = db.prepare(`
            SELECT s.*, g.is_active, g.name as group_name
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE s.day_of_week = ? AND g.is_active = 1
        `).all(dayOfWeek);

        console.log(`وجدت ${schedules.length} جلسة مجدولة ليوم أمس.\n`);

        if (schedules.length === 0) {
            console.log('❌ لا توجد جلسات مجدولة لأمس.');
            return;
        }

        let created = 0;
        let skipped = 0;

        for (const schedule of schedules) {
            // التحقق من عدم وجود سجل يومي لهذه الجلسة
            const existing = db.prepare(`
                SELECT id FROM daily_logs 
                WHERE group_id = ? AND schedule_id = ? AND session_date = ?
            `).get(schedule.group_id, schedule.id, yesterdayDate);

            if (existing) {
                console.log(`   ⏭️  تخطي: ${schedule.group_name} (موجود بالفعل)`);
                skipped++;
                continue;
            }

            // إنشاء سجل يومي جديد
            db.prepare(`
                INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type, status)
                VALUES (?, ?, ?, ?, 'Pending')
            `).run(schedule.group_id, schedule.id, yesterdayDate, schedule.session_type);

            console.log(`   ✅ تم إنشاء: ${schedule.group_name} - ${schedule.session_type}`);
            created++;
        }

        console.log(`\n📊 النتيجة: تم إنشاء ${created} سجل، تم تخطي ${skipped} سجل موجود.`);

        // عرض السجلات المعلقة
        console.log('\n--- السجلات المعلقة من أمس ---');
        const pending = db.prepare(`
            SELECT dl.*, g.name as group_name
            FROM daily_logs dl
            JOIN groups g ON dl.group_id = g.id
            WHERE dl.status = 'Pending' AND dl.session_date = ?
            ORDER BY dl.session_date DESC
        `).all(yesterdayDate);

        console.log(`\nعدد السجلات المعلقة: ${pending.length}`);
        if (pending.length > 0) {
            console.table(pending.map(p => ({
                ID: p.id,
                'المجموعة': p.group_name,
                'التاريخ': p.session_date,
                'النوع': p.session_type,
                'الحالة': p.status
            })));
        }

    } catch (error) {
        console.error("❌ خطأ:", error);
    }
})();
