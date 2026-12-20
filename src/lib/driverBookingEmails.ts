export type DriverEmailLanguage =
  | 'English'
  | 'English + Arabic'
  | 'English + Hindi'
  | 'English + Urdu';

export const DRIVER_EMAIL_LANGUAGES: DriverEmailLanguage[] = [
  'English',
  'English + Arabic',
  'English + Hindi',
  'English + Urdu',
];

export type PaymentMode = 'paid_online' | 'cash_on_delivery' | 'custom';

export interface DriverBookingEmailInput {
  bookingId: string;
  driverName: string;
  driverEmail?: string;
  customerName?: string;
  customerPhone?: string;
  passengers?: string;
  luggage?: string;
  date: string;
  pickupTime: string;
  pickupLocation: string;
  pickupMapsUrl?: string;
  dropoffLocation?: string;
  dropoffMapsUrl?: string;
  stops?: string;
  flightInfo?: string;
  vehicleType?: string;
  serviceType?: string;
  duration?: string;
  paymentMode?: PaymentMode;
  cashAmountAed?: string;
  paymentText?: string;
  driverPayment?: string;
  specialRequests?: string;
  driverNotes?: string;
  dispatcherName?: string;
  companyName?: string;
  dispatcherPhone?: string;
  dispatcherEmail?: string;
  language?: DriverEmailLanguage;
}

export interface GeneratedDriverEmail {
  subject: string;
  text: string;
  html: string;
}

function clean(value: unknown, maxLen = 500): string {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\0/g, '')
    .trim()
    .slice(0, maxLen);
}

function cleanSingleLine(value: unknown, maxLen = 200): string {
  return clean(value, maxLen).replace(/\n+/g, ' ').trim();
}

