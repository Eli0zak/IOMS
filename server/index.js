import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import Database from './database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';
import * as XLSX from 'xlsx';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Database connection - will be initialized
let db;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(join(__dirname, '../public')));

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid token.' });
        }
        req.user = user;
        next();
    });
};

// Role-based authorization middleware
const authorizeRole = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
        }
        next();
    };
};

// ============================================
// ACTIVITY LOGGING HELPER
// ============================================

/**
 * تسجيل النشاط في قاعدة البيانات
 * @param {number} userId - معرف المستخدم
 * @param {string} userName - اسم المستخدم
 * @param {string} activityType - نوع النشاط (CREATE, UPDATE, DELETE, COMPLETE, CLOSE, etc.)
 * @param {string} description - وصف النشاط
 * @param {string} entityType - نوع الكيان (group, task, schedule, daily_log, etc.)
 * @param {number} entityId - معرف الكيان
 * @param {string} entityName - اسم الكيان
 * @param {object} metadata - بيانات إضافية
 */
function logActivity(userId, userName, activityType, description, entityType = null, entityId = null, entityName = null, metadata = null) {
    try {
        db.prepare(`
            INSERT INTO activity_logs (user_id, user_name, activity_type, activity_description, entity_type, entity_id, entity_name, metadata)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            userId,
            userName,
            activityType,
            description,
            entityType,
            entityId,
            entityName,
            metadata ? JSON.stringify(metadata) : null
        );
    } catch (error) {
        console.error('Error logging activity:', error);
    }
}

// ============================================
// AUTH ROUTES
// ============================================

app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

    if (!user || !bcrypt.compareSync(password, user.password)) {
        return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = jwt.sign(
        { id: user.id, username: user.username, role: user.role },
        JWT_SECRET,
        { expiresIn: '24h' }
    );

    res.json({
        token,
        user: {
            id: user.id,
            username: user.username,
            role: user.role
        }
    });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
    const user = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(req.user.id);
    res.json(user);
});

// ============================================
// USER ROUTES
// ============================================

app.get('/api/users', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const users = db.prepare('SELECT id, username, role, created_at FROM users').all();
    res.json(users);
});

app.get('/api/users/agents', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const agents = db.prepare("SELECT id, username FROM users WHERE role = 'Agent'").all();
    res.json(agents);
});

// ============================================
// GROUP ROUTES
// ============================================

app.get('/api/groups', authenticateToken, (req, res) => {
    let query = `
    SELECT g.*, u.username as agent_name
    FROM groups g
    LEFT JOIN users u ON g.agent_id = u.id
  `;

    if (req.user.role === 'Agent') {
        query += ' WHERE g.agent_id = ?';
        const groups = db.prepare(query).all(req.user.id);
        return res.json(groups);
    }

    const groups = db.prepare(query).all();
    res.json(groups);
});

// ============================================
// EXCEL IMPORT/EXPORT ROUTES
// ============================================

app.get('/api/groups/export', authenticateToken, authorizeRole('Admin'), (req, res) => {
    try {
        const groups = db.prepare(`
            SELECT 
                g.id, g.name, g.track, g.round, g.system_type, 
                u.username as agent_name, 
                g.zoom_account_id, g.whatsapp_link, g.drive_link, g.classroom_link,
                CASE WHEN g.is_active THEN 'Active' ELSE 'Inactive' END as status
            FROM groups g
            LEFT JOIN users u ON g.agent_id = u.id
        `).all();

        // Create workbook and worksheet
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(groups);

        // Add worksheet to workbook
        XLSX.utils.book_append_sheet(wb, ws, "Groups");

        // Generate buffer
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        // Set headers for file download
        res.setHeader('Content-DISPOSITION', 'attachment; filename="groups_export.xlsx"');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        res.send(buf);

    } catch (error) {
        console.error('Error exporting groups:', error);
        res.status(500).json({ error: 'Failed to export groups' });
    }
});

app.post('/api/groups/batch', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { groups } = req.body;

    if (!groups || !Array.isArray(groups) || groups.length === 0) {
        return res.status(400).json({ error: 'Invalid data format. Expected non-empty array of groups.' });
    }

    let successCount = 0;
    let failureCount = 0;
    const errors = [];

    const insertStmt = db.prepare(`
        INSERT INTO groups (name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Get all agents map for lookup
    const agents = db.prepare("SELECT id, username FROM users WHERE role = 'Agent'").all();
    const agentMap = {};
    agents.forEach(a => agentMap[a.username] = a.id);

    try {
        db.pragma('begin_transaction');

        for (const group of groups) {
            try {
                // Basic validation
                if (!group.name || !group.track || !group.system_type) {
                    throw new Error(`Missing required fields for group: ${group.name || 'Unknown'}`);
                }

                const agentId = group.agent_name ? agentMap[group.agent_name] : null;

                insertStmt.run(
                    group.name,
                    group.track,
                    group.round || null,
                    group.system_type,
                    agentId,
                    group.zoom_account_id || null,
                    group.whatsapp_link || null,
                    group.drive_link || null,
                    group.classroom_link || null,
                    1 // Default to active
                );

                successCount++;
            } catch (err) {
                failureCount++;
                errors.push({ group: group.name, error: err.message });
            }
        }

        db.pragma('commit'); // Commit changes (even if some failed)

        // Log activity
        if (successCount > 0) {
            logActivity(
                req.user.id,
                req.user.username,
                'IMPORT',
                `استيراد ${successCount} مجموعة من Excel`,
                'group',
                null,
                'Batch Import',
                { success: successCount, failed: failureCount }
            );
        }

        res.json({
            message: `Import completed. Success: ${successCount}, Failed: ${failureCount}`,
            successCount,
            failureCount,
            errors
        });

    } catch (error) {
        db.pragma('rollback');
        console.error('Batch import error:', error);
        res.status(500).json({ error: 'Critical error during batch import', details: error.message });
    }
});

app.get('/api/groups/:id', authenticateToken, (req, res) => {
    const group = db.prepare(`
    SELECT g.*, u.username as agent_name
    FROM groups g
    LEFT JOIN users u ON g.agent_id = u.id
    WHERE g.id = ?
  `).get(req.params.id);

    if (!group) {
        return res.status(404).json({ error: 'Group not found.' });
    }

    if (req.user.role === 'Agent' && group.agent_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied.' });
    }

    res.json(group);
});


app.post('/api/groups', authenticateToken, authorizeRole('Admin'), (req, res) => {
    try {
        const { name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link } = req.body;

        if (!name || !track || !system_type) {
            return res.status(400).json({ error: 'Name, track, and system_type are required.' });
        }

        const result = db.prepare(`
        INSERT INTO groups (name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link);

        const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(result.lastInsertRowid);

        // Log activity
        logActivity(
            req.user.id,
            req.user.username,
            'CREATE',
            `أنشأ مجموعة جديدة: ${name}`,
            'group',
            group.id,
            name,
            { track, round, system_type }
        );

        res.status(201).json(group);
    } catch (error) {
        console.error('Error creating group:', error);
        res.status(500).json({ error: 'Failed to create group', details: error.message });
    }
});

app.put('/api/groups/:id', authenticateToken, (req, res) => {
    const { name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link, is_active } = req.body;

    // التحقق من الصلاحيات
    const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.id);

    if (!group) {
        return res.status(404).json({ error: 'Group not found.' });
    }

    // الوكيل يمكنه تعديل مجموعاته فقط، المسؤول يمكنه تعديل أي مجموعة
    if (req.user.role === 'Agent' && group.agent_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied. You can only edit your own groups.' });
    }

    // الوكيل لا يمكنه تغيير agent_id أو is_active
    const finalAgentId = req.user.role === 'Admin' ? agent_id : group.agent_id;
    const finalIsActive = req.user.role === 'Admin' ? is_active : group.is_active;

    const result = db.prepare(`
    UPDATE groups
    SET name = ?, track = ?, round = ?, system_type = ?, agent_id = ?, zoom_account_id = ?,
        whatsapp_link = ?, drive_link = ?, classroom_link = ?, is_active = ?
    WHERE id = ?
  `).run(name, track, round, system_type, finalAgentId, zoom_account_id, whatsapp_link, drive_link, classroom_link, finalIsActive, req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Group not found.' });
    }

    const updatedGroup = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.id);

    // Log activity
    logActivity(
        req.user.id,
        req.user.username,
        'UPDATE',
        `عدّل مجموعة: ${name}`,
        'group',
        updatedGroup.id,
        name,
        { is_active: finalIsActive }
    );

    res.json(updatedGroup);
});

app.delete('/api/groups/:id', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const group = db.prepare('SELECT name FROM groups WHERE id = ?').get(req.params.id);
    const result = db.prepare('DELETE FROM groups WHERE id = ?').run(req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Group not found.' });
    }

    // Log activity
    if (group) {
        logActivity(
            req.user.id,
            req.user.username,
            'DELETE',
            `حذف مجموعة: ${group.name}`,
            'group',
            req.params.id,
            group.name
        );
    }

    res.json({ message: 'Group deleted successfully.' });
});

// ============================================
// EXCEL IMPORT/EXPORT ROUTES
// ============================================

app.get('/api/groups/export', authenticateToken, authorizeRole('Admin'), (req, res) => {
    try {
        const groups = db.prepare(`
            SELECT 
                g.id, g.name, g.track, g.round, g.system_type, 
                u.username as agent_name, 
                g.zoom_account_id, g.whatsapp_link, g.drive_link, g.classroom_link,
                CASE WHEN g.is_active THEN 'Active' ELSE 'Inactive' END as status
            FROM groups g
            LEFT JOIN users u ON g.agent_id = u.id
        `).all();

        const schedules = db.prepare(`
            SELECT 
                g.name as group_name,
                CASE s.day_of_week 
                    WHEN 0 THEN 'الأحد'
                    WHEN 1 THEN 'الإثنين'
                    WHEN 2 THEN 'الثلاثاء'
                    WHEN 3 THEN 'الأربعاء'
                    WHEN 4 THEN 'الخميس'
                    WHEN 5 THEN 'الجمعة'
                    WHEN 6 THEN 'السبت'
                END as day,
                s.start_time,
                s.end_time,
                CASE s.session_type 
                    WHEN 'Instructor' THEN 'محاضر' 
                    WHEN 'Mentor' THEN 'تمرين' 
                END as type,
                s.host_name,
                s.zoom_link,
                s.zoom_account_id
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            ORDER BY g.name, s.day_of_week
        `).all();

        // Create workbook and worksheet
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(groups);

        // Add worksheet to workbook
        XLSX.utils.book_append_sheet(wb, ws, "Groups");

        // Add schedules sheet
        const wsSchedules = XLSX.utils.json_to_sheet(schedules);
        XLSX.utils.book_append_sheet(wb, wsSchedules, "Schedules");

        // Generate buffer
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        // Set headers for file download
        res.setHeader('Content-DISPOSITION', 'attachment; filename="groups_export.xlsx"');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        res.send(buf);

    } catch (error) {
        console.error('Error exporting groups:', error);
        res.status(500).json({ error: 'Failed to export groups' });
    }
});

app.post('/api/groups/batch', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { groups, schedules } = req.body;

    // Validation: at least one of groups or schedules must be present
    if ((!groups || groups.length === 0) && (!schedules || schedules.length === 0)) {
        return res.status(400).json({ error: 'Invalid data. Expected groups or schedules array.' });
    }

    let successCount = 0;
    let failureCount = 0;
    let scheduleSuccessCount = 0;
    let scheduleFailureCount = 0;
    const errors = [];

    const insertGroup = db.prepare(`
        INSERT INTO groups (name, track, round, system_type, agent_id, zoom_account_id, whatsapp_link, drive_link, classroom_link, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertSchedule = db.prepare(`
        INSERT INTO schedules (group_id, day_of_week, start_time, end_time, session_type, zoom_account_id, zoom_link, host_name)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Helper to get day number from string for import
    const getDayNumber = (dayStr) => {
        const days = { 'الأحد': 0, 'الإثنين': 1, 'الثلاثاء': 2, 'الأربعاء': 3, 'الخميس': 4, 'الجمعة': 5, 'السبت': 6 };
        return days[dayStr] !== undefined ? days[dayStr] : -1;
    };

    // Reverse session type map
    const getSessionType = (typeStr) => {
        if (typeStr === 'محاضر') return 'Instructor';
        if (typeStr === 'تمرين') return 'Mentor';
        return typeStr; // fallback
    };

    // Get all agents map for lookup
    const agents = db.prepare("SELECT id, username FROM users WHERE role = 'Agent'").all();
    const agentMap = {};
    agents.forEach(a => agentMap[a.username] = a.id);

    try {
        db.pragma('begin_transaction');

        // 1. Process Groups
        if (groups && Array.isArray(groups)) {
            for (const group of groups) {
                try {
                    if (!group.name || !group.track || !group.system_type) continue;

                    // Check if group exists by name
                    // In a real scenario we might update, but here we just skip or fail if unique constraint
                    // For simplicity let's rely on name being unique or just try insert

                    const agentId = group.agent_name ? agentMap[group.agent_name] : null;

                    insertGroup.run(
                        group.name,
                        group.track,
                        group.round || null,
                        group.system_type,
                        agentId,
                        group.zoom_account_id || null,
                        group.whatsapp_link || null,
                        group.drive_link || null,
                        group.classroom_link || null,
                        1
                    );
                    successCount++;
                } catch (err) {
                    failureCount++;
                    errors.push({ type: 'Group', item: group.name, error: err.message });
                }
            }
        }

        // 2. Process Schedules
        if (schedules && Array.isArray(schedules)) {
            for (const schedule of schedules) {
                try {
                    // Try to find the group ID by name
                    const group = db.prepare('SELECT id FROM groups WHERE name = ?').get(schedule.group_name);

                    if (!group) {
                        throw new Error(`Group '${schedule.group_name}' not found for this schedule.`);
                    }

                    const dayNum = typeof schedule.day === 'string' ? getDayNumber(schedule.day) : schedule.day;
                    const sessionType = getSessionType(schedule.type || schedule.session_type);

                    if (dayNum === -1 || !schedule.start_time || !sessionType) {
                        throw new Error(`Invalid schedule data: ${JSON.stringify(schedule)}`);
                    }

                    insertSchedule.run(
                        group.id,
                        dayNum,
                        schedule.start_time,
                        schedule.end_time || null,
                        sessionType,
                        schedule.zoom_account_id || null,
                        schedule.zoom_link || 'TBD',
                        schedule.host_name || 'TBD'
                    );
                    scheduleSuccessCount++;

                } catch (err) {
                    scheduleFailureCount++;
                    errors.push({ type: 'Schedule', item: `${schedule.group_name} - ${schedule.day}`, error: err.message });
                }
            }
        }

        db.pragma('commit');

        // Log activity
        if (successCount > 0 || scheduleSuccessCount > 0) {
            logActivity(
                req.user.id,
                req.user.username,
                'IMPORT',
                `استيراد بيانات (مجموعات: ${successCount}, مواعيد: ${scheduleSuccessCount})`,
                'group',
                null,
                'Batch Import',
                { success: successCount, failed: failureCount }
            );
        }

        res.json({
            message: `Import completed. Groups: ${successCount}/${groups?.length || 0}, Schedules: ${scheduleSuccessCount}/${schedules?.length || 0}`,
            successCount,
            failureCount,
            scheduleSuccessCount,
            scheduleFailureCount,
            errors
        });

    } catch (error) {
        db.pragma('rollback');
        console.error('Batch import error:', error);
        res.status(500).json({ error: 'Critical error during batch import', details: error.message });
    }
});

// ============================================
// SCHEDULE ROUTES
// ============================================

app.get('/api/schedules/group/:groupId', authenticateToken, (req, res) => {
    const schedules = db.prepare('SELECT * FROM schedules WHERE group_id = ? ORDER BY day_of_week, start_time').all(req.params.groupId);
    res.json(schedules);
});

app.post('/api/schedules', authenticateToken, (req, res) => {
    const { group_id, day_of_week, start_time, end_time, session_type, zoom_account_id, zoom_link, host_name, registration_form_link } = req.body;

    if (!group_id || day_of_week === undefined || !start_time || !session_type || !zoom_link || !host_name) {
        return res.status(400).json({ error: 'All required fields must be provided.' });
    }

    // التحقق من أن المجموعة تخص الموظف (إذا لم يكن مسؤول)
    if (req.user.role === 'Agent') {
        const group = db.prepare('SELECT agent_id FROM groups WHERE id = ?').get(group_id);
        if (!group || group.agent_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied. You can only manage schedules for your own groups.' });
        }
    }

    const result = db.prepare(`
    INSERT INTO schedules (group_id, day_of_week, start_time, end_time, session_type, zoom_account_id, zoom_link, host_name, registration_form_link)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(group_id, day_of_week, start_time, end_time, session_type, zoom_account_id, zoom_link, host_name, registration_form_link);

    const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(result.lastInsertRowid);
    const group = db.prepare('SELECT name FROM groups WHERE id = ?').get(group_id);

    // Log activity
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    logActivity(
        req.user.id,
        req.user.username,
        'CREATE',
        `أضاف موعد جديد: ${days[day_of_week]} ${start_time} - ${session_type === 'Instructor' ? 'محاضر' : 'تمرين'}`,
        'schedule',
        schedule.id,
        group?.name,
        { day_of_week, start_time, session_type }
    );

    res.status(201).json(schedule);
});

app.put('/api/schedules/:id', authenticateToken, (req, res) => {
    const { day_of_week, start_time, end_time, session_type, zoom_link, host_name, registration_form_link } = req.body;

    // التحقق من أن المجموعة تخص الموظف (إذا لم يكن مسؤول)
    if (req.user.role === 'Agent') {
        const schedule = db.prepare(`
            SELECT s.*, g.agent_id 
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE s.id = ?
        `).get(req.params.id);

        if (!schedule || schedule.agent_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied. You can only manage schedules for your own groups.' });
        }
    }

    const result = db.prepare(`
    UPDATE schedules
    SET day_of_week = ?, start_time = ?, end_time = ?, session_type = ?, zoom_account_id = ?, zoom_link = ?, host_name = ?, registration_form_link = ?
    WHERE id = ?
  `).run(day_of_week, start_time, end_time, session_type, zoom_account_id, zoom_link, host_name, registration_form_link, req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Schedule not found.' });
    }

    const schedule = db.prepare('SELECT * FROM schedules WHERE id = ?').get(req.params.id);
    res.json(schedule);
});

app.delete('/api/schedules/:id', authenticateToken, (req, res) => {
    // التحقق من أن المجموعة تخص الموظف (إذا لم يكن مسؤول)
    if (req.user.role === 'Agent') {
        const schedule = db.prepare(`
            SELECT s.*, g.agent_id 
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE s.id = ?
        `).get(req.params.id);

        if (!schedule || schedule.agent_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied. You can only manage schedules for your own groups.' });
        }
    }

    const result = db.prepare('DELETE FROM schedules WHERE id = ?').run(req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Schedule not found.' });
    }

    res.json({ message: 'Schedule deleted successfully.' });
});

// ============================================
// DASHBOARD ROUTES (Agent View)
// ============================================

app.get('/api/dashboard/today', authenticateToken, (req, res) => {
    const today = new Date();
    const dayOfWeek = today.getDay();

    let query = `
    SELECT 
      s.id as schedule_id,
      s.start_time,
      s.session_type,
      s.zoom_link,
      s.host_name,
      s.registration_form_link,
      g.id as group_id,
      g.name as group_name,
      g.track,
      g.round,
      g.zoom_account_id
    FROM schedules s
    JOIN groups g ON s.group_id = g.id
    WHERE s.day_of_week = ? AND g.is_active = 1
  `;

    if (req.user.role === 'Agent') {
        query += ' AND g.agent_id = ?';
        const sessions = db.prepare(query + ' ORDER BY s.start_time').all(dayOfWeek, req.user.id);
        return res.json(sessions);
    }

    const sessions = db.prepare(query + ' ORDER BY s.start_time').all(dayOfWeek);
    res.json(sessions);
});


app.get('/api/dashboard/pending-closures', authenticateToken, (req, res) => {
    let query = `
    SELECT 
      dl.id,
      dl.group_id,
      dl.session_date,
      dl.session_type,
      dl.created_at,
      g.name as group_name,
      g.track,
      g.zoom_account_id
    FROM daily_logs dl
    JOIN groups g ON dl.group_id = g.id
    WHERE dl.status = 'Pending' AND dl.session_date <= DATE('now', 'localtime', '-1 day')
  `;

    if (req.user.role === 'Agent') {
        query += ' AND g.agent_id = ?';
        const pending = db.prepare(query + ' ORDER BY dl.session_date DESC').all(req.user.id);
        return res.json(pending);
    }

    const pending = db.prepare(query + ' ORDER BY dl.session_date DESC').all();
    res.json(pending);
});

// ============================================
// DAILY LOG ROUTES
// ============================================

app.get('/api/daily-logs/:id', authenticateToken, (req, res) => {
    const log = db.prepare(`
    SELECT dl.*, g.name as group_name, g.agent_id
    FROM daily_logs dl
    JOIN groups g ON dl.group_id = g.id
    WHERE dl.id = ?
  `).get(req.params.id);

    if (!log) {
        return res.status(404).json({ error: 'Daily log not found.' });
    }

    if (req.user.role === 'Agent' && log.agent_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied.' });
    }

    res.json(log);
});

app.post('/api/daily-logs', authenticateToken, (req, res) => {
    const { group_id, schedule_id, session_date, session_type } = req.body;

    if (!group_id || !schedule_id || !session_date || !session_type) {
        return res.status(400).json({ error: 'All required fields must be provided.' });
    }

    const result = db.prepare(`
    INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type)
    VALUES (?, ?, ?, ?)
  `).run(group_id, schedule_id, session_date, session_type);

    const log = db.prepare('SELECT * FROM daily_logs WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(log);
});

app.put('/api/daily-logs/:id/close', authenticateToken, (req, res) => {
    const { attendance_count, total_due_amount, checklist_uploaded, checklist_contacted, checklist_practice_sent, notes } = req.body;

    if (attendance_count === undefined || attendance_count === null) {
        return res.status(400).json({ error: 'Attendance count is required to close a session.' });
    }

    const result = db.prepare(`
    UPDATE daily_logs
    SET 
      attendance_count = ?,
      total_due_amount = ?,
      checklist_uploaded = ?,
      checklist_contacted = ?,
      checklist_practice_sent = ?,
      notes = ?,
      status = 'Closed',
      closed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(attendance_count, total_due_amount, checklist_uploaded, checklist_contacted, checklist_practice_sent, notes, req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Daily log not found.' });
    }

    const log = db.prepare(`
        SELECT dl.*, g.name as group_name
        FROM daily_logs dl
        JOIN groups g ON dl.group_id = g.id
        WHERE dl.id = ?
    `).get(req.params.id);

    // Log activity
    logActivity(
        req.user.id,
        req.user.username,
        'CLOSE',
        `أغلق جلسة: ${log.group_name} - ${log.session_date}`,
        'daily_log',
        log.id,
        log.group_name,
        { attendance_count, total_due_amount, session_date: log.session_date }
    );

    res.json(log);
});

app.get('/api/daily-logs/group/:groupId', authenticateToken, (req, res) => {
    const logs = db.prepare('SELECT * FROM daily_logs WHERE group_id = ? ORDER BY session_date DESC').all(req.params.groupId);
    res.json(logs);
});

// ============================================
// CUSTOM TASK ROUTES
// ============================================

app.get('/api/tasks', authenticateToken, (req, res) => {
    let query = `
    SELECT 
      ct.*,
      u1.username as assigned_to_name,
      u2.username as created_by_name
    FROM custom_tasks ct
    JOIN users u1 ON ct.assigned_to = u1.id
    JOIN users u2 ON ct.created_by = u2.id
  `;

    if (req.user.role === 'Agent') {
        query += ' WHERE ct.assigned_to = ?';
        const tasks = db.prepare(query + ' ORDER BY ct.is_completed, ct.priority DESC, ct.created_at DESC').all(req.user.id);
        return res.json(tasks);
    }

    const tasks = db.prepare(query + ' ORDER BY ct.is_completed, ct.created_at DESC').all();
    res.json(tasks);
});

app.post('/api/tasks', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { assigned_to, description, priority } = req.body;

    if (!assigned_to || !description) {
        return res.status(400).json({ error: 'Assigned_to and description are required.' });
    }

    const result = db.prepare(`
    INSERT INTO custom_tasks (assigned_to, created_by, description, priority)
    VALUES (?, ?, ?, ?)
  `).run(assigned_to, req.user.id, description, priority || 'Medium');

    const task = db.prepare(`
    SELECT 
      ct.*,
      u1.username as assigned_to_name,
      u2.username as created_by_name
    FROM custom_tasks ct
    JOIN users u1 ON ct.assigned_to = u1.id
    JOIN users u2 ON ct.created_by = u2.id
    WHERE ct.id = ?
  `).get(result.lastInsertRowid);

    res.status(201).json(task);
});

app.put('/api/tasks/:id/complete', authenticateToken, (req, res) => {
    const task = db.prepare('SELECT * FROM custom_tasks WHERE id = ?').get(req.params.id);

    if (!task) {
        return res.status(404).json({ error: 'Task not found.' });
    }

    if (req.user.role === 'Agent' && task.assigned_to !== req.user.id) {
        return res.status(403).json({ error: 'Access denied.' });
    }

    const result = db.prepare(`
    UPDATE custom_tasks
    SET is_completed = 1, completed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(req.params.id);

    const updatedTask = db.prepare(`
    SELECT 
      ct.*,
      u1.username as assigned_to_name,
      u2.username as created_by_name
    FROM custom_tasks ct
    JOIN users u1 ON ct.assigned_to = u1.id
    JOIN users u2 ON ct.created_by = u2.id
    WHERE ct.id = ?
  `).get(req.params.id);

    // Log activity
    logActivity(
        req.user.id,
        req.user.username,
        'COMPLETE',
        `أنهى مهمة: ${updatedTask.description.substring(0, 50)}...`,
        'task',
        updatedTask.id,
        updatedTask.description.substring(0, 50)
    );

    res.json(updatedTask);
});

app.delete('/api/tasks/:id', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const result = db.prepare('DELETE FROM custom_tasks WHERE id = ?').run(req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Task not found.' });
    }

    res.json({ message: 'Task deleted successfully.' });
});

// ============================================
// REPORTING ROUTES (Admin)
// ============================================

app.get('/api/reports/adherence', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const adherence = db.prepare(`
    SELECT 
      u.id,
      u.username,
      COUNT(CASE WHEN dl.status = 'Closed' THEN 1 END) as closed_count,
      COUNT(*) as total_count,
      ROUND(CAST(COUNT(CASE WHEN dl.status = 'Closed' THEN 1 END) AS FLOAT) / COUNT(*) * 100, 2) as adherence_percentage
    FROM users u
    JOIN groups g ON u.id = g.agent_id
    JOIN daily_logs dl ON g.id = dl.group_id
    WHERE u.role = 'Agent'
    GROUP BY u.id, u.username
  `).all();

    res.json(adherence);
});

app.get('/api/reports/upload-lag', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const uploadLag = db.prepare(`
    SELECT 
      g.name as group_name,
      g.track,
      dl.session_date,
      dl.session_type,
      u.username as agent_name
    FROM daily_logs dl
    JOIN groups g ON dl.group_id = g.id
    JOIN users u ON g.agent_id = u.id
    WHERE dl.checklist_uploaded = 0 AND dl.status = 'Closed'
    ORDER BY dl.session_date DESC
  `).all();

    res.json(uploadLag);
});

app.get('/api/reports/financial-watchlist', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const watchlist = db.prepare(`
    SELECT 
      g.id,
      g.name as group_name,
      g.track,
      g.round,
      u.username as agent_name,
      SUM(dl.total_due_amount) as total_due
    FROM groups g
    LEFT JOIN daily_logs dl ON g.id = dl.group_id
    LEFT JOIN users u ON g.agent_id = u.id
    WHERE g.is_active = 1
    GROUP BY g.id, g.name, g.track, g.round, u.username
    HAVING total_due > 0
    ORDER BY total_due DESC
  `).all();

    res.json(watchlist);
});

// ============================================
// ACTIVITY LOGS / DAILY REPORTS (Admin)
// ============================================

// Get activities for a specific date
app.get('/api/activity-logs/date/:date', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { date } = req.params;

    try {
        const activities = db.prepare(`
            SELECT * FROM activity_logs
            WHERE DATE(created_at) = ?
            ORDER BY created_at DESC
        `).all(date);

        res.json(activities);
    } catch (error) {
        console.error('Error fetching activities:', error);
        res.status(500).json({ error: 'Failed to fetch activities' });
    }
});

// Get daily summary for a specific date
app.get('/api/reports/daily-summary/:date', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { date } = req.params;

    try {
        // Get all activities for the date
        const activities = db.prepare(`
            SELECT * FROM activity_logs
            WHERE DATE(created_at) = ?
            ORDER BY created_at DESC
        `).all(date);

        // Get sessions closed on this date
        const closedSessions = db.prepare(`
            SELECT dl.*, g.name as group_name, u.username as agent_name
            FROM daily_logs dl
            JOIN groups g ON dl.group_id = g.id
            LEFT JOIN users u ON g.agent_id = u.id
            WHERE DATE(dl.closed_at) = ? AND dl.status = 'Closed'
        `).all(date);

        // Get tasks completed on this date
        const completedTasks = db.prepare(`
            SELECT ct.*, u1.username as assigned_to_name, u2.username as created_by_name
            FROM custom_tasks ct
            JOIN users u1 ON ct.assigned_to = u1.id
            JOIN users u2 ON ct.created_by = u2.id
            WHERE DATE(ct.completed_at) = ? AND ct.is_completed = 1
        `).all(date);

        // Get groups created on this date
        const newGroups = db.prepare(`
            SELECT g.*, u.username as agent_name
            FROM groups g
            LEFT JOIN users u ON g.agent_id = u.id
            WHERE DATE(g.created_at) = ?
        `).all(date);

        // Get schedules created on this date
        const newSchedules = db.prepare(`
            SELECT s.*, g.name as group_name
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE DATE(s.created_at) = ?
        `).all(date);

        // Calculate statistics
        const stats = {
            total_activities: activities.length,
            closed_sessions: closedSessions.length,
            completed_tasks: completedTasks.length,
            new_groups: newGroups.length,
            new_schedules: newSchedules.length,
            total_attendance: closedSessions.reduce((sum, s) => sum + (s.attendance_count || 0), 0),
            total_revenue: closedSessions.reduce((sum, s) => sum + (s.total_due_amount || 0), 0)
        };

        // Group activities by user
        const activitiesByUser = {};
        activities.forEach(activity => {
            if (!activitiesByUser[activity.user_name]) {
                activitiesByUser[activity.user_name] = [];
            }
            activitiesByUser[activity.user_name].push(activity);
        });

        res.json({
            date,
            stats,
            activities,
            activitiesByUser,
            closedSessions,
            completedTasks,
            newGroups,
            newSchedules
        });
    } catch (error) {
        console.error('Error generating daily summary:', error);
        res.status(500).json({ error: 'Failed to generate daily summary' });
    }
});

// Get all available dates with activities
app.get('/api/reports/available-dates', authenticateToken, authorizeRole('Admin'), (req, res) => {
    try {
        const dates = db.prepare(`
            SELECT DISTINCT DATE(created_at) as date, COUNT(*) as activity_count
            FROM activity_logs
            GROUP BY DATE(created_at)
            ORDER BY date DESC
            LIMIT 90
        `).all();

        res.json(dates);
    } catch (error) {
        console.error('Error fetching available dates:', error);
        res.status(500).json({ error: 'Failed to fetch available dates' });
    }
});

// ============================================
// AUTOMATED DAILY LOG GENERATION (v3.0)
// ============================================

/**
 * Logic A: Same-Day Operation Trigger
 * Generates daily logs for today's scheduled sessions
 * These appear as "Live Session Cards" in the agent dashboard
 */
/**
 * GENERATE LOGS FOR A SPECIFIC DATE
 * Checks schedules for that day and creates daily_logs if they don't exist.
 */
function generateLogsForDate(dateObj) {
    const dayOfWeek = dateObj.getDay();
    const dateStr = dateObj.toISOString().split('T')[0];

    console.log(`🔄 Checking for sessions on ${dateStr} (Day ${dayOfWeek})...`);

    // Find all schedules for that day
    const schedules = db.prepare(`
        SELECT s.*, g.is_active 
        FROM schedules s
        JOIN groups g ON s.group_id = g.id
        WHERE s.day_of_week = ? AND g.is_active = 1
    `).all(dayOfWeek);

    let created = 0;
    schedules.forEach(schedule => {
        // Check if log already exists
        const existing = db.prepare(`
            SELECT id FROM daily_logs 
            WHERE schedule_id = ? AND session_date = ?
        `).get(schedule.id, dateStr);

        if (!existing) {
            db.prepare(`
                INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type, status)
                VALUES (?, ?, ?, ?, 'Pending')
            `).run(schedule.group_id, schedule.id, dateStr, schedule.session_type);
            created++;
        }
    });

    if (created > 0) {
        console.log(`✅ Created ${created} daily log(s) for ${dateStr}`);
    } else {
        console.log(`ℹ️  No new daily logs needed for ${dateStr}`);
    }
}

/**
 * Logic A: Same-Day Operation Trigger
 * Generates daily logs for today's scheduled sessions
 */
function generateTodayLogs() {
    generateLogsForDate(new Date());
}

/**
 * Logic B: Retroactive Trigger
 * Ensures yesterday's sessions are generated if they were missed (e.g. server was off)
 */
function checkPendingClosures() {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    // 1. Backfill missing logs for yesterday
    generateLogsForDate(yesterday);

    // 2. Report count
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    const pendingCount = db.prepare(`
        SELECT COUNT(*) as count 
        FROM daily_logs 
        WHERE session_date <= ? AND status = 'Pending'
    `).get(yesterdayStr);

    if (pendingCount.count > 0) {
        console.log(`⚠️  ${pendingCount.count} pending closure(s) from yesterday or earlier require attention`);
    }
}

/**
 * Run automated task generation
 * Called on server start and periodically
 */
function runAutomatedTaskGeneration() {
    console.log('\n🤖 Running automated task generation...');
    generateTodayLogs();
    checkPendingClosures();
    console.log('✅ Automated task generation complete\n');
}

// ============================================
// START SERVER
// ============================================

// ============================================
// DAILY LOGS ROUTES
// ============================================

// Get all daily logs (for admin reports)
// Note: This endpoint returns empty array if daily_logs table doesn't exist
app.get('/api/daily-logs', authenticateToken, (req, res) => {
    try {
        // Check if daily_logs table exists
        const tableExists = db.prepare(`
            SELECT name FROM sqlite_master 
            WHERE type='table' AND name='daily_logs'
        `).get();

        if (!tableExists) {
            // Return empty array if table doesn't exist
            return res.json([]);
        }

        const query = `
            SELECT 
                dl.*,
                g.name as group_name,
                g.track as group_track,
                u.username as agent_name
            FROM daily_logs dl
            LEFT JOIN groups g ON dl.group_id = g.id
            LEFT JOIN users u ON g.agent_id = u.id
            ORDER BY dl.session_date DESC
        `;
        const logs = db.prepare(query).all();
        res.json(logs);
    } catch (error) {
        console.error('Error fetching daily logs:', error);
        // Return empty array instead of error
        res.json([]);
    }
});

// Get session history logs (Closed sessions with details)
app.get('/api/activities/history', authenticateToken, (req, res) => {
    try {
        let query = `
            SELECT 
                dl.id,
                dl.session_date,
                dl.session_type,
                dl.attendance_count,
                dl.total_due_amount,
                dl.checklist_uploaded,
                dl.checklist_contacted,
                dl.checklist_practice_sent,
                dl.notes,
                dl.closed_at,
                g.name as group_name,
                g.track as group_track,
                u.username as agent_name
            FROM daily_logs dl
            JOIN groups g ON dl.group_id = g.id
            LEFT JOIN users u ON g.agent_id = u.id
            WHERE dl.status = 'Closed'
        `;

        const params = [];

        // Filter for Agents: only see their own groups
        if (req.user.role === 'Agent') {
            query += ' AND g.agent_id = ?';
            params.push(req.user.id);
        }

        query += ' ORDER BY dl.session_date DESC, dl.closed_at DESC LIMIT 100';

        const history = db.prepare(query).all(...params);
        res.json(history);

    } catch (error) {
        console.error('Error fetching activity history:', error);
        res.status(500).json({ error: 'Failed to fetch activity history' });
    }
});

// Update daily log (Edit closed session)
app.put('/api/daily-logs/:id/update', authenticateToken, (req, res) => {
    const { attendance_count, total_due_amount, checklist_uploaded, checklist_contacted, checklist_practice_sent, notes } = req.body;

    // Basic validation
    if (attendance_count === undefined || total_due_amount === undefined) {
        return res.status(400).json({ error: 'Missing required fields (attendance, amount).' });
    }

    try {
        const stmt = db.prepare(`
            UPDATE daily_logs 
            SET 
                attendance_count = ?, 
                total_due_amount = ?, 
                checklist_uploaded = ?, 
                checklist_contacted = ?, 
                checklist_practice_sent = ?, 
                notes = ?
            WHERE id = ?
        `);

        const result = stmt.run(
            attendance_count,
            total_due_amount,
            checklist_uploaded ? 1 : 0,
            checklist_contacted ? 1 : 0,
            checklist_practice_sent ? 1 : 0,
            notes || '',
            req.params.id
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Log not found.' });
        }

        // Fetch updated log to return
        const updatedLog = db.prepare('SELECT * FROM daily_logs WHERE id = ?').get(req.params.id);

        // Update group due amount sum if needed? 
        // For now, we assume the user updates group totals separately or this log total is just for record. 
        // (If total_due_amount tracks cumulative, we might need to adjust groups.total_due_amount, but usually daily_log.total_due_amount is for THAT session).

        res.json(updatedLog);

    } catch (error) {
        console.error('Error updating daily log:', error);
        res.status(500).json({ error: 'Failed to update daily log' });
    }
});

// ============================================
// CAPACITY-BASED CONFLICT DETECTION 🛡️
// ============================================

/**
 * فحص سعة الأكونت (Capacity Check)
 * يتحقق من عدد الجلسات المتداخلة على أكونت معين في وقت محدد
 * 
 * المنطق:
 * - إذا كان العدد = 0 -> متاح تماماً ✅
 * - إذا كان العدد = 1 -> متاح (نصف ممتلئ) ✅
 * - إذا كان العدد >= 2 -> ممتلئ (Full Capacity) ⛔
 */
app.post('/api/zoom-accounts/check-capacity', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { zoom_account_id, day_of_week, start_time, end_time, exclude_schedule_id } = req.body;

    if (!zoom_account_id || day_of_week === undefined || !start_time || !end_time) {
        return res.status(400).json({
            error: 'Zoom account ID, day of week, start time, and end time are required.'
        });
    }

    try {
        // البحث عن جميع الجلسات المتداخلة على نفس الأكونت في نفس اليوم
        let query = `
            SELECT 
                s.id,
                s.start_time,
                s.end_time,
                s.session_type,
                g.name as group_name,
                g.id as group_id
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE s.zoom_account_id = ?
            AND s.day_of_week = ?
            AND g.is_active = 1
            AND (
                (s.start_time < ? AND s.end_time > ?)
                OR (s.start_time >= ? AND s.start_time < ?)
                OR (s.end_time > ? AND s.end_time <= ?)
            )
        `;

        const params = [
            zoom_account_id,
            day_of_week,
            end_time, start_time,  // للتحقق من التداخل
            start_time, end_time,
            start_time, end_time
        ];

        // استثناء الجدول الحالي عند التعديل
        if (exclude_schedule_id) {
            query += ' AND s.id != ?';
            params.push(exclude_schedule_id);
        }

        const conflictingSessions = db.prepare(query).all(...params);
        const count = conflictingSessions.length;

        // تحديد الحالة
        let status, message, canBook;

        if (count === 0) {
            status = 'available';
            message = 'الأكونت متاح تماماً';
            canBook = true;
        } else if (count === 1) {
            status = 'half_full';
            message = 'الأكونت نصف ممتلئ - باقي مكان واحد';
            canBook = true;
        } else {
            status = 'full';
            message = 'الأكونت ممتلئ - السعة القصوى (2 جلسات)';
            canBook = false;
        }

        res.json({
            zoom_account_id,
            day_of_week,
            start_time,
            end_time,
            count,
            status,
            message,
            canBook,
            conflictingSessions
        });

    } catch (error) {
        console.error('Error checking zoom account capacity:', error);
        res.status(500).json({ error: 'Failed to check capacity' });
    }
});

/**
 * اقتراح الأكونتات المتاحة (Smart Availability Finder) 🔍
 * يعرض قائمة بجميع أكونتات Zoom مع حالة توفرها في وقت محدد
 * 
 * الاستخدام:
 * - عند إنشاء مجموعة جديدة
 * - عند تعديل موعد جلسة
 * - يعرض فقط الأكونتات المتاحة أو التي فيها مكان واحد
 */
app.post('/api/zoom-accounts/available', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { day_of_week, start_time, end_time, exclude_schedule_id } = req.body;

    if (day_of_week === undefined || !start_time || !end_time) {
        return res.status(400).json({
            error: 'Day of week, start time, and end time are required.'
        });
    }

    try {
        // الحصول على جميع أكونتات Zoom الفريدة من المجموعات النشطة
        const allAccounts = db.prepare(`
            SELECT DISTINCT zoom_account_id 
            FROM schedules 
            WHERE zoom_account_id IS NOT NULL AND zoom_account_id != ''
        `).all();

        const availableAccounts = [];

        // فحص كل أكونت
        allAccounts.forEach(({ zoom_account_id }) => {
            // البحث عن الجلسات المتداخلة
            let query = `
                SELECT 
                    s.id,
                    s.start_time,
                    s.end_time,
                    s.session_type,
                    g.name as group_name
                FROM schedules s
                JOIN groups g ON s.group_id = g.id
                WHERE s.zoom_account_id = ?
                AND s.day_of_week = ?
                AND g.is_active = 1
                AND (
                    (s.start_time < ? AND s.end_time > ?)
                    OR (s.start_time >= ? AND s.start_time < ?)
                    OR (s.end_time > ? AND s.end_time <= ?)
                )
            `;

            const params = [
                zoom_account_id,
                day_of_week,
                end_time, start_time,
                start_time, end_time,
                start_time, end_time
            ];

            if (exclude_schedule_id) {
                query += ' AND s.id != ?';
                params.push(exclude_schedule_id);
            }

            const conflictingSessions = db.prepare(query).all(...params);
            const count = conflictingSessions.length;

            // تحديد الحالة
            let status, label, available;

            if (count === 0) {
                status = 'available';
                label = 'متاح تماماً ✅';
                available = true;
            } else if (count === 1) {
                status = 'half_full';
                label = 'باقي مكان واحد 🟡';
                available = true;
            } else {
                status = 'full';
                label = 'ممتلئ ⛔';
                available = false;
            }

            availableAccounts.push({
                zoom_account_id,
                count,
                status,
                label,
                available,
                conflictingSessions
            });
        });

        // ترتيب الأكونتات: المتاحة أولاً، ثم نصف الممتلئة، ثم الممتلئة
        availableAccounts.sort((a, b) => {
            const order = { 'available': 0, 'half_full': 1, 'full': 2 };
            return order[a.status] - order[b.status];
        });

        res.json({
            day_of_week,
            start_time,
            end_time,
            total_accounts: availableAccounts.length,
            available_count: availableAccounts.filter(a => a.available).length,
            accounts: availableAccounts
        });

    } catch (error) {
        console.error('Error finding available zoom accounts:', error);
        res.status(500).json({ error: 'Failed to find available accounts' });
    }
});

