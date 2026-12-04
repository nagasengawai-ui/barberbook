import React, { useMemo, useState } from 'react';
import { Clock, Edit3, Plus, Scissors, Search } from 'lucide-react';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import EmptyState from '@/components/ui/EmptyState.jsx';
import Modal from '@/components/ui/Modal.jsx';
import { money } from '@/utils/format';

export default function OwnerCatalog({
  type,
  title,
  namePlaceholder,
  submitLabel,
  items,
  itemName,
  setItemName,
  itemPrice,
  setItemPrice,
  editing,
  setEditing,
  loading,
  onCreate,
  onStartEditing,
  onSaveEditing,
  onToggleItem,
}) {
  const isService = type === 'services';
  const [search, setSearch] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const isActive = item.active !== false;
      if (availabilityFilter === 'active' && !isActive) return false;
      if (availabilityFilter === 'inactive' && isActive) return false;
      if (!q) return true;
      return `${item.name || ''} ${item.category || ''} ${item.description || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, availabilityFilter]);

  return (
    <section className="oa-panel">
      <div className="oa-panel-heading">
        <div>
          <h2>{title}</h2>
          <p className="oa-muted">
            {isService
              ? 'Manage service catalog, pricing, durations, and booking availability.'
              : 'Manage optional extras customers can include during checkout.'}
          </p>
        </div>
        <span className="oa-muted tabular-nums" style={{ fontWeight: 600 }}>
          {filtered.length} {isService ? 'services' : 'add-ons'}
        </span>
      </div>

      <form className="oa-add-form" onSubmit={(e) => onCreate(type, e)}>
        <input
          placeholder={namePlaceholder}
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
          required
        />

        <input
          type="number"
          min="0"
          step="0.01"
          placeholder="Price (INR)"
          value={itemPrice}
          onChange={(e) => setItemPrice(e.target.value)}
          required
        />

        <button className="saas-btn saas-btn-primary" disabled={loading}>
          <Plus size={15} /> {submitLabel}
        </button>
      </form>

      <div className="oa-toolbar">
        <div className="oa-search-box">
          <Search size={15} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${isService ? 'services or categories' : 'add-ons'}...`}
          />
        </div>

        <div className="oa-filter-pills">
          {[
            ['all', 'All'],
            ['active', 'Active'],
            ['inactive', 'Inactive'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`oa-filter-pill ${availabilityFilter === id ? 'active' : ''}`}
              onClick={() => setAvailabilityFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="oa-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                {isService && <th>Category</th>}
                {isService && <th>Duration</th>}
                <th>Price</th>
                <th>Availability</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.name}</strong>
                    {item.description && (
                      <small className="oa-table-subtext">{item.description}</small>
                    )}
                  </td>
                  {isService && (
                    <td>{item.category || <span className="oa-muted">—</span>}</td>
                  )}
                  {isService && (
                    <td className="tabular-nums">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Clock size={13} color="var(--saas-muted)" />
                        {item.duration || 30} min
                      </span>
                    </td>
                  )}
                  <td className="tabular-nums">
                    <strong>{money(item.price)}</strong>
                  </td>
                  <td>
                    <StatusBadge value={item.active === false ? 'inactive' : 'active'} />
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="saas-btn saas-btn-sm"
                        disabled={loading}
                        onClick={() => onStartEditing(type, item)}
                      >
                        <Edit3 size={12} /> Edit
                      </button>

                      <button
                        type="button"
                        className={`saas-btn saas-btn-sm ${item.active === false ? '' : 'saas-btn-danger'}`}
                        disabled={loading}
                        onClick={() => onToggleItem(type, item)}
                      >
                        {item.active === false ? 'Reactivate' : 'Deactivate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Scissors}
          title={`No ${isService ? 'services' : 'add-ons'} found`}
          description="Add an item above or adjust your search filter."
        />
      )}

      <Modal
        open={Boolean(editing && editing.type === type)}
        onClose={() => setEditing(null)}
        title={`Edit ${isService ? 'Service' : 'Add-on'}`}
        footer={
          <>
            <button
              type="button"
              className="saas-btn"
              onClick={() => setEditing(null)}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="oa-catalog-edit-form"
              className="saas-btn saas-btn-primary"
              disabled={loading}
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        {editing && (
          <form id="oa-catalog-edit-form" onSubmit={onSaveEditing} className="oa-field-grid">
            <label className="oa-field">
              Name
              <input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                required
              />
            </label>

            <label className="oa-field">
              Price (INR)
              <input
                type="number"
                min="0"
                step="0.01"
                value={editing.price}
                onChange={(e) => setEditing({ ...editing, price: e.target.value })}
                required
              />
            </label>

            {editing.type === 'services' && (
              <>
                <label className="oa-field">
                  Duration (minutes)
                  <input
                    type="number"
                    min="5"
                    max="600"
                    value={editing.duration}
                    onChange={(e) => setEditing({ ...editing, duration: e.target.value })}
                  />
                </label>

                <label className="oa-field">
                  Category
                  <input
                    value={editing.category}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                    placeholder="Haircut, Beard, Hair Color..."
                  />
                </label>
              </>
            )}

            <label className="oa-field">
              Description
              <textarea
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                rows={3}
              />
            </label>
          </form>
        )}
      </Modal>
    </section>
  );
}
