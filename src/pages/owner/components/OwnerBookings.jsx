import React, { useMemo, useState } from 'react';
import { Calendar, Check, Search, X } from 'lucide-react';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import EmptyState from '@/components/ui/EmptyState.jsx';
import Pagination from '@/components/ui/Pagination.jsx';
import { formatDate, formatTime, money } from '@/utils/format';

const STATUS_OPTIONS = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
const FILTER_TABS = [
  ['all', 'All'],
  ['pending', 'Pending'],
  ['confirmed', 'Confirmed'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
];
const PAGE_SIZE = 15;

export default function OwnerBookings({
  bookings,
  user,
  loading,
  onUpdateStatus,
  onVerifyPayment,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((booking) => {
      if (statusFilter !== 'all' && String(booking.status || '').toLowerCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return `${booking.customer_name || booking.name || ''} ${booking.customer_phone || booking.phone || ''} ${booking.service_name || ''} ${booking.barber || ''} ${booking.transaction_id || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [bookings, search, statusFilter]);

  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <section className="oa-panel">
      <div className="oa-panel-heading">
        <div>
          <h2>Customer Bookings</h2>
          <p className="oa-muted">
            Scan appointments, verify UPI payments, and update booking status.
          </p>
        </div>
        <span className="oa-muted tabular-nums" style={{ fontWeight: 600 }}>
          {filtered.length} {filtered.length === 1 ? 'booking' : 'bookings'}
        </span>
      </div>

      <div className="oa-toolbar">
        <div className="oa-search-box">
          <Search size={15} />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search customer, phone, service, UTR..."
          />
        </div>

        <div className="oa-filter-pills" role="tablist" aria-label="Filter bookings by status">
          {FILTER_TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`oa-filter-pill ${statusFilter === id ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter(id);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {paged.length > 0 ? (
        <>
          <div className="oa-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{user?.business_type === 'clinic' ? 'Patient' : 'Customer'}</th>
                  <th>Service</th>
                  <th>Staff</th>
                  <th>Date & Time</th>
                  <th>Booking Fee</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Update</th>
                </tr>
              </thead>

              <tbody>
                {paged.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <strong>{booking.customer_name || booking.name || '-'}</strong>
                      <small className="oa-table-subtext">
                        {booking.customer_phone || booking.phone || '-'}
                      </small>
                    </td>

                    <td>{booking.service_name || '-'}</td>
                    <td>{booking.barber || '-'}</td>

                    <td className="tabular-nums">
                      <strong>{formatDate(booking.booking_date || booking.date)}</strong>
                      <small className="oa-table-subtext">
                        {formatTime(booking.booking_time || booking.time)}
                      </small>
                    </td>

                    <td className="tabular-nums">
                      {money(booking.booking_fee ?? booking.advance)}
                    </td>

                    <td>
                      <div className="oa-payment-cell">
                        <StatusBadge
                          value={booking.payment_status || booking.payment_method || 'pending'}
                        />

                        {booking.transaction_id && (
                          <span className="oa-table-subtext">UTR: {booking.transaction_id}</span>
                        )}

                        {booking.payment_verified_at && (
                          <span className="oa-table-subtext">
                            Verified: {formatDate(booking.payment_verified_at)}
                          </span>
                        )}

                        {booking.payment_status === 'verification_pending' && (
                          <div className="oa-payment-actions">
                            <button
                              type="button"
                              className="saas-btn saas-btn-sm saas-btn-primary"
                              onClick={() => onVerifyPayment(booking, 'approve')}
                              disabled={loading}
                            >
                              <Check size={12} /> Approve
                            </button>

                            <button
                              type="button"
                              className="saas-btn saas-btn-sm saas-btn-danger"
                              onClick={() => onVerifyPayment(booking, 'reject')}
                              disabled={loading}
                            >
                              <X size={12} /> Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </td>

                    <td>
                      <StatusBadge value={booking.status} />
                    </td>

                    <td>
                      <select
                        aria-label={`Status for ${booking.customer_name || 'booking'}`}
                        value={booking.status || 'pending'}
                        onChange={(e) => onUpdateStatus(booking, e.target.value)}
                        disabled={loading}
                      >
                        {STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            total={filtered.length}
            onPageChange={setPage}
          />
        </>
      ) : (
        <EmptyState
          icon={Calendar}
          title="No matching bookings"
          description={
            search || statusFilter !== 'all'
              ? 'Try clearing your search or status filter to see all bookings.'
              : 'Customer bookings will appear here once appointments are made.'
          }
        />
      )}
    </section>
  );
}
