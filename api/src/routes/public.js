const express = require('express');
const crypto = require('crypto');
const { getPool } = require('../db/pool');
const { uploadRegistrationFiles } = require('../middleware/upload');
const { verifyRecaptcha } = require('../utils/recaptcha');
const { sendRegistrationEmail } = require('../utils/mailer');

const router = express.Router();

const PERFORMING_ARTS_MAP = {
  bharathanatyam: 'Bharathanatyam',
  mohiniyattam: 'Mohiniyattam',
  kathak: 'Kathak',
};

const CATEGORIES = ['Solo', 'Duet', 'Group'];

function generateRegistrationCode() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `NATYA-${year}-${suffix}`;
}

router.get('/config', async (req, res, next) => {
  try {
    const db = getPool();
    const [rows] = await db.query(
      'SELECT event_name, recaptcha_enabled, recaptcha_site_key FROM settings WHERE id = 1'
    );
    const cfg = rows[0] || {
      event_name: 'Natya Kala Utsav - Bharathanatyam Dance Event',
      recaptcha_enabled: 0,
      recaptcha_site_key: '',
    };
    res.json({
      eventName: cfg.event_name,
      recaptchaEnabled: Boolean(cfg.recaptcha_enabled && cfg.recaptcha_site_key),
      recaptchaSiteKey: cfg.recaptcha_enabled ? cfg.recaptcha_site_key : '',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/registrations', (req, res, next) => {
  uploadRegistrationFiles(req, res, async (uploadErr) => {
    if (uploadErr) {
      if (uploadErr.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Each uploaded file must be 10 MB or smaller.' });
      }
      return res.status(400).json({ error: uploadErr.message || 'File upload failed.' });
    }

    const db = getPool();
    let conn;

    try {
      const [settingsRows] = await db.query('SELECT * FROM settings WHERE id = 1');
      const settings = settingsRows[0] || {};

      // Verify Google reCAPTCHA if enabled in Admin Settings
      if (settings.recaptcha_enabled && settings.recaptcha_secret_key) {
        const captchaRes = await verifyRecaptcha(
          req.body.recaptchaToken,
          settings.recaptcha_secret_key,
          req.ip
        );
        if (!captchaRes.success) {
          return res.status(400).json({ error: captchaRes.message });
        }
      }

      const body = req.body;
      const performingArt = PERFORMING_ARTS_MAP[String(body.performingArt || '').trim().toLowerCase()];
      const category = CATEGORIES.find(
        (c) => c.toLowerCase() === String(body.category || '').trim().toLowerCase()
      );

      if (!body.name || !body.guruName || !body.institutionName || !performingArt || !category) {
        return res.status(400).json({
          error: 'Please complete all required Personal Details fields.',
        });
      }

      if (
        !body.addressLine1 ||
        !body.city ||
        !body.state ||
        !body.country ||
        !body.postCode ||
        !body.email ||
        !body.mobile
      ) {
        return res.status(400).json({
          error: 'Please complete all required Communication Details fields.',
        });
      }

      const declarationAccepted =
        body.declarationAccepted === true ||
        body.declarationAccepted === 'true' ||
        body.declarationAccepted === '1';

      if (!declarationAccepted) {
        return res.status(400).json({
          error: 'You must accept the declaration confirming that the given details are true.',
        });
      }

      const termsAccepted =
        body.termsAccepted === true ||
        body.termsAccepted === 'true' ||
        body.termsAccepted === '1';

      if (!termsAccepted) {
        return res.status(400).json({
          error: 'You must read and agree to the Terms & Conditions.',
        });
      }

      const isSelf =
        category === 'Solo'
          ? body.isSelf === true || body.isSelf === 'true' || body.isSelf === '1'
          : false;

      let parsedParticipants = [];
      if (body.participants) {
        try {
          parsedParticipants = JSON.parse(body.participants);
        } catch {
          return res.status(400).json({ error: 'Invalid participants data format.' });
        }
      }

      if (!Array.isArray(parsedParticipants)) {
        parsedParticipants = [];
      }

      // Validate participant rules based on Category
      if (category === 'Solo' && !isSelf) {
        if (parsedParticipants.length !== 1) {
          return res.status(400).json({
            error: 'Solo (Non-Self) registration requires exactly 1 participant record.',
          });
        }
      } else if (category === 'Duet') {
        if (parsedParticipants.length !== 2) {
          return res.status(400).json({
            error: 'Duet registration requires exactly 2 participant records.',
          });
        }
      } else if (category === 'Group') {
        if (parsedParticipants.length < 1) {
          return res.status(400).json({
            error: 'Group registration requires at least 1 participant record.',
          });
        }
      }

      const normalizedParticipants = [];
      if (!(category === 'Solo' && isSelf)) {
        for (let i = 0; i < parsedParticipants.length; i++) {
          const p = parsedParticipants[i];
          const pName = String(p.name || '').trim();
          const pAge = Number(p.age);
          const pGender = p.gender === 'Male' || p.gender === 'Female' ? p.gender : null;
          if (!pName || !Number.isFinite(pAge) || pAge <= 0 || !pGender) {
            return res.status(400).json({
              error: `Participant #${i + 1} must include valid Name, Age, and Gender (Male/Female).`,
            });
          }
          normalizedParticipants.push({
            serial_no: i + 1,
            name: pName,
            age: Math.floor(pAge),
            gender: pGender,
          });
        }
      }

      const photoFile = req.files?.photo?.[0] || null;
      const attachmentFiles = req.files?.attachments || [];

      const totalAttachmentSize = attachmentFiles.reduce((sum, f) => sum + f.size, 0);
      if (totalAttachmentSize > 10 * 1024 * 1024) {
        return res.status(400).json({
          error: 'Total attachments size must not exceed 10 MB.',
        });
      }

      const registrationCode = generateRegistrationCode();
      const accommodationRequired = body.accommodationRequired === 'Yes' ? 'Yes' : 'No';
      const pickupDropRequired = body.pickupDropRequired === 'Yes' ? 'Yes' : 'No';
      const accFromDate =
        accommodationRequired === 'Yes' && body.accommodationFromDate
          ? String(body.accommodationFromDate).trim()
          : null;
      const accFromTime =
        accommodationRequired === 'Yes' && body.accommodationFromTime
          ? String(body.accommodationFromTime).trim()
          : null;
      const accToDate =
        accommodationRequired === 'Yes' && body.accommodationToDate
          ? String(body.accommodationToDate).trim()
          : null;
      const accToTime =
        accommodationRequired === 'Yes' && body.accommodationToTime
          ? String(body.accommodationToTime).trim()
          : null;

      if (
        accommodationRequired === 'Yes' &&
        (!accFromDate || !accFromTime || !accToDate || !accToTime)
      ) {
        return res.status(400).json({
          error:
            'Please provide From Date, From Time, To Date, and To Time when Accommodation is required.',
        });
      }

      const yearsExp = Math.max(0, parseInt(body.yearsOfExperience || '0', 10) || 0);

      conn = await db.getConnection();
      await conn.beginTransaction();

      const [regResult] = await conn.query(
        `INSERT INTO registrations (
          registration_code, name, guru_name, institution_name, performing_art, category,
          years_of_experience, photo_path, photo_original_name, is_self,
          address_line_1, address_line_2, city, state, country, post_code,
          email, phone, mobile, whatsapp,
          titles_awards, notable_performances, video_links,
          accommodation_required, accommodation_from_date, accommodation_from_time,
          accommodation_to_date, accommodation_to_time, pickup_drop_required,
          message, declaration_accepted, terms_accepted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          registrationCode,
          String(body.name).trim(),
          String(body.guruName).trim(),
          String(body.institutionName).trim(),
          performingArt,
          category,
          yearsExp,
          photoFile ? `/uploads/photos/${photoFile.filename}` : null,
          photoFile ? photoFile.originalname : null,
          isSelf ? 1 : 0,
          String(body.addressLine1).trim(),
          body.addressLine2 ? String(body.addressLine2).trim() : null,
          String(body.city).trim(),
          String(body.state).trim(),
          String(body.country).trim(),
          String(body.postCode).trim(),
          String(body.email).trim(),
          body.phone ? String(body.phone).trim() : null,
          String(body.mobile).trim(),
          body.whatsapp ? String(body.whatsapp).trim() : null,
          body.titlesAwards ? String(body.titlesAwards).trim() : null,
          body.notablePerformances ? String(body.notablePerformances).trim() : null,
          body.videoLinks ? String(body.videoLinks).trim() : null,
          accommodationRequired,
          accFromDate,
          accFromTime,
          accToDate,
          accToTime,
          pickupDropRequired,
          body.message ? String(body.message).trim() : null,
          1,
          1,
        ]
      );

      const registrationId = regResult.insertId;

      for (const p of normalizedParticipants) {
        await conn.query(
          'INSERT INTO participants (registration_id, serial_no, name, age, gender) VALUES (?, ?, ?, ?, ?)',
          [registrationId, p.serial_no, p.name, p.age, p.gender]
        );
      }

      for (const file of attachmentFiles) {
        await conn.query(
          'INSERT INTO attachments (registration_id, file_path, original_name, mime_type, file_size) VALUES (?, ?, ?, ?, ?)',
          [
            registrationId,
            `/uploads/attachments/${file.filename}`,
            file.originalname,
            file.mimetype,
            file.size,
          ]
        );
      }

      await conn.commit();

      const [createdRows] = await db.query('SELECT * FROM registrations WHERE id = ?', [
        registrationId,
      ]);
      const createdReg = createdRows[0];

      let emailSent = false;
      let emailWarning = null;
      try {
        const mailResult = await sendRegistrationEmail(settings, createdReg, normalizedParticipants);
        emailSent = !mailResult.skipped;
      } catch (mailErr) {
        emailWarning = mailErr.message;
        console.warn('SMTP email notification failed:', mailErr.message);
      }

      return res.status(201).json({
        message: 'Registration submitted successfully!',
        registrationCode,
        id: registrationId,
        emailSent,
        emailWarning,
      });
    } catch (err) {
      if (conn) {
        try {
          await conn.rollback();
        } catch {
          // ignore rollback error
        }
      }
      return next(err);
    } finally {
      if (conn) conn.release();
    }
  });
});

module.exports = router;
