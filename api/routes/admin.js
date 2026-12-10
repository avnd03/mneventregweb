const express = require('express');
const bcrypt = require('bcryptjs');
const { getPool } = require('../db/pool');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { UPLOAD_ROOT } = require('../middleware/upload');
const { generateRegistrationsExcel, generateSubmissionPdf } = require('../utils/exporters');
const { sendTestEmail } = require('../utils/mailer');

const router = express.Router();

router.use(authenticateToken);

// ---------------- SUBMISSIONS ----------------

async function hydrateSubmissions(db, rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [participants] = await db.query(
    'SELECT * FROM participants WHERE registration_id IN (?) ORDER BY registration_id, serial_no ASC',
    [ids]
  );
  const [attachments] = await db.query(
    'SELECT * FROM attachments WHERE registration_id IN (?) ORDER BY registration_id, id ASC',
    [ids]
  );

  const partMap = new Map();
  for (const p of participants) {
    if (!partMap.has(p.registration_id)) partMap.set(p.registration_id, []);
    partMap.get(p.registration_id).push(p);
  }

  const attMap = new Map();
  for (const a of attachments) {
    if (!attMap.has(a.registration_id)) attMap.set(a.registration_id, []);
    attMap.get(a.registration_id).push(a);
  }

  return rows.map((r) => ({
    ...r,
    is_self: Boolean(r.is_self),
    declaration_accepted: Boolean(r.declaration_accepted),
    terms_accepted: Boolean(r.terms_accepted),
    participants: partMap.get(r.id) || [],
    attachments: attMap.get(r.id) || [],
  }));
}

