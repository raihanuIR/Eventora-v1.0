import { Platform } from 'react-native';
import type { Booking, EventSeat, EventSummary, Ticket } from '@eventora/shared';
import { formatDate, formatMoney, formatTime, seatLabel } from './format';
import { categoryLook, tierColorFor } from './theme';

// `qrcode` is already a dependency of `react-native-qrcode-svg`.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const QRCodeLib: { create: (text: string, opts?: any) => { modules: { size: number; get: (r: number, c: number) => number } } } = require('qrcode');

const STYLE_ID = 'eventora-print-style';
const SHEET_ID = 'eventora-print-sheet';

export type TicketPrintFormat = 'a4' | 'a4-landscape' | 'counter';
export interface TicketCustomerInfo { name?: string; email?: string; phone?: string }

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Generate a crisp, self-contained inline SVG QR code for printing. */
function makeQrSvg(value: string, size = 180): string {
  try {
    const qr = QRCodeLib.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const quiet = 2;
    const total = count + quiet * 2;
    let d = '';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          d += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" style="display:block;">
      <rect width="${total}" height="${total}" fill="#ffffff"/>
      <path d="${d}" fill="#09090b"/>
    </svg>`;
  } catch {
    return '';
  }
}

const brandSvg = (size = 34) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" style="display:block;">
  <defs>
    <linearGradient id="evRibbon" x1="8" y1="18" x2="28" y2="18" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#8b5cf6"/>
      <stop offset="0.52" stop-color="#ec4899"/>
      <stop offset="1" stop-color="#f97316"/>
    </linearGradient>
  </defs>
  <rect width="36" height="36" rx="9" fill="#09090b"/>
  <path d="M9.5 14.2C9.5 11.4 11.4 9.5 14.4 9.5H27C26.4 12.2 24.4 13.7 21.8 13.7H13.6C11.6 13.7 10.2 14.3 9.5 15.6V14.2Z" fill="url(#evRibbon)"/>
  <path d="M9.5 20.1C9.5 17.5 11.4 15.8 14.3 15.8H23.6C23 18.4 21.1 19.9 18.6 19.9H13.6C11.6 19.9 10.2 20.5 9.5 21.8V20.1Z" fill="url(#evRibbon)"/>
  <path d="M9.5 26.5C9.5 23.7 11.4 22.1 14.4 22.1H27C26.4 24.9 24.4 26.5 21.8 26.5H9.5Z" fill="url(#evRibbon)"/>
</svg>`;

/** One-line 'Sponsored by' text for printed tickets (names only: logos may not finish loading before the print dialog opens). */
function sponsorLine(t: Ticket, size: number, pad: string): string {
  const names = (t.sponsors ?? []).map((s) => s.name).filter(Boolean).slice(0, 6);
  if (!names.length) return '';
  return `<div style="padding: ${pad}; text-align: center; font-size: ${size}px; color: #71717a; line-height: 1.4; border-top: 1px solid #e4e4e7;">Sponsored by <b style="color: #3f3f46;">${names.map(esc).join(' · ')}</b></div>`;
}

function ensurePrintSupport(pageRule: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = `
    @media screen { #${SHEET_ID} { display: none !important; } }
    @media print {
      @page { ${pageRule} }
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        box-sizing: border-box;
      }
      html, body { margin: 0 !important; padding: 0 !important; background: #ffffff !important; height: auto !important; }
      body > *:not(#${SHEET_ID}) { display: none !important; }
      #${SHEET_ID} {
        display: block !important;
        font-family: Inter, -apple-system, "Segoe UI", "Noto Sans Bengali", "Nirmala UI", Vrinda, Roboto, Helvetica, Arial, sans-serif;
        color: #09090b;
      }
    }
  `;
  let sheet = document.getElementById(SHEET_ID);
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.id = SHEET_ID;
    document.body.appendChild(sheet);
  }
  return sheet;
}

function buildStandaloneHtml(bodyHtml: string, pageRule: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { ${pageRule} }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; background: #ffffff;
    font-family: Inter, -apple-system, "Segoe UI", "Noto Sans Bengali", "Nirmala UI", Vrinda, Roboto, Helvetica, Arial, sans-serif;
    color: #09090b;
  }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

// Page sizes in points (1/72 inch) for the phone's PDF renderer.
const PAGE_PT: Record<TicketPrintFormat, [number, number]> = { a4: [595, 842], 'a4-landscape': [842, 595], counter: [227, 440] };

/** Phones: render the same HTML to a PDF and hand it to the share sheet (save, send, or print from there). */
async function printOnPhone(html: string, format: TicketPrintFormat) {
  try {
    // required lazily: these are native modules, absent from older installed builds
    const Print = require('expo-print');
    const Sharing = require('expo-sharing');
    const [width, height] = PAGE_PT[format];
    const { uri } = await Print.printToFileAsync({ html, width, height });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Eventora' });
    }
  } catch {
    /* module missing in this build, or the share sheet was dismissed */
  }
}

