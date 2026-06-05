export type EventType =
  | 'BookingConfirmed'
  | 'PaymentSucceeded'
  | 'SeatAvailabilityChanged'
  | 'BaggageStatusChanged'
  | 'SchedulePricingUpdated'
  | 'CheckInCompleted';

export interface AeroLinkEvent<T = Record<string, unknown>> {
  type: EventType;
  source: string;
  timestamp: string;
  data: T;
}

export interface Flight {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureAt: string;
  price: number;
  totalSeats: number;
  availableSeats: number;
}

export interface Booking {
  id: string;
  flightId: string;
  passengerName: string;
  passengerEmail: string;
  seatNumber: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  createdAt: string;
}

export interface Payment {
  id: string;
  bookingId: string;
  amount: number;
  currency: string;
  status: 'pending' | 'succeeded' | 'failed';
  provider: 'mock';
  createdAt: string;
}

export interface CheckIn {
  id: string;
  bookingId: string;
  boardingPassCode: string;
  checkedInAt: string;
}

export type BaggageType =
  | 'checked'
  | 'carry_on'
  | 'oversized'
  | 'sports';

export interface BaggageRecord {
  id: string;
  bookingId: string;
  tagNumber: string;
  bagType?: BaggageType;
  weightKg?: number;
  status: 'checked_in' | 'loaded' | 'in_transit' | 'delivered';
  updatedAt: string;
}