/** Rejects blank or purely numeric placeholder names (e.g. "674747") and falls back to company name. */
export function sanitizeDispatcherName(raw: unknown, fallback = 'GMG Transport LLC'): string {
  const cleaned = cleanSingleLine(raw, 120);
  if (!cleaned) return fallback;
  // Require at least one letter (Latin, Arabic, Devanagari/Urdu script) so numeric IDs never appear in signatures
  if (!/[a-zA-Z\u0600-\u06FF\u0900-\u097F]/.test(cleaned)) {
    return fallback;
  }
  return cleaned;
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpUrl(raw?: string): string {
  const val = cleanSingleLine(raw, 600);
  if (!val) return '';
  try {
    const u = new URL(val);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function resolvePaymentSummary(input: DriverBookingEmailInput): {
  label: string;
  isCashToCollect: boolean;
} {
  const mode = input.paymentMode || 'paid_online';
  const amount = cleanSingleLine(input.cashAmountAed, 60);
  const custom = cleanSingleLine(input.paymentText, 160);

  if (custom) {
    const lower = custom.toLowerCase();
    const isCash = lower.includes('cash') || lower.includes('collect') || lower.includes('cod');
    return { label: custom, isCashToCollect: isCash };
  }
  if (mode === 'cash_on_delivery') {
    return {
      label: amount ? `Cash on delivery — Collect AED ${amount}` : 'Cash on delivery (confirm amount with dispatch)',
      isCashToCollect: true,
    };
  }
  if (mode === 'paid_online') {
    return { label: 'Paid online (do not collect cash)', isCashToCollect: false };
  }
  return { label: '', isCashToCollect: false };
}

function getSecondaryReminderBlock(lang: DriverEmailLanguage, emergencyPhone: string): {
  text: string;
  html: string;
} {
  if (lang === 'English + Arabic') {
    const lines = [
      'تذكيرات الرحلة (العربية):',
      '1. الوصول قبل موعد الاستلام بـ 10 إلى 15 دقيقة.',
      '2. فحص المركبة (النظافة، الوقود، التكييف، ومقعد الأطفال عند الحاجة).',
      '3. التواصل مع العميل عند التوجه إليه.',
      '4. حمل لوحة اسم واضحة إذا كان الاستلام من المطار.',
      '5. إرسال رسالة لي عند الوصول، وبعد الاستلام، وبعد الإنزال.',
      '6. تحصيل المبلغ فقط إذا كان الدفع نقداً، وإرسال صورة للإيصال أو التأكيد.',
      `رقم الطوارئ: ${emergencyPhone}`,
    ];
    return {
      text: `\n---\n${lines.join('\n')}`,
      html: `<div dir="rtl" style="margin-top:18px;padding-top:14px;border-top:1px solid #E2E8F0;font-family:sans-serif;text-align:right;color:#10243A">
        <p style="margin:0 0 8px;font-weight:700">${escapeHtml(lines[0])}</p>
        <ol style="margin:0;padding:0 18px 0 0;line-height:1.65">${lines
          .slice(1, 7)
          .map((l) => `<li>${escapeHtml(l.replace(/^\d+\.\s*/, ''))}</li>`)
          .join('')}</ol>
        <p style="margin:10px 0 0;font-weight:600">${escapeHtml(lines[7])}</p>
      </div>`,
    };
  }

  if (lang === 'English + Hindi') {
    const lines = [
      'महत्वपूर्ण रिमाइंडर (हिन्दी):',
      '1. पिकअप समय से 10–15 मिनट पहले पहुँचें।',
      '2. गाड़ी जाँचें (सफाई, ईंधन, एसी, और ज़रूरत हो तो चाइल्ड सीट)।',
      '3. रवाना होते समय ग्राहक से संपर्क करें।',
      '4. एयरपोर्ट पिकअप हो तो नाम का बोर्ड साथ रखें।',
      '5. पहुँचने पर, पिकअप के बाद, और ड्रॉप-ऑफ के बाद मुझे मैसेज करें।',
      '6. कैश केवल तभी लें जब बुकिंग में कैश लिखा हो, और रसीद की फोटो भेजें।',
      `आपातकालीन संपर्क: ${emergencyPhone}`,
    ];
    return {
      text: `\n---\n${lines.join('\n')}`,
      html: `<div style="margin-top:18px;padding-top:14px;border-top:1px solid #E2E8F0;font-family:sans-serif;color:#10243A">
        <p style="margin:0 0 8px;font-weight:700">${escapeHtml(lines[0])}</p>
        <ol style="margin:0;padding:0 0 0 18px;line-height:1.65">${lines
          .slice(1, 7)
          .map((l) => `<li>${escapeHtml(l.replace(/^\d+\.\s*/, ''))}</li>`)
          .join('')}</ol>
        <p style="margin:10px 0 0;font-weight:600">${escapeHtml(lines[7])}</p>
      </div>`,
    };
  }

  if (lang === 'English + Urdu') {
    const lines = [
      'اہم یاد دہانیاں (اردو):',
      '1. پک اپ کے وقت سے 10 سے 15 منٹ پہلے پہنچیں۔',
      '2. گاڑی چیک کریں (صفائی، فیول، اے سی، اور ضرورت ہو تو چائلڈ سیٹ)۔',
      '3. روانہ ہوتے وقت کسٹمر سے رابطہ کریں۔',
      '4. ایئرپورٹ پک اپ ہو تو نام کا بورڈ ساتھ رکھیں۔',
      '5. پہنچنے پر، پک اپ کے بعد، اور ڈراپ آف کے بعد مجھے میسج کریں۔',
      '6. رقم صرف تب وصول کریں جب بکنگ میں کیش لکھا ہو، اور رسید کی تصویر بھیجیں۔',
      `ایمرجنسی رابطہ: ${emergencyPhone}`,
    ];
    return {
      text: `\n---\n${lines.join('\n')}`,
      html: `<div dir="rtl" style="margin-top:18px;padding-top:14px;border-top:1px solid #E2E8F0;font-family:sans-serif;text-align:right;color:#10243A">
        <p style="margin:0 0 8px;font-weight:700">${escapeHtml(lines[0])}</p>
        <ol style="margin:0;padding:0 18px 0 0;line-height:1.65">${lines
          .slice(1, 7)
          .map((l) => `<li>${escapeHtml(l.replace(/^\d+\.\s*/, ''))}</li>`)
          .join('')}</ol>
        <p style="margin:10px 0 0;font-weight:600">${escapeHtml(lines[7])}</p>
      </div>`,
    };
  }

  return { text: '', html: '' };
}

function getSecondaryAcceptNote(lang: DriverEmailLanguage): { text: string; html: string } {
  if (lang === 'English + Arabic') {
    const note = 'الرجاء الرد على هذا البريد الإلكتروني بكلمة "CONFIRMED" لقبول الحجز.';
    return {
      text: `\n${note}`,
      html: `<p dir="rtl" style="margin:8px 0 0;text-align:right;color:#334155;font-size:13px">${escapeHtml(note)}</p>`,
    };
  }
  if (lang === 'English + Hindi') {
    const note = 'कृपया इस बुकिंग को स्वीकार करने के लिए "CONFIRMED" लिखकर जवाब दें।';
    return {
      text: `\n${note}`,
      html: `<p style="margin:8px 0 0;color:#334155;font-size:13px">${escapeHtml(note)}</p>`,
    };
  }
  if (lang === 'English + Urdu') {
    const note = 'براہ کرم اس بکنگ کو قبول کرنے کے لیے "CONFIRMED" لکھ کر جواب دیں۔';
    return {
      text: `\n${note}`,
      html: `<p dir="rtl" style="margin:8px 0 0;text-align:right;color:#334155;font-size:13px">${escapeHtml(note)}</p>`,
    };
  }
  return { text: '', html: '' };
}

/**
 * Email 1: Booking Assignment Email
 * Subject: "New Booking Assigned – [Booking ID] – [Date] [Pickup Time]"
 * Skips every blank field, highlights date, pickup time, pickup location, and cash to collect.
 */
export function buildBookingAssignmentEmail(input: DriverBookingEmailInput): GeneratedDriverEmail {
  const bookingId = cleanSingleLine(input.bookingId, 80) || '[Booking ID]';
  const driverName = cleanSingleLine(input.driverName, 120) || 'Driver';
  const date = cleanSingleLine(input.date, 60) || '[Date]';
  const pickupTime = cleanSingleLine(input.pickupTime, 40) || '[Pickup Time]';
  const pickupLocation = cleanSingleLine(input.pickupLocation, 280);
  const pickupMaps = safeHttpUrl(input.pickupMapsUrl);
  const dropoffLocation = cleanSingleLine(input.dropoffLocation, 280);
  const dropoffMaps = safeHttpUrl(input.dropoffMapsUrl);
  const companyName = cleanSingleLine(input.companyName, 140) || 'GMG Transport LLC';
  const dispatcherName = sanitizeDispatcherName(input.dispatcherName, companyName);
  const dispatcherPhone = cleanSingleLine(input.dispatcherPhone, 40) || '+971 50 272 8715';
  const dispatcherEmail = cleanSingleLine(input.dispatcherEmail, 160) || 'gmgtpt2022@gmail.com';
  const language: DriverEmailLanguage = input.language || 'English';
  const showSeparateCompany = dispatcherName.toLowerCase() !== companyName.toLowerCase();

  const payment = resolvePaymentSummary(input);

  const subject = `New Booking Assigned – ${bookingId} – ${[date, pickupTime].filter(Boolean).join(' ')}`;

  interface Row {
    label: string;
    value: string;
    mapsUrl?: string;
    highlight?: 'primary' | 'cash';
  }

  const candidates: Array<Row | null> = [
    bookingId ? { label: 'Booking ID', value: bookingId } : null,
    date ? { label: 'Date', value: date, highlight: 'primary' } : null,
    pickupTime ? { label: 'Pickup Time', value: pickupTime, highlight: 'primary' } : null,
    pickupLocation
      ? {
          label: 'Pickup Location',
          value: pickupLocation,
          mapsUrl: pickupMaps || undefined,
          highlight: 'primary',
        }
      : null,
    dropoffLocation
      ? {
          label: 'Drop-off Location',
          value: dropoffLocation,
          mapsUrl: dropoffMaps || undefined,
        }
      : null,
    cleanSingleLine(input.stops, 260)
      ? { label: 'Stops / Extra Pickups', value: cleanSingleLine(input.stops, 260) }
      : null,
    cleanSingleLine(input.flightInfo, 140)
      ? { label: 'Flight Number / Terminal', value: cleanSingleLine(input.flightInfo, 140) }
      : null,
    cleanSingleLine(input.customerName, 120)
      ? { label: 'Customer Name', value: cleanSingleLine(input.customerName, 120) }
      : null,
    cleanSingleLine(input.customerPhone, 60)
      ? { label: 'Customer Phone / WhatsApp', value: cleanSingleLine(input.customerPhone, 60) }
      : null,
    cleanSingleLine(input.passengers, 40)
      ? { label: 'Passengers', value: cleanSingleLine(input.passengers, 40) }
      : null,
    cleanSingleLine(input.luggage, 140)
      ? { label: 'Luggage', value: cleanSingleLine(input.luggage, 140) }
      : null,
    cleanSingleLine(input.vehicleType, 120)
      ? { label: 'Vehicle Type Assigned', value: cleanSingleLine(input.vehicleType, 120) }
      : null,
    cleanSingleLine(input.serviceType, 80)
      ? { label: 'Service Type', value: cleanSingleLine(input.serviceType, 80) }
      : null,
    cleanSingleLine(input.duration, 80)
      ? { label: 'Duration', value: cleanSingleLine(input.duration, 80) }
      : null,
    payment.label
      ? {
          label: payment.isCashToCollect ? 'Cash to Collect' : 'Payment',
          value: payment.label,
          highlight: payment.isCashToCollect ? 'cash' : undefined,
        }
      : null,
    cleanSingleLine(input.driverPayment, 120)
      ? { label: 'Driver Payment / Commission', value: cleanSingleLine(input.driverPayment, 120) }
      : null,
    clean(input.specialRequests, 300)
      ? { label: 'Special Requests', value: clean(input.specialRequests, 300) }
      : null,
    clean(input.driverNotes, 400)
      ? { label: 'Notes for Driver', value: clean(input.driverNotes, 400) }
      : null,
  ];

  const rows = candidates.filter((r): r is Row => Boolean(r));
  const acceptNote = getSecondaryAcceptNote(language);

  const textRows = rows.map((r) => {
    const tag = r.highlight === 'cash' ? ' [IMPORTANT - CASH]' : '';
    const mapPart = r.mapsUrl ? ` (Google Maps: ${r.mapsUrl})` : '';
    return `- ${r.label}${tag}: ${r.value}${mapPart}`;
  });

  const text = [
    `Dear ${driverName},`,
    '',
    'A new booking has been assigned to you. Please review the details below:',
    '',
    ...textRows,
    '',
    'Please reply to this email with "CONFIRMED" to accept this booking.',
    acceptNote.text,
    '',
    'Best regards,',
    dispatcherName,
    ...(showSeparateCompany ? [companyName] : []),
    `Phone / WhatsApp: ${dispatcherPhone}`,
    `Email: ${dispatcherEmail}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const tableRowsHtml = rows
    .map((r) => {
      const bg =
        r.highlight === 'cash'
          ? '#FEF3C7'
          : r.highlight === 'primary'
          ? '#F0F6FC'
          : '#FFFFFF';
      const labelColor =
        r.highlight === 'cash' ? '#92400E' : r.highlight === 'primary' ? '#10243A' : '#475569';
      const valueWeight = r.highlight ? '700' : '500';
      const mapHtml = r.mapsUrl
        ? ` <a href="${escapeHtml(r.mapsUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0369A1;font-weight:600;text-decoration:underline;margin-left:6px">Open in Google Maps</a>`
        : '';
      return `<tr style="background:${bg}">
        <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:600;color:${labelColor};width:38%;vertical-align:top">${escapeHtml(r.label)}</td>
        <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:${valueWeight};color:#0F172A;vertical-align:top">${escapeHtml(r.value).replace(/\n/g, '<br/>')}${mapHtml}</td>
      </tr>`;
    })
    .join('');

  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#10243A;max-width:640px;line-height:1.55">
    <div style="background:#10243A;color:#FFFFFF;padding:16px 20px;border-radius:8px 8px 0 0;border-bottom:3px solid #D6A83E">
      <p style="margin:0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#F3D48B;font-weight:700">${escapeHtml(companyName)}</p>
      <h2 style="margin:4px 0 0;font-size:18px;font-weight:700">New Booking Assigned – ${escapeHtml(bookingId)}</h2>
    </div>
    <div style="border:1px solid #CBD5E1;border-top:0;border-radius:0 0 8px 8px;padding:20px">
      <p style="margin:0 0 10px">Dear ${escapeHtml(driverName)},</p>
      <p style="margin:0 0 14px">A new booking has been assigned to you. Please review the details below:</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #CBD5E1;border-radius:6px;overflow:hidden">
        <tbody>${tableRowsHtml}</tbody>
      </table>
      <div style="margin:16px 0 6px;padding:12px 14px;background:#F8FAFC;border-left:4px solid #D6A83E;border-radius:4px">
        <p style="margin:0;font-size:13px">Please reply to this email with <strong>&ldquo;CONFIRMED&rdquo;</strong> to accept this booking.</p>
        ${acceptNote.html}
      </div>
      <p style="margin:18px 0 0;font-size:13px;color:#334155">
        Best regards,<br/>
        <strong>${escapeHtml(dispatcherName)}</strong><br/>
        ${showSeparateCompany ? `${escapeHtml(companyName)}<br/>` : ''}
        Phone / WhatsApp: <strong>${escapeHtml(dispatcherPhone)}</strong><br/>
        Email: ${escapeHtml(dispatcherEmail)}
      </p>
    </div>
  </div>`;

  return { subject, text, html };
}

/**
 * Email 2: Reminder After Confirmation
 * Subject: "Booking Confirmed – Instructions – [Booking ID]"
 */
export function buildBookingConfirmedFollowUpEmail(
  input: DriverBookingEmailInput
): GeneratedDriverEmail {
  const bookingId = cleanSingleLine(input.bookingId, 80) || '[Booking ID]';
  const driverName = cleanSingleLine(input.driverName, 120) || 'Driver';
  const date = cleanSingleLine(input.date, 60);
  const pickupTime = cleanSingleLine(input.pickupTime, 40);
  const companyName = cleanSingleLine(input.companyName, 140) || 'GMG Transport LLC';
  const dispatcherName = sanitizeDispatcherName(input.dispatcherName, companyName);
  const dispatcherPhone = cleanSingleLine(input.dispatcherPhone, 40) || '+971 50 272 8715';
  const dispatcherEmail = cleanSingleLine(input.dispatcherEmail, 160) || 'gmgtpt2022@gmail.com';
  const language: DriverEmailLanguage = input.language || 'English';
  const showSeparateCompany = dispatcherName.toLowerCase() !== companyName.toLowerCase();

  const subject = `Booking Confirmed – Instructions – ${bookingId}`;
  const whenSuffix = [date, pickupTime].filter(Boolean).join(' at ');

  const reminders = [
    'Arrive 10–15 minutes before pickup time.',
    'Check the vehicle (clean, fuel, AC, child seat if needed).',
    'Contact the customer when on the way.',
    'Hold a name board if it is an airport pickup.',
    'Message me on arrival, after pickup, and after drop-off.',
    'Collect payment only if the booking says cash, and send me a photo of the receipt or confirmation.',
  ];

  const secondary = getSecondaryReminderBlock(language, dispatcherPhone);

  const text = [
    `Dear ${driverName},`,
    '',
    `Thank you for confirming booking ${bookingId}${whenSuffix ? ` (${whenSuffix})` : ''}.`,
    '',
    'Please follow these quick reminders:',
    ...reminders.map((r, i) => `${i + 1}. ${r}`),
    '',
    `Emergency Contact: ${dispatcherPhone}`,
    secondary.text,
    '',
    'Thank you, and have a safe trip.',
    '',
    'Best regards,',
    dispatcherName,
    ...(showSeparateCompany ? [companyName] : []),
    `Phone / WhatsApp: ${dispatcherPhone}`,
    `Email: ${dispatcherEmail}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#10243A;max-width:640px;line-height:1.55">
    <div style="background:#10243A;color:#FFFFFF;padding:16px 20px;border-radius:8px 8px 0 0;border-bottom:3px solid #D6A83E">
      <p style="margin:0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#F3D48B;font-weight:700">${escapeHtml(companyName)}</p>
      <h2 style="margin:4px 0 0;font-size:18px;font-weight:700">Booking Confirmed – ${escapeHtml(bookingId)}</h2>
    </div>
    <div style="border:1px solid #CBD5E1;border-top:0;border-radius:0 0 8px 8px;padding:20px">
      <p style="margin:0 0 10px">Dear ${escapeHtml(driverName)},</p>
      <p style="margin:0 0 14px">Thank you for confirming booking <strong>${escapeHtml(bookingId)}</strong>${whenSuffix ? ` (${escapeHtml(whenSuffix)})` : ''}.</p>
      <p style="margin:0 0 8px;font-weight:700;font-size:13px">Trip Reminders:</p>
      <ol style="margin:0 0 16px;padding-left:20px;font-size:13px;color:#0F172A;line-height:1.7">
        ${reminders.map((r) => `<li style="margin-bottom:4px">${escapeHtml(r)}</li>`).join('')}
      </ol>
      <div style="padding:11px 14px;background:#FEF3C7;border-left:4px solid #D6A83E;border-radius:4px;font-size:13px">
        <strong>Emergency Contact:</strong> ${escapeHtml(dispatcherPhone)}
      </div>
      ${secondary.html}
      <p style="margin:16px 0 0;font-size:13px">Thank you, and have a safe trip.</p>
      <p style="margin:14px 0 0;font-size:13px;color:#334155">
        Best regards,<br/>
        <strong>${escapeHtml(dispatcherName)}</strong><br/>
        ${showSeparateCompany ? `${escapeHtml(companyName)}<br/>` : ''}
        Phone / WhatsApp: <strong>${escapeHtml(dispatcherPhone)}</strong><br/>
        Email: ${escapeHtml(dispatcherEmail)}
      </p>
    </div>
  </div>`;

  return { subject, text, html };
}

export function buildMailtoHref(params: {
  to?: string;
  subject: string;
  body: string;
}): string {
  const to = cleanSingleLine(params.to, 180);
  const query = new URLSearchParams({
    subject: params.subject,
    body: params.body,
  });
  return `mailto:${encodeURIComponent(to)}?${query.toString()}`;
}