// ============================================
// FINANCIAL TRAFFIC LIGHTS 🚦
// ============================================

/**
 * تحديث المستحقات المالية للمجموعة
 * يتم استدعاؤه عند إغلاق الجلسة أو تحديث المستحقات
 */
app.put('/api/groups/:id/update-dues', authenticateToken, authorizeRole('Admin'), (req, res) => {
    const { total_due_amount } = req.body;

    if (total_due_amount === undefined || total_due_amount === null) {
        return res.status(400).json({ error: 'Total due amount is required.' });
    }

    try {
        // تحديث المستحقات في جدول المجموعات
        const result = db.prepare(`
            UPDATE groups
            SET total_due_amount = ?
            WHERE id = ?
        `).run(total_due_amount, req.params.id);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Group not found.' });
        }

        const group = db.prepare(`
            SELECT g.*, u.username as agent_name
            FROM groups g
            LEFT JOIN users u ON g.agent_id = u.id
            WHERE g.id = ?
        `).get(req.params.id);

        // تحديد حالة الإشارة الضوئية
        let financialStatus, priority;

        if (total_due_amount === 0) {
            financialStatus = 'green';  // 🟢 الوضع تمام
            priority = 0;
        } else if (total_due_amount < 2000) {
            financialStatus = 'yellow'; // 🟡 تنبيه عادي
            priority = 1;
        } else {
            financialStatus = 'red';    // 🔴 خطر - أولوية قصوى
            priority = 2;
        }

        // Log activity
        logActivity(
            req.user.id,
            req.user.username,
            'UPDATE',
            `حدّث المستحقات المالية للمجموعة: ${group.name} - ${total_due_amount} جنيه`,
            'group',
            group.id,
            group.name,
            { total_due_amount, financialStatus }
        );

        res.json({
            ...group,
            financialStatus,
            priority
        });

    } catch (error) {
        console.error('Error updating group dues:', error);
        res.status(500).json({ error: 'Failed to update dues' });
    }
});

