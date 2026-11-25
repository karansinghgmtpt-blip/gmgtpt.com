import nodemailer from 'nodemailer';

export interface EmailResult {
  sent: boolean;
  reason?: string;
}

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendMail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, reason: 'SMTP not configured in environment secrets' };
  }

  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'dispatch@gmgtransport.ae';
  try {
    await transporter.sendMail({
      from: `GMG TRANSPORT LLC <${from}>`,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return { sent: true };
  } catch (err) {
    console.error('Email delivery error:', err);
    return { sent: false, reason: 'SMTP delivery error' };
  }
}

export async function sendBookingEmails(params: {
  adminEmail: string;
  customerEmail: string;
  customerName: string;
  bookingRef: string;
  pickupLocation: string;
  deliveryLocation: string;
  containerSize: string;
  loadingDate: string;
}) {
  await sendMail({
    to: params.adminEmail,
    subject: `New Truck Booking Request: ${params.bookingRef}`,
    text: `New booking request ${params.bookingRef} from ${params.customerName} (${params.customerEmail}). Route: ${params.pickupLocation} -> ${params.deliveryLocation}. Container: ${params.containerSize}. Loading date: ${params.loadingDate}. Status: Pending Review.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>New Booking Request (${params.bookingRef})</h2><p><strong>Customer:</strong> ${params.customerName} (${params.customerEmail})</p><p><strong>Route:</strong> ${params.pickupLocation} &rarr; ${params.deliveryLocation}</p><p><strong>Equipment:</strong> ${params.containerSize} | <strong>Loading Date:</strong> ${params.loadingDate}</p><p><strong>Status:</strong> Pending Review (requires dispatcher confirmation)</p></div>`,
  });

  await sendMail({
    to: params.customerEmail,
    subject: `GMG TRANSPORT LLC – Booking Request Received (${params.bookingRef})`,
    text: `Dear ${params.customerName},\n\nThank you for submitting your transport request (${params.bookingRef}). Our UAE dispatch team will review truck availability and confirm your booking shortly.\n\nRoute: ${params.pickupLocation} -> ${params.deliveryLocation}\nLoading Date: ${params.loadingDate}\n\nNote: This request is pending review and is not a confirmed dispatch until approved by our operations desk.\n\nGMG TRANSPORT LLC`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>Booking Request Received</h2><p>Dear ${params.customerName},</p><p>Your booking reference is <strong>${params.bookingRef}</strong>.</p><p><strong>Route:</strong> ${params.pickupLocation} &rarr; ${params.deliveryLocation}<br/><strong>Container:</strong> ${params.containerSize}<br/><strong>Requested Loading Date:</strong> ${params.loadingDate}</p><p>Status: <strong>Pending Review</strong>. Our dispatch team will review fleet availability and confirm shortly.</p></div>`,
  });
}

export async function sendEnquiryNotification(params: {
  adminEmail: string;
  enquiryType: string;
  name: string;
  email: string;
  phone: string;
  message: string;
}) {
  return sendMail({
    to: params.adminEmail,
    subject: `GMG TRANSPORT LLC – New ${params.enquiryType} from ${params.name}`,
    text: `Type: ${params.enquiryType}\nFrom: ${params.name} (${params.email}, ${params.phone})\nMessage:\n${params.message}`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>New ${params.enquiryType}</h2><p><strong>Name:</strong> ${params.name}</p><p><strong>Email:</strong> ${params.email} | <strong>Phone:</strong> ${params.phone}</p><p>${params.message}</p></div>`,
  });
}

export async function sendDriverAssignmentEmail(params: {
  driverEmail: string;
  driverName: string;
  tripRef: string;
  pickupLocation: string;
  deliveryLocation: string;
  scheduledDate: string;
}) {
  return sendMail({
    to: params.driverEmail,
    subject: `Trip Assigned: ${params.tripRef} (${params.scheduledDate})`,
    text: `Hello ${params.driverName}, trip ${params.tripRef} has been assigned to you for ${params.scheduledDate}. Pickup: ${params.pickupLocation}. Delivery: ${params.deliveryLocation}. Please log in to the GMG Driver Portal to update trip milestones.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>New Trip Assignment (${params.tripRef})</h2><p>Hello ${params.driverName},</p><p><strong>Scheduled Date:</strong> ${params.scheduledDate}</p><p><strong>Pickup:</strong> ${params.pickupLocation}</p><p><strong>Delivery:</strong> ${params.deliveryLocation}</p></div>`,
  });
}

export async function sendTripCompletedEmail(params: {
  adminEmail: string;
  customerEmail?: string;
  tripRef: string;
  deliveryLocation: string;
}) {
  await sendMail({
    to: params.adminEmail,
    subject: `Trip Delivered: ${params.tripRef}`,
    text: `Trip ${params.tripRef} has been marked Delivered at ${params.deliveryLocation} with Proof of Delivery submitted.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>Trip Completed (${params.tripRef})</h2><p>Delivery confirmed at <strong>${params.deliveryLocation}</strong>.</p></div>`,
  });

  if (params.customerEmail) {
    await sendMail({
      to: params.customerEmail,
      subject: `GMG TRANSPORT LLC – Delivery Completed (${params.tripRef})`,
      text: `Your shipment (${params.tripRef}) has been delivered to ${params.deliveryLocation}. Thank you for choosing GMG TRANSPORT LLC.`,
      html: `<div style="font-family:sans-serif;color:#10243A"><h2>Shipment Delivered (${params.tripRef})</h2><p>Your cargo has been delivered at <strong>${params.deliveryLocation}</strong>.</p></div>`,
    });
  }
}

export async function sendAdminOtpEmail(params: { email: string; otp: string }) {
  return sendMail({
    to: params.email,
    subject: 'GMG TRANSPORT LLC – Admin Verification Code',
    text: `Your one-time verification code is ${params.otp}. It expires in 10 minutes. Do not share this code.`,
    html: `<div style="font-family:sans-serif;color:#10243A"><h2>Admin Login Verification</h2><p>Your 6-digit verification code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${params.otp}</p><p>This code expires in 10 minutes.</p></div>`,
  });
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendBookingAlertSubscribedEmail(params: {
  email: string;
  bookingRef: string;
  currentStatus: string;
  pickupLocation: string;
  deliveryLocation: string;
  trackingUrl: string;
  unsubscribeUrl: string;
}): Promise<EmailResult> {
  const safeRef = escapeHtml(params.bookingRef);
  const safeStatus = escapeHtml(params.currentStatus);
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);
  const safeTrack = escapeHtml(params.trackingUrl);
  const safeUnsub = escapeHtml(params.unsubscribeUrl);

  return sendMail({
    to: params.email,
    subject: `GMG TRANSPORT LLC – Email Status Alerts Enabled (${params.bookingRef})`,
    text: `Automatic email status updates are now enabled for booking ${params.bookingRef}.\n\nCurrent Status: ${params.currentStatus}\nRoute: ${params.pickupLocation} -> ${params.deliveryLocation}\n\nYou will receive an email whenever your booking is confirmed, dispatched, or reaches a new delivery milestone.\n\nTrack online: ${params.trackingUrl}\nUnsubscribe: ${params.unsubscribeUrl}`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Automatic Tracking Alerts Enabled</h2><p>You will now receive automatic email updates for booking <strong>${safeRef}</strong> whenever dispatch or trip milestones change.</p><p><strong>Current Status:</strong> ${safeStatus}<br/><strong>Route:</strong> ${safePickup} &rarr; ${safeDelivery}</p><p><a href="${safeTrack}" style="display:inline-block;padding:10px 18px;background:#10243A;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">Track Shipment Online</a></p><p style="font-size:12px;color:#64748B;margin-top:20px">To stop receiving alerts for this booking, <a href="${safeUnsub}">unsubscribe here</a>.</p></div>`,
  });
}

export async function sendBookingStatusUpdateEmail(params: {
  email: string;
  bookingRef: string;
  statusTitle: string;
  statusDetail: string;
  pickupLocation: string;
  deliveryLocation: string;
  tripRef?: string | null;
  containerNumber?: string | null;
  trackingUrl: string;
  unsubscribeUrl: string;
}): Promise<EmailResult> {
  const safeRef = escapeHtml(params.bookingRef);
  const safeTitle = escapeHtml(params.statusTitle);
  const safeDetail = escapeHtml(params.statusDetail);
  const safePickup = escapeHtml(params.pickupLocation);
  const safeDelivery = escapeHtml(params.deliveryLocation);
  const safeTrip = params.tripRef ? escapeHtml(params.tripRef) : null;
  const safeContainer = params.containerNumber ? escapeHtml(params.containerNumber) : null;
  const safeTrack = escapeHtml(params.trackingUrl);
  const safeUnsub = escapeHtml(params.unsubscribeUrl);

  return sendMail({
    to: params.email,
    subject: `GMG TRANSPORT LLC – ${params.bookingRef} Status Update: ${params.statusTitle}`,
    text: `Status update for booking ${params.bookingRef}:\n\n${params.statusTitle}\n${params.statusDetail}\n\nRoute: ${params.pickupLocation} -> ${params.deliveryLocation}${params.tripRef ? `\nTrip Reference: ${params.tripRef}` : ''}${params.containerNumber ? `\nContainer Number: ${params.containerNumber}` : ''}\n\nTrack live progress: ${params.trackingUrl}\nUnsubscribe from alerts: ${params.unsubscribeUrl}`,
    html: `<div style="font-family:sans-serif;color:#10243A;max-width:600px"><h2>Shipment Status Update: ${safeTitle}</h2><p>Booking Reference: <strong>${safeRef}</strong></p><p>${safeDetail}</p><p><strong>Route:</strong> ${safePickup} &rarr; ${safeDelivery}${safeTrip ? `<br/><strong>Trip Reference:</strong> ${safeTrip}` : ''}${safeContainer ? `<br/><strong>Container Number:</strong> ${safeContainer}` : ''}</p><p><a href="${safeTrack}" style="display:inline-block;padding:10px 18px;background:#10243A;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">View Live Milestones</a></p><p style="font-size:12px;color:#64748B;margin-top:20px">You are receiving this because email updates were enabled for ${safeRef}. <a href="${safeUnsub}">Unsubscribe</a>.</p></div>`,
  });
}
