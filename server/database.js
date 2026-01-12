import initSqlJs from 'sql.js';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let SQL;
let db;

// Initialize SQL.js
export async function initDatabase() {
    SQL = await initSqlJs();

    const dbPath = join(__dirname, 'ioms.db');

    // Load existing database or create new one
    if (fs.existsSync(dbPath)) {
        const buffer = fs.readFileSync(dbPath);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
    }

    return db;
}

// Save database to file
export function saveDatabase() {
    if (!db) return;

    const dbPath = join(__dirname, 'ioms.db');
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
}

// Wrapper class to mimic better-sqlite3 API
export class Database {
    constructor(path) {
        this.path = path;
        this.db = null;
    }

    async init() {
        SQL = await initSqlJs();

        if (fs.existsSync(this.path)) {
            const buffer = fs.readFileSync(this.path);
            this.db = new SQL.Database(buffer);
        } else {
            this.db = new SQL.Database();
        }

        return this;
    }

    pragma(command) {
        if (!this.db) return;
        try {
            this.db.run(command);
        } catch (e) {
            // Ignore pragma errors
        }
        return this;
    }

    prepare(sql) {
        const self = this;

        return {
            run(...params) {
                try {
                    self.db.run(sql, params);
                    self.save();

                    // Get last insert rowid
                    let result = self.db.exec('SELECT last_insert_rowid() as id');
                    let lastInsertRowid = result[0]?.values[0]?.[0] || 0;

                    // Fallback for some sql.js versions/environments
                    if (lastInsertRowid === 0) {
                        // Only do this if the statement was likely an INSERT
                        const isInsert = sql.trim().toLowerCase().startsWith('insert');
                        if (isInsert) {
                            const tableNameMatch = sql.match(/insert\s+into\s+(\w+)/i);
                            if (tableNameMatch && tableNameMatch[1]) {
                                const table = tableNameMatch[1];
                                const maxResult = self.db.exec(`SELECT MAX(id) FROM ${table}`);
                                lastInsertRowid = maxResult[0]?.values[0]?.[0] || 0;
                            }
                        }
                    }

                    return {
                        changes: 1,
                        lastInsertRowid
                    };
                } catch (error) {
                    console.error('SQL Error:', error.message);
                    throw error;
                }
            },

            get(...params) {
                try {
                    const result = self.db.exec(sql, params);
                    if (!result[0]) return undefined;

                    const columns = result[0].columns;
                    const values = result[0].values[0];

                    if (!values) return undefined;

                    const row = {};
                    columns.forEach((col, i) => {
                        row[col] = values[i];
                    });

                    return row;
                } catch (error) {
                    console.error('SQL Error:', error.message);
                    throw error;
                }
            },

            all(...params) {
                try {
                    const result = self.db.exec(sql, params);
                    if (!result[0]) return [];

                    const columns = result[0].columns;
                    const values = result[0].values;

                    return values.map(row => {
                        const obj = {};
                        columns.forEach((col, i) => {
                            obj[col] = row[i];
                        });
                        return obj;
                    });
                } catch (error) {
                    console.error('SQL Error:', error.message);
                    throw error;
                }
            }
        };
    }

    save() {
        if (!this.db) return;

        const data = this.db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(this.path, buffer);
    }

    close() {
        if (this.db) {
            this.save();
            this.db.close();
        }
    }
}

export default Database;