/**
 * الحصول على المجموعات مع حالة الإشارة الضوئية
 * يتم ترتيبها حسب الأولوية (الأحمر أولاً)
 */
app.get('/api/groups/with-financial-status', authenticateToken, (req, res) => {
    try {
        let query = `
            SELECT 
                g.*,
                u.username as agent_name,
                CASE 
                    WHEN COALESCE(g.total_due_amount, 0) = 0 THEN 'green'
                    WHEN COALESCE(g.total_due_amount, 0) < 2000 THEN 'yellow'
                    ELSE 'red'
                END as financialStatus,
                CASE 
                    WHEN COALESCE(g.total_due_amount, 0) = 0 THEN 0
                    WHEN COALESCE(g.total_due_amount, 0) < 2000 THEN 1
                    ELSE 2
                END as priority
            FROM groups g
            LEFT JOIN users u ON g.agent_id = u.id
        `;

        if (req.user.role === 'Agent') {
            query += ' WHERE g.agent_id = ?';
            const groups = db.prepare(query + ' ORDER BY priority DESC, g.total_due_amount DESC').all(req.user.id);
            return res.json(groups);
        }

        const groups = db.prepare(query + ' ORDER BY priority DESC, g.total_due_amount DESC').all();
        res.json(groups);

    } catch (error) {
        console.error('Error fetching groups with financial status:', error);
        res.status(500).json({ error: 'Failed to fetch groups' });
    }
});

