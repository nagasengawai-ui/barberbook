import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/config/api';

export default function UniversalBusiness({ token }) {

  const [presets, setPresets] = useState([]);
  const [profile, setProfile] = useState({});
  const [branches, setBranches] = useState([]);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const [branchForm, setBranchForm] = useState({
    name: '', city: '', phone: '', address: ''
  });

  const [resourceForm, setResourceForm] = useState({
    name: '', resourceType: 'room', capacity: 1, branchId: ''
  });

  const api = (path, options = {}) => apiRequest(path, token, options);

  async function load() {
    setLoading(true);

    try {
      const [p, b, r, profileData] = await Promise.all([
        api('/admin/business/presets'),
        api('/admin/business/branches'),
        api('/admin/business/resources'),
        api('/admin/business/profile')
      ]);

      setPresets(p.presets || []);
      setBranches(b.branches || []);
      setResources(r.resources || []);
      setProfile(profileData.profile || {});
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveProfile() {
    try {
      const data = await api('/admin/business/profile', {
        method: 'PUT',
        body: JSON.stringify({
          businessType: profile.business_type,
          displayName: profile.display_name,
          description: profile.description,
          timezone: profile.timezone || 'Asia/Kolkata',
          currency: profile.currency || 'INR',
          bookingMode: profile.booking_mode || 'instant',
          bookingSettings: profile.booking_settings || {},
          customFields: profile.custom_fields || []
        })
      });

      setProfile(data.profile);
      setMessage('Business profile saved successfully');
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function createBranch(event) {
    event.preventDefault();

    try {
      await api('/admin/business/branches', {
        method: 'POST',
        body: JSON.stringify(branchForm)
      });

      setBranchForm({ name: '', city: '', phone: '', address: '' });
      setMessage('Branch created successfully');
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function createResource(event) {
    event.preventDefault();

    try {
      await api('/admin/business/resources', {
        method: 'POST',
        body: JSON.stringify(resourceForm)
      });

      setResourceForm({
        name: '', resourceType: 'room', capacity: 1, branchId: ''
      });

      setMessage('Resource created successfully');
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (loading) return <div className="ub-loading">Loading business management...</div>;

  return (
    <div className="ub-container">
      <header className="ub-header">
        <div>
          <span className="ub-eyebrow">UNIVERSAL SAAS PLATFORM</span>
          <h1>Business Management</h1>
          <p>Manage your business, branches and booking resources.</p>
        </div>
        <button onClick={load}>Refresh</button>
      </header>

      {message && <div className="ub-message">{message}</div>}

      <section className="ub-card">
        <h2>Business Configuration</h2>
        <label>Business category</label>
        <select
          value={profile.business_type || 'barber'}
          onChange={e => {
            const selected = presets.find(p => p.id === e.target.value);
            setProfile({
              ...profile,
              business_type: e.target.value,
              industry: selected?.industry
            });
          }}
        >
          {presets.map(p => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>

        <label>Business display name</label>
        <input
          value={profile.display_name || ''}
          onChange={e => setProfile({ ...profile, display_name: e.target.value })}
          placeholder="Enter business name"
        />

        <label>Business description</label>
        <textarea
          value={profile.description || ''}
          onChange={e => setProfile({ ...profile, description: e.target.value })}
          placeholder="Describe your business"
        />

        <label>Booking confirmation</label>
        <select
          value={profile.booking_mode || 'instant'}
          onChange={e => setProfile({ ...profile, booking_mode: e.target.value })}
        >
          <option value="instant">Instant confirmation</option>
          <option value="approval">Owner approval required</option>
        </select>

        <button className="ub-primary" onClick={saveProfile}>
          Save Business Configuration
        </button>
      </section>

      <section className="ub-grid">
        <article className="ub-stat">
          <span>Branches</span>
          <strong>{branches.length}</strong>
        </article>
        <article className="ub-stat">
          <span>Resources</span>
          <strong>{resources.length}</strong>
        </article>
        <article className="ub-stat">
          <span>Business category</span>
          <strong>{profile.business_type || 'barber'}</strong>
        </article>
      </section>

      <section className="ub-card">
        <h2>Branch Management</h2>
        <form onSubmit={createBranch}>
          <label>Branch name</label>
          <input required value={branchForm.name}
            onChange={e => setBranchForm({ ...branchForm, name: e.target.value })} />

          <label>City</label>
          <input value={branchForm.city}
            onChange={e => setBranchForm({ ...branchForm, city: e.target.value })} />

          <label>Phone</label>
          <input value={branchForm.phone}
            onChange={e => setBranchForm({ ...branchForm, phone: e.target.value })} />

          <label>Address</label>
          <textarea value={branchForm.address}
            onChange={e => setBranchForm({ ...branchForm, address: e.target.value })} />

          <button className="ub-primary">Add Branch</button>
        </form>

        <div className="ub-list">
          {branches.map(branch => (
            <div className="ub-list-item" key={branch.id}>
              <div>
                <strong>{branch.name}</strong>
                <p>{branch.city || 'City not specified'} · {branch.phone || 'No phone'}</p>
              </div>
              <span>{branch.active ? 'Active' : 'Inactive'}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="ub-card">
        <h2>Resource Management</h2>
        <p>Configure rooms, chairs, equipment, vehicles and workstations.</p>

        <form onSubmit={createResource}>
          <label>Resource name</label>
          <input required value={resourceForm.name}
            onChange={e => setResourceForm({ ...resourceForm, name: e.target.value })} />

          <label>Resource type</label>
          <select value={resourceForm.resourceType}
            onChange={e => setResourceForm({ ...resourceForm, resourceType: e.target.value })}>
            {['room', 'chair', 'equipment', 'vehicle', 'work_bay', 'classroom', 'machine', 'other'].map(x =>
              <option key={x} value={x}>{x.replace('_', ' ')}</option>
            )}
          </select>

          <label>Branch</label>
          <select value={resourceForm.branchId}
            onChange={e => setResourceForm({ ...resourceForm, branchId: e.target.value })}>
            <option value="">All / Unassigned</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>

          <label>Capacity</label>
          <input type="number" min="1" max="10000"
            value={resourceForm.capacity}
            onChange={e => setResourceForm({ ...resourceForm, capacity: Number(e.target.value) })} />

          <button className="ub-primary">Add Resource</button>
        </form>

        <div className="ub-list">
          {resources.map(resource => (
            <div className="ub-list-item" key={resource.id}>
              <div>
                <strong>{resource.name}</strong>
                <p>{resource.resource_type} · Capacity {resource.capacity}</p>
              </div>
              <span>{resource.active ? 'Active' : 'Inactive'}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}



