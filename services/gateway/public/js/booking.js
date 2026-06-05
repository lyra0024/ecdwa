import {
  api,
  apiFetch,
  authHeaders,
  flightSummaryHtml,
  bookingSummaryHtml,
  formatDate,
  showError,
  setStatus,
  showView,
  toast,
  $,
  setJourneyStep,
  passengerEmailDefault,
} from './core.js';

const LEFT_SEATS = ['A', 'B', 'C'];
const RIGHT_SEATS = ['D', 'E', 'F'];

export let selectedFlight = null;
export let seatLayout = null;
export let selectedSeat = null;
export let booking = null;
export let payment = null;

export function resetBookingState() {
  selectedFlight = null;
  seatLayout = null;
  selectedSeat = null;
  booking = null;
  payment = null;
}

export async function loadFlights() {
  $('flights-loading').classList.remove('hidden');
  $('flights-list').innerHTML = '';
  showError($('flights-error'), '');
  try {
    const flights = await apiFetch(`${api.flightOps}/flights`);
    $('flights-loading').classList.add('hidden');
    const list = $('flights-list');
    if (!flights.length) {
      list.innerHTML = '<p class="muted">No flights available.</p>';
      return;
    }
    for (const f of flights) {
      const card = document.createElement('article');
      card.className = 'flight-card';
      card.innerHTML = `
        <div>
          <div class="flight-route">${f.flightNumber} · ${f.origin} → ${f.destination}</div>
          <div class="flight-meta">${formatDate(f.departureAt)}</div>
        </div>
        <div>
          <div class="flight-price">$${Number(f.price).toFixed(0)}</div>
          <div class="flight-seats">${f.availableSeats} / ${f.totalSeats} seats</div>
        </div>
      `;
      card.addEventListener('click', () => openSeatMap(f));
      list.appendChild(card);
    }
  } catch (err) {
    $('flights-loading').classList.add('hidden');
    showError($('flights-error'), err.message);
  }
}

export async function openSeatMap(flight) {
  selectedFlight = flight;
  selectedSeat = null;
  $('seat-flight-summary').innerHTML = flightSummaryHtml(flight);
  showError($('seats-error'), '');
  $('btn-to-passenger').disabled = true;
  $('seat-selected-label').textContent = 'Select a seat to continue';
  showView('view-seats');
  setJourneyStep('view-seats');

  try {
    seatLayout = await apiFetch(`${api.flightOps}/flights/${flight.id}/seats`);
    renderSeatMap();
  } catch (err) {
    showError($('seats-error'), err.message);
  }
}

function renderSeatButtons(seats, container) {
  for (const s of seats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seat';
    if (s.row === 1 || s.row % 10 === 0) btn.classList.add('exit-row');
    btn.textContent = s.letter;
    btn.title = `Seat ${s.id}`;
    btn.setAttribute('aria-label', `Seat ${s.id}`);
    if (s.occupied) {
      btn.classList.add('occupied');
      btn.disabled = true;
    } else if (selectedSeat === s.id) {
      btn.classList.add('selected');
    }
    btn.addEventListener('click', () => pickSeat(s.id));
    container.appendChild(btn);
  }
}

function renderSeatMap() {
  const map = $('seat-map');
  map.innerHTML = '';
  if (!seatLayout?.seats?.length) {
    map.innerHTML = '<p class="muted">No seats configured.</p>';
    return;
  }

  const byRow = new Map();
  for (const s of seatLayout.seats) {
    if (!byRow.has(s.row)) byRow.set(s.row, []);
    byRow.get(s.row).push(s);
  }

  for (const row of [...byRow.keys()].sort((a, b) => a - b)) {
    const seats = byRow.get(row);
    const left = seats.filter((s) => LEFT_SEATS.includes(s.letter));
    const right = seats.filter((s) => RIGHT_SEATS.includes(s.letter));

    const rowEl = document.createElement('div');
    rowEl.className = 'seat-row';

    const rowNum = document.createElement('span');
    rowNum.className = 'row-num';
    rowNum.textContent = String(row);

    const leftGroup = document.createElement('div');
    leftGroup.className = 'seat-group';
    renderSeatButtons(left, leftGroup);

    const aisle = document.createElement('div');
    aisle.className = 'aisle';
    aisle.innerHTML = '<span class="aisle-line" aria-hidden="true"></span>';

    const rightGroup = document.createElement('div');
    rightGroup.className = 'seat-group';
    renderSeatButtons(right, rightGroup);

    rowEl.append(rowNum, leftGroup, aisle, rightGroup);
    map.appendChild(rowEl);
  }
}

function pickSeat(seatId) {
  selectedSeat = seatId;
  $('seat-selected-label').textContent = `Selected seat ${seatId}`;
  $('btn-to-passenger').disabled = false;
  renderSeatMap();
}

export function goToPassengerForm() {
  if (!selectedSeat) return;
  $('passenger-flight-summary').innerHTML = flightSummaryHtml(selectedFlight);
  $('passenger-seat-display').textContent = `Seat ${selectedSeat}`;
  const form = $('form-book');
  if (!form.passengerEmail.value) {
    form.passengerEmail.value = passengerEmailDefault();
  }
  showView('view-passenger');
  setJourneyStep('view-passenger');
}