function buildFilterQuery(query) {
  const clauses = [];
  const params = [];

  if (query.search) {
    const like = `%${String(query.search).trim()}%`;
    clauses.push(
      '(registration_code LIKE ? OR name LIKE ? OR email LIKE ? OR mobile LIKE ? OR institution_name LIKE ? OR guru_name LIKE ?)'
    );
    params.push(like, like, like, like, like, like);
  }
  if (query.performingArt && query.performingArt !== 'All') {
    clauses.push('performing_art = ?');
    params.push(query.performingArt);
  }
  if (query.category && query.category !== 'All') {
    clauses.push('category = ?');
    params.push(query.category);
  }
  if (query.status && query.status !== 'All') {
    clauses.push('status = ?');
    params.push(query.status);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return { where, params };
}

router.get('/submissions', async (req, res, next) => {
  try {
    const db = getPool();
    const { where, params } = buildFilterQuery(req.query);

    const [rows] = await db.query(
      `SELECT * FROM registrations ${where} ORDER BY created_at DESC`,
      params
    );
    const submissions = await hydrateSubmissions(db, rows);

    const [statsRows] = await db.query(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved,
        SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected
      FROM registrations
    `);

    res.json({
      submissions,
      stats: statsRows[0] || { total: 0, pending: 0, approved: 0, rejected: 0 },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/submissions/export/excel', async (req, res, next) => {
  try {
    const db = getPool();
    const { where, params } = buildFilterQuery(req.query);
    const [rows] = await db.query(
      `SELECT * FROM registrations ${where} ORDER BY created_at DESC`,
      params
    );
    const submissions = await hydrateSubmissions(db, rows);
    const [settingsRows] = await db.query('SELECT event_name FROM settings WHERE id = 1');
    const eventName = settingsRows[0]?.event_name || 'Bharathanatyam Dance Event';

    const workbook = await generateRegistrationsExcel(submissions, eventName);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="registrations-${new Date().toISOString().slice(0, 10)}.xlsx"`
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

router.get('/submissions/:id', async (req, res, next) => {
  try {
    const db = getPool();
    const [rows] = await db.query('SELECT * FROM registrations WHERE id = ?', [req.params.id]);
    if (!rows[0]) {
      return res.status(404).json({ error: 'Submission not found.' });
    }
    const [hydrated] = await hydrateSubmissions(db, rows);
    res.json({ submission: hydrated });
  } catch (err) {
    next(err);
  }
});

router.get('/submissions/:id/pdf', async (req, res, next) => {
  try {
    const db = getPool();
    const [rows] = await db.query('SELECT * FROM registrations WHERE id = ?', [req.params.id]);
    if (!rows[0]) {
      return res.status(404).json({ error: 'Submission not found.' });
    }
    const [submission] = await hydrateSubmissions(db, rows);
    const [settingsRows] = await db.query('SELECT event_name FROM settings WHERE id = 1');
    const eventName = settingsRows[0]?.event_name || 'Natya Kala Utsav';

    const pdfBuffer = await generateSubmissionPdf(submission, eventName, UPLOAD_ROOT);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${submission.registration_code}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

router.get('/submissions/:id/excel', async (req, res, next) => {
  try {
    const db = getPool();
    const [rows] = await db.query('SELECT * FROM registrations WHERE id = ?', [req.params.id]);
    if (!rows[0]) {
      return res.status(404).json({ error: 'Submission not found.' });
    }
    const [submission] = await hydrateSubmissions(db, rows);
    const [settingsRows] = await db.query('SELECT event_name FROM settings WHERE id = 1');
    const eventName = settingsRows[0]?.event_name || 'Natya Kala Utsav';

    const workbook = await generateRegistrationsExcel([submission], eventName);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${submission.registration_code}.xlsx"`
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

router.patch('/submissions/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }
    const db = getPool();
    const [result] = await db.query('UPDATE registrations SET status = ? WHERE id = ?', [
      status,
      req.params.id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Submission not found.' });
    }
    res.json({ message: 'Status updated.', status });
  } catch (err) {
    next(err);
  }
});

router.delete('/submissions/:id', requireAdmin, async (req, res, next) => {
  try {
    const db = getPool();
    const [result] = await db.query('DELETE FROM registrations WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Submission not found.' });
    }
    res.json({ message: 'Submission deleted.' });
  } catch (err) {
    next(err);
  }
});

// ---------------- USERS ----------------

router.get('/users', async (req, res, next) => {
  try {
    const db = getPool();
    const [users] = await db.query(
      'SELECT id, name, email, role, is_active, last_login_at, created_at FROM users ORDER BY created_at DESC'
    );
    res.json({
      users: users.map((u) => ({ ...u, is_active: Boolean(u.is_active) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireAdmin, async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const safeRole = role === 'admin' ? 'admin' : 'coordinator';
    const hash = await bcrypt.hash(String(password), 10);
    const db = getPool();

    const [result] = await db.query(
      'INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
      [String(name).trim(), String(email).trim().toLowerCase(), hash, safeRole]
    );
    const [created] = await db.query(
      'SELECT id, name, email, role, is_active, last_login_at, created_at FROM users WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json({
      user: { ...created[0], is_active: Boolean(created[0].is_active) },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }
    next(err);
  }
});

router.patch('/users/:id', requireAdmin, async (req, res, next) => {
  try {
    const { name, role, is_active, password } = req.body || {};
    const db = getPool();
    const [existing] = await db.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (!existing[0]) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const updatedName = name !== undefined ? String(name).trim() : existing[0].name;
    const updatedRole =
      role === 'admin' || role === 'coordinator' ? role : existing[0].role;
    const updatedActive =
      is_active !== undefined ? (is_active ? 1 : 0) : existing[0].is_active;

    if (Number(req.params.id) === req.user.id && updatedActive === 0) {
      return res.status(400).json({ error: 'You cannot deactivate your own active account.' });
    }

    if (password && String(password).trim().length > 0) {
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      const hash = await bcrypt.hash(String(password), 10);
      await db.query(
        'UPDATE users SET name = ?, role = ?, is_active = ?, password_hash = ? WHERE id = ?',
        [updatedName, updatedRole, updatedActive, hash, req.params.id]
      );
    } else {
      await db.query('UPDATE users SET name = ?, role = ?, is_active = ? WHERE id = ?', [
        updatedName,
        updatedRole,
        updatedActive,
        req.params.id,
      ]);
    }

    const [rows] = await db.query(
      'SELECT id, name, email, role, is_active, last_login_at, created_at FROM users WHERE id = ?',
      [req.params.id]
    );
    res.json({ user: { ...rows[0], is_active: Boolean(rows[0].is_active) } });
  } catch (err) {
    next(err);
  }
});

router.delete('/users/:id', requireAdmin, async (req, res, next) => {
  try {
    if (Number(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }
    const db = getPool();
    const [result] = await db.query('DELETE FROM users WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ message: 'User deleted.' });
  } catch (err) {
    next(err);
  }
});

// ---------------- SETTINGS ----------------

router.get('/settings', async (req, res, next) => {
  try {
    const db = getPool();
    const [rows] = await db.query('SELECT * FROM settings WHERE id = 1');
    const s = rows[0] || {};
    res.json({
      settings: {
        event_name: s.event_name || 'Natya Kala Utsav - Bharathanatyam Dance Event',
        recaptcha_enabled: Boolean(s.recaptcha_enabled),
        recaptcha_site_key: s.recaptcha_site_key || '',
        recaptcha_secret_key: s.recaptcha_secret_key || '',
        smtp_enabled: Boolean(s.smtp_enabled),
        smtp_host: s.smtp_host || '',
        smtp_port: s.smtp_port || 587,
        smtp_secure: Boolean(s.smtp_secure),
        smtp_user: s.smtp_user || '',
        smtp_pass: s.smtp_pass || '',
        smtp_from_name: s.smtp_from_name || 'Natya Kala Utsav',
        smtp_from_email: s.smtp_from_email || '',
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireAdmin, async (req, res, next) => {
  try {
    const b = req.body || {};
    const db = getPool();
    await db.query(
      `UPDATE settings SET
        event_name = ?,
        recaptcha_enabled = ?,
        recaptcha_site_key = ?,
        recaptcha_secret_key = ?,
        smtp_enabled = ?,
        smtp_host = ?,
        smtp_port = ?,
        smtp_secure = ?,
        smtp_user = ?,
        smtp_pass = ?,
        smtp_from_name = ?,
        smtp_from_email = ?
      WHERE id = 1`,
      [
        String(b.event_name || 'Natya Kala Utsav - Bharathanatyam Dance Event').trim(),
        b.recaptcha_enabled ? 1 : 0,
        String(b.recaptcha_site_key || '').trim(),
        String(b.recaptcha_secret_key || '').trim(),
        b.smtp_enabled ? 1 : 0,
        String(b.smtp_host || '').trim(),
        Number(b.smtp_port || 587),
        b.smtp_secure ? 1 : 0,
        String(b.smtp_user || '').trim(),
        String(b.smtp_pass || ''),
        String(b.smtp_from_name || 'Natya Kala Utsav').trim(),
        String(b.smtp_from_email || '').trim(),
      ]
    );

    res.json({ message: 'Settings saved successfully.' });
  } catch (err) {
    next(err);
  }
});

router.post('/settings/test-smtp', requireAdmin, async (req, res, next) => {
  try {
    const { recipientEmail, smtp } = req.body || {};
    if (!recipientEmail) {
      return res.status(400).json({ error: 'Recipient email is required for testing.' });
    }
    const db = getPool();
    const [rows] = await db.query('SELECT * FROM settings WHERE id = 1');
    const saved = rows[0] || {};
    const configToTest = smtp
      ? {
          smtp_host: smtp.smtp_host,
          smtp_port: smtp.smtp_port,
          smtp_secure: smtp.smtp_secure,
          smtp_user: smtp.smtp_user,
          smtp_pass: smtp.smtp_pass,
          smtp_from_name: smtp.smtp_from_name,
          smtp_from_email: smtp.smtp_from_email,
        }
      : saved;

    await sendTestEmail(configToTest, String(recipientEmail).trim());
    res.json({ message: `Test email sent successfully to ${recipientEmail}.` });
  } catch (err) {
    res.status(400).json({ error: `SMTP Test Failed: ${err.message}` });
  }
});

module.exports = router;
