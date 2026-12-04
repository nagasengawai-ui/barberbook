import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MessageCircle } from 'lucide-react';
import { publicApi as api } from '@/config/api';
import { money as formatMoney, whatsappUrl } from '@/utils/format';

const money = value => formatMoney(value, { maximumFractionDigits: 0 });

export default function ReceiptPage({ bookingId, slug, navigate }) {
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    api(`/api/bookings/${encodeURIComponent(bookingId)}`)
      .then(data => {
        if (active) {
          setBooking(data.booking || data);
        }
      })
      .catch(err => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };
  }, [bookingId]);

  if (error) {
    return (
      <section className="formwrap">
        <div className="success">
          <h1>
            Receipt <i>unavailable.</i>
          </h1>

          <p className="error">{error}</p>
        </div>
      </section>
    );
  }

  if (!booking) {
    return (
      <section className="formwrap">
        <Loader2 className="spin" />
        <p>Loading booking...</p>
      </section>
    );
  }

  const date = booking.booking_date || booking.date;
  const time = String(booking.booking_time || booking.time || '').slice(0, 5);
  const fee = booking.booking_fee ?? booking.advance;
  const paid = String(booking.payment_status || '').toLowerCase() === 'paid';

  const message = [
    'Booking update',
    `Booking: ${booking.id}`,
    `Customer: ${booking.customer_name}`,
    `Service: ${booking.service_name}`,
    `Date/time: ${date} ${time}`,
    `Booking fee: ${money(fee)}`,
    `Payment: ${booking.payment_status || 'pending'}`,
    `Status: ${booking.status}`
  ].join('\n');

  return (
    <section className="formwrap">
      <div className="success">
        <div className="successicon"><CheckCircle2 /></div>

        <span className="eyebrow">BOOKING RECEIPT</span>

        <h1>
          {paid ? (
            <>Payment <i>received.</i></>
          ) : (
            <>Booking <i>received.</i></>
          )}
        </h1>

        <p>
          Booking ID: <b>{booking.id}</b>
        </p>

        <h2>{booking.customer_name}</h2>
        <p>{booking.service_name}</p>
        <p>{date} &#183; {time}</p>
        <p>
          Booking fee: <b>{money(fee)}</b>
        </p>

        <p>
          Payment: <b>{booking.payment_status || 'pending'}</b>
          {' '}&#183; Booking status: <b>{booking.status}</b>
        </p>

        <button
          className="btn gold"
          onClick={() => navigate(slug ? `/shop/${slug}` : '/')}
        >
          Back to shop
        </button>

        <button
          className="btn outline"
          onClick={() =>
            window.open(
              whatsappUrl(booking.phone, message),
              '_blank',
              'noopener,noreferrer'
            )
          }
        >
          <MessageCircle />
          Share on WhatsApp
        </button>
      </div>
    </section>
  );
}
