import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';

export interface TripEmailDetails {
  to: string;
  passengerName: string;
  subject?: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureAt: string;
  seatNumber: string;
  boardingPassCode?: string;
  bookingId: string;
}

/** In SES sandbox, send all passenger mail to this verified inbox (optional). */
function resolvePassengerRecipient(intended: string): string {
  const redirect = process.env.SES_PASSENGER_REDIRECT?.trim();
  const to = intended?.trim();
  if (!to) {
    throw new Error('Recipient email address is required');
  }
  if (redirect && redirect.toLowerCase() !== to.toLowerCase()) {
    console.log(`[EMAIL] sandbox redirect: ${to} → ${redirect}`);
    return redirect;
  }
  return to;
}

function formatDeparture(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
}

function buildHtml(details: TripEmailDetails, variant: 'eticket' | 'boarding' = 'eticket'): string {
  const boarding =
    variant === 'boarding' && details.boardingPassCode
      ? `<div style="background:#eff6ff;border:2px dashed #2563eb;border-radius:8px;padding:16px;margin:16px 0;text-align:center">
           <p style="margin:0 0 8px;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:.08em">Boarding pass</p>
           <p style="margin:0;font-size:28px;font-weight:800;color:#1d4ed8;font-family:monospace">${details.boardingPassCode}</p>
         </div>`
      : details.boardingPassCode
        ? `<p><strong>Boarding pass:</strong> <code style="font-size:18px">${details.boardingPassCode}</code></p>`
        : '';

  const headline =
    variant === 'boarding' ? 'Your boarding pass is ready' : 'Your e-ticket is confirmed';

  return `
    <div style="font-family:system-ui,sans-serif;max-width:520px">
      <h2 style="color:#0b3d91">AeroLink</h2>
      <p>Hello ${details.passengerName},</p>
      <p><strong>${headline}</strong></p>
      ${boarding}
      <table style="width:100%;border-collapse:collapse;margin:16px 0">
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Flight</td>
            <td style="padding:8px;border-bottom:1px solid #ddd"><strong>${details.flightNumber}</strong> ${details.origin} → ${details.destination}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Departure</td>
            <td style="padding:8px;border-bottom:1px solid #ddd">${formatDeparture(details.departureAt)} (UTC)</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Seat</td>
            <td style="padding:8px;border-bottom:1px solid #ddd">${details.seatNumber}</td></tr>
        <tr><td style="padding:8px">Booking ref</td>
            <td style="padding:8px">${details.bookingId}</td></tr>
      </table>
      <p style="color:#555;font-size:14px">This is an automated message from AeroLink. Do not reply.</p>
    </div>
  `;
}

function buildText(details: TripEmailDetails): string {
  const lines = [
    `Hello ${details.passengerName},`,
    '',
    details.boardingPassCode
      ? `Boarding pass: ${details.boardingPassCode}`
      : 'Your booking is confirmed.',
    '',
    `Flight: ${details.flightNumber} ${details.origin} → ${details.destination}`,
    `Departure: ${formatDeparture(details.departureAt)} (UTC)`,
    `Seat: ${details.seatNumber}`,
    `Booking ref: ${details.bookingId}`,
    '',
    '— AeroLink',
  ];
  return lines.join('\n');
}

export interface AdminBookingNotification {
  adminEmail: string;
  passengerName: string;
  passengerEmail: string;
  bookingId: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureAt: string;
  seatNumber: string;
  amount: number;
  currency: string;
}

