import { jsPDF } from 'jspdf';
import { displayLocationName } from './quoteValidation';
import type { InvoiceRecord, QuotationRecord } from '../types';

export function downloadQuotationPdf(q: QuotationRecord, trn = '104022334700003') {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const navy = '#10243A';
  const gold = '#D6A83E';

  doc.setFillColor(navy);
  doc.rect(0, 0, 595, 96, 'F');

  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('GMG TRANSPORT LLC', 40, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(gold);
  doc.text('MOVING DUBAI. CONNECTING BUSINESSES.', 40, 62);
  doc.setTextColor('#CBD5E1');
  doc.text(`United Arab Emirates  |  Est. 2022  |  TRN: ${trn}`, 40, 78);

  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('QUOTATION', 555, 44, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(q.quoteNumber, 555, 62, { align: 'right' });

  doc.setTextColor(navy);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('PREPARED FOR', 40, 130);
  doc.setFont('helvetica', 'normal');
  doc.text(q.companyName, 40, 146);
  doc.text(q.customerName, 40, 161);
  doc.text(q.customerEmail, 40, 176);
  if (q.customerPhone) doc.text(q.customerPhone, 40, 191);

  doc.setFont('helvetica', 'bold');
  doc.text('QUOTE DETAILS', 360, 130);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${new Date(q.createdAt).toISOString().slice(0, 10)}`, 360, 146);
  doc.text(`Valid Until: ${q.validUntil}`, 360, 161);
  doc.text(`Status: ${q.status}`, 360, 176);

  doc.setDrawColor('#E2E8F0');
  doc.line(40, 212, 555, 212);

  doc.setFont('helvetica', 'bold');
  doc.text('ROUTE CORRIDOR', 40, 234);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Pickup: ${displayLocationName(q.pickupLocationName, q.pickupLocation)}`,
    40,
    252,
    { maxWidth: 515 }
  );
  doc.text(
    `Delivery: ${displayLocationName(q.deliveryLocationName, q.deliveryLocation)}`,
    40,
    272,
    { maxWidth: 515 }
  );

  doc.setFillColor('#F2F5F8');
  doc.rect(40, 300, 515, 28, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Description', 52, 318);
  doc.text('Amount (AED)', 543, 318, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text(q.serviceDescription, 52, 352, { maxWidth: 360 });
  doc.text(q.baseChargeAed.toFixed(2), 543, 352, { align: 'right' });

  let y = 390;
  if (q.additionalChargesAed > 0) {
    doc.text('Additional Port / Handling Charges', 52, y);
    doc.text(q.additionalChargesAed.toFixed(2), 543, y, { align: 'right' });
    y += 28;
  }

  doc.line(340, y, 555, y);
  y += 22;
  const subtotal = q.baseChargeAed + q.additionalChargesAed;
  doc.text('Subtotal (AED)', 350, y);
  doc.text(subtotal.toFixed(2), 543, y, { align: 'right' });

  y += 20;
  doc.text(
    q.vatApplicable ? `UAE VAT (${q.vatRatePercent}%)` : 'VAT (0% / Exempt)',
    350,
    y
  );
  doc.text(q.vatAmountAed.toFixed(2), 543, y, { align: 'right' });

  y += 24;
  doc.setFillColor(navy);
  doc.rect(340, y - 16, 215, 28, 'F');
  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL (AED)', 350, y + 2);
  doc.setTextColor(gold);
  doc.text(`AED ${q.totalAmountAed.toFixed(2)}`, 543, y + 2, { align: 'right' });

  if (q.notes) {
    doc.setTextColor(navy);
    doc.setFont('helvetica', 'bold');
    doc.text('Terms & Notes', 40, y + 52);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(q.notes, 40, y + 68, { maxWidth: 515 });
  }

  doc.setFontSize(8.5);
  doc.setTextColor('#64748B');
  doc.text(
    'GMG TRANSPORT LLC · Container & Commercial Cargo Logistics · United Arab Emirates',
    297.5,
    805,
    { align: 'center' }
  );

  doc.save(`${q.quoteNumber}.pdf`);
}

export function downloadInvoicePdf(inv: InvoiceRecord, trn = '104022334700003') {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const navy = '#10243A';
  const gold = '#D6A83E';

  doc.setFillColor(navy);
  doc.rect(0, 0, 595, 96, 'F');

  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('GMG TRANSPORT LLC', 40, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(gold);
  doc.text('YOUR TRUSTED LOGISTICS PARTNER.', 40, 62);
  doc.setTextColor('#CBD5E1');
  doc.text(`United Arab Emirates  |  TRN: ${trn}`, 40, 78);

  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('TAX INVOICE', 555, 44, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(inv.invoiceNumber, 555, 62, { align: 'right' });

  doc.setTextColor(navy);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 40, 130);
  doc.setFont('helvetica', 'normal');
  doc.text(inv.companyName, 40, 146);
  doc.text(inv.customerName, 40, 161);
  doc.text(inv.customerEmail, 40, 176);

  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE SUMMARY', 360, 130);
  doc.setFont('helvetica', 'normal');
  doc.text(`Issued: ${new Date(inv.createdAt).toISOString().slice(0, 10)}`, 360, 146);
  doc.text(`Due Date: ${inv.dueDate}`, 360, 161);
  doc.text(`Status: ${inv.status}`, 360, 176);

  doc.setDrawColor('#E2E8F0');
  doc.line(40, 200, 555, 200);

  doc.setFont('helvetica', 'bold');
  doc.text('ROUTE', 40, 224);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `From: ${displayLocationName(inv.pickupLocationName, inv.pickupLocation)}`,
    40,
    242,
    { maxWidth: 515 }
  );
  doc.text(
    `To: ${displayLocationName(inv.deliveryLocationName, inv.deliveryLocation)}`,
    40,
    260,
    { maxWidth: 515 }
  );

  doc.setFillColor('#F2F5F8');
  doc.rect(40, 290, 515, 28, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Service Description', 52, 308);
  doc.text('Amount (AED)', 543, 308, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text(inv.serviceDescription, 52, 342, { maxWidth: 360 });
  doc.text(inv.subtotalAed.toFixed(2), 543, 342, { align: 'right' });

  let y = 392;
  doc.line(330, y, 555, y);
  y += 22;
  doc.text('Subtotal (AED)', 340, y);
  doc.text(inv.subtotalAed.toFixed(2), 543, y, { align: 'right' });

  y += 20;
  doc.text('VAT (AED)', 340, y);
  doc.text(inv.vatAmountAed.toFixed(2), 543, y, { align: 'right' });

  y += 20;
  doc.text('Paid to Date (AED)', 340, y);
  doc.text(inv.paidAmountAed.toFixed(2), 543, y, { align: 'right' });

  y += 24;
  const balance = Math.max(0, inv.totalAmountAed - inv.paidAmountAed);
  doc.setFillColor(navy);
  doc.rect(330, y - 16, 225, 28, 'F');
  doc.setTextColor('#FFFFFF');
  doc.setFont('helvetica', 'bold');
  doc.text('BALANCE DUE', 340, y + 2);
  doc.setTextColor(gold);
  doc.text(`AED ${balance.toFixed(2)}`, 543, y + 2, { align: 'right' });

  doc.setFontSize(8.5);
  doc.setTextColor('#64748B');
  doc.text(
    'GMG TRANSPORT LLC · Official UAE Freight & Container Logistics Invoice',
    297.5,
    805,
    { align: 'center' }
  );

  doc.save(`${inv.invoiceNumber}.pdf`);
}
