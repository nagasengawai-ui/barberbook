import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Users, Clock, Ticket, UserRound, CheckCircle2 } from 'lucide-react';
import { publicApi as api } from '@/config/api';

export default function BookingTrackingPage({ trackingToken }) {
  const [booking,setBooking] = useState(null);
  const [queue,setQueue] = useState(null);
  const [error,setError] = useState('');
  const [refreshing,setRefreshing] = useState(false);
  const [checkingIn,setCheckingIn] = useState(false);

  const headers = {Authorization:`Bearer ${trackingToken}`};

  const loadBooking = useCallback(async () => {
    setRefreshing(true);
    try {
      const [bookingData,queueData] = await Promise.all([
        api('/api/public/bookings/track',{headers}),
        api('/api/public/bookings/queue',{headers})
      ]);
      setBooking(bookingData.booking);
      setQueue(queueData.queue || null);
      setError('');
    } catch(err) {
      setError(err.message || 'Unable to refresh tracking');
    } finally {
      setRefreshing(false);
    }
  },[trackingToken]);

  const checkIn = async () => {
    setCheckingIn(true);
    setError('');
    try {
      const data=await api('/api/public/bookings/queue/check-in',{
        method:'POST',
        headers,
        body:{}
      });
      setQueue(data.queue);
      await loadBooking();
    } catch(err) {
      setError(err.message || 'Check-in failed');
    } finally {
      setCheckingIn(false);
    }
  };

  useEffect(()=>{
    let active=true;
    const load=async()=>{
      try {
        const [b,q]=await Promise.all([
          api('/api/public/bookings/track',{headers}),
          api('/api/public/bookings/queue',{headers})
        ]);
        if(active) {
          setBooking(b.booking);
          setQueue(q.queue || null);
          setError('');
        }
      } catch(err) {
        if(active) setError(err.message || 'Tracking unavailable');
      }
    };
    load();
    const timer=window.setInterval(load,8000);
    return ()=>{
      active=false;
      window.clearInterval(timer);
    };
  },[trackingToken]);

  if(error && !booking) return (
    <section className="formwrap">
      <div className="success">
        <h1>Tracking <i>unavailable.</i></h1>
        <p className="error">{error}</p>
      </div>
    </section>
  );

  if(!booking) return (
    <section className="formwrap">
      <Loader2 className="spin"/>
      <p>Loading your booking...</p>
    </section>
  );

  const date=String(booking.booking_date||'').slice(0,10);
  const time=String(booking.booking_time||'').slice(0,5);
  const status=String(booking.status||'pending').replace(/_/g,' ');
  const confirmed=String(booking.status||'').toLowerCase()==='confirmed';

  return (
    <section className="formwrap">
      <div className="success">
        <span className="eyebrow">LIVE BOOKING & QUEUE TRACKING</span>
        <h1>Your appointment <i>details.</i></h1>
        <h2>{booking.shop_name}</h2>
        <p>Booking ID: <b>{booking.id}</b></p>
        <p>Service: <b>{booking.service_name}</b></p>
        <p>Appointment: <b>{date} &middot; {time}</b></p>
        <p>Booking status: <b>{status}</b></p>
        <p>Payment: <b>{booking.payment_status||'pending'}</b></p>
        {booking.assigned_staff_name && <p>Assigned staff: <b>{booking.assigned_staff_name}</b></p>}

        {!queue && confirmed && (
          <div className="success" style={{marginTop:20}}>
            <h2>Reached the shop?</h2>
            <p>Clinic/salon pahunchne ke baad check-in karke live queue join karein.</p>
            <button className="btn gold" onClick={checkIn} disabled={checkingIn}>
              {checkingIn?<Loader2 className="spin"/>:<CheckCircle2/>}
              {checkingIn?'Checking in...':'Check In & Join Queue'}
            </button>
          </div>
        )}

        {queue && (
          <div className="success" style={{marginTop:24}}>
            <span className="eyebrow">LIVE QUEUE TRACKING</span>
            <h2>Your queue token</h2>
            <h1 style={{fontSize:'2.4rem'}}>{queue.token}</h1>
            <p>Queue status: <b>{String(queue.status||'').replace(/_/g,' ')}</b></p>
            <p><Users size={17} style={{verticalAlign:'middle'}}/> Customers ahead: <b>{queue.peopleAhead}</b></p>
            <p><Clock size={17} style={{verticalAlign:'middle'}}/> Estimated wait: <b>{queue.estimatedWaitMin}–{queue.estimatedWaitMax} minutes</b></p>
            <p><Ticket size={17} style={{verticalAlign:'middle'}}/> Currently serving: <b>{queue.currentServingToken||'Not started'}</b></p>
            <p><UserRound size={17} style={{verticalAlign:'middle'}}/> Assigned staff: <b>{queue.assignedStaffName||'Will be assigned when called'}</b></p>
            {queue.status==='called' && <h2>Your turn is called!</h2>}
            {queue.status==='in_service' && <h2>Your service is in progress.</h2>}
            {queue.status==='completed' && <h2>Your service is completed.</h2>}
          </div>
        )}

        {error && <p className="error">{error}</p>}
        <p className="fineprint">
          Booking and queue information refreshes automatically every 8 seconds.
        </p>
        <button className="btn gold" onClick={loadBooking} disabled={refreshing}>
          {refreshing?<Loader2 className="spin"/>:<RefreshCw/>}
          Refresh status
        </button>
      </div>
    </section>
  );
}
