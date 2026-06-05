import {
  api,
  apiFetch,
  authHeaders,
  verifyBookingEmail,
  renderAnimatedBaggageTracker,
  showError,
  setStatus,
  toast,
  $,
} from './core.js';

let trackedBaggage = null;
let baggagePollTimer = null;

export function stopBaggagePolling() {
  if (baggagePollTimer) {
    clearInterval(baggagePollTimer);
    baggagePollTimer = null;
  }
}

export function resetBaggageView() {
  stopBaggagePolling();
  trackedBaggage = null;
  $('baggage-tracker-panel').classList.add('hidden');
  showError($('baggage-error'), '');
  setStatus($('baggage-status-msg'), '');
  const email = sessionStorage.getItem('aerolink_email');
  const form = $('form-baggage-register');
  if (email && form && !form.passengerEmail.value) form.passengerEmail.value = email;
}

export function prefillBaggage(booking) {
  const form = $('form-baggage-register');
  form.bookingId.value = booking.id;
  form.passengerEmail.value = booking.passengerEmail || '';
}

export async function registerBaggage(form) {
  showError($('baggage-error'), '');
  setStatus($('baggage-status-msg'), 'Registering…');

  const fd = new FormData(form);
  const bookingId = String(fd.get('bookingId') || '').trim();
  const passengerEmail = String(fd.get('passengerEmail') || '').trim();
  const bagType = String(fd.get('bagType') || 'checked');
  const weightKg = fd.get('weightKg') ? Number(fd.get('weightKg')) : undefined;

  try {
    await verifyBookingEmail(bookingId, passengerEmail);
    trackedBaggage = await apiFetch(`${api.baggage}/baggage`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ bookingId, bagType, weightKg }),
    });
    renderAnimatedBaggageTracker(trackedBaggage);
    setStatus(
      $('baggage-status-msg'),
      `Baggage tag ${trackedBaggage.tagNumber} registered.`,
      true,
    );
    toast(`Bag tag ${trackedBaggage.tagNumber}`);
    startBaggagePolling();
  } catch (err) {
    showError($('baggage-error'), err.message);
    setStatus($('baggage-status-msg'), '');
  }
}

export async function trackByTag(form) {
  showError($('baggage-error'), '');
  const tag = new FormData(form).get('tagNumber');
  if (!tag) return;

  try {
    trackedBaggage = await apiFetch(
      `${api.baggage}/baggage/tag/${encodeURIComponent(tag)}`,
      { headers: authHeaders() },
    );
    renderAnimatedBaggageTracker(trackedBaggage);
    setStatus($('baggage-status-msg'), `Tracking ${trackedBaggage.tagNumber}`, true);
    startBaggagePolling();
  } catch (err) {
    showError($('baggage-error'), err.message);
  }
}

function startBaggagePolling() {
  stopBaggagePolling();
  if (!trackedBaggage?.id) return;

  baggagePollTimer = setInterval(async () => {
    try {
      const fresh = await apiFetch(`${api.baggage}/baggage/${trackedBaggage.id}`, {
        headers: authHeaders(),
      });
      if (fresh.status !== trackedBaggage.status) {
        trackedBaggage = fresh;
        renderAnimatedBaggageTracker(trackedBaggage);
        toast(`Baggage: ${fresh.status.replace(/_/g, ' ')}`);
      } else {
        trackedBaggage = fresh;
        renderAnimatedBaggageTracker(trackedBaggage);
      }
    } catch {
      /* ignore poll errors */
    }
  }, 3500);
}
