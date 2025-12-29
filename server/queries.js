import { Pool } from "pg";

const pool = new Pool({
  user: "me",
  host: "localhost",
  database: "bus_station",
  password: "password",
  port: 5432,
});

async function getTicketById(id) {
  try {
    const result = await pool.query("SELECT * FROM tickets WHERE id = $1", [
      id,
    ]);
    return result.rows[0];
  } catch (error) {
    console.error("Error getting ticket:", error);
    throw error;
  }
}

async function deleteTicketById(id) {
  try {
    await pool.query("DELETE FROM tickets WHERE id = $1", [id]);
  } catch (error) {
    console.error("Error deleting ticket:", error);
    throw error;
  }
}

async function updateTicketById(id) {
  try {
    await pool.query(
      "update tickets set paid = true, ordered_at = localtimestamp where id = $1",
      [id]
    );
  } catch (error) {
    console.error("Error updating ticket:", error);
    throw error;
  }
}

async function getSeatsByTripId(id) {
  try {
    const result = await pool.query("select * from seats where trip_id = $1", [
      id,
    ]);
    return result.rows.sort((a, b) => Number(a.number) - Number(b.number));
  } catch (error) {
    console.error("Error getting seats:", error);
    throw error;
  }
}

async function updateSeatByTripIdAndNumber(tripId, number, data) {
  const { state, ticketId, passengerId } = data;
  try {
    await pool.query(
      "update seats set state = $1, ticket_id = $2, passenger_id = $3 where trip_id = $4 and number = $5",
      [state, ticketId, passengerId, tripId, number]
    );
  } catch (error) {
    console.error("Error updating seat:", error);
    throw error;
  }
}

async function updateSeatsByTicketId(ticketId) {
  try {
    await pool.query(
      "update seats set state = 'free', ticket_id = null, passenger_id = null where ticket_id = $1",
      [ticketId]
    );
  } catch (error) {
    console.error("Error updating seat:", error);
    throw error;
  }
}

async function insertTicketPassengers(ticketId, passengers) {
  const values = passengers.map((passenger) => [
    ticketId,
    passenger.firstname,
    passenger.lastname,
    passenger.type,
    passenger.seat,
    passenger.luggage,
    passenger.ensurance,
  ]);

  const placeholders = values
    .map(
      (_, i) =>
        `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${
          i * 7 + 5
        }, $${i * 7 + 6}, $${i * 7 + 7})`
    )
    .join(", ");

  try {
    await pool.query(
      `INSERT INTO ticket_passengers (ticket_id, firstname, lastname, type, seat, luggage, ensurance) VALUES ${placeholders}`,
      [].concat(...values)
    );
  } catch (error) {
    console.error("Error inserting passengers:", error);
    throw error;
  }
}

async function insertBookingDetails(ticketId, booking) {
  const { adult, child, luggage, ensurance } = booking;
  try {
    await pool.query(
      "insert into booking_details (ticket_id, adult_count, adult_price, child_count, child_price, luggage_count, luggage_price, ensurance_count, ensurance_price) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [
        ticketId,
        adult.count,
        adult.price,
        child.count,
        child.price,
        luggage.count,
        luggage.price,
        ensurance.count,
        ensurance.price,
      ]
    );
  } catch (error) {
    console.error("Error inserting booking details:", error);
    throw error;
  }
}

async function updateTripAvailableSeatsById(id) {
  try {
    await pool.query(
      "update trips set available_seats = (select count(*) from seats where seats.trip_id = $1 and seats.state = 'free') where id = $1",
      [id]
    );
  } catch (error) {
    console.error("Error updating trip available seats:", error);
    throw error;
  }
}

export function getTrips(request, response) {
  pool.query("SELECT * FROM trips;", (error, results) => {
    if (error) {
      throw error;
    }
    response.status(200).json(results.rows);
  });
}

