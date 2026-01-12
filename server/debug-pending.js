import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const db = new Database(join(__dirname, 'ioms.db'));

console.log("--- DEBUGGING PENDING CLOSURES ---");

(async () => {
    try {
        await db.init();

        // 1. Check Date/Time
        const timeCheck = db.prepare(`
        SELECT 
            datetime('now') as now_utc, 
            datetime('now', 'localtime') as now_local,
            date('now', 'localtime', '-1 day') as yesterday_local
    `).get();
        console.log("Time Check:", timeCheck);

        // 2. Check Daily Logs for Yesterday
        const yesterday = timeCheck.yesterday_local;
        console.log(`Checking logs for ${yesterday}...`);

        const logs = db.prepare(`SELECT * FROM daily_logs WHERE session_date = ?`).all(yesterday);
        console.log(`Found ${logs.length} logs for ${yesterday}.`);
        if (logs.length > 0) {
            console.table(logs);
        } else {
            console.log("NO LOGS found for yesterday. This means checkDailyLogs did not create them or they were deleted.");
        }

        // 3. Check Pending Logs specifically with the query used in server
        // Note: sql.js might return 0 or 1 for boolean, verify status string
        const pendingQuery = `
        SELECT dl.id, dl.session_date, dl.status, g.name 
        FROM daily_logs dl 
        JOIN groups g ON dl.group_id = g.id
        WHERE dl.status = 'Pending' AND dl.session_date <= date('now', 'localtime', '-1 day')
    `;
        const pendingLogs = db.prepare(pendingQuery).all();
        console.log("Pending Logs returned by current query:", pendingLogs.length);
        console.table(pendingLogs);

        // 4. Check Schedules for Sunday (assuming yesterday was Sunday index 0)
        // We need to know what day index yesterday was according to JS
        const yesterdayDate = new Date();
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);
        const dayOfWeek = yesterdayDate.getDay();
        console.log(`Javascript says yesterday was day index: ${dayOfWeek}`);

        const schedules = db.prepare(`SELECT * FROM schedules WHERE day_of_week = ?`).all(dayOfWeek);
        console.log(`Found ${schedules.length} schedules for day ${dayOfWeek}.`);
        if (schedules.length > 0) {
            console.table(schedules.slice(0, 5)); // show first 5
        }

        // 5. Why were logs not created?
        // The server checks for logs on startup. If I just restarted the server, it should have created them.
        // Let's verify if there are ANY logs.
        const allLogs = db.prepare('SELECT COUNT(*) as count FROM daily_logs').get();
        console.log(`Total logs in DB: ${allLogs.count}`);

    } catch (error) {
        console.error("Debug Error:", error);
    }
})();
