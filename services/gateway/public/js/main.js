import {
  STORAGE_TOKEN,
  STORAGE_EMAIL,
  STORAGE_ROLE,
  api,
  apiFetch,
  authHeaders,
  flightSummaryHtml,
  BAGGAGE_LABELS,
  loadConfig,
  showView,
  showError,
  setStatus,
  toast,
  updateUserBar,
  setJourneyStep,
  isOps,
  token,
  role,
  $,
} from './core.js';

import {
  resetBookingState,
  loadFlights,
  goToPassengerForm,
  submitBooking,
  renderPaymentView,
  processPayment,
  loadBookingsList,
} from './booking.js';

import {
  resetCheckInView,
  prefillCheckIn,
  lookupCheckInBooking,
  performCheckIn,
} from './checkin.js';

import {
  resetBaggageView,
  stopBaggagePolling,
  prefillBaggage,
  registerBaggage,
  trackByTag,
} from './baggage-module.js';

import { refreshIcons } from './icons.js';

let opsBaggageRecord = null;

async function navigate(viewId, options = {}) {
  const prev = document.querySelector('.main > section:not(.hidden)')?.id;
  if (prev === 'view-check-in' && viewId !== 'view-check-in' && !options.keepCheckIn) {
    resetCheckInView();
  }
  if (prev === 'view-baggage' && viewId !== 'view-baggage' && !options.keepBaggage) {
    resetBaggageView();
  }
  if (viewId !== 'view-baggage') stopBaggagePolling();

  showView(viewId);

  if (viewId === 'view-flights') await loadFlights();
  if (viewId === 'view-bookings') {
    await loadBookingsList((action, b) => {
      if (action === 'checkin') {
        prefillCheckIn(b);
        navigate('view-check-in', { keepCheckIn: true });
      } else if (action === 'baggage') {
        prefillBaggage(b);
        navigate('view-baggage', { keepBaggage: true });
      }
    });
  }
  if (viewId === 'view-ops-flights') await loadOpsFlights();
}

$('brand-home')?.addEventListener('click', (e) => {
  e.preventDefault();
  if (token()) navigate(isOps() ? 'view-ops-flights' : 'view-dashboard');
  else showView('view-sign-in');
});

document.querySelectorAll('.dash-card').forEach((card) => {
  card.addEventListener('click', (e) => {
    e.preventDefault();
    const view = card.dataset.go;
    if (view) navigate(view);
  });
});

['btn-dash-from-flights', 'btn-dash-from-checkin', 'btn-dash-from-baggage', 'btn-dash-from-bookings'].forEach(
  (id) => {
    $(id)?.addEventListener('click', () => navigate('view-dashboard'));
  },
);