export async function getFullTicketData(request, response) {
  const id = request.params.ticketId;
  try {
    const results = await pool.query(
      "select tickets.id,account_id,from_city,from_date,to_city,to_date,firstname,lastname,type,seat,adult_count,adult_price,child_count,child_price,luggage_count,luggage_price,ensurance_count,ensurance_price  from tickets full join trips on tickets.trip_id = trips.id full join ticket_passengers on tickets.id = ticket_passengers.ticket_id full join booking_details on tickets.id = booking_details.ticket_id where tickets.id = $1",
      [id]
    );
    const ticket = {
      id: id,
      trip: {
        from: {
          city: results.rows[0].from_city,
          date: results.rows[0].from_date,
        },
        to: { city: results.rows[0].to_city, date: results.rows[0].to_date },
      },
      passengers: results.rows.map((row) => {
        return {
          firstname: row.firstname,
          lastname: row.lastname,
          type: row.type,
          seat: row.seat,
        };
      }),
      booking: {
        adult: {
          count: results.rows[0].adult_count,
          price: results.rows[0].adult_price,
        },
        child: {
          count: results.rows[0].child_count,
          price: results.rows[0].child_price,
        },
        luggage: {
          count: results.rows[0].luggage_count,
          price: results.rows[0].luggage_price,
        },
        ensurance: {
          count: results.rows[0].ensurance_count,
          price: results.rows[0].ensurance_price,
        },
      },
    };
    response.status(200).json(ticket);
  } catch (error) {
    console.error("Error getting ticket:", error);
    throw error;
  }
}

export async function createTicket(request, response) {
  try {
    const { tripid } = request.body;

    const result = await pool.query(
      "INSERT INTO tickets (paid, trip_id) VALUES (false, $1) RETURNING *",
      [tripid]
    );

    const savedTicket = result.rows[0];

    // delete ticket after 8 minutes if unpaid
    setTimeout(async () => {
      try {
        const currentTicket = await getTicketById(savedTicket.id);

        if (currentTicket && currentTicket.paid !== true) {
          await updateSeatsByTicketId(savedTicket.id);
          await deleteTicketById(savedTicket.id);
          console.log(`Ticket ${savedTicket.id} deleted due to non-payment`);
        }
      } catch (error) {
        console.error("Error deleting unpaid ticket:", error);
      }
    }, 1000 * 60 * 8);

    response.status(201).json(savedTicket);
  } catch (error) {
    console.error("Error creating ticket:", error);
    res.status(500).json({ error: error.message });
  }
}

export async function getTripSeats(request, response) {
  const tripId = request.params.tripid;
  const seats = await getSeatsByTripId(tripId);
  response.status(200).json(seats);
}

export async function updateSeats(request, response) {
  const { tripId, seatNumber, ticketId, passengerId } = request.body;
  let seats = await getSeatsByTripId(tripId);
  const seat = seats.find((seat) => seat.number === seatNumber);
  if (seat.state === "free") {
    const prevSeat = seats.find(
      (seat) => seat.passenger_id === passengerId && seat.ticket_id === ticketId
    );
    // if there is a selected seat clear it
    if (prevSeat) {
      await updateSeatByTripIdAndNumber(tripId, prevSeat.number, {
        state: "free",
        ticketId: null,
        passengerId: null,
      });
    }
    await updateSeatByTripIdAndNumber(tripId, seat.number, {
      state: "occupied",
      ticketId,
      passengerId,
    });
    console.log("if free");
  } else if (seat.ticket_id === ticketId && seat.passenger_id === passengerId) {
    await updateSeatByTripIdAndNumber(tripId, seat.number, {
      state: "free",
      ticketId: null,
      passengerId: null,
    });
    console.log("if occup and the same pass");
  } else {
    console.log("if ocup but another pass");
  }

  seats = await getSeatsByTripId(tripId);
  response.status(200).json(seats);
}

export async function payTicket(request, response) {
  const { ticket, trip, passengers, contacts, booking } = request.body;
  const passengersWithSelectedSeat = [];
  for (const passenger of passengers) {
    if (passenger.seat === "any") {
      const passengerWithSeat = await setPassengerSeat(
        passenger,
        trip.id,
        ticket.id
      );
      passengersWithSelectedSeat.push(passengerWithSeat);
    } else {
      passengersWithSelectedSeat.push(passenger);
    }
  }

  try {
    await insertTicketPassengers(ticket.id, passengersWithSelectedSeat);
    await insertBookingDetails(ticket.id, booking);
    await updateTicketById(ticket.id);
    await updateTripAvailableSeatsById(trip.id);
    response.status(200).json({ paid: true });
  } catch (error) {
    throw error;
  }
}

async function setPassengerSeat(passenger, tripId, ticketId) {
  try {
    const seats = await getSeatsByTripId(tripId);
    const seat = seats.find((seat) => seat.state === "free");
    if (seat) {
      await updateSeatByTripIdAndNumber(tripId, seat.number, {
        state: "occupied",
        ticketId,
        passengerId: passenger.id,
      });
      passenger.seat = seat.number;
      return passenger;
    } else throw Error("no free seats");
  } catch (error) {
    console.error("Error setting seat:", error);
    throw error;
  }
}
