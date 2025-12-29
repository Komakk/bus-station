interface FormData {
  email: string;
  password: string;
}

interface Ticket {
  id: string;
  paid: boolean;
  trip: {
    id: string;
    from: { city: string; date: string };
    to: { city: string; date: string };
  };
  passengers: Passenger[];
  contacts: { email: string, phone: string };
  booking: BookingType;
  ordered: number
}

interface Seat {
  number: string;
  state: "free" | "occupied";
  ticket_id: number;
  passenger_id: number;
}

interface Trip {
  id: number;
  from_city: string;
  from_date: string;
  to_city: string;
  to_date: string;
  duration: {
    hours: number;
    minutes: number;
  }
  price: number;
  provider: string;
  status: string;
  available_seats: number;
}

interface Passenger {
  id: number;
  firstname: string;
  lastname: string;
  type: string;
  seat: string;
  luggage: boolean;
  ensurance: boolean;
}

interface BookingType {
  adult: {
    count: number;
    price: number;
  };
  child: {
    count: number;
    price: number;
  };
  luggage: {
    count: number;
    price: number;
  };
  ensurance: {
    count: number;
    price: number;
  };
}

export type { FormData, Seat, Trip, Passenger, BookingType, Ticket };
