import {
  api,
  apiFetch,
  authHeaders,
  bookingSummaryHtml,
  formatDate,
  showError,
  setStatus,
  verifyBookingEmail,
  passengerEmailDefault,
  toast,
  $,
} from './core.js';

let checkInBooking = null;
let checkInFlight = null;
let checkInRecord = null;

export function resetCheckInView() {
  checkInBooking = null;
  checkInFlight = null;
  checkInRecord = null;
  $('check-in-booking-preview').classList.add('hidden');
  $('btn-do-check-in').classList.add('hidden');
  $('btn-resend-boarding-email').classList.add('hidden');
  $('boarding-pass-card').classList.add('hidden');
  showError($('check-in-error'), '');
  setStatus($('check-in-status'), '');
  const form = $('form-check-in-lookup');
  if (form && !form.passengerEmail.value) {
    form.passengerEmail.value = passengerEmailDefault();
  }
}

export function prefillCheckIn(booking) {
  const form = $('form-check-in-lookup');
  form.bookingId.value = booking.id;
  form.passengerEmail.value = booking.passengerEmail || '';
}

export async function lookupCheckInBooking(form) {
  showError($('check-in-error'), '');
  setStatus($('check-in-status'), '');
  $('btn-do-check-in').classList.add('hidden');
  $('btn-resend-boarding-email').classList.add('hidden');
  $('boarding-pass-card').classList.add('hidden');

  const fd = new FormData(form);
  const bookingId = String(fd.get('bookingId') || '').trim();
  const passengerEmail = String(fd.get('passengerEmail') || '').trim();

  try {
    checkInBooking = await verifyBookingEmail(bookingId, passengerEmail);
    checkInFlight = await apiFetch(`${api.flightOps}/flights/${checkInBooking.flightId}`);
    $('check-in-booking-preview').classList.remove('hidden');
    $('check-in-booking-preview').innerHTML = bookingSummaryHtml(checkInBooking, checkInFlight);

    try {
      checkInRecord = await apiFetch(`${api.checkIn}/check-in/${checkInBooking.id}`, {
        headers: authHeaders(),
      });
      renderBoardingPass();
      setStatus($('check-in-status'), 'Already checked in — you can resend the boarding pass email.', true);
      $('btn-do-check-in').classList.add('hidden');
      $('btn-resend-boarding-email').classList.remove('hidden');
    } catch {
      checkInRecord = null;
      $('btn-do-check-in').classList.remove('hidden');
      $('btn-resend-boarding-email').classList.add('hidden');
      setStatus($('check-in-status'), 'Ready to check in.', true);
    }
  } catch (err) {
    showError($('check-in-error'), err.message);
    $('check-in-booking-preview').classList.add('hidden');
  }
}

function formatCheckInEmailStatus(result) {
  if (result.emailSent) {
    const dest = result.emailedTo || checkInBooking.passengerEmail;
    return ` Boarding pass emailed to ${dest}.`;
  }
  if (result.emailError) {
    return ` Email not sent: ${result.emailError}`;
  }
  if (result.emailMode === 'log') {
    return ' Email logged only (EMAIL_MODE=log — not delivered).';
  }
  return ' Boarding pass email could not be sent.';
}

async function postCheckIn(bookingId, passengerEmail) {
  const body = JSON.stringify({ bookingId, passengerEmail });
  const headers = authHeaders();
  try {
    return await apiFetch(`${api.checkIn}/check-in`, {
      method: 'POST',
      headers,
      body,
    });
  } catch (err) {
    if (!String(err.message).includes('404')) throw err;
    return apiFetch(`${api.checkIn}/check-in/${bookingId}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ passengerEmail }),
    });
  }
}

export async function performCheckIn(resendOnly = false) {
  if (!checkInBooking) return;
  showError($('check-in-error'), '');
  const email = $('form-check-in-lookup').passengerEmail.value;

  try {
    const result = await postCheckIn(checkInBooking.id, email);
    checkInRecord = result;
    if (result.booking) checkInBooking = result.booking;
    renderBoardingPass();
    const emailNote = formatCheckInEmailStatus(result);
    setStatus(
      $('check-in-status'),
      `${resendOnly ? 'Resent' : 'Checked in'} · ${result.boardingPassCode}.${emailNote}`,
      result.emailSent,
    );
    if (!result.emailSent && result.emailError) {
      showError($('check-in-error'), result.emailError);
    }
    $('btn-do-check-in').classList.add('hidden');
    $('btn-resend-boarding-email').classList.remove('hidden');
    toast(result.emailSent ? 'Boarding pass emailed' : 'Check-in done — see email status');
  } catch (err) {
    showError($('check-in-error'), err.message);
  }
}

function renderBoardingPass() {
  const card = $('boarding-pass-card');
  const body = $('boarding-pass-body');
  if (!checkInRecord || !checkInBooking || !checkInFlight) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const code = checkInRecord.boardingPassCode;
  body.innerHTML = `
    <div><span class="bp-label">Passenger</span><div class="bp-value bp-wide">${checkInBooking.passengerName}</div></div>
    <div><span class="bp-label">Flight</span><div class="bp-value">${checkInFlight.flightNumber}</div></div>
    <div><span class="bp-label">Route</span><div class="bp-value">${checkInFlight.origin} → ${checkInFlight.destination}</div></div>
    <div><span class="bp-label">Date</span><div class="bp-value">${formatDate(checkInFlight.departureAt)}</div></div>
    <div><span class="bp-label">Seat</span><div class="bp-value">${checkInBooking.seatNumber}</div></div>
    <div><span class="bp-label">Boarding</span><div class="bp-value">${code}</div></div>
    <div class="bp-barcode">${code.replace(/-/g, '')}</div>
  `;
}
