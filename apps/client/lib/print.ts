import { Platform } from 'react-native';
import type { Booking, Ticket } from '@eventora/shared';
import { formatDate, formatMoney, formatTime, seatLabel } from './format';

const STYLE_ID = 'eventora-print-style';
const SHEET_ID = 'eventora-print-sheet';

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensurePrintSupport() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      @media screen { #${SHEET_ID} { display: none !important; } }
      @media print {
        body > *:not(#${SHEET_ID}) { display: none !important; }
        #${SHEET_ID} { display: block !important; font-family: Inter, system-ui, -apple-system, sans-serif; color: #0f172a; padding: 24px; }
      }
    `;
    document.head.appendChild(style);
  }
  let sheet = document.getElementById(SHEET_ID);
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.id = SHEET_ID;
    document.body.appendChild(sheet);
  }
  return sheet;
}

function triggerPrint(html: string) {
  const sheet = ensurePrintSupport();
  if (!sheet) return;
  sheet.innerHTML = html;
  const cleanup = () => {
    sheet.innerHTML = '';
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
}

/** Print a single ticket with its QR code SVG. */
export function printTicket(ticket: Ticket, qrSvgHtml?: string) {
  const seat = seatLabel({
    section: ticket.section ?? '',
    row_label: ticket.row_label ?? '',
    seat_number: ticket.seat_number ?? 0,
  });
  const when = ticket.event_date ? `${formatDate(ticket.event_date)} · ${formatTime(ticket.start_time)}` : '';

  triggerPrint(`
    <div style="max-width: 680px; margin: 0 auto; border: 2px solid #0f172a; border-radius: 16px; overflow: hidden;">
      <div style="background: #0f172a; color: #fff; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center;">
        <div>
          <div style="font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; opacity: 0.75;">Eventora E-Ticket</div>
          <div style="font-size: 22px; font-weight: 800; margin-top: 4px;">${esc(ticket.event_title)}</div>
        </div>
        <div style="font-size: 12px; font-weight: 700; padding: 4px 10px; border: 1px solid rgba(255,255,255,0.4); border-radius: 999px;">
          ${esc(ticket.status)}
        </div>
      </div>
      <div style="padding: 24px; display: flex; gap: 24px; align-items: center; justify-content: space-between;">
        <div style="flex: 1;">
          <div style="font-size: 13px; color: #475569; margin-bottom: 6px;"><strong>When:</strong> ${esc(when)}</div>
          <div style="font-size: 13px; color: #475569; margin-bottom: 16px;"><strong>Venue:</strong> ${esc(ticket.venue_name)}</div>
          <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px;">
            <div style="font-size: 10px; font-weight: 800; letter-spacing: 1px; color: #64748b;">ASSIGNED SEAT</div>
            <div style="font-size: 20px; font-weight: 800; margin-top: 2px;">${esc(seat)}</div>
            <div style="font-size: 12px; color: #475569; margin-top: 2px;">${esc(ticket.seat_type)} · Ticket #${esc(ticket.ticket_id)}</div>
          </div>
        </div>
        <div style="text-align: center; padding: 12px; border: 1px solid #cbd5e1; border-radius: 12px; background: #fff;">
          ${qrSvgHtml ? qrSvgHtml : `<div style="font-family: monospace; font-size: 12px; padding: 24px;">${esc(ticket.qr_code)}</div>`}
          <div style="font-size: 10px; color: #64748b; margin-top: 6px; font-family: monospace;">${esc(ticket.qr_code)}</div>
        </div>
      </div>
      <div style="border-top: 1px dashed #cbd5e1; padding: 12px 24px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between;">
        <span>Present this QR code at the entrance. Valid for one admission.</span>
        <span>Booking #${esc(ticket.booking_id)}</span>
      </div>
    </div>
  `);
}

/** Print an order confirmation receipt. */
export function printReceipt(booking: Booking, tickets: Ticket[]) {
  const when = booking.event_date ? `${formatDate(booking.event_date)} · ${formatTime(booking.start_time)}` : '';
  const rows = tickets
    .map((t) => {
      const seat = seatLabel({
        section: t.section ?? '',
        row_label: t.row_label ?? '',
        seat_number: t.seat_number ?? 0,
      });
      return `<tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0;">#${esc(t.ticket_id)}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0;">${esc(seat)}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0;">${esc(t.seat_type)}</td>
        <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right; font-family: monospace;">${esc(t.qr_code.slice(0, 12))}…</td>
      </tr>`;
    })
    .join('');

  triggerPrint(`
    <div style="max-width: 680px; margin: 0 auto;">
      <div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px;">
        <div>
          <div style="font-size: 22px; font-weight: 800;">Eventora Receipt</div>
          <div style="font-size: 13px; color: #475569;">Order #${esc(booking.booking_id)} · ${esc(booking.status)}</div>
        </div>
        <div style="font-size: 18px; font-weight: 800;">${esc(formatMoney(booking.total_amount))}</div>
      </div>
      <div style="margin-bottom: 20px; font-size: 14px; line-height: 1.6;">
        <div><strong>Event:</strong> ${esc(booking.event_title)}</div>
        ${when ? `<div><strong>Date:</strong> ${esc(when)}</div>` : ''}
        ${booking.venue_name ? `<div><strong>Venue:</strong> ${esc(booking.venue_name)}</div>` : ''}
      </div>
      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">
        <thead>
          <tr style="text-align: left; color: #64748b; font-size: 11px; text-transform: uppercase;">
            <th style="padding-bottom: 8px; border-bottom: 1px solid #cbd5e1;">Ticket</th>
            <th style="padding-bottom: 8px; border-bottom: 1px solid #cbd5e1;">Seat</th>
            <th style="padding-bottom: 8px; border-bottom: 1px solid #cbd5e1;">Tier</th>
            <th style="padding-bottom: 8px; border-bottom: 1px solid #cbd5e1; text-align: right;">Code</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="text-align: right; font-size: 16px; font-weight: 800;">Total Paid: ${esc(formatMoney(booking.total_amount))}</div>
    </div>
  `);
}
