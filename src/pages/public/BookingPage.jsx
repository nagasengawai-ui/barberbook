import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import ShopHeader from '@/components/shop/ShopHeader.jsx';
import { publicApi as api } from '@/config/api';
import { getBookingPresentation } from '@/config/businessPresentations.jsx';
import { money as formatMoney, today } from '@/utils/format';
import { loadRazorpay } from '@/utils/razorpay';

const money = value => formatMoney(value, { maximumFractionDigits: 0 });

export default function BookingPage({ data, slug, navigate }) {
  const shop = data.shop || {};
  const settings = data.settings || {};
  const businessProfile = data.businessProfile || {};

  const {
    bookingTheme,
    bookingPresentation,
    categoryQuestions
  } = getBookingPresentation(businessProfile.business_type);

  const services = data.services || [];
  const addons = data.addons || [];

  const [serviceId, setServiceId] = useState(services[0]?.id || '');
  const [addonIds, setAddonIds] = useState([]);
  const [bookingStep, setBookingStep] = useState(1);
  const [customAnswers, setCustomAnswers] = useState({});
  const [transactionalWhatsappConsent, setTransactionalWhatsappConsent] = useState(false);
  const [followupWhatsappConsent, setFollowupWhatsappConsent] = useState(false);

  const [form, setForm] = useState({
    customerName: '',
    phone: '',
    email: '',
    date: today(),
    time: '',
    barber: '',
    branchId: '',
    staffId: '',
    resourceId: ''
  });

  const [availability, setAvailability] = useState({
    slots: [],
    capacityPerSlot: 3
  });
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState(null);
  const [bookingAccessToken, setBookingAccessToken] = useState('');
  const [bookingTrackingToken, setBookingTrackingToken] = useState('');
  const [paymentMessage, setPaymentMessage] = useState('');

  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(() => {
    const mode = settings.paymentMode || 'both';
    if (mode === 'upi') return 'upi';
    if (mode === 'shop') return 'pay_at_shop';
    if (mode === 'razorpay') return 'razorpay';
    return 'razorpay';
  });

  const [upiReference, setUpiReference] = useState('');
  const [upiSubmitted, setUpiSubmitted] = useState(false);
  const [upiCopyMessage, setUpiCopyMessage] = useState('');

  const copyUpiId = async () => {
    if (!settings.upiId) return;

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable in this browser.');
      }
      await navigator.clipboard.writeText(settings.upiId);
      setUpiCopyMessage('UPI ID copied.');
    } catch {
      setUpiCopyMessage('Please copy the UPI ID manually.');
    }
  };

  const branches = data.branches || [];
  const allStaff = data.staff || [];
  const allResources = data.resources || [];

  const staffOptions = allStaff.filter(item =>
    !Array.isArray(item.service_ids) ||
    item.service_ids.length === 0 ||
    item.service_ids.includes(serviceId)
  );

  const resourceOptions = allResources.filter(item =>
    (!item.branch_id || !form.branchId || item.branch_id === form.branchId) &&
    (
      !Array.isArray(item.service_ids) ||
      item.service_ids.length === 0 ||
      item.service_ids.includes(serviceId)
    )
  );

  const effectiveStaffId = staffOptions.some(item => item.id === form.staffId)
    ? form.staffId
    : '';

  const effectiveResourceId = resourceOptions.some(item => item.id === form.resourceId)
    ? form.resourceId
    : '';

  const bookingFee = Number(settings.bookingFee ?? 50);
  const paymentMode = settings.paymentMode || 'both';

  const update = (key, value) => {
    setForm(previous => ({
      ...previous,
      [key]: value
    }));
  };

  const toggleAddon = id => {
    setAddonIds(previous =>
      previous.includes(id)
        ? previous.filter(item => item !== id)
        : [...previous, id]
    );
  };

  useEffect(() => {
    let active = true;

    async function loadAvailability() {
      setAvailabilityLoading(true);
      setAvailabilityError('');

      try {
        const result = await api(
          `/api/public/${encodeURIComponent(slug)}/availability?date=${encodeURIComponent(form.date)}&serviceId=${encodeURIComponent(serviceId)}&branchId=${encodeURIComponent(form.branchId)}&staffId=${encodeURIComponent(effectiveStaffId)}&resourceId=${encodeURIComponent(effectiveResourceId)}`
        );

        if (!active) return;

        setAvailability(result);

        const availableSlots = (result.slots || []).filter(slot => slot.available);

        setForm(previous => {
          const selectedStillAvailable = availableSlots.some(
            slot => slot.time === previous.time
          );

          return {
            ...previous,
            time: selectedStillAvailable
              ? previous.time
              : availableSlots[0]?.time || ''
          };
        });
      } catch (err) {
        if (active) {
          setAvailabilityError(err.message);
          setAvailability({ slots: [], capacityPerSlot: 3 });
          setForm(previous => ({ ...previous, time: '' }));
        }
      } finally {
        if (active) setAvailabilityLoading(false);
      }
    }

    if (form.date) {
      loadAvailability();
    }

    return () => {
      active = false;
    };
  }, [slug, form.date, serviceId, form.branchId, effectiveStaffId, effectiveResourceId]);

  const selectedSlot = availability.slots.find(slot => slot.time === form.time);

  const continueToStep = nextStep => {
    setError('');

    if (nextStep === 2 && !serviceId) {
      setError('Service missing: Please select a service before continuing.');
      return;
    }

    if (nextStep === 3) {
      if (!form.date || !form.time) {
        setError('Please select your appointment date and time.');
        return;
      }

      if (availabilityLoading || !selectedSlot || !selectedSlot.available) {
        setError('Please select a currently available time slot.');
        return;
      }
    }

    if (nextStep === 4) {
      if (!form.customerName.trim()) {
        setError('Customer name missing: Enter your full name.');
        return;
      }

      if (form.phone.replace(/\D/g, '').length !== 10) {
        setError('Enter a valid 10-digit mobile number.');
        return;
      }
    }

    setBookingStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedService = services.find(item => item.id === serviceId);
  const selectedAddons = addons.filter(item => addonIds.includes(item.id));
  const estimatedTotal =
    Number(selectedService?.price || 0) +
    selectedAddons.reduce((total, item) => total + Number(item.price || 0), 0);

  async function payForBooking(currentBooking, trackingToken) {
    if (!trackingToken) {
      setError('Secure booking tracking link is unavailable. Please contact the shop.');
      return;
    }
    setError('');
    setBusy(true);
    setPaymentMessage('Preparing secure payment...');

    try {
      await loadRazorpay();

      const order = await api(`/api/bookings/${currentBooking.id}/create-order`, {
        method: 'POST',
        body: JSON.stringify({})
      });

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: settings.shopName || shop.name || 'BarberBook',
        description: 'Booking fee',
        order_id: order.orderId,
        prefill: {
          name: form.customerName,
          email: form.email,
          contact: form.phone
        },
        notes: {
          booking_id: currentBooking.id,
          shop_slug: slug
        },
        theme: { color: '#c49a52' },
        handler: async response => {
          try {
            const result = await api(
              `/api/bookings/${currentBooking.id}/verify-payment`,
              {
                method: 'POST',
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature
                })
              }
            );

            if (result.success) {
              navigate(`/receipt/${trackingToken}`);
            } else {
              setError(
                'Payment verification is pending. Please contact the shop with your booking ID.'
              );
            }
          } catch (verificationError) {
            setError(
              `Payment verification could not be completed: ${verificationError.message}. Booking ID: ${currentBooking.id}`
            );
          } finally {
            setBusy(false);
            setPaymentMessage('');
          }
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            setPaymentMessage('');
            setError(
              'Payment window closed. Your booking is saved. You can retry payment below.'
            );
          }
        }
      });

      checkout.on('payment.failed', response => {
        setBusy(false);
        setPaymentMessage('');
        setError(
          response.error?.description || 'Payment failed. Please try again.'
        );
      });

      checkout.open();
    } catch (paymentError) {
      setBusy(false);
      setPaymentMessage('');
      setError(paymentError.message);
    }
  }

  async function submitUpiReference(event) {
    event.preventDefault();
    setError('');

    if (!upiReference.trim()) {
      setError('Please enter your UPI transaction reference number.');
      return;
    }

    if (!bookingAccessToken || !booking?.id) {
      setError('Booking payment session is missing. Please contact the shop before retrying.');
      return;
    }

    setBusy(true);

    try {
      const result = await api(
        `/api/bookings/${booking.id}/submit-upi-reference`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${bookingAccessToken}`
          },
          body: JSON.stringify({
            transactionId: upiReference.trim()
          })
        }
      );

      if (result.success) {
        setUpiSubmitted(true);
        setPaymentMessage(
          'UPI reference submitted. Waiting for shop verification.'
        );
      }
    } catch (upiError) {
      setError(upiError.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError('');

    if (!serviceId) {
      setError('Service missing: Please select a service before continuing.');
      return;
    }

    if (!form.customerName.trim()) {
      setBookingStep(3);
      setError('Customer name missing: Enter your full name.');
      return;
    }

    if (form.phone.replace(/\D/g, '').length !== 10) {
      setBookingStep(3);
      setError('Enter a valid 10-digit mobile number.');
      return;
    }

    if (!form.date || !form.time) {
      setBookingStep(2);
      setError('Please select an appointment date and time.');
      return;
    }

    if (availabilityLoading || !selectedSlot || !selectedSlot.available) {
      setError('This time slot is unavailable. Please select another slot.');
      return;
    }

    setBusy(true);

    try {
      const latestAvailability = await api(
        `/api/public/${encodeURIComponent(slug)}/availability?date=${encodeURIComponent(form.date)}&serviceId=${encodeURIComponent(serviceId)}&branchId=${encodeURIComponent(form.branchId)}&staffId=${encodeURIComponent(effectiveStaffId)}&resourceId=${encodeURIComponent(effectiveResourceId)}`
      );

      setAvailability(latestAvailability);

      const latestSlot = (latestAvailability.slots || []).find(
        slot => slot.time === form.time
      );

      if (!latestSlot?.available) {
        const nextAvailable = (latestAvailability.slots || []).find(
          slot => slot.available
        );

        setForm(previous => ({
          ...previous,
          time: nextAvailable?.time || ''
        }));

        setBusy(false);
        setError(
          'This slot has just become unavailable. Please select another available time.'
        );
        return;
      }

      const result = await api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          slug,
          serviceId,
          addonIds,
          branchId: form.branchId || undefined,
          staffId: effectiveStaffId || undefined,
          resourceId: effectiveResourceId || undefined,
          paymentMethod: selectedPaymentMethod,
          customerName: form.customerName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
          date: form.date,
          time: form.time,
          barber: form.barber.trim() || undefined,
          customAnswers,
          transactionalWhatsappConsent,
          followupWhatsappConsent
        })
      });

      setBooking(result.booking);
      setBookingAccessToken(result.bookingAccessToken || '');
      setBookingTrackingToken(result.bookingTrackingToken || '');
      sessionStorage.setItem('bb_last_shop_slug', slug);
      setBusy(false);

      if (selectedPaymentMethod === 'razorpay') {
        await payForBooking(result.booking, result.bookingTrackingToken);
      } else if (selectedPaymentMethod === 'upi') {
        setPaymentMessage(
          'Booking created. Complete UPI payment and submit your transaction reference.'
        );
      } else {
        setPaymentMessage(
          'Booking created. Please pay the booking fee directly at the shop.'
        );
      }
    } catch (submitError) {
      setBusy(false);
      setError(submitError.message);

      try {
        const refreshed = await api(
          `/api/public/${encodeURIComponent(slug)}/availability?date=${encodeURIComponent(form.date)}&serviceId=${encodeURIComponent(serviceId)}&branchId=${encodeURIComponent(form.branchId)}&staffId=${encodeURIComponent(effectiveStaffId)}&resourceId=${encodeURIComponent(effectiveResourceId)}`
        );
        setAvailability(refreshed);
      } catch {
        // Keep the original booking error visible.
      }
    }
  }

  if (booking) {
    return (
      <>
        <ShopHeader
          shop={shop}
          settings={settings}
          slug={slug}
          navigate={navigate}
        />

        <section className="formwrap">
          <div className="success">
            <div className="successicon">
              <CheckCircle2 />
            </div>

            <span className="eyebrow">BOOKING CREATED</span>

            <h1>
              One step to <i>confirm.</i>
            </h1>

            <p>
              Booking ID: <b>{booking.id}</b>
            </p>

            <p>
              Booking fee: <b>{money(booking.booking_fee)}</b>
            </p>

            {selectedPaymentMethod === 'razorpay' && (
              <>
                <p>Complete secure online payment to confirm your booking fee.</p>
                <button
                  className="btn gold submit"
                  disabled={busy}
                  onClick={() => payForBooking(booking, bookingTrackingToken)}
                >
                  {busy ? 'Please wait...' : 'Pay booking fee'}
                </button>
              </>
            )}

            {selectedPaymentMethod === 'upi' && (
              <div className="upi-payment">
                <h3>Pay directly using UPI</h3>
                <p className="fineprint">
                  Before paying, verify that the recipient name matches this shop
                  and enter the exact booking fee shown below. The uploaded QR may
                  not prefill the amount. Do not proceed if the recipient details differ.
                </p>

                {settings.upiQrUrl && (
                  <div style={{ margin: '16px 0', textAlign: 'center' }}>
                    <img
                      src={settings.upiQrUrl}
                      alt="Shop UPI payment QR code"
                      style={{
                        display: 'block',
                        width: 260,
                        maxWidth: '100%',
                        height: 'auto',
                        margin: '0 auto',
                        padding: 12,
                        background: '#fff',
                        borderRadius: 12,
                        border: '1px solid #ddd'
                      }}
                    />
                    <p className="fineprint">
                      Scan this QR using your UPI app.
                    </p>
                  </div>
                )}
                <p>UPI ID: <b>{settings.upiId || 'Contact the shop'}</b></p>
                {settings.upiId && (
                  <button
                    type="button"
                    className="btn outline"
                    onClick={copyUpiId}
                  >
                    Copy UPI ID
                  </button>
                )}
                {upiCopyMessage && <p className="fineprint">{upiCopyMessage}</p>}
                <p>Exact amount: <b>{money(booking.booking_fee)}</b></p>

                {settings.upiId && (
                  <a
                    className="btn gold"
                    href={`upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(settings.shopName || shop.name || 'BarberBook')}&am=${encodeURIComponent(Number(booking.booking_fee || 0).toFixed(2))}&cu=INR&tn=${encodeURIComponent(`Booking ${booking.id}`)}`}
                  >
                    Open UPI App
                  </a>
                )}

                {upiSubmitted ? (
                  <p><b>Reference submitted.</b> Payment is awaiting shop verification.</p>
                ) : (
                  <form onSubmit={submitUpiReference}>
                    <label>
                      UPI Transaction Reference / UTR
                      <input
                        value={upiReference}
                        onChange={event => setUpiReference(event.target.value)}
                        minLength={6}
                        maxLength={40}
                        required
                        placeholder="Enter UTR / transaction ID"
                      />
                    </label>

                    <button
                      className="btn gold submit"
                      type="submit"
                      disabled={busy}
                    >
                      {busy ? 'Submitting...' : 'Submit UPI Reference'}
                    </button>
                  </form>
                )}

                <p className="fineprint">
                  Payment remains pending until the shop verifies it.
                  A UTR number alone does not confirm payment.
                </p>
              </div>
            )}

            {selectedPaymentMethod === 'pay_at_shop' && (
              <p>
                <b>Pay at Shop:</b> Your booking is saved.
                Please pay {money(booking.booking_fee)} at the shop.
              </p>
            )}

            {paymentMessage && <p>{paymentMessage}</p>}
            {error && (
              <div className="booking-error-panel" role="alert">
                <strong>Booking could not be completed</strong>
                <p>{error}</p>
                <span>Please check the highlighted information, correct it and try again.</span>
              </div>
            )}
            {bookingTrackingToken && (
              <>
                <button
                  className="btn gold"
                  onClick={() => navigate(`/booking/track/${bookingTrackingToken}`)}
                >
                  Track your booking
                </button>

                <button
                  className="btn outline"
                  onClick={() => navigate(`/receipt/${bookingTrackingToken}`)}
                >
                  View booking receipt
                </button>
              </>
            )}
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <ShopHeader
        shop={shop}
        settings={settings}
        slug={slug}
        navigate={navigate}
        presentation={{
          label: bookingPresentation.label,
          icon: bookingPresentation.icon,
          actionLabel: 'Book appointment'
        }}
      />

      <section className={`formwrap booking-page booking-${bookingTheme}`}>
        <div className="formintro">
          <button
            className="backlink"
            type="button"
            onClick={() => navigate(`/shop/${slug}`)}
          >
            <ArrowLeft size={15} />
            Back to shop
          </button>

          <span className="eyebrow">
            BOOK ONLINE &#183; YOUR TIME MATTERS
          </span>

          <h1>{bookingPresentation.heading}</h1>
          <p>{bookingPresentation.description}</p>
        </div>

        <div className="booking-progress">
          {['Service', 'Schedule', 'Details', 'Payment'].map((label, index) => (
            <div
              key={label}
              className={`booking-progress-item ${
                bookingStep === index + 1
                  ? 'active'
                  : bookingStep > index + 1
                    ? 'completed'
                    : ''
              }`}
            >
              <span>{bookingStep > index + 1 ? '\u2713' : index + 1}</span>
              <small>{label}</small>
            </div>
          ))}
        </div>

        <form className="bookingform booking-wizard" onSubmit={submit}>
          {bookingStep === 1 && (
            <div className="booking-step">
              <div className="booking-step-heading">
                <span className="eyebrow">STEP 01</span>
                <h2>Choose your <i>service.</i></h2>
                <p>Select the service you want to book.</p>
              </div>

              <div className="booking-service-section">
                <div className="booking-service-heading">
                  <span className="eyebrow">AVAILABLE SERVICES</span>
                  <span className="booking-service-count">
                    {services.length} services
                  </span>
                </div>

                <div className="booking-service-grid">
                  {services.map(item => {
                    const duration = item.duration_minutes || item.duration || 30;
                    const selected = serviceId === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`booking-service-card ${selected ? 'selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => {
                          setServiceId(item.id);
                          setError('');
                        }}
                      >
                        <span className="booking-service-card-top">
                          <span className="booking-service-indicator">
                            {selected ? '\u2713' : '+'}
                          </span>
                          <span className="booking-service-duration">
                            <Clock size={13} />
                            {duration} min
                          </span>
                        </span>

                        <strong>{item.name}</strong>

                        {item.description && (
                          <span className="booking-service-description">
                            {item.description}
                          </span>
                        )}

                        <span className="booking-service-price">
                          {money(item.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!services.length && (
                  <p className="error">
                    No active services are available yet.
                    Please contact the business.
                  </p>
                )}
              </div>

              {!!addons.length && (
                <div className="addon-section">
                  <span className="eyebrow">OPTIONAL EXTRAS</span>

                  <div className="addon-list">
                    {addons.map(item => (
                      <label className="addon-option" key={item.id}>
                        <input
                          type="checkbox"
                          checked={addonIds.includes(item.id)}
                          onChange={() => toggleAddon(item.id)}
                        />

                        <span>
                          <b>{item.name}</b>
                          <small>{item.description || 'Optional add-on'}</small>
                        </span>

                        <strong>{money(item.price)}</strong>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <button
                className="btn gold submit"
                type="button"
                onClick={() => continueToStep(2)}
              >
                Continue to schedule &rarr;
              </button>
            </div>
          )}

          {bookingStep === 2 && (
            <div className="booking-step">
              <div className="booking-step-heading">
                <span className="eyebrow">STEP 02</span>
                <h2>Choose your <i>time.</i></h2>
                <p>Select a branch, professional and available appointment slot.</p>
              </div>

              <div className="two">
                {branches.length > 0 && (
                  <label>
                    Branch (Optional)
                    <select
                      value={form.branchId}
                      onChange={event => {
                        setForm(previous => ({
                          ...previous,
                          branchId: event.target.value,
                          resourceId: '',
                          time: ''
                        }));
                        setError('');
                      }}
                    >
                      <option value="">Any branch</option>
                      {branches.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name}{item.city ? ` · ${item.city}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {staffOptions.length > 0 && (
                  <label>
                    {bookingPresentation.staffLabel}
                    <select
                      value={effectiveStaffId}
                      onChange={event => {
                        setForm(previous => ({
                          ...previous,
                          staffId: event.target.value,
                          time: ''
                        }));
                        setError('');
                      }}
                    >
                      <option value="">{bookingPresentation.staffPlaceholder}</option>
                      {staffOptions.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name}{item.role ? ` · ${item.role}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {resourceOptions.length > 0 && (
                  <label>
                    Preferred resource (Optional)
                    <select
                      value={effectiveResourceId}
                      onChange={event => {
                        setForm(previous => ({
                          ...previous,
                          resourceId: event.target.value,
                          time: ''
                        }));
                        setError('');
                      }}
                    >
                      <option value="">Any available resource</option>
                      {resourceOptions.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name} {' · '} {item.resource_type} (Capacity: {item.capacity})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label>
                  Date
                  <input
                    required
                    type="date"
                    min={today()}
                    value={form.date}
                    onChange={event => {
                      setForm(previous => ({
                        ...previous,
                        date: event.target.value,
                        time: ''
                      }));
                      setError('');
                    }}
                  />
                </label>

                <div className="booking-time-field">
                  <span className="booking-field-label">
                    Available appointment times
                  </span>

                  {availabilityLoading ? (
                    <p className="booking-slot-message">
                      <Loader2 className="spin" />
                      Checking available appointments...
                    </p>
                  ) : availabilityError ? (
                    <p className="error">Availability could not be loaded.</p>
                  ) : (
                    <div className="booking-time-grid">
                      {availability.slots.map(slot => (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.available}
                          aria-pressed={form.time === slot.time}
                          className={`booking-time-slot ${
                            form.time === slot.time ? 'selected' : ''
                          } ${!slot.available ? 'unavailable' : ''}`}
                          onClick={() => {
                            update('time', slot.time);
                            setError('');
                          }}
                        >
                          <strong>{slot.time}</strong>
                          <small>
                            {slot.available ? `${slot.remaining} spots` : 'Booked'}
                          </small>
                        </button>
                      ))}
                    </div>
                  )}

                  {!availabilityLoading &&
                    !availabilityError &&
                    availability.slots.length === 0 && (
                      <p className="booking-slot-message">
                        No slots available for this date.
                        Please choose another date.
                      </p>
                    )}
                </div>
              </div>

              {availabilityLoading && (
                <p>
                  <Loader2 className="spin" />
                  Checking live availability...
                </p>
              )}

              {availabilityError && (
                <p className="error">
                  Could not load available slots: {availabilityError}
                </p>
              )}

              {!availabilityLoading &&
                !availabilityError &&
                availability.slots.length > 0 &&
                !availability.slots.some(slot => slot.available) && (
                  <p className="error">
                    Sorry, all slots are fully booked for this date.
                    Please select another date.
                  </p>
                )}

              {!availabilityLoading &&
                !availabilityError &&
                selectedSlot?.available && (
                  <p>
                    <CheckCircle2 size={16} />
                    {selectedSlot.remaining} spots remaining for {selectedSlot.time}
                  </p>
                )}

              <label>
                {bookingPresentation.staffLabel}
                <input
                  maxLength="100"
                  value={form.barber}
                  onChange={event => update('barber', event.target.value)}
                  placeholder={bookingPresentation.staffPlaceholder}
                />
              </label>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn outline"
                  type="button"
                  onClick={() => {
                    setError('');
                    setBookingStep(1);
                  }}
                >
                  ← Back
                </button>
                <button
                  className="btn gold submit"
                  style={{ flex: 1 }}
                  type="button"
                  onClick={() => continueToStep(3)}
                >
                  Continue to your details &rarr;
                </button>
              </div>
            </div>
          )}

          {bookingStep === 3 && (
            <div className="booking-step">
              <div className="booking-step-heading">
                <span className="eyebrow">STEP 03</span>
                <h2>Your <i>details.</i></h2>
                <p>Tell us how to contact you about this booking.</p>
              </div>

              <div className="two">
                <label>
                  Your name
                  <input
                    required
                    maxLength="100"
                    value={form.customerName}
                    onChange={event => update('customerName', event.target.value)}
                    placeholder="Full name"
                  />
                </label>

                <label>
                  Mobile number
                  <input
                    required
                    inputMode="numeric"
                    pattern="[6-9][0-9]{9}"
                    maxLength="10"
                    value={form.phone}
                    onChange={event => update('phone', event.target.value)}
                    placeholder="10-digit number"
                  />
                </label>
              </div>

              <label>
                Email (Optional)
                <input
                  type="email"
                  maxLength="254"
                  value={form.email}
                  onChange={event => update('email', event.target.value)}
                  placeholder="you@example.com"
                />
              </label>

              <div className="category-question-grid">
                {categoryQuestions.map(question => (
                  <label key={question.key}>
                    {question.label}
                    <input
                      type="text"
                      maxLength="200"
                      value={customAnswers[question.key] || ''}
                      onChange={event =>
                        setCustomAnswers(previous => ({
                          ...previous,
                          [question.key]: event.target.value
                        }))
                      }
                      placeholder="Enter details (optional)"
                    />
                  </label>
                ))}
              </div>

              <div style={{
                display: 'grid',
                gap: 12,
                marginTop: 16,
                padding: 14,
                border: '1px solid var(--border, #ddd)',
                borderRadius: 10
              }}>
                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <input
                    type="checkbox"
                    checked={transactionalWhatsappConsent}
                    onChange={event => setTransactionalWhatsappConsent(event.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <strong>WhatsApp appointment updates (optional)</strong>
                    <br />
                    I agree to receive booking confirmation, appointment reminders,
                    cancellation and rescheduling updates on WhatsApp.
                  </span>
                </label>

                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <input
                    type="checkbox"
                    checked={followupWhatsappConsent}
                    onChange={event => setFollowupWhatsappConsent(event.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <strong>WhatsApp post-visit messages (optional)</strong>
                    <br />
                    I agree to receive thank-you messages, feedback/review requests
                    and rebooking reminders on WhatsApp.
                  </span>
                </label>

                <small style={{ color: '#777' }}>
                  These choices are optional and separate. You can complete your
                  booking without agreeing to either. You can withdraw permission later.
                </small>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn outline"
                  type="button"
                  onClick={() => {
                    setError('');
                    setBookingStep(2);
                  }}
                >
                  ← Back
                </button>
                <button
                  className="btn gold submit"
                  style={{ flex: 1 }}
                  type="button"
                  onClick={() => continueToStep(4)}
                >
                  Continue to review &rarr;
                </button>
              </div>
            </div>
          )}

          {bookingStep === 4 && (
            <div className="booking-step">
              <div className="booking-step-heading">
                <span className="eyebrow">STEP 04</span>
                <h2>Review your <i>booking.</i></h2>
                <p>Check your selections before continuing to payment.</p>
              </div>

              <div className="booking-review-edit-actions">
                <button type="button" className="booking-edit-button" onClick={() => setBookingStep(1)}>Edit service</button>
                <button type="button" className="booking-edit-button" onClick={() => setBookingStep(2)}>Edit schedule</button>
                <button type="button" className="booking-edit-button" onClick={() => setBookingStep(3)}>Edit customer details</button>
              </div>

              <div className="booking-review">
                <div className="booking-review-line">
                  <span>Service</span>
                  <strong>{selectedService?.name || 'Not selected'}</strong>
                </div>

                <div className="booking-review-line">
                  <span>Date</span>
                  <strong>{form.date}</strong>
                </div>

                <div className="booking-review-line">
                  <span>Time</span>
                  <strong>{form.time}</strong>
                </div>

                <div className="booking-review-line">
                  <span>Customer</span>
                  <strong>{form.customerName}</strong>
                </div>
                <div className="booking-review-line">
                  <span>Phone</span>
                  <strong>{form.phone || 'Not provided'}</strong>
                </div>
                <div className="booking-review-line">
                  <span>Email</span>
                  <strong>{form.email || 'Not provided'}</strong>
                </div>

                {selectedAddons.map(item => (
                  <div className="booking-review-line" key={item.id}>
                    <span>{item.name}</span>
                    <strong>{money(item.price)}</strong>
                  </div>
                ))}

                <div className="booking-review-line booking-review-total">
                  <span>Estimated service total</span>
                  <strong>{money(estimatedTotal)}</strong>
                </div>

                <div className="booking-review-line">
                  <span>Booking fee payable</span>
                  <strong>{money(bookingFee)}</strong>
                </div>
              </div>

              {paymentMode === 'both' && (
                <label>
                  Choose payment method
                  <select
                    value={selectedPaymentMethod}
                    onChange={event => setSelectedPaymentMethod(event.target.value)}
                  >
                    <option value="razorpay">Razorpay (Online Payment)</option>
                    <option value="upi">Direct UPI to Shop</option>
                    <option value="pay_at_shop">Pay at Shop (Cash / UPI)</option>
                  </select>
                </label>
              )}

              <div className="paymentbox">
                <div>
                  <span className="eyebrow">
                    {selectedPaymentMethod === 'pay_at_shop'
                      ? 'PAYMENT AT SHOP'
                      : 'FIXED BOOKING FEE'}
                  </span>

                  <h2>
                    {money(bookingFee)}{' '}
                    <small>
                      {selectedPaymentMethod === 'pay_at_shop'
                        ? 'pay at shop'
                        : 'booking fee'}
                    </small>
                  </h2>

                  <p>
                    {selectedPaymentMethod === 'razorpay'
                      ? 'Pay securely through Razorpay.'
                      : selectedPaymentMethod === 'upi'
                        ? `Pay directly to the shop UPI ID: ${settings.upiId || 'Contact shop'}`
                        : 'Pay the booking fee directly at the shop.'}
                  </p>
                </div>

                {selectedPaymentMethod === 'upi' && settings.upiQrUrl ? (
                  <img
                    src={settings.upiQrUrl}
                    alt="Shop UPI payment QR preview"
                    style={{
                      display: 'block',
                      width: 150,
                      maxWidth: '100%',
                      height: 'auto',
                      padding: 8,
                      background: '#fff',
                      borderRadius: 10,
                      border: '1px solid #ddd'
                    }}
                  />
                ) : (
                  <div className="qrplaceholder">
                  <span style={{ fontSize: 18, fontWeight: 700 }}>
                    {selectedPaymentMethod === 'pay_at_shop' ? 'SHOP' : 'INR'}
                  </span>
                  {selectedPaymentMethod === 'pay_at_shop'
                    ? 'PAY AT SHOP'
                    : selectedPaymentMethod === 'upi'
                      ? 'DIRECT UPI'
                      : 'ONLINE PAYMENT'}
                  </div>
                )}
              </div>

              <button
                className="btn outline wizard-back"
                type="button"
                onClick={() => {
                  setError('');
                  setBookingStep(3);
                }}
              >
                ← Back to details
              </button>

              <p className="fineprint">
                Your services and extras are saved with the booking.
                Online payments are verified securely. Pay at Shop is available for offline payments.
              </p>

              {error && <p className="error">{error}</p>}

              <button
                className="btn gold submit"
                type="submit"
                disabled={
                  busy ||
                  !services.length ||
                  availabilityLoading ||
                  Boolean(availabilityError) ||
                  !selectedSlot?.available
                }
              >
                {busy ? 'Creating booking...' : 'Continue to payment'}
              </button>

              {!services.length && (
                <p className="error">
                  This shop has not added any active services yet.
                </p>
              )}
            </div>
          )}
        </form>
      </section>
    </>
  );
}