// ============================================
// AUTOMATED DAILY LOGS GENERATION
// ============================================

/**
 * إنشاء السجلات اليومية للجلسات المجدولة
 * يتم استدعاؤها عند بدء تشغيل السيرفر وكل يوم في منتصف الليل
 */
function createDailyLogsForToday() {
    try {
        const today = new Date();
        const dayOfWeek = today.getDay();
        const todayDate = today.toISOString().split('T')[0]; // YYYY-MM-DD

        console.log(`📅 Creating daily logs for ${todayDate} (Day ${dayOfWeek})...`);

        // الحصول على جميع الجلسات المجدولة لهذا اليوم
        const schedules = db.prepare(`
            SELECT s.*, g.is_active
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE s.day_of_week = ? AND g.is_active = 1
        `).all(dayOfWeek);

        if (schedules.length === 0) {
            console.log('   ℹ️  No schedules found for today.');
            return;
        }

        let created = 0;
        let skipped = 0;

        for (const schedule of schedules) {
            // التحقق من عدم وجود سجل يومي لهذه الجلسة
            const existing = db.prepare(`
                SELECT id FROM daily_logs 
                WHERE group_id = ? AND schedule_id = ? AND session_date = ?
            `).get(schedule.group_id, schedule.id, todayDate);

            if (existing) {
                skipped++;
                continue;
            }

            // إنشاء سجل يومي جديد
            db.prepare(`
                INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type, status)
                VALUES (?, ?, ?, ?, 'Pending')
            `).run(schedule.group_id, schedule.id, todayDate, schedule.session_type);

            created++;
        }

        console.log(`   ✅ Created ${created} daily logs, skipped ${skipped} existing logs.`);

    } catch (error) {
        console.error('❌ Error creating daily logs:', error);
    }
}


async function startServer() {
    // Initialize database
    db = await new Database(join(__dirname, 'ioms.db')).init();
    db.pragma('foreign_keys = ON');

    console.log('✅ Database initialized');

    // Create daily logs for today's sessions
    createDailyLogsForToday();

    // Run automated task generation on startup
    runAutomatedTaskGeneration();

    // Schedule automated task generation every hour
    setInterval(runAutomatedTaskGeneration, 60 * 60 * 1000);

    // Schedule daily logs creation at midnight every day
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);
    const msUntilMidnight = tomorrow - now;

    setTimeout(() => {
        createDailyLogsForToday();
        // Then repeat every 24 hours
        setInterval(createDailyLogsForToday, 24 * 60 * 60 * 1000);
    }, msUntilMidnight);

    app.listen(PORT, () => {
        console.log(`\n🚀 IOMS Server running on http://localhost:${PORT}`);
        console.log(`📊 API endpoints available at http://localhost:${PORT}/api`);
        console.log(`🌐 Frontend available at http://localhost:${PORT}\n`);
    });
}

startServer().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
    if (db) {
        db.close();
    }
    console.log('\n👋 Database connection closed. Server shutting down...');
    process.exit(0);
});
