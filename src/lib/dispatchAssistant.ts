export type DispatchMessageLanguage = 'English' | 'Arabic' | 'Hindi' | 'Urdu';

export const DISPATCH_MESSAGE_LANGUAGES: DispatchMessageLanguage[] = [
  'English',
  'Arabic',
  'Hindi',
  'Urdu',
];

export const DISPATCH_DOC_CATEGORIES = [
  'Delivery note / waybill',
  'Invoice or packing list',
  'Customer purchase order or release letter',
  'Gate pass / site access permit',
  'Customs or permit papers',
] as const;

export interface DispatchDocItem {
  category: string;
  filename: string;
}

export interface DispatchAssistantInput {
  jobNo: string;
  scheduledDate: string;
  scheduledTime?: string;
  pickupLocation: string;
  pickupContact?: string;
  deliveryLocation: string;
  dropoffContact?: string;
  cargoDescription?: string;
  containerSize?: string;
  vehicleRequired?: string;
  driverName: string;
  driverPhone?: string;
  driverEmail?: string;
  vehiclePlate?: string;
  ccEmail?: string;
  dispatcherName?: string;
  dispatcherPhone?: string;
  companyName?: string;
  language?: DispatchMessageLanguage | string;
  documents: DispatchDocItem[];
}

function slugSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function sanitizeJobCode(jobNo: string): string {
  const cleaned = String(jobNo || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-');
  return cleaned || 'JOB-ASSIGNMENT';
}

export function formatJobAttachmentFilename(
  jobNo: string,
  docCategory: string,
  originalName: string
): string {
  const safeJob = sanitizeJobCode(jobNo);
  const dot = originalName.lastIndexOf('.');
  const rawExt = dot >= 0 ? originalName.slice(dot).toLowerCase() : '.pdf';
  const ext = /^\.[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : '.pdf';
  const baseLabel = slugSegment(docCategory) || slugSegment(originalName.replace(/\.[^.]+$/, '')) || 'document';
  const alreadyPrefixed = originalName.toUpperCase().startsWith(safeJob.toUpperCase());
  if (alreadyPrefixed) {
    const cleanOrig = originalName
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleanOrig || `${safeJob}-${baseLabel}${ext}`;
  }
  return `${safeJob}-${baseLabel}${ext}`;
}

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function normalizeLanguage(lang?: string): DispatchMessageLanguage {
  if (lang === 'Arabic' || lang === 'Hindi' || lang === 'Urdu') return lang;
  return 'English';
}

function shortPlace(value: string): string {
  const firstPart = value.split(',')[0]?.trim() || value.trim();
  return firstPart.slice(0, 42);
}

export function buildDriverWhatsAppMessage(input: DispatchAssistantInput): string {
  const lang = normalizeLanguage(input.language);
  const job = sanitizeJobCode(input.jobNo);
  const dateTime = [input.scheduledDate, input.scheduledTime].filter(Boolean).join(', ');
  const pickupLine = input.pickupContact
    ? `${input.pickupLocation} (${input.pickupContact})`
    : input.pickupLocation;
  const dropoffLine = input.dropoffContact
    ? `${input.deliveryLocation} (${input.dropoffContact})`
    : input.deliveryLocation;
  const cargoLine =
    input.cargoDescription?.trim() ||
    [input.containerSize, input.vehicleRequired].filter(Boolean).join(' · ') ||
    'Container / Freight Cargo';
  const vehicleLine = [input.vehicleRequired, input.vehiclePlate].filter(Boolean).join(' | ');
  const docNames =
    input.documents.length > 0
      ? input.documents.map((d, i) => `${i + 1}. ${d.filename}`).join('\n')
      : 'None attached';

  if (lang === 'Arabic') {
    return [
      `مرحباً ${input.driverName}، مهمة توصيل جديدة:`,
      `رقم المهمة: ${job}`,
      `الموعد: ${dateTime}`,
      `التحميل: ${pickupLine}`,
      `التسليم: ${dropoffLine}`,
      `الشحنة: ${cargoLine}`,
      vehicleLine ? `المركبة: ${vehicleLine}` : '',
      `المستندات:\n${docNames}`,
      `Documents also sent to your email. (تم إرسال المستندات إلى بريدك الإلكتروني أيضاً)`,
      `الرجاء الرد بكلمة "CONFIRMED" لقبول المهمة.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'Hindi') {
    return [
      `नमस्ते ${input.driverName}, नया डिलीवरी जॉब असाइन हुआ है:`,
      `जॉब नं: ${job}`,
      `दिनांक व समय: ${dateTime}`,
      `पिकअप: ${pickupLine}`,
      `ड्रॉप-ऑफ: ${dropoffLine}`,
      `माल: ${cargoLine}`,
      vehicleLine ? `वाहन: ${vehicleLine}` : '',
      `संलग्न दस्तावेज़:\n${docNames}`,
      `Documents also sent to your email. (दस्तावेज़ आपके ईमेल पर भी भेजे गए हैं)`,
      `जॉब स्वीकार करने के लिए "CONFIRMED" लिखकर जवाब दें।`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'Urdu') {
    return [
      `السلام علیکم ${input.driverName}، نئی ڈیلیوری جاب تفویض کی گئی ہے:`,
      `جاب نمبر: ${job}`,
      `تاریخ اور وقت: ${dateTime}`,
      `پک اپ: ${pickupLine}`,
      `ڈراپ آف: ${dropoffLine}`,
      `کارگو: ${cargoLine}`,
      vehicleLine ? `گاڑی: ${vehicleLine}` : '',
      `منسلک دستاویزات:\n${docNames}`,
      `Documents also sent to your email. (دستاویزات آپ کے ای میل پر بھی بھیج دی گئی ہیں)`,
      `جاب قبول کرنے کے لیے "CONFIRMED" لکھ کر جواب دیں۔`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Hi ${input.driverName}, new delivery job assigned:`,
    `Job No: ${job}`,
    `When: ${dateTime}`,
    `Pickup: ${pickupLine}`,
    `Drop-off: ${dropoffLine}`,
    `Cargo: ${cargoLine}`,
    vehicleLine ? `Vehicle: ${vehicleLine}` : '',
    `Documents:\n${docNames}`,
    `Documents also sent to your email.`,
    `Please reply "CONFIRMED" to accept the job.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildDriverDispatchEmail(input: DispatchAssistantInput): {
  to: string;
  cc: string;
  subject: string;
  text: string;
  html: string;
  attachmentReminder: string;
} {
  const job = sanitizeJobCode(input.jobNo);
  const pickupShort = shortPlace(input.pickupLocation || 'Pickup');
  const dropoffShort = shortPlace(input.deliveryLocation || 'Drop-off');
  const dateLabel = input.scheduledDate || new Date().toISOString().slice(0, 10);
  const timeLabel = input.scheduledTime || 'Scheduled Dispatch';
  const company = input.companyName?.trim() || 'GMG TRANSPORT LLC';
  const dispatcherName = input.dispatcherName?.trim() || 'Dispatch Desk';
  const dispatcherPhone = input.dispatcherPhone?.trim() || '+971 50 272 8715';
  const vehicleInfo =
    [input.vehicleRequired, input.vehiclePlate ? `Plate: ${input.vehiclePlate}` : '']
      .filter(Boolean)
      .join(' | ') || 'Assigned Fleet Truck';
  const cargoInfo =
    input.cargoDescription?.trim() ||
    `${input.containerSize || 'Container'} freight cargo`;

  const subject = `Job Assignment ${job} - ${pickupShort} to ${dropoffShort} - ${dateLabel}`;

  const numberedDocs =
    input.documents.length > 0
      ? input.documents.map((d, idx) => `${idx + 1}. ${d.filename} (${d.category})`).join('\n')
      : '1. No external PDF documents attached — check Driver Portal notes.';

  const instructions = [
    '- Check the cargo against the delivery note at pickup',
    "- Get the receiver's signature and stamp on the delivery note",
    '- Send a photo of the signed delivery note after drop-off',
    `- Call dispatch on ${dispatcherPhone} for any delay or problem`,
    '- Reply to this email or WhatsApp "CONFIRMED"',
  ];

  const text = [
    `Dear ${input.driverName},`,
    '',
    `You have been assigned delivery job ${job}. Please review all details and attached documents below:`,
    '',
    'JOB SUMMARY',
    `- Job / Order No.: ${job}`,
    `- Date & Time: ${dateLabel}${input.scheduledTime ? `, ${timeLabel}` : ''}`,
    `- Pickup Location: ${input.pickupLocation}${input.pickupContact ? ` | Contact: ${input.pickupContact}` : ''}`,
    `- Drop-off Location: ${input.deliveryLocation}${input.dropoffContact ? ` | Contact: ${input.dropoffContact}` : ''}`,
    `- Cargo Description: ${cargoInfo}`,
    `- Vehicle & Plate: ${vehicleInfo}`,
    '',
    'ATTACHED DOCUMENTS',
    numberedDocs,
    '',
    'DRIVER INSTRUCTIONS',
    ...instructions,
    '',
    'Regards,',
    dispatcherName,
    company,
    `Phone: ${dispatcherPhone}`,
  ].join('\n');

  const esc = (s: string) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const docsHtml =
    input.documents.length > 0
      ? `<ol style="margin:6px 0 0 18px;padding:0">${input.documents
          .map(
            (d) =>
              `<li style="margin-bottom:4px"><strong>${esc(d.filename)}</strong> <span style="color:#64748B">(${esc(d.category)})</span></li>`
          )
          .join('')}</ol>`
      : '<p style="margin:4px 0;color:#64748B">No external PDF attachments included.</p>';

  const html = `<div style="font-family:sans-serif;color:#10243A;max-width:640px;line-height:1.5">
    <h2 style="margin:0 0 12px">Job Assignment: ${esc(job)}</h2>
    <p>Dear ${esc(input.driverName)},</p>
    <p>You have been assigned delivery job <strong>${esc(job)}</strong>. Please review the details and attached PDF documents below:</p>
    <div style="background:#F2F5F8;border:1px solid #CBD5E1;border-radius:8px;padding:14px;margin:14px 0">
      <p style="margin:4px 0"><strong>Job / Order No.:</strong> ${esc(job)}</p>
      <p style="margin:4px 0"><strong>Date &amp; Time:</strong> ${esc(dateLabel)}${input.scheduledTime ? `, ${esc(timeLabel)}` : ''}</p>
      <p style="margin:4px 0"><strong>Pickup:</strong> ${esc(input.pickupLocation)}${input.pickupContact ? ` <br/><span style="color:#475569">Contact: ${esc(input.pickupContact)}</span>` : ''}</p>
      <p style="margin:4px 0"><strong>Drop-off:</strong> ${esc(input.deliveryLocation)}${input.dropoffContact ? ` <br/><span style="color:#475569">Contact: ${esc(input.dropoffContact)}</span>` : ''}</p>
      <p style="margin:4px 0"><strong>Cargo:</strong> ${esc(cargoInfo)}</p>
      <p style="margin:4px 0"><strong>Vehicle &amp; Plate:</strong> ${esc(vehicleInfo)}</p>
    </div>
    <h3 style="margin:14px 0 6px;font-size:14px">Attached Documents</h3>
    ${docsHtml}
    <h3 style="margin:14px 0 6px;font-size:14px">Driver Instructions</h3>
    <ul style="margin:6px 0 14px 18px;padding:0">
      <li>Check the cargo against the delivery note at pickup</li>
      <li>Get the receiver's signature and stamp on the delivery note</li>
      <li>Send a photo of the signed delivery note after drop-off</li>
      <li>Call dispatch on <strong>${esc(dispatcherPhone)}</strong> for any delay or problem</li>
      <li>Reply to this email or WhatsApp <strong>"CONFIRMED"</strong></li>
    </ul>
    <p style="margin-top:16px">Regards,<br/><strong>${esc(dispatcherName)}</strong><br/>${esc(company)}<br/>Phone: ${esc(dispatcherPhone)}</p>
  </div>`;

  const attachmentReminder =
    input.documents.length > 0
      ? `Reminder: Confirm all ${input.documents.length} PDF document(s) named with ${job} are attached before sending.`
      : `Reminder: Attach all required Job No. (${job}) PDF documents before sending.`;

  return {
    to: input.driverEmail || '',
    cc: input.ccEmail || '',
    subject,
    text,
    html,
    attachmentReminder,
  };
}

export function buildDispatchLogEntry(input: {
  jobNo: string;
  driverName: string;
  pickupLocation: string;
  deliveryLocation: string;
  scheduledDate: string;
  scheduledTime?: string;
}): string {
  const job = sanitizeJobCode(input.jobNo);
  const when = [input.scheduledDate, input.scheduledTime].filter(Boolean).join(' ');
  return `${job} | ${input.driverName} | ${shortPlace(input.pickupLocation)} | ${shortPlace(input.deliveryLocation)} | ${when} | Status: Assigned, Documents sent (WhatsApp + Email).`;
}

export function buildWhatsAppDirectUrl(phone: string | undefined, message: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  const normalizedPhone = digits.startsWith('0') && digits.length >= 9 ? `971${digits.slice(1)}` : digits;
  const encoded = encodeURIComponent(message);
  return normalizedPhone ? `https://wa.me/${normalizedPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
