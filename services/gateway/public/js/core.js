import { refreshIcons } from './icons.js';

export const STORAGE_TOKEN = 'aerolink_token';
export const STORAGE_EMAIL = 'aerolink_email';
export const STORAGE_ROLE = 'aerolink_role';

export const VIEWS = [
  'view-sign-in',
  'view-dashboard',
  'view-flights',
  'view-seats',
  'view-passenger',
  'view-payment',
  'view-check-in',
  'view-baggage',
  'view-bookings',
  'view-ops-flights',
  'view-ops-baggage',
];

export const PASSENGER_NAV = [
  { id: 'view-dashboard', label: 'Home' },
  { id: 'view-flights', label: 'Book' },
  { id: 'view-check-in', label: 'Check-in' },
  { id: 'view-baggage', label: 'Baggage' },
  { id: 'view-bookings', label: 'My trips' },
];

export const OPS_NAV = [
  { id: 'view-ops-flights', label: 'Flight ops' },
  { id: 'view-ops-baggage', label: 'Baggage ops' },
];

export const JOURNEY_BOOKING = [
  { id: 'view-flights', label: 'Search' },
  { id: 'view-seats', label: 'Seat' },
  { id: 'view-passenger', label: 'Details' },
  { id: 'view-payment', label: 'E-ticket' },
];

export const BAGGAGE_STEPS = ['checked_in', 'loaded', 'in_transit', 'delivered'];
export const BAGGAGE_LABELS = {
  checked_in: 'Checked in',
  loaded: 'Loaded',
  in_transit: 'In transit',
  delivered: 'Delivered',
};

export const BAG_TYPE_LABELS = {
  checked: 'Checked bag',
  carry_on: 'Carry-on',
  oversized: 'Oversized',
  sports: 'Sports equipment',
};

export let api = {
  booking: 'http://localhost:3001',
  flightOps: 'http://localhost:3004',
  payment: 'http://localhost:3005',
  checkIn: 'http://localhost:3002',
  baggage: 'http://localhost:3003',
};

/** Passenger inbox for e-ticket / boarding pass (SES sandbox must verify this). */
export let defaultPassengerEmail = 'devi0024@yahoo.com';

export let currentJourneyStep = 'view-sign-in';

export function setJourneyStep(viewId) {
  currentJourneyStep = viewId;
  renderJourneyBar();
}

export const $ = (id) => document.getElementById(id);

export function role() {
  return sessionStorage.getItem(STORAGE_ROLE) || 'passenger';
}

export function isOps() {
  return role() === 'agent' || role() === 'admin';
}

export function token() {
  return sessionStorage.getItem(STORAGE_TOKEN);
}

export function authHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token()}`,
  };
}

export function showError(el, message) {
  if (!message) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = message;
  el.classList.remove('hidden');
}

export function setStatus(el, message, ok = false) {
  el.textContent = message || '';
  el.classList.toggle('ok', !!ok && !!message);
}

export function toast(message, ms = 4000) {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), ms);
}

export function showView(viewId) {
  for (const id of VIEWS) {
    $(id).classList.toggle('hidden', id !== viewId);
  }
  document.querySelectorAll('.nav-link').forEach((a) => {
    a.classList.toggle('active', a.dataset.view === viewId);
  });
  if (!isOps() && token() && JOURNEY_BOOKING.some((s) => s.id === viewId)) {
    currentJourneyStep = viewId;
    renderJourneyBar();
  }
  refreshIcons();
}

export function renderJourneyBar() {
  const bar = $('journey-bar');
  const list = $('journey-steps');
  if (!token() || isOps()) {
    bar.classList.add('hidden');
    return;
  }
  const inBookingFlow = JOURNEY_BOOKING.some((s) => s.id === currentJourneyStep);
  if (!inBookingFlow) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  const idx = JOURNEY_BOOKING.findIndex((s) => s.id === currentJourneyStep);
  list.innerHTML = JOURNEY_BOOKING.map((s, i) => {
    let cls = '';
    if (i < idx) cls = 'done';
    else if (i === idx) cls = 'active';
    return `<li class="${cls}">${s.label}</li>`;
  }).join('');
}

export function passengerEmailDefault() {
  return defaultPassengerEmail;
}

export async function loadConfig() {
  const res = await fetch('/config.json');
  if (!res.ok) return;
  const cfg = await res.json();
  if (cfg.defaultPassengerEmail) {
    defaultPassengerEmail = cfg.defaultPassengerEmail;
  }
  const banner = $('email-demo-banner');
  const toEl = $('email-demo-to');
  const redirect = cfg.sesPassengerRedirect || cfg.defaultPassengerEmail;
  if (banner && redirect) {
    banner.classList.remove('hidden');
    if (toEl) toEl.textContent = redirect;
  }
  if (cfg.apiBase === 'same-origin') {
    const origin = window.location.origin;
    api = {
      booking: origin,
      flightOps: origin,
      payment: origin,
      checkIn: origin,
      baggage: origin,
    };
    return;
  }
  if (cfg.booking) {
    Object.assign(api, {
      booking: cfg.booking || api.booking,
      flightOps: cfg.flightOps || api.flightOps,
      payment: cfg.payment || api.payment,
      checkIn: cfg.checkIn || api.checkIn,
      baggage: cfg.baggage || api.baggage,
    });
  }
}

export async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body;
}

export function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function flightSummaryHtml(f) {
  return `
    <dl>
      <dt>Flight</dt><dd>${f.flightNumber} · ${f.origin} → ${f.destination}</dd>
      <dt>Departure</dt><dd>${formatDate(f.departureAt)}</dd>
      <dt>From</dt><dd>$${Number(f.price).toFixed(0)} · ${f.availableSeats} seats left</dd>
    </dl>
  `;
}

export function bookingSummaryHtml(b, flight) {
  const rows = [
    ['Passenger', b.passengerName],
    ['Email', b.passengerEmail || '—'],
    ['Seat', b.seatNumber],
    ['Booking ref', b.id],
    ['Status', b.status],
  ];
  if (flight) {
    rows.unshift(
      ['Flight', `${flight.flightNumber} · ${flight.origin} → ${flight.destination}`],
      ['Departure', formatDate(flight.departureAt)],
    );
  }
  return `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