function triggerPrint(html: string, pageRule: string, format: TicketPrintFormat) {
  if (Platform.OS !== 'web') {
    void printOnPhone(buildStandaloneHtml(html, pageRule), format);
    return;
  }
  if (typeof window === 'undefined') return;
  const bridge = (window as any).eventoraDesktop;
  if (bridge?.printHtml) {
    bridge.printHtml(buildStandaloneHtml(html, pageRule), format).catch(() => {});
    return;
  }
  const sheet = ensurePrintSupport(pageRule);
  if (!sheet) return;
  sheet.innerHTML = html;
  const cleanup = () => {
    sheet.innerHTML = '';
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
}

/**
 * Print a full A4-page customer E-Ticket (fills an A4 portrait sheet cleanly).
 */
export function printCustomerTicket(ticket: Ticket) {
  const look = categoryLook(ticket.category);
  const [c1, c2] = look.colors;
  const tierColor = tierColorFor(ticket.seat_type ?? 'REGULAR');
  const qrSvg = makeQrSvg(ticket.qr_code, 224);
  const dateStr = ticket.event_date ? formatDate(ticket.event_date) : 'Date TBA';
  const timeStr = ticket.start_time ? formatTime(ticket.start_time) : '';
  const isValid = ticket.status === 'VALID';
  const statusBg = isValid ? '#10b981' : ticket.status === 'USED' ? '#64748b' : '#dc2626';

  triggerPrint(`
    <div style="width: 100%; min-height: 268mm; display: flex; flex-direction: column; justify-content: space-between; border-radius: 20px; overflow: hidden; border: 1.5px solid #e4e4e7; background: #ffffff;">
      <div>
        <!-- Full-Width Graphite & Crimson Hero Header -->
        <div style="background: #0f0d14; padding: 28px 34px 32px; color: #ffffff;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              ${brandSvg(38)}
              <div>
                <div style="font-size: 24px; font-weight: 800; letter-spacing: -0.6px; line-height: 1;">
                  Event<span style="color: #fda4af;">ora</span>
                </div>
                <div style="font-size: 10px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; color: rgba(255,255,255,0.72); margin-top: 4px;">
                  Official E-Ticket · Admit One
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="background: linear-gradient(135deg, ${c1}, ${c2}); color: #ffffff; font-size: 11px; font-weight: 800; letter-spacing: 0.7px; text-transform: uppercase; padding: 6px 14px; border-radius: 999px;">
                ${esc(ticket.category ?? 'Event')}
              </span>
              <span style="background: ${statusBg}; color: #ffffff; font-size: 11px; font-weight: 800; letter-spacing: 0.8px; text-transform: uppercase; padding: 6px 14px; border-radius: 999px;">
                ${esc(ticket.status)}
              </span>
            </div>
          </div>

          <div style="font-size: 11px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: #fda4af; margin-bottom: 8px;">
            Live Event Pass
          </div>
          <div style="font-size: 34px; font-weight: 800; letter-spacing: -0.8px; line-height: 1.15;">
            ${esc(ticket.event_title)}
          </div>
        </div>

        <!-- Category Color Accent Ribbon -->
        <div style="height: 6px; background: linear-gradient(90deg, #e11d48, ${c1}, ${c2});"></div>

        <!-- Main A4 Body -->
        <div style="padding: 30px 34px; display: flex; flex-direction: column; gap: 24px;">
          <!-- Date & Venue Cards -->
          <div style="display: flex; gap: 16px;">
            <div style="flex: 1; background: #f8f8fa; border: 1px solid #e4e4e7; border-radius: 14px; padding: 16px 18px;">
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #71717a;">Date &amp; Time</div>
              <div style="font-size: 18px; font-weight: 800; color: #09090b; margin-top: 6px;">${esc(dateStr)}</div>
              ${timeStr ? `<div style="font-size: 14px; font-weight: 600; color: #52525b; margin-top: 3px;">Doors / Start · ${esc(timeStr)}</div>` : ''}
            </div>
            <div style="flex: 1; background: #f8f8fa; border: 1px solid #e4e4e7; border-radius: 14px; padding: 16px 18px;">
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #71717a;">Venue</div>
              <div style="font-size: 18px; font-weight: 800; color: #09090b; margin-top: 6px;">${esc(ticket.venue_name ?? 'Venue')}</div>
              <div style="font-size: 14px; font-weight: 600; color: #52525b; margin-top: 3px;">${esc([ticket.venue_address, ticket.venue_city].filter(Boolean).join(', ') || 'Present QR code at main gate')}</div>
            </div>
          </div>

          <!-- Assigned Seat Dark Strip -->
          <div style="background: #0f0f12; color: #ffffff; border-radius: 16px; padding: 20px 26px; display: flex; align-items: center; justify-content: space-between; gap: 16px;">
            <div>
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #a1a1aa;">Section</div>
              <div style="font-size: 24px; font-weight: 800; margin-top: 4px;">${esc(ticket.section ?? 'GA')}</div>
            </div>
            <div style="width: 1px; height: 40px; background: #27272a;"></div>
            <div>
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #a1a1aa;">Row</div>
              <div style="font-size: 24px; font-weight: 800; margin-top: 4px;">${esc(ticket.row_label ?? '—')}</div>
            </div>
            <div style="width: 1px; height: 40px; background: #27272a;"></div>
            <div>
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #a1a1aa;">Seat</div>
              <div style="font-size: 24px; font-weight: 800; margin-top: 4px;">${esc(ticket.seat_number ?? '—')}</div>
            </div>
            <div style="width: 1px; height: 40px; background: #27272a;"></div>
            <div>
              <div style="font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #a1a1aa;">Ticket Tier</div>
              <div style="display: flex; align-items: center; gap: 8px; margin-top: 6px;">
                <span style="width: 11px; height: 11px; border-radius: 4px; background: ${tierColor}; display: inline-block;"></span>
                <span style="font-size: 18px; font-weight: 800;">${esc(ticket.seat_type ?? 'Standard')}</span>
              </div>
            </div>
          </div>

          <!-- Horizontal Perforated Cut Line -->
          <div style="position: relative; margin: 4px -34px;">
            <div style="border-top: 2px dashed #d4d4d8; margin: 0 14px;"></div>
            <div style="position: absolute; left: -10px; top: -11px; width: 22px; height: 22px; border-radius: 50%; background: #f7f5f2; border: 1.5px solid #e4e4e7;"></div>
            <div style="position: absolute; right: -10px; top: -11px; width: 22px; height: 22px; border-radius: 50%; background: #f7f5f2; border: 1.5px solid #e4e4e7;"></div>
          </div>

          <!-- Centerpiece QR Entry Block -->
          <div style="background: #fafafa; border: 1.5px solid #e4e4e7; border-radius: 18px; padding: 28px; display: flex; align-items: center; justify-content: space-between; gap: 28px;">
            <div style="flex: 1; display: flex; flex-direction: column; gap: 12px;">
              <div style="font-size: 11px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase; color: #e11d48;">
                Gate Verification Pass
              </div>
              <div style="font-size: 20px; font-weight: 800; color: #09090b;">
                Scan this QR code at the entrance
              </div>
              <div style="font-size: 13px; line-height: 1.6; color: #52525b;">
                Bring this printed A4 ticket or show it on your phone. Each QR code is cryptographically unique and admits one guest.
              </div>
              <div style="margin-top: 4px;">
                <div style="font-size: 10px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: #71717a; margin-bottom: 4px;">Manual Entry Code</div>
                <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; font-weight: 700; color: #09090b; background: #ffffff; border: 1px solid #d4d4d8; border-radius: 8px; padding: 8px 12px; display: inline-block;">
                  ${esc(ticket.qr_code)}
                </div>
              </div>
              <div style="font-size: 12px; font-weight: 700; color: #71717a;">
                Ticket #${esc(ticket.ticket_id)} &nbsp;·&nbsp; Booking #${esc(ticket.booking_id)}
              </div>
            </div>

            <div style="padding: 14px; background: #ffffff; border-radius: 16px; border: 2.5px solid #e11d48; box-shadow: 0 8px 20px rgba(225,29,72,0.12);">
              ${qrSvg}
            </div>
          </div>

          <!-- Entry Instructions Grid (Fills A4 Professionally) -->
          <div style="display: flex; gap: 14px;">
            <div style="flex: 1; background: #f8f8fa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 14px;">
              <div style="font-size: 11px; font-weight: 800; color: #e11d48;">01 · ARRIVE EARLY</div>
              <div style="font-size: 12px; color: #52525b; margin-top: 4px; line-height: 1.5;">Gates open 30 minutes before showtime for smooth check-in.</div>
            </div>
            <div style="flex: 1; background: #f8f8fa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 14px;">
              <div style="font-size: 11px; font-weight: 800; color: #e11d48;">02 · SINGLE ENTRY</div>
              <div style="font-size: 12px; color: #52525b; margin-top: 4px; line-height: 1.5;">This pass is validated once. Keep your QR code private.</div>
            </div>
            <div style="flex: 1; background: #f8f8fa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 14px;">
              <div style="font-size: 11px; font-weight: 800; color: #e11d48;">03 · SUPPORT</div>
              <div style="font-size: 12px; color: #52525b; margin-top: 4px; line-height: 1.5;">If a scanner cannot read the QR, staff can verify the manual code above.</div>
            </div>
          </div>
        </div>
      </div>

      ${sponsorLine(ticket, 12, '10px 34px')}
      <!-- Bottom A4 Footer -->
      <div style="background: #0f0f12; color: #a1a1aa; padding: 14px 34px; display: flex; justify-content: space-between; align-items: center; font-size: 11px;">
        <span>Eventora Ticketing Platform · Verified Digital Pass</span>
        <span style="color: #ffffff; font-weight: 700;">Ticket #${esc(ticket.ticket_id)} · Order #${esc(ticket.booking_id)}</span>
      </div>
    </div>
  `, 'size: A4 portrait; margin: 12mm;', 'a4');
}

function renderCounterTicketCard(ticket: Ticket, customer?: TicketCustomerInfo): string {
  const look = categoryLook(ticket.category);
  const [c1, c2] = look.colors;
  const tierColor = tierColorFor(ticket.seat_type ?? 'REGULAR');
  const qrSvg = makeQrSvg(ticket.qr_code, 150);
  const dateStr = ticket.event_date ? formatDate(ticket.event_date) : 'Date TBA';
  const timeStr = ticket.start_time ? formatTime(ticket.start_time) : '';

  return `
    <div style="width: 74mm; margin: 2mm auto; border-radius: 14px; overflow: hidden; border: 1.5px solid #e4e4e7; background: #ffffff; page-break-after: always;">
      <!-- Vibrant Graphite & Crimson Brand Header -->
      <div style="background: linear-gradient(135deg, #0f0f12 0%, #2b121b 55%, #881337 100%); color: #ffffff; padding: 12px 14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <div style="display: flex; align-items: center; gap: 7px;">
            ${brandSvg(22)}
            <span style="font-size: 14px; font-weight: 800; letter-spacing: -0.4px;">Event<span style="color: #fda4af;">ora</span></span>
          </div>
          <span style="font-size: 9px; font-weight: 800; letter-spacing: 0.7px; text-transform: uppercase; background: linear-gradient(135deg, ${c1}, ${c2}); padding: 3px 8px; border-radius: 999px;">${esc(ticket.category ?? 'ADMIT 1')}</span>
        </div>
        <div style="font-size: 15px; font-weight: 800; line-height: 1.22;">${esc(ticket.event_title)}</div>
        <div style="font-size: 10.5px; color: rgba(255,255,255,0.82); margin-top: 4px;">
          ${esc(dateStr)}${timeStr ? ` · ${esc(timeStr)}` : ''}
        </div>
        <div style="font-size: 10.5px; color: rgba(255,255,255,0.75);">${esc(ticket.venue_name ?? '')}${ticket.venue_address ? `<br/>${esc(ticket.venue_address)}` : ''}</div>
      </div>

      <!-- Category Color Ribbon -->
      <div style="height: 4px; background: linear-gradient(90deg, #e11d48, ${c1}, ${c2});"></div>

      <div style="padding: 12px 14px; display: flex; flex-direction: column; gap: 10px;">
        ${customer?.name ? `
          <div style="background: #f8f8fa; border: 1px solid #e4e4e7; border-radius: 9px; padding: 8px 10px;">
            <div style="font-size: 8.5px; font-weight: 800; letter-spacing: 0.9px; text-transform: uppercase; color: #71717a;">Ticket Holder</div>
            <div style="font-size: 12.5px; font-weight: 800; color: #09090b; margin-top: 2px;">${esc(customer.name)}</div>
            <div style="font-size: 10px; color: #52525b;">${esc([customer.phone, customer.email].filter(Boolean).join(' · '))}</div>
          </div>
        ` : ''}

        <!-- Assigned Seat Dark Strip -->
        <div style="background: #0f0f12; color: #ffffff; border-radius: 10px; padding: 9px 10px; display: flex; justify-content: space-between; text-align: center;">
          <div>
            <div style="font-size: 8px; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.7px;">Sec</div>
            <div style="font-size: 13px; font-weight: 800; margin-top: 1px;">${esc(ticket.section ?? 'GA')}</div>
          </div>
          <div>
            <div style="font-size: 8px; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.7px;">Row</div>
            <div style="font-size: 13px; font-weight: 800; margin-top: 1px;">${esc(ticket.row_label ?? '—')}</div>
          </div>
          <div>
            <div style="font-size: 8px; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.7px;">Seat</div>
            <div style="font-size: 13px; font-weight: 800; margin-top: 1px;">${esc(ticket.seat_number ?? '—')}</div>
          </div>
          <div>
            <div style="font-size: 8px; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.7px;">Tier</div>
            <div style="font-size: 12px; font-weight: 800; color: ${tierColor}; margin-top: 1px;">${esc(ticket.seat_type ?? 'STD')}</div>
          </div>
        </div>

        <div style="border-top: 1.5px dashed #d4d4d8;"></div>

        <!-- QR Code Block -->
        <div style="display: flex; flex-direction: column; align-items: center; gap: 6px;">
          <div style="padding: 7px; border: 2px solid #e11d48; border-radius: 11px; background: #ffffff;">
            ${qrSvg}
          </div>
          <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 9px; color: #3f3f46; background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 5px; padding: 3px 7px; word-break: break-all; text-align: center;">
            ${esc(ticket.qr_code)}
          </div>
          <div style="font-size: 10px; font-weight: 700; color: #71717a;">
            Ticket #${esc(ticket.ticket_id)} · Order #${esc(ticket.booking_id)}
          </div>
        </div>
      </div>
      ${sponsorLine(ticket, 9, '6px 10px')}
    </div>
  `;
}

/** Print one or more compact 80mm box-office counter tickets (uses Electron native 80mm pageSize when available). */
export function printCounterTicket(ticket: Ticket, customer?: TicketCustomerInfo) {
  triggerPrint(renderCounterTicketCard(ticket, customer), 'size: 80mm 155mm; margin: 2mm;', 'counter');
}

export function printCounterTickets(tickets: Ticket[], customer?: TicketCustomerInfo) {
  if (!tickets.length) return;
  const html = tickets.map((t) => renderCounterTicketCard(t, customer)).join('');
  triggerPrint(html, 'size: 80mm 155mm; margin: 2mm;', 'counter');
}

/** Print a compact 80mm Box Office counter slip for walk-up seat quotes. */
export function printBoxOfficeSlip(event: EventSummary, seats: EventSeat[]) {
  const total = seats.reduce((sum, s) => sum + Number(s.price), 0);
  const rows = seats
    .map((s) => `<div style="display:flex; justify-content:space-between; font-size:11px; padding:4px 0; border-bottom:1px dashed #e4e4e7;">
      <span><strong>${esc(s.section)} ${esc(s.row_label)}${esc(s.seat_number)}</strong> (${esc(s.seat_type)})</span>
      <span style="font-weight:700;">${esc(formatMoney(s.price))}</span>
    </div>`)
    .join('');

  triggerPrint(`
    <div style="width: 74mm; margin: 0 auto; border: 1.5px solid #09090b; border-radius: 10px; overflow: hidden; background: #ffffff;">
      <div style="background: #0f0f12; color: #ffffff; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 7px;">
          ${brandSvg(20)}
          <span style="font-size: 13px; font-weight: 800;">Event<span style="color: #fda4af;">ora</span></span>
        </div>
        <span style="font-size: 9px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; background: #e11d48; padding: 2px 7px; border-radius: 999px;">BOX OFFICE</span>
      </div>
      <div style="padding: 12px; display: flex; flex-direction: column; gap: 8px;">
        <div style="font-size: 14px; font-weight: 800; line-height: 1.2;">${esc(event.title)}</div>
        <div style="font-size: 11px; color: #52525b;">${esc(formatDate(event.event_date))} · ${esc(formatTime(event.start_time))}<br/>${esc(event.venue.name)}</div>
        <div style="border-top: 1.5px solid #09090b; padding-top: 6px;">${rows}</div>
        <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 800; padding-top: 4px;">
          <span>TOTAL (${seats.length})</span>
          <span>${esc(formatMoney(total))}</span>
        </div>
        <div style="font-size: 9px; color: #71717a; text-align: center; padding-top: 4px; border-top: 1px dashed #d4d4d8;">
          Counter Slip · Printed ${esc(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}
        </div>
      </div>
    </div>
  `, 'size: 80mm 155mm; margin: 2mm;', 'counter');
}

/** One badge (92 x 88 mm): ticket type band, big attendee name, event, seat and QR. Six fit on an A4 sheet. */
function renderBadge(t: Ticket): string {
  const look = categoryLook(t.category);
  const [c1, c2] = look.colors;
  const tierName = (t.seat_type ?? 'REGULAR').toUpperCase();
  const tierColor = tierColorFor(t.seat_type ?? 'REGULAR');
  const name = (t.attendee_name || t.customer_name || '').trim();
  const nameSize = name.length > 24 ? 20 : name.length > 16 ? 26 : 32;
  const when = t.event_date ? `${formatDate(t.event_date)} · ${formatTime(t.start_time)}` : '';
  const seat = seatLabel({ section: t.section ?? '', row_label: t.row_label ?? '', seat_number: t.seat_number ?? 0 });
  return `
    <div style="width: 92mm; height: 88mm; border: 1.5px solid #09090b; border-radius: 6mm; overflow: hidden; background: #ffffff; display: flex; flex-direction: column; break-inside: avoid; page-break-inside: avoid;">
      <div style="background: linear-gradient(135deg, ${c1}, ${c2}); color: #ffffff; padding: 3.5mm 5mm; display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 6px;">
          ${brandSvg(18)}
          <span style="font-size: 12px; font-weight: 800;">Event<span style="opacity: 0.85;">ora</span></span>
        </div>
        <span style="background: ${tierColor}; color: #ffffff; font-size: 11px; font-weight: 800; letter-spacing: 0.8px; padding: 3px 10px; border-radius: 999px;">${esc(tierName)}</span>
      </div>
      <div style="flex: 1; padding: 3mm 5mm; display: flex; flex-direction: column; justify-content: center; gap: 2mm; text-align: center; min-height: 0;">
        <div style="font-size: ${nameSize}px; font-weight: 800; line-height: 1.1; word-break: break-word;">${esc(name || 'GUEST')}</div>
        <div style="font-size: 13px; font-weight: 700; line-height: 1.2;">${esc(t.event_title ?? '')}</div>
        <div style="font-size: 10.5px; color: #52525b; line-height: 1.35;">${esc(when)}${t.venue_name ? `<br/>${esc(t.venue_name)}` : ''}</div>
      </div>
      <div style="border-top: 1.5px dashed #d4d4d8; padding: 2.5mm 5mm; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <div>
          <div style="font-size: 9px; font-weight: 800; letter-spacing: 0.7px; color: #71717a;">SEAT</div>
          <div style="font-size: 15px; font-weight: 800;">${esc(seat)}</div>
          <div style="font-size: 9px; color: #71717a;">Ticket #${esc(t.ticket_id)}</div>
        </div>
        ${makeQrSvg(t.qr_code, 78)}
      </div>
    </div>`;
}

/** Print attendee badges, six per A4 sheet (cut along the border). */
export function printBadges(tickets: Ticket[]) {
  if (!tickets.length) return;
  const cells = tickets.map(renderBadge).join('');
  triggerPrint(
    `<div style="display: grid; grid-template-columns: repeat(2, 92mm); gap: 6mm; justify-content: center;">${cells}</div>`,
    'size: A4 portrait; margin: 8mm;',
    'a4',
  );
}

/** Corner flourish for the certificate frame (drawn once, rotated into the four corners). */
const certCorner = (color: string, rot: number, pos: string) => `
  <svg width="46" height="46" viewBox="0 0 60 60" style="position: absolute; ${pos} transform: rotate(${rot}deg);">
    <path d="M2 58V2H58" fill="none" stroke="${color}" stroke-width="1.6"/>
    <path d="M9 58V9H58" fill="none" stroke="${color}" stroke-width="0.6"/>
    <path d="M2 26A24 24 0 0 0 26 2" fill="none" stroke="${color}" stroke-width="0.9"/>
    <circle cx="9" cy="9" r="3.2" fill="${color}"/>
  </svg>`;

/** Gold "verified" seal. */
const certSeal = (accent: string) => `
  <svg width="104" height="104" viewBox="0 0 100 100">
    <defs><radialGradient id="evSeal" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f6e3a1"/><stop offset="0.55" stop-color="#d4a73c"/><stop offset="1" stop-color="#9a7421"/></radialGradient></defs>
    <circle cx="50" cy="50" r="47" fill="url(#evSeal)"/>
    <circle cx="50" cy="50" r="47" fill="none" stroke="#9a7421" stroke-width="1.2" stroke-dasharray="2.2 2.2"/>
    <circle cx="50" cy="50" r="37" fill="none" stroke="#fff6d6" stroke-width="1.4"/>
    <polygon transform="translate(50 45) scale(0.82) translate(-50 -46)" points="50,24 55.6,41 73.5,41 59,51.6 64.5,68.6 50,58.2 35.5,68.6 41,51.6 26.5,41 44.4,41" fill="#fff6d6" stroke="${accent}" stroke-width="0.8"/>
    <text x="50" y="74" text-anchor="middle" font-family="Georgia, serif" font-size="7.2" font-weight="700" letter-spacing="1.6" fill="#6b4f10">VERIFIED</text>
  </svg>`;

/**
 * Certificate of attendance for a checked-in ticket, A4 landscape. The desktop window and phone PDF both honour the
 * landscape page; browsers follow the @page rule.
 */
export function printCertificate(t: Ticket, holderName: string) {
  if (t.status !== 'USED') return;
  const [c1] = categoryLook(t.category).colors;
  const gold = '#b8923a';
  const name = (t.attendee_name || holderName || 'Guest').trim();
  const nameSize = name.length > 40 ? 34 : name.length > 28 ? 42 : name.length > 18 ? 52 : 60;
  const title = t.event_title ?? '';
  const titleSize = title.length > 60 ? 20 : title.length > 36 ? 25 : 30;
  const when = t.event_date ? formatDate(t.event_date) : '';
  const serif = 'Georgia, "Times New Roman", serif';
  triggerPrint(
    `<div style="position: relative; width: 297mm; height: 209mm; overflow: hidden; box-sizing: border-box; padding: 8mm; background: #fffdf7; font-family: ${serif}; color: #1c1917;">
      <div style="position: absolute; inset: 0; background: radial-gradient(circle at 0% 0%, ${c1}14, transparent 38%), radial-gradient(circle at 100% 100%, ${c1}14, transparent 38%);"></div>
      <div style="position: relative; height: 100%; border: 1.4mm solid ${c1}; box-sizing: border-box; padding: 2.4mm;">
        <div style="position: relative; height: 100%; border: 0.4mm solid ${gold}; box-sizing: border-box; padding: 9mm 18mm 8mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center;">
          ${certCorner(gold, 0, 'top: 1.5mm; left: 1.5mm;')}
          ${certCorner(gold, 90, 'top: 1.5mm; right: 1.5mm;')}
          ${certCorner(gold, 180, 'bottom: 1.5mm; right: 1.5mm;')}
          ${certCorner(gold, 270, 'bottom: 1.5mm; left: 1.5mm;')}

          <div style="display: flex; align-items: center; gap: 8px; font-family: Inter, 'Segoe UI', Arial, sans-serif;">
            ${brandSvg(28)}
            <span style="font-size: 19px; font-weight: 800; letter-spacing: -0.4px;">Event<span style="color: ${c1};">ora</span></span>
          </div>

          <div>
            <div style="font-size: 46px; font-weight: 700; letter-spacing: 11px; color: ${c1}; line-height: 1; padding-left: 11px;">CERTIFICATE</div>
            <div style="display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 9px;">
              <span style="height: 1px; width: 38mm; background: linear-gradient(90deg, transparent, ${gold});"></span>
              <span style="font-size: 13px; letter-spacing: 6px; color: ${gold}; font-weight: 700; padding-left: 6px;">OF ATTENDANCE</span>
              <span style="height: 1px; width: 38mm; background: linear-gradient(90deg, ${gold}, transparent);"></span>
            </div>
          </div>

          <div style="width: 100%;">
            <div style="font-size: 14px; font-style: italic; color: #57534e;">This certificate is proudly presented to</div>
            <div style="font-size: ${nameSize}px; font-style: italic; font-weight: 400; line-height: 1.12; margin: 3mm auto 2mm; max-width: 235mm; word-break: break-word; color: #1c1917;">${esc(name)}</div>
            <div style="height: 1.5px; width: 150mm; margin: 0 auto 3.5mm; background: linear-gradient(90deg, transparent, ${gold}, transparent);"></div>
            <div style="font-size: 14px; font-style: italic; color: #57534e;">in recognition of attending</div>
            <div style="font-size: ${titleSize}px; font-weight: 700; line-height: 1.2; margin: 2mm auto 1.5mm; max-width: 230mm; word-break: break-word;">${esc(title)}</div>
            <div style="font-size: 13px; color: #57534e; letter-spacing: 0.3px;">${esc(when)}${t.venue_name ? ` &nbsp;·&nbsp; ${esc(t.venue_name)}` : ''}</div>
          </div>

          <div style="width: 100%; display: flex; align-items: flex-end; justify-content: space-between; gap: 10mm;">
            <div style="width: 62mm; text-align: center;">
              <div style="font-size: 22px; font-style: italic; color: ${c1}; line-height: 1;">Eventora</div>
              <div style="border-top: 0.4mm solid #78716c; margin-top: 2mm; padding-top: 1.5mm; font-size: 10px; letter-spacing: 1.5px; color: #78716c;">ISSUED BY</div>
            </div>
            <div>${certSeal(c1)}</div>
            <div style="width: 62mm; text-align: center;">
              <div style="font-size: 15px; line-height: 1.2; padding-bottom: 1mm;">${esc(when)}</div>
              <div style="border-top: 0.4mm solid #78716c; margin-top: 2mm; padding-top: 1.5mm; font-size: 10px; letter-spacing: 1.5px; color: #78716c;">DATE OF EVENT</div>
            </div>
          </div>

          <div style="width: 100%; font-family: Inter, 'Segoe UI', Arial, sans-serif;">
            ${sponsorLine(t, 10.5, '1.5mm 0 0')}
            <div style="font-size: 9px; color: #a8a29e; margin-top: 1.5mm; letter-spacing: 0.4px;">Verified by Eventora ticket check-in &nbsp;·&nbsp; Ticket #${esc(t.ticket_id)}</div>
          </div>
        </div>
      </div>
    </div>`,
    'size: A4 landscape; margin: 0;',
    'a4-landscape',
  );
}

/** Unified entry point: defaults to full A4 for customers, or compact 80mm for counter printing. */
export function printTicket(ticket: Ticket, format: TicketPrintFormat = 'a4') {
  if (format === 'counter') return printCounterTicket(ticket);
  return printCustomerTicket(ticket);
}

/** Print a full A4 order confirmation receipt with mini vector QR codes for each ticket. */
export function printReceipt(booking: Booking, tickets: Ticket[]) {
  const when = booking.event_date ? `${formatDate(booking.event_date)} · ${formatTime(booking.start_time)}` : '';
  const rows = tickets
    .map((t) => {
      const seat = seatLabel({
        section: t.section ?? '',
        row_label: t.row_label ?? '',
        seat_number: t.seat_number ?? 0,
      });
      const miniQr = makeQrSvg(t.qr_code, 54);
      return `<tr>
        <td style="padding: 10px 8px; border-bottom: 1px solid #e4e4e7; font-weight: 700;">#${esc(t.ticket_id)}</td>
        <td style="padding: 10px 8px; border-bottom: 1px solid #e4e4e7; font-weight: 700;">${esc(seat)}</td>
        <td style="padding: 10px 8px; border-bottom: 1px solid #e4e4e7;">
          <span style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700;">
            <span style="width: 8px; height: 8px; border-radius: 3px; background: ${tierColorFor(t.seat_type ?? 'REGULAR')}; display: inline-block;"></span>
            ${esc(t.seat_type)}
          </span>
        </td>
        <td style="padding: 10px 8px; border-bottom: 1px solid #e4e4e7; font-family: monospace; font-size: 11px; color: #52525b;">${esc(t.qr_code)}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e4e4e7; text-align: right;">${miniQr}</td>
      </tr>`;
    })
    .join('');

  triggerPrint(`
    <div style="width: 100%; border-radius: 18px; overflow: hidden; border: 1.5px solid #e4e4e7; background: #ffffff;">
      <div style="background: linear-gradient(135deg, #0f0f12, #2b121b, #881337); color: #ffffff; padding: 24px 28px; display: flex; justify-content: space-between; align-items: center;">
        <div style="display: flex; align-items: center; gap: 12px;">
          ${brandSvg(34)}
          <div>
            <div style="font-size: 22px; font-weight: 800;">Event<span style="color: #fda4af;">ora</span> Receipt</div>
            <div style="font-size: 12px; color: rgba(255,255,255,0.75);">Order #${esc(booking.booking_id)} · ${esc(booking.status)}</div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: rgba(255,255,255,0.7);">Total Paid</div>
          <div style="font-size: 24px; font-weight: 800;">${esc(formatMoney(booking.total_amount))}</div>
        </div>
      </div>

      <div style="padding: 26px 28px;">
        <div style="background: #f8f8fa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 14px 16px; margin-bottom: 20px; font-size: 14px; line-height: 1.7;">
          <div style="font-size: 18px; font-weight: 800; color: #09090b;">${esc(booking.event_title)}</div>
          ${when ? `<div style="color: #52525b;"><strong>When:</strong> ${esc(when)}</div>` : ''}
          ${booking.venue_name ? `<div style="color: #52525b;"><strong>Venue:</strong> ${esc(booking.venue_name)}</div>` : ''}
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">
          <thead>
            <tr style="text-align: left; color: #71717a; font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px;">
              <th style="padding: 8px; border-bottom: 2px solid #e4e4e7;">Ticket</th>
              <th style="padding: 8px; border-bottom: 2px solid #e4e4e7;">Seat</th>
              <th style="padding: 8px; border-bottom: 2px solid #e4e4e7;">Tier</th>
              <th style="padding: 8px; border-bottom: 2px solid #e4e4e7;">Code</th>
              <th style="padding: 8px; border-bottom: 2px solid #e4e4e7; text-align: right;">QR</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 12px; border-top: 2px solid #09090b;">
          <span style="font-size: 12px; color: #71717a;">Thank you for booking with Eventora.</span>
          <span style="font-size: 18px; font-weight: 800;">Total Paid: ${esc(formatMoney(booking.total_amount))}</span>
        </div>
      </div>
    </div>
  `, 'size: A4 portrait; margin: 12mm;', 'a4');
}
