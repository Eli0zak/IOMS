
import Database from './database.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function testInsert() {
    console.log('Initializing DB...');
    const db = await new Database(join(__dirname, 'ioms.db')).init();
    db.pragma('foreign_keys = ON');

    console.log('Attempting INSERT...');
    try {
        const name = "Test Group " + Date.now();
        const track = "Test Track";
        const round = "Round 1";
        const system_type = "Online";
        const agent_id = null;
        const zoom_account_id = "123";
        const whatsapp_link = "";
        const drive_link = "";
        const classroom_link = "";

        const result = db.prepare(`
            INSERT INTO groups (name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link);

        console.log('INSERT Success:', result);

        // Inspect raw result
        const rawResult = db.db.exec('SELECT last_insert_rowid()');
        console.log('Raw last_insert_rowid Result:', JSON.stringify(rawResult, null, 2));

        const countResult = db.db.exec('SELECT COUNT(*) FROM groups');
        console.log('Count Groups:', JSON.stringify(countResult, null, 2));

        const maxIdResult = db.db.exec('SELECT MAX(id) FROM groups');
        console.log('Max ID:', JSON.stringify(maxIdResult, null, 2));

        const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(result.lastInsertRowid);
        console.log('Retrieved Group:', group);

    } catch (error) {
        console.error('INSERT Failed:', error);
    }
}

testInsert().catch(console.error);