export async function verifyBookingEmail(bookingId, passengerEmail) {
  const booking = await apiFetch(`${api.booking}/bookings/${bookingId}`, {
    headers: authHeaders(),
  });
  const a = (booking.passengerEmail || '').trim().toLowerCase();
  const b = passengerEmail.trim().toLowerCase();
  if (a !== b) {
    throw new Error('Email does not match this booking');
  }
  if (booking.status !== 'confirmed') {
    throw new Error('Booking must be paid (confirmed) before this step');
  }
  return booking;
}

export function buildNav(navigate) {
  const nav = $('main-nav');
  nav.innerHTML = '';
  const items = isOps() ? [...OPS_NAV] : PASSENGER_NAV;
  for (const item of items) {
    const a = document.createElement('a');
    a.href = '#';
    a.className = 'nav-link';
    a.dataset.view = item.id;
    a.textContent = item.label;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(item.id);
    });
    nav.appendChild(a);
  }
  nav.classList.remove('hidden');
}

export function updateUserBar(navigate) {
  const email = sessionStorage.getItem(STORAGE_EMAIL);
  if (email && token()) {
    $('user-bar').classList.remove('hidden');
    $('user-email').textContent = email;
    $('user-badge').textContent = role();
    $('user-badge').className = `role-badge role-${role()}`;
    buildNav(navigate);
  } else {
    $('user-bar').classList.add('hidden');
    $('main-nav').classList.add('hidden');
    $('journey-bar').classList.add('hidden');
  }
}

export function renderAnimatedBaggageTracker(record, options = {}) {
  const panel = options.panelEl || $('baggage-tracker-panel');
  const stepsEl = options.stepsEl || $('baggage-tracker-steps');
  const fillEl = options.fillEl || $('baggage-progress-fill');
  const tagEl = options.tagEl || $('baggage-tag-display');
  const typeEl = options.typeEl || $('baggage-type-display');

  if (!record) {
    panel.classList.add('hidden');
    return;
  }

  const idx = BAGGAGE_STEPS.indexOf(record.status);
  const pct = idx <= 0 ? 12 : ((idx + 0.5) / BAGGAGE_STEPS.length) * 100;

  panel.classList.remove('hidden');
  tagEl.textContent = record.tagNumber;
  const typeLabel = BAG_TYPE_LABELS[record.bagType] || record.bagType || 'Bag';
  const weight = record.weightKg ? ` · ${record.weightKg} kg` : '';
  typeEl.textContent = `${typeLabel}${weight}`;

  fillEl.style.width = `${pct}%`;
  fillEl.dataset.status = record.status;

  stepsEl.innerHTML = BAGGAGE_STEPS.map((s, i) => {
    let cls = 'tracker-step';
    if (i < idx) cls += ' done';
    else if (i === idx) cls += ' active pulse';
    return `<div class="${cls}"><span class="step-dot"></span><span class="step-label">${BAGGAGE_LABELS[s]}</span></div>`;
  }).join('');
}