export async function submitBooking(form) {
  showError($('book-error'), '');
  const fd = new FormData(form);
  const firstName = String(fd.get('firstName') || '').trim();
  const lastName = String(fd.get('lastName') || '').trim();
  const passengerName = `${firstName} ${lastName}`.trim();
  const passengerEmail = String(fd.get('passengerEmail') || '').trim();

  if (!passengerName || !passengerEmail) {
    showError($('book-error'), 'Name and email are required.');
    return;
  }

  try {
    booking = await apiFetch(`${api.booking}/bookings`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        flightId: selectedFlight.id,
        passengerName,
        passengerEmail,
        seatNumber: selectedSeat,
      }),
    });
    payment = null;
    booking.passengerEmail = passengerEmail;
    selectedFlight = await apiFetch(`${api.flightOps}/flights/${selectedFlight.id}`);
    renderPaymentView();
    showView('view-payment');
    setJourneyStep('view-payment');
    toast('Booking created — complete payment for your e-ticket');
  } catch (err) {
    showError($('book-error'), err.message);
  }
}

export function renderPaymentView() {
  if (!booking || !selectedFlight) return;
  $('payment-summary').innerHTML = bookingSummaryHtml(booking, selectedFlight);
  $('pay-amount').value = Math.round(Number(selectedFlight.price));
  const paid = payment?.status === 'succeeded' || booking.status === 'confirmed';
  $('btn-pay').disabled = paid;
  $('eticket-card').classList.toggle('hidden', !paid);
  $('btn-go-checkin').classList.toggle('hidden', !paid);
  if (paid) renderEticket();
}

function renderEticket() {
  const body = $('eticket-body');
  body.innerHTML = `
    <div><span class="eticket-k">Passenger</span><span class="eticket-v">${booking.passengerName}</span></div>
    <div><span class="eticket-k">Flight</span><span class="eticket-v">${selectedFlight.flightNumber}</span></div>
    <div><span class="eticket-k">Route</span><span class="eticket-v">${selectedFlight.origin} → ${selectedFlight.destination}</span></div>
    <div><span class="eticket-k">Date</span><span class="eticket-v">${formatDate(selectedFlight.departureAt)}</span></div>
    <div><span class="eticket-k">Seat</span><span class="eticket-v">${booking.seatNumber}</span></div>
    <div><span class="eticket-k">Booking ref</span><span class="eticket-v eticket-ref">${booking.id}</span></div>
    <div class="eticket-barcode">${booking.id.replace(/-/g, '').slice(0, 16).toUpperCase()}</div>
  `;
}

export async function processPayment() {
  showError($('payment-error'), '');
  setStatus($('pay-result'), 'Processing payment…');
  try {
    const created = await apiFetch(`${api.payment}/payments`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        bookingId: booking.id,
        amount: Number(selectedFlight.price),
        currency: 'USD',
      }),
    });
    payment = await apiFetch(`${api.payment}/payments/${created.id}/confirm`, {
      method: 'POST',
      headers: authHeaders(),
    });
    booking = await apiFetch(`${api.booking}/bookings/${booking.id}`, {
      headers: authHeaders(),
    });
    renderPaymentView();

    let msg = 'Payment succeeded · e-ticket ready.';
    if (payment.emailSent) {
      msg += ` E-ticket sent to ${payment.emailedTo || booking.passengerEmail}.`;
    } else if (payment.emailError) {
      msg += ` E-ticket not sent: ${payment.emailError}`;
    }
    if (payment.adminNotified) {
      msg += ` Ops notified at ${payment.adminEmail || 'admin'}.`;
    } else if (payment.adminError) {
      msg += ` Admin email failed.`;
    }
    setStatus($('pay-result'), msg, payment.emailSent);
    toast('E-ticket sent by email');
  } catch (err) {
    showError($('payment-error'), err.message);
    setStatus($('pay-result'), '');
  }
}

export async function loadBookingsList(onSelect) {
  showError($('bookings-error'), '');
  $('bookings-list').innerHTML = '<p class="loader">Loading…</p>';
  try {
    const bookings = await apiFetch(`${api.booking}/bookings`, { headers: authHeaders() });
    const list = $('bookings-list');
    if (!bookings.length) {
      list.innerHTML = '<p class="muted">No bookings yet. Book a flight from the hub.</p>';
      return;
    }
    list.innerHTML = '';
    for (const b of bookings) {
      const item = document.createElement('article');
      item.className = 'booking-item';
      item.innerHTML = `
        <div class="booking-item-main">
          <span class="booking-id">${b.id.slice(0, 8)}…</span>
          <span>Seat ${b.seatNumber} · ${b.passengerName}</span>
          <span class="status-pill status-${b.status}">${b.status}</span>
        </div>
        <div class="booking-item-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="copy" data-id="${b.id}">Copy ref</button>
          ${b.status === 'confirmed' ? '<button type="button" class="btn btn-secondary btn-sm" data-action="checkin">Check-in</button>' : ''}
          ${b.status === 'confirmed' ? '<button type="button" class="btn btn-ghost btn-sm" data-action="baggage">Baggage</button>' : ''}
        </div>
      `;
      item.querySelector('[data-action="copy"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(b.id);
        toast('Booking reference copied');
      });
      item.querySelector('[data-action="checkin"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelect('checkin', b);
      });
      item.querySelector('[data-action="baggage"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelect('baggage', b);
      });
      list.appendChild(item);
    }
  } catch (err) {
    showError($('bookings-error'), err.message);
  }
}
