import React from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  Plus,
  Scissors,
  Users,
} from 'lucide-react';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import EmptyState from '@/components/ui/EmptyState.jsx';
import { DashboardSkeleton } from '@/components/ui/Skeleton.jsx';
import { formatDate, formatTime } from '@/utils/format';

export default function OwnerDashboard({
  shopName,
  user,
  stats,
  dashboard,
  subscription,
  loading,
  onNavigate,
}) {
  if (loading && !dashboard) {
    return <DashboardSkeleton />;
  }

  const isClinic = user?.business_type === 'clinic';
  const trend = dashboard?.bookingTrend || [];
  const maxTrendBookings = Math.max(1, ...trend.map((item) => Number(item.bookings || 0)));
  const topServices = dashboard?.topServices || [];
  const maxServiceCount = Math.max(1, ...topServices.map((item) => Number(item.booking_count || 0)));
  const recentBookings = dashboard?.recentBookings || [];

  const statCards = [
    {
      label: isClinic ? "Today's Appointments" : "Today's Bookings",
      value: stats.today_bookings ?? 0,
      icon: CalendarCheck,
    },
    {
      label: 'Total Bookings',
      value: stats.total_bookings ?? 0,
      icon: Calendar,
    },
    {
      label: isClinic ? 'Total Patients' : 'Total Customers',
      value: stats.total_customers ?? 0,
      icon: Users,
    },
    {
      label: 'Pending Bookings',
      value: stats.pending_bookings ?? 0,
      icon: Clock,
    },
    {
      label: 'Confirmed',
      value: stats.confirmed_bookings ?? 0,
      icon: CheckCircle2,
    },
    {
      label: 'Completed',
      value: stats.completed_bookings ?? 0,
      icon: Scissors,
    },
    {
      label: 'Cancelled',
      value: stats.cancelled_bookings ?? 0,
      icon: CreditCard,
    },
    {
      label: 'Collected Revenue',
      value: `₹${Number(stats.collected_booking_fees || 0).toLocaleString('en-IN')}`,
      icon: IndianRupee,
    },
  ];

  return (
    <>
      <section className="oa-welcome">
        <div>
          <h2>Welcome back, {shopName}</h2>
          <p className="oa-muted">
            Today&apos;s schedule, revenue collection, and recent booking activity at a glance.
          </p>
        </div>

        <div className="oa-welcome-actions">
          <button
            type="button"
            className="saas-btn"
            onClick={() => onNavigate('bookings')}
          >
            View Bookings
          </button>
          <button
            type="button"
            className="saas-btn saas-btn-primary"
            onClick={() => onNavigate('walkins')}
          >
            <Plus size={15} /> New Walk-in
          </button>
        </div>
      </section>

      <div className="oa-stats">
        {statCards.map(({ label, value, icon: Icon }) => (
          <div key={label}>
            <div className="oa-stat-head">
              <span>{label}</span>
              <span className="oa-stat-icon">
                <Icon size={15} />
              </span>
            </div>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="oa-dashboard-grid">
        <section className="oa-panel" style={{ marginBottom: 0 }}>
          <div className="oa-panel-heading">
            <div>
              <h2>7-Day Appointment Activity</h2>
              <p className="oa-muted">Daily booking volume across the last 7 days.</p>
            </div>
            <span className="oa-muted tabular-nums" style={{ fontWeight: 600 }}>
              Today: &#8377;{Number(stats.today_collected_booking_fees || 0).toLocaleString('en-IN')}
            </span>
          </div>

          {trend.length > 0 ? (
            <div className="oa-chart">
              {trend.map((day) => {
                const count = Number(day.bookings || 0);
                const height = Math.max(6, (count / maxTrendBookings) * 100);

                return (
                  <div className="oa-chart-day" key={day.date}>
                    <strong>{count}</strong>
                    <div className="oa-chart-track" title={`${day.date}: ${count} bookings`}>
                      <div className="oa-chart-bar" style={{ height: `${height}%` }} />
                    </div>
                    <span>{day.day_name || '-'}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Calendar}
              title="No booking trend yet"
              description="7-day appointment trends will appear here once bookings arrive."
            />
          )}
        </section>

        <section className="oa-panel" style={{ marginBottom: 0 }}>
          <div className="oa-panel-heading">
            <div>
              <h2>Top Services</h2>
              <p className="oa-muted">Most booked services and booked value.</p>
            </div>
            <button type="button" className="saas-btn saas-btn-sm" onClick={() => onNavigate('services')}>
              Services
            </button>
          </div>

          {topServices.length > 0 ? (
            <div className="oa-top-services">
              {topServices.map((service, index) => {
                const count = Number(service.booking_count || 0);
                const width = (count / maxServiceCount) * 100;

                return (
                  <div className="oa-service-item" key={service.service_name || index}>
                    <div className="oa-service-heading">
                      <strong>{service.service_name || 'Service'}</strong>
                      <span>{count} bookings</span>
                    </div>
                    <div className="oa-service-track">
                      <div className="oa-service-bar" style={{ width: `${width}%` }} />
                    </div>
                    <small>
                      Booked value: &#8377;{Number(service.booked_value || 0).toLocaleString('en-IN')}
                    </small>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Scissors}
              title="No service bookings yet"
              description="Popular services will rank here as customers book."
            />
          )}
        </section>
      </div>

      <section className="oa-panel">
        <div className="oa-panel-heading">
          <div>
            <h2>{isClinic ? 'Recent Appointments' : 'Recent Bookings'}</h2>
            <p className="oa-muted">Latest customer bookings and payment status.</p>
          </div>
          <button type="button" className="saas-btn saas-btn-sm" onClick={() => onNavigate('bookings')}>
            View All <ArrowRight size={13} />
          </button>
        </div>

        {recentBookings.length > 0 ? (
          <div className="oa-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{isClinic ? 'Patient' : 'Customer'}</th>
                  <th>Service</th>
                  <th>{isClinic ? 'Doctor' : 'Staff'}</th>
                  <th>Date & Time</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentBookings.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <strong>{booking.customer_name || '-'}</strong>
                      <small className="oa-table-subtext">{booking.phone || ''}</small>
                    </td>
                    <td>{booking.service_name || '-'}</td>
                    <td>{booking.barber || '-'}</td>
                    <td className="tabular-nums">
                      <strong>{formatDate(booking.booking_date)}</strong>
                      <small className="oa-table-subtext">{formatTime(booking.booking_time)}</small>
                    </td>
                    <td className="tabular-nums">
                      &#8377;{Number(booking.total || 0).toLocaleString('en-IN')}
                    </td>
                    <td>
                      <StatusBadge value={booking.payment_status || 'pending'} />
                    </td>
                    <td>
                      <StatusBadge value={booking.status || 'pending'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={CalendarCheck}
            title="No recent bookings"
            description="New online and walk-in bookings will appear here."
          />
        )}
      </section>

      <section className="oa-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2>Shop Account & Plan</h2>
          <p className="oa-muted" style={{ marginTop: 4 }}>
            <strong>{shopName}</strong> · {user?.email || '-'} · Plan:{' '}
            <strong>{subscription?.plan || 'Standard'}</strong>
            {subscription?.endAt ? ` · Expires ${formatDate(subscription.endAt)}` : ''}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StatusBadge
            value={
              subscription?.isTrial
                ? (subscription?.active ? 'Free Trial' : 'Trial Expired')
                : (subscription && !subscription.active
                  ? 'Expired'
                  : subscription?.status || stats.subscription_status || user?.subscription_status || 'unknown')
            }
          />
          <button type="button" className="saas-btn" onClick={() => onNavigate('subscription')}>
            Manage Plan
          </button>
        </div>
      </section>
    </>
  );
}
