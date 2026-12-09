const nodemailer = require('nodemailer');

function buildTransporter(settings) {
  if (!settings || !settings.smtp_host) {
    throw new Error('SMTP host is not configured.');
  }

  return nodemailer.createTransport({
    host: settings.smtp_host,
    port: Number(settings.smtp_port || 587),
    secure: Boolean(settings.smtp_secure),
    auth: settings.smtp_user
      ? {
          user: settings.smtp_user,
          pass: settings.smtp_pass || '',
        }
      : undefined,
  });
}

function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendRegistrationEmail(settings, registration, participants) {
  if (!settings || !settings.smtp_enabled || !settings.smtp_host) {
    return { skipped: true, reason: 'SMTP is disabled or unconfigured.' };
  }

  const transporter = buildTransporter(settings);
  const fromEmail = settings.smtp_from_email || settings.smtp_user;
  const fromName = settings.smtp_from_name || settings.event_name || 'Natya Kala Utsav';
  const from = fromEmail ? `"${fromName}" <${fromEmail}>` : fromName;

  const participantRows =
    participants && participants.length > 0
      ? participants
          .map(
            (p) =>
              `<tr>
                <td style="padding:6px 10px;border:1px solid #e5d8c5;">${p.serial_no}</td>
                <td style="padding:6px 10px;border:1px solid #e5d8c5;">${escapeHtml(p.name)}</td>
                <td style="padding:6px 10px;border:1px solid #e5d8c5;">${escapeHtml(p.age)}</td>
                <td style="padding:6px 10px;border:1px solid #e5d8c5;">${escapeHtml(p.gender)}</td>
              </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="padding:6px 10px;border:1px solid #e5d8c5;">Self (${escapeHtml(registration.name)})</td></tr>`;

  const html = `
    <div style="font-family:Georgia,'Times New Roman',serif;max-width:640px;margin:0 auto;background:#faf6f0;border:2px solid #c59b27;border-radius:8px;overflow:hidden;color:#1f1a17;">
      <div style="background:#7b1e26;color:#faf6f0;padding:24px;text-align:center;">
        <h1 style="margin:0;font-size:22px;letter-spacing:0.5px;">${escapeHtml(settings.event_name)}</h1>
        <p style="margin:6px 0 0;color:#f3d98b;font-size:14px;">Registration Confirmation</p>
      </div>
      <div style="padding:24px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;">
        <p>Namaskaram <strong>${escapeHtml(registration.name)}</strong>,</p>
        <p>Thank you for registering for <strong>${escapeHtml(settings.event_name)}</strong>. Your application has been received and recorded.</p>
        <div style="background:#ffffff;border:1px solid #e5d8c5;border-radius:6px;padding:14px;margin:16px 0;">
          <p style="margin:4px 0;"><strong>Registration ID:</strong> ${escapeHtml(registration.registration_code)}</p>
          <p style="margin:4px 0;"><strong>Performing Art:</strong> ${escapeHtml(registration.performing_art)}</p>
          <p style="margin:4px 0;"><strong>Category:</strong> ${escapeHtml(registration.category)}</p>
          <p style="margin:4px 0;"><strong>Guru / Mentor:</strong> ${escapeHtml(registration.guru_name)}</p>
          <p style="margin:4px 0;"><strong>Institution:</strong> ${escapeHtml(registration.institution_name)}</p>
          <p style="margin:4px 0;"><strong>Accommodation Required:</strong> ${escapeHtml(registration.accommodation_required)}${
            registration.accommodation_required === 'Yes'
              ? ` (${escapeHtml(registration.accommodation_from_date)} ${escapeHtml(
                  registration.accommodation_from_time
                )} to ${escapeHtml(registration.accommodation_to_date)} ${escapeHtml(
                  registration.accommodation_to_time
                )})`
              : ''
          }</p>
          <p style="margin:4px 0;"><strong>Pickup/Drop Required:</strong> ${escapeHtml(registration.pickup_drop_required || 'No')}</p>
        </div>
        <h3 style="color:#7b1e26;margin:18px 0 8px;">Participants</h3>
        <table style="width:100%;border-collapse:collapse;background:#ffffff;">
          <thead>
            <tr style="background:#f3eadb;color:#7b1e26;">
              <th style="padding:8px 10px;border:1px solid #e5d8c5;text-align:left;">S.No.</th>
              <th style="padding:8px 10px;border:1px solid #e5d8c5;text-align:left;">Name</th>
              <th style="padding:8px 10px;border:1px solid #e5d8c5;text-align:left;">Age</th>
              <th style="padding:8px 10px;border:1px solid #e5d8c5;text-align:left;">Gender</th>
            </tr>
          </thead>
          <tbody>${participantRows}</tbody>
        </table>
        <p style="margin-top:20px;color:#5c4f45;font-size:13px;">Our organizing committee will review your submission and reach out if any additional details are required.</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from,
    to: registration.email,
    subject: `Registration Received (${registration.registration_code}) - ${settings.event_name}`,
    html,
  });

  return { skipped: false };
}

async function sendTestEmail(settings, recipientEmail) {
  const transporter = buildTransporter(settings);
  await transporter.verify();

  const fromEmail = settings.smtp_from_email || settings.smtp_user;
  const fromName = settings.smtp_from_name || 'Natya Kala Utsav';
  const from = fromEmail ? `"${fromName}" <${fromEmail}>` : fromName;

  await transporter.sendMail({
    from,
    to: recipientEmail,
    subject: `SMTP Configuration Test - ${fromName}`,
    html: `
      <div style="font-family:Arial,sans-serif;padding:20px;border:1px solid #c59b27;border-radius:6px;max-width:520px;">
        <h2 style="color:#7b1e26;margin-top:0;">SMTP Connection Successful</h2>
        <p>This is a test email from the <strong>${escapeHtml(fromName)}</strong> registration admin portal.</p>
        <p style="font-size:13px;color:#555;">Sent via ${escapeHtml(settings.smtp_host)}:${escapeHtml(settings.smtp_port)}</p>
      </div>
    `,
  });
}

module.exports = {
  sendRegistrationEmail,
  sendTestEmail,
};