$('form-sign-in').addEventListener('submit', async (e) => {
  e.preventDefault();
  showError($('sign-in-error'), '');
  const fd = new FormData(e.target);
  const email = fd.get('email');
  const userRole = fd.get('role');
  try {
    const data = await apiFetch(`${api.booking}/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role: userRole }),
    });
    sessionStorage.setItem(STORAGE_TOKEN, data.accessToken);
    sessionStorage.setItem(STORAGE_EMAIL, email);
    sessionStorage.setItem(STORAGE_ROLE, userRole);
    updateUserBar(navigate);
    const view = isOps() ? 'view-ops-flights' : 'view-dashboard';
    setJourneyStep(view);
    showView(view);
    if (isOps()) await loadOpsFlights();
    else await loadFlights();
    toast(`Welcome, ${email}`);
  } catch (err) {
    showError($('sign-in-error'), err.message);
  }
});

$('btn-sign-out').addEventListener('click', () => {
  sessionStorage.clear();
  resetBookingState();
  stopBaggagePolling();
  updateUserBar(navigate);
  showView('view-sign-in');
});

$('btn-back-flights').addEventListener('click', () => navigate('view-flights'));
$('btn-to-passenger').addEventListener('click', goToPassengerForm);
$('btn-back-seats').addEventListener('click', () => showView('view-seats'));

$('form-book').addEventListener('submit', async (e) => {
  e.preventDefault();
  await submitBooking(e.target);
});

$('btn-pay').addEventListener('click', processPayment);
$('btn-print-eticket').addEventListener('click', () => window.print());
$('btn-to-hub-after-pay').addEventListener('click', () => navigate('view-dashboard'));
$('btn-go-checkin').addEventListener('click', () => navigate('view-check-in'));

$('form-check-in-lookup').addEventListener('submit', async (e) => {
  e.preventDefault();
  await lookupCheckInBooking(e.target);
});

$('btn-do-check-in').addEventListener('click', () => performCheckIn(false));
$('btn-resend-boarding-email').addEventListener('click', () => performCheckIn(true));
$('btn-print-pass').addEventListener('click', () => window.print());

$('form-baggage-register').addEventListener('submit', async (e) => {
  e.preventDefault();
  await registerBaggage(e.target);
});

$('form-baggage-track-tag').addEventListener('submit', async (e) => {
  e.preventDefault();
  await trackByTag(e.target);
});

async function loadOpsFlights() {
  const flights = await apiFetch(`${api.flightOps}/flights`);
  const sel = $('ops-flight-select');
  sel.innerHTML = flights
    .map((f) => `<option value="${f.id}">${f.flightNumber} ${f.origin}→${f.destination}</option>`)
    .join('');
  sel.onchange = () => showOpsFlightDetail(flights.find((f) => f.id === sel.value));
  showOpsFlightDetail(flights[0]);
}

function showOpsFlightDetail(f) {
  if (!f) return;
  $('ops-flight-detail').innerHTML = flightSummaryHtml(f);
  const dt = new Date(f.departureAt);
  dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
  $('form-schedule').departureAt.value = dt.toISOString().slice(0, 16);
  $('form-pricing').price.value = Math.round(f.price);
}

$('form-pricing').addEventListener('submit', async (e) => {
  e.preventDefault();
  showError($('ops-flights-error'), '');
  const price = Number(new FormData(e.target).get('price'));
  const flightId = $('ops-flight-select').value;
  try {
    await apiFetch(`${api.flightOps}/flights/${flightId}/pricing`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ price }),
    });
    setStatus($('ops-flights-status'), `Pricing → $${price}`, true);
    toast('Pricing updated');
  } catch (err) {
    showError($('ops-flights-error'), err.message);
  }
});

$('form-schedule').addEventListener('submit', async (e) => {
  e.preventDefault();
  showError($('ops-flights-error'), '');
  const local = new FormData(e.target).get('departureAt');
  const flightId = $('ops-flight-select').value;
  try {
    await apiFetch(`${api.flightOps}/flights/${flightId}/schedule`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ departureAt: new Date(local).toISOString() }),
    });
    setStatus($('ops-flights-status'), 'Schedule updated', true);
    toast('Schedule updated');
  } catch (err) {
    showError($('ops-flights-error'), err.message);
  }
});

$('form-ops-baggage-lookup').addEventListener('submit', async (e) => {
  e.preventDefault();
  showError($('ops-baggage-error'), '');
  const tag = new FormData(e.target).get('tagNumber');
  try {
    opsBaggageRecord = await apiFetch(
      `${api.baggage}/baggage/tag/${encodeURIComponent(tag)}`,
      { headers: authHeaders() },
    );
    $('ops-baggage-detail').classList.remove('hidden');
    $('ops-baggage-detail').innerHTML = `
      <dl>
        <dt>Tag</dt><dd>${opsBaggageRecord.tagNumber}</dd>
        <dt>Status</dt><dd>${BAGGAGE_LABELS[opsBaggageRecord.status]}</dd>
        <dt>Booking</dt><dd>${opsBaggageRecord.bookingId}</dd>
      </dl>
    `;
    $('form-baggage-status').classList.remove('hidden');
    $('form-baggage-status').status.value = opsBaggageRecord.status;
  } catch (err) {
    showError($('ops-baggage-error'), err.message);
  }
});

$('form-baggage-status').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!opsBaggageRecord) return;
  showError($('ops-baggage-error'), '');
  const status = new FormData(e.target).get('status');
  try {
    opsBaggageRecord = await apiFetch(
      `${api.baggage}/baggage/${opsBaggageRecord.id}/status`,
      {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status }),
      },
    );
    setStatus($('ops-baggage-status'), `→ ${BAGGAGE_LABELS[status]}`, true);
    toast('Baggage status updated');
  } catch (err) {
    showError($('ops-baggage-error'), err.message);
  }
});

function initIcons() {
  if (typeof globalThis.lucide !== 'undefined') refreshIcons();
  else window.addEventListener('load', () => refreshIcons(), { once: true });
}

async function init() {
  await loadConfig();
  initIcons();
  updateUserBar(navigate);
  if (token()) {
    const view = isOps() ? 'view-ops-flights' : 'view-dashboard';
    setJourneyStep(view);
    showView(view);
    if (isOps()) await loadOpsFlights();
  } else {
    showView('view-sign-in');
  }
}

init();
