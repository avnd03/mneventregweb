const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

async function generateRegistrationsExcel(submissions, eventName = 'Bharathanatyam Dance Event') {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = eventName;
  workbook.created = new Date();

  const regSheet = workbook.addWorksheet('Registrations', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  regSheet.columns = [
    { header: 'Reg. Code', key: 'registration_code', width: 18 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Submitted At', key: 'created_at', width: 20 },
    { header: 'Name', key: 'name', width: 24 },
    { header: 'Guru / Mentor', key: 'guru_name', width: 24 },
    { header: 'Institution', key: 'institution_name', width: 26 },
    { header: 'Performing Art', key: 'performing_art', width: 18 },
    { header: 'Category', key: 'category', width: 12 },
    { header: 'Experience (Yrs)', key: 'years_of_experience', width: 16 },
    { header: 'Solo Self?', key: 'is_self', width: 12 },
    { header: 'Participants Summary', key: 'participants_summary', width: 38 },
    { header: 'Address Line 1', key: 'address_line_1', width: 26 },
    { header: 'Address Line 2', key: 'address_line_2', width: 24 },
    { header: 'City', key: 'city', width: 16 },
    { header: 'State', key: 'state', width: 16 },
    { header: 'Country', key: 'country', width: 16 },
    { header: 'Post Code', key: 'post_code', width: 14 },
    { header: 'Email', key: 'email', width: 26 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Mobile', key: 'mobile', width: 16 },
    { header: 'WhatsApp', key: 'whatsapp', width: 16 },
    { header: 'Titles & Awards', key: 'titles_awards', width: 30 },
    { header: 'Notable Performances', key: 'notable_performances', width: 30 },
    { header: 'Video Links', key: 'video_links', width: 30 },
    { header: 'Accommodation', key: 'accommodation_required', width: 15 },
    { header: 'Accomm. From Date', key: 'accommodation_from_date', width: 16 },
    { header: 'Accomm. From Time', key: 'accommodation_from_time', width: 16 },
    { header: 'Accomm. To Date', key: 'accommodation_to_date', width: 16 },
    { header: 'Accomm. To Time', key: 'accommodation_to_time', width: 16 },
    { header: 'Pickup/Drop', key: 'pickup_drop_required', width: 14 },
    { header: 'Message', key: 'message', width: 30 },
    { header: 'Declaration', key: 'declaration_accepted', width: 14 },
    { header: 'Terms Accepted', key: 'terms_accepted', width: 16 },
  ];

  const headerRow = regSheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF7B1E26' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  const partSheet = workbook.addWorksheet('Participants', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  partSheet.columns = [
    { header: 'Reg. Code', key: 'registration_code', width: 18 },
    { header: 'Applicant Name', key: 'applicant_name', width: 24 },
    { header: 'Performing Art', key: 'performing_art', width: 18 },
    { header: 'Category', key: 'category', width: 12 },
    { header: 'S.No.', key: 'serial_no', width: 10 },
    { header: 'Participant Name', key: 'participant_name', width: 26 },
    { header: 'Age', key: 'age', width: 10 },
    { header: 'Gender', key: 'gender', width: 12 },
  ];

  const partHeader = partSheet.getRow(1);
  partHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  partHeader.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF7B1E26' },
  };
  partHeader.height = 24;

  for (const sub of submissions) {
    const participants = sub.participants || [];
    const participantsSummary =
      sub.category === 'Solo' && sub.is_self
        ? `Self (${sub.name})`
        : participants.map((p) => `${p.serial_no}. ${p.name} (${p.age}/${p.gender})`).join('; ');

    regSheet.addRow({
      registration_code: sub.registration_code,
      status: sub.status,
      created_at: sub.created_at ? new Date(sub.created_at).toISOString().slice(0, 19).replace('T', ' ') : '',
      name: sub.name,
      guru_name: sub.guru_name,
      institution_name: sub.institution_name,
      performing_art: sub.performing_art,
      category: sub.category,
      years_of_experience: sub.years_of_experience,
      is_self: sub.category === 'Solo' ? (sub.is_self ? 'Yes' : 'No') : 'N/A',
      participants_summary: participantsSummary,
      address_line_1: sub.address_line_1,
      address_line_2: sub.address_line_2 || '',
      city: sub.city,
      state: sub.state,
      country: sub.country,
      post_code: sub.post_code,
      email: sub.email,
      phone: sub.phone || '',
      mobile: sub.mobile,
      whatsapp: sub.whatsapp || '',
      titles_awards: sub.titles_awards || '',
      notable_performances: sub.notable_performances || '',
      video_links: sub.video_links || '',
      accommodation_required: sub.accommodation_required,
      accommodation_from_date: sub.accommodation_from_date || '',
      accommodation_from_time: sub.accommodation_from_time || '',
      accommodation_to_date: sub.accommodation_to_date || '',
      accommodation_to_time: sub.accommodation_to_time || '',
      pickup_drop_required: sub.pickup_drop_required || 'No',
      message: sub.message || '',
      declaration_accepted: sub.declaration_accepted ? 'Accepted' : 'No',
      terms_accepted: sub.terms_accepted ? 'Accepted' : 'No',
    });

    if (sub.category === 'Solo' && sub.is_self && participants.length === 0) {
      partSheet.addRow({
        registration_code: sub.registration_code,
        applicant_name: sub.name,
        performing_art: sub.performing_art,
        category: sub.category,
        serial_no: 1,
        participant_name: `${sub.name} (Self)`,
        age: '-',
        gender: '-',
      });
    } else {
      for (const p of participants) {
        partSheet.addRow({
          registration_code: sub.registration_code,
          applicant_name: sub.name,
          performing_art: sub.performing_art,
          category: sub.category,
          serial_no: p.serial_no,
          participant_name: p.name,
          age: p.age,
          gender: p.gender,
        });
      }
    }
  }

  return workbook;
}

function generateSubmissionPdf(submission, eventName = 'Natya Kala Utsav - Bharathanatyam Dance Event', uploadsRoot) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 42, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const maroon = '#7B1E26';
    const gold = '#C59B27';
    const ink = '#1F1A17';
    const muted = '#5C4F45';

    // Top Header Banner
    doc.rect(42, 36, doc.page.width - 84, 68).fill(maroon);
    doc.rect(42, 104, doc.page.width - 84, 3).fill(gold);

    doc
      .fillColor('#FAF6F0')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text(eventName, 56, 48, { width: doc.page.width - 112, align: 'center' });

    doc
      .fillColor('#F3D98B')
      .font('Helvetica')
      .fontSize(11)
      .text(`Registration Form  |  Ref: ${submission.registration_code}  |  Status: ${submission.status}`, 56, 76, {
        width: doc.page.width - 112,
        align: 'center',
      });

    doc.y = 122;

    const ensureSpace = (needed = 80) => {
      if (doc.y + needed > doc.page.height - 50) {
        doc.addPage();
      }
    };

    const sectionTitle = (title) => {
      ensureSpace(60);
      doc.moveDown(0.5);
      const y = doc.y;
      doc.rect(42, y, doc.page.width - 84, 22).fill('#F3EADB');
      doc.rect(42, y, 4, 22).fill(maroon);
      doc
        .fillColor(maroon)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(title, 54, y + 5);
      doc.y = y + 28;
    };

    const drawField = (label, value, maxWidth = doc.page.width - 84) => {
      ensureSpace(26);
      const startY = doc.y;
      doc
        .fillColor(muted)
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(`${label}:`, 46, startY, { width: 150 });
      doc
        .fillColor(ink)
        .font('Helvetica')
        .fontSize(10)
        .text(value !== null && value !== undefined && value !== '' ? String(value) : '—', 200, startY, {
          width: maxWidth - 160,
        });
      doc.y = Math.max(doc.y, startY + 15) + 3;
    };

    // Section 1 + Photo
    sectionTitle('Section 1 - Personal Details');
    const sec1StartY = doc.y;
    let photoDrawn = false;
    if (submission.photo_path && uploadsRoot) {
      const fullPhotoPath = path.join(uploadsRoot, submission.photo_path.replace(/^\/uploads\//, ''));
      if (fs.existsSync(fullPhotoPath)) {
        const ext = path.extname(fullPhotoPath).toLowerCase();
        if (['.jpg', '.jpeg', '.png'].includes(ext)) {
          try {
            doc.image(fullPhotoPath, doc.page.width - 142, sec1StartY, {
              fit: [96, 112],
              align: 'center',
              valign: 'center',
            });
            doc.rect(doc.page.width - 142, sec1StartY, 96, 112).stroke(gold);
            photoDrawn = true;
          } catch {
            // Skip image if unreadable format
          }
        }
      }
    }

    const sec1Width = photoDrawn ? doc.page.width - 200 : doc.page.width - 84;
    drawField('Name', submission.name, sec1Width);
    drawField('Guru / Mentor Name', submission.guru_name, sec1Width);
    drawField('Institution Name', submission.institution_name, sec1Width);
    drawField('Performing Art', submission.performing_art, sec1Width);
    drawField('Category', submission.category, sec1Width);
    drawField('Years of Experience', `${submission.years_of_experience} years`, sec1Width);

    if (photoDrawn && doc.y < sec1StartY + 120) {
      doc.y = sec1StartY + 120;
    }

    // Section 2
    sectionTitle('Section 2 - Participants Details');
    if (submission.category === 'Solo') {
      drawField('Self Participation', submission.is_self ? 'Yes (Self)' : 'No (Other Participant)');
    }
    const participants = submission.participants || [];
    if (participants.length > 0) {
      ensureSpace(45);
      const tableTop = doc.y + 4;
      const colX = [46, 95, 330, 410];
      doc.rect(46, tableTop, doc.page.width - 92, 20).fill('#EDE2D0');
      doc.fillColor(maroon).font('Helvetica-Bold').fontSize(9.5);
      doc.text('S.No.', colX[0] + 4, tableTop + 5);
      doc.text('Name', colX[1] + 4, tableTop + 5);
      doc.text('Age', colX[2] + 4, tableTop + 5);
      doc.text('Gender', colX[3] + 4, tableTop + 5);
      doc.y = tableTop + 22;

      for (const p of participants) {
        ensureSpace(22);
        const rowY = doc.y;
        doc.fillColor(ink).font('Helvetica').fontSize(9.5);
        doc.text(String(p.serial_no), colX[0] + 4, rowY + 3);
        doc.text(p.name, colX[1] + 4, rowY + 3, { width: 225 });
        doc.text(String(p.age), colX[2] + 4, rowY + 3);
        doc.text(p.gender, colX[3] + 4, rowY + 3);
        doc
          .moveTo(46, rowY + 19)
          .lineTo(doc.page.width - 46, rowY + 19)
          .strokeColor('#E5D8C5')
          .lineWidth(0.5)
          .stroke();
        doc.y = rowY + 21;
      }
    } else if (submission.category === 'Solo' && submission.is_self) {
      drawField('Participant', `${submission.name} (Self)`);
    }

    // Section 3
    sectionTitle('Section 3 - Communication Details');
    drawField('Address Line 1', submission.address_line_1);
    drawField('Address Line 2', submission.address_line_2);
    drawField('City / State', `${submission.city}, ${submission.state}`);
    drawField('Country / Post Code', `${submission.country} - ${submission.post_code}`);
    drawField('Email', submission.email);
    drawField('Phone', submission.phone);
    drawField('Mobile', submission.mobile);
    drawField('WhatsApp', submission.whatsapp);

    // Section 4
    sectionTitle('Section 4 - Academic Details');
    drawField('Titles & Awards', submission.titles_awards);
    drawField('Notable Performances', submission.notable_performances);
    drawField('Video Links', submission.video_links);
    const attNames = (submission.attachments || []).map((a) => a.original_name).join(', ');
    drawField('Attachments', attNames || 'None');

    // Section 5, 6 & 7
    sectionTitle('Section 5, 6 & 7 - Special Requests, Terms & Declaration');
    drawField('Accommodation Required', submission.accommodation_required);
    if (submission.accommodation_required === 'Yes') {
      drawField(
        'Accommodation Period',
        `From ${submission.accommodation_from_date || '—'} ${submission.accommodation_from_time || ''} To ${submission.accommodation_to_date || '—'} ${submission.accommodation_to_time || ''}`
      );
    }
    drawField('Pickup/Drop Required', submission.pickup_drop_required || 'No');
    drawField('Message', submission.message);
    drawField('Declaration', submission.declaration_accepted ? 'Confirmed: Given details are true' : 'Not accepted');
    drawField('Terms & Conditions', submission.terms_accepted ? 'Read & Agreed' : 'Not accepted');
    drawField('Submitted On', submission.created_at ? new Date(submission.created_at).toUTCString() : '');

    doc.end();
  });
}

module.exports = {
  generateRegistrationsExcel,
  generateSubmissionPdf,
};