export async function sendAdminBookingNotification(
  details: AdminBookingNotification,
): Promise<{ sent: boolean; mode: string }> {
  const mode = process.env.EMAIL_MODE || 'log';
  const from = process.env.SES_FROM_EMAIL || 'noreply@aerolink.local';
  const subject = `[AeroLink Ops] New booking — ${details.flightNumber} · ${details.passengerName}`;
  const text = [
    'New confirmed booking on AeroLink.',
    '',
    `Passenger: ${details.passengerName} <${details.passengerEmail}>`,
    `Booking: ${details.bookingId}`,
    `Flight: ${details.flightNumber} ${details.origin} → ${details.destination}`,
    `Departure: ${formatDeparture(details.departureAt)} (UTC)`,
    `Seat: ${details.seatNumber}`,
    `Paid: ${details.currency} ${details.amount}`,
    '',
    '— AeroLink operations',
  ].join('\n');

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:560px">
      <h2 style="color:#0b3d91">New booking (operations)</h2>
      <p>A passenger booking was confirmed and paid.</p>
      <table style="width:100%;border-collapse:collapse">
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Passenger</td>
            <td style="padding:8px;border-bottom:1px solid #ddd"><strong>${details.passengerName}</strong><br/>${details.passengerEmail}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Booking</td>
            <td style="padding:8px;border-bottom:1px solid #ddd">${details.bookingId}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Flight</td>
            <td style="padding:8px;border-bottom:1px solid #ddd">${details.flightNumber} · ${details.origin} → ${details.destination}</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Departure</td>
            <td style="padding:8px;border-bottom:1px solid #ddd">${formatDeparture(details.departureAt)} (UTC)</td></tr>
        <tr><td style="padding:8px;border-bottom:1px solid #ddd">Seat</td>
            <td style="padding:8px;border-bottom:1px solid #ddd">${details.seatNumber}</td></tr>
        <tr><td style="padding:8px">Amount</td>
            <td style="padding:8px">${details.currency} ${details.amount}</td></tr>
      </table>
    </div>
  `;

  if (mode === 'log') {
    console.log('[EMAIL-ADMIN]', { to: details.adminEmail, subject, text });
    return { sent: true, mode: 'log' };
  }

  if (mode === 'ses') {
    const client = new SESClient({ region: process.env.AWS_REGION || 'ap-south-1' });
    await client.send(
      new SendEmailCommand({
        Source: from,
        Destination: { ToAddresses: [details.adminEmail] },
        Message: {
          Subject: { Data: subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: html, Charset: 'UTF-8' },
            Text: { Data: text, Charset: 'UTF-8' },
          },
        },
      }),
    );
    console.log(`[EMAIL-ADMIN] SES sent to ${details.adminEmail}`);
    return { sent: true, mode: 'ses' };
  }

  throw new Error(`Unknown EMAIL_MODE: ${mode}`);
}

export type EmailSendResult = {
  sent: boolean;
  mode: string;
  to: string;
  intendedTo?: string;
  error?: string;
};

async function dispatchEmail(
  details: TripEmailDetails,
  variant: 'eticket' | 'boarding',
): Promise<EmailSendResult> {
  const mode = process.env.EMAIL_MODE || 'log';
  const from = process.env.SES_FROM_EMAIL || 'noreply@aerolink.local';
  const intended = details.to?.trim();
  if (!intended) {
    return { sent: false, mode, to: '', error: 'Recipient email is required' };
  }

  const to = resolvePassengerRecipient(intended);

  if (mode === 'log') {
    console.log('[EMAIL]', {
      intended,
      to,
      subject: details.subject,
      variant,
      text: buildText(details),
    });
    return { sent: true, mode: 'log', to, intendedTo: intended };
  }

  if (mode === 'ses') {
    const client = new SESClient({
      region: process.env.AWS_REGION || 'ap-south-1',
    });

    try {
      await client.send(
        new SendEmailCommand({
          Source: from,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: {
              Data:
                details.subject ||
                `AeroLink — ${details.flightNumber}`,
              Charset: 'UTF-8',
            },
            Body: {
              Html: { Data: buildHtml(details, variant), Charset: 'UTF-8' },
              Text: { Data: buildText(details), Charset: 'UTF-8' },
            },
          },
        }),
      );
      console.log(`[EMAIL] SES sent (${variant}) to ${to} (intended ${intended}): ${details.subject}`);
      return { sent: true, mode: 'ses', to, intendedTo: intended };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[EMAIL] SES failed', { from, to, intended, subject: details.subject, error: msg });
      return {
        sent: false,
        mode: 'ses',
        to,
        intendedTo: intended,
        error: `SES failed (from ${from}): ${msg}`,
      };
    }
  }

  return { sent: false, mode, to, error: `Unknown EMAIL_MODE: ${mode}` };
}

export async function sendCustomerEmail(
  details: TripEmailDetails,
): Promise<EmailSendResult> {
  return dispatchEmail(details, 'eticket');
}

export async function sendEticketEmail(
  details: TripEmailDetails,
): Promise<EmailSendResult> {
  return dispatchEmail(
    {
      ...details,
      boardingPassCode: undefined,
      subject:
        details.subject ||
        `AeroLink e-ticket — ${details.flightNumber}`,
    },
    'eticket',
  );
}

export async function sendBoardingPassEmail(
  details: TripEmailDetails & { boardingPassCode: string },
): Promise<EmailSendResult> {
  return dispatchEmail(
    {
      ...details,
      subject:
        details.subject ||
        `AeroLink boarding pass — ${details.flightNumber} ${details.boardingPassCode}`,
    },
    'boarding',
  );
}
