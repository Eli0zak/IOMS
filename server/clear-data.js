import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🗑️  جاري حذف البيانات (مع الإبقاء على المستخدمين)...\n');

const db = await new Database(join(__dirname, 'ioms.db')).init();

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Delete data from all tables EXCEPT users
console.log('⏳ حذف البيانات...');

// Delete in correct order (respecting foreign keys)
db.prepare('DELETE FROM activity_logs').run();
console.log('   ✅ تم حذف سجلات الأنشطة');

db.prepare('DELETE FROM custom_tasks').run();
console.log('   ✅ تم حذف المهام المخصصة');

db.prepare('DELETE FROM daily_logs').run();
console.log('   ✅ تم حذف سجلات الجلسات اليومية');

db.prepare('DELETE FROM schedules').run();
console.log('   ✅ تم حذف المواعيد');

db.prepare('DELETE FROM groups').run();
console.log('   ✅ تم حذف المجموعات');

// Keep users table intact
const users = db.prepare('SELECT COUNT(*) as count FROM users').get();
console.log(`\n✅ تم الاحتفاظ بـ ${users.count} مستخدم\n`);

db.close();

console.log('🎉 اكتمل حذف البيانات!\n');
console.log('📍 المستخدمون محفوظون، جميع البيانات الأخرى محذوفة\n');
console.log('🚀 يمكنك الآن البدء بإضافة بيانات جديدة\n');
