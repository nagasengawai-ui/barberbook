import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/config/api';
import '@/styles/business-profile.css';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const dayLabel = day => day.charAt(0).toUpperCase() + day.slice(1);
const blankHours = Object.fromEntries(DAYS.map(day => [day, {
  open: '09:00', close: '18:00', closed: day === 'sunday', breakStart: '', breakEnd: ''
}]));
const blank = {
  owner: { name: '', email: '', avatar_url: '', designation: '', preferred_language: 'English' },
  tenant: { name: '', slug: '', phone: '', address: '', logo_url: '' },
  business: {
    business_type: '', industry: '', description: '', currency: 'INR', cover_url: '',
    website_url: '', business_email: '', whatsapp_number: '', gstin: '',
    registration_number: '', established_year: '', locality: '', city: '', state: '',
    country: 'India', postal_code: '', maps_url: '', instagram_url: '',
    facebook_url: '', youtube_url: '', linkedin_url: '', x_url: '',
    gallery: [], profile_visibility: true
  },
  hours: blankHours,
  branches: [],
  completion: { score: 0, missing: [] }
};

const Field = ({ label, children, hint }) => (
  <label className="bp-field">
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);
const Input = props => <input {...props} />;
const Textarea = props => <textarea {...props} />;

export default function OwnerProfileManager({ token, onSaved }) {
  const [data, setData] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [galleryText, setGalleryText] = useState('');
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    apiRequest('/owner/profile', token)
      .then(result => {
        if (!alive) return;
        const next = {
          ...blank, ...result,
          owner: { ...blank.owner, ...(result.owner || {}) },
          tenant: { ...blank.tenant, ...(result.tenant || {}) },
          business: { ...blank.business, ...(result.business || {}) },
          hours: { ...blankHours, ...(result.hours || {}) }
        };
        setData(next);
        setGalleryText((next.business.gallery || []).join('\n'));
      })
      .catch(err => setError(err.message))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [token]);

  const update = (section, key, value) => {
    setData(current => ({ ...current, [section]: { ...current[section], [key]: value } }));
  };
  const updateHour = (day, key, value) => {
    setData(current => ({
      ...current,
      hours: { ...current.hours, [day]: { ...current.hours[day], [key]: value } }
    }));
  };
  const score = useMemo(() => Number(data.completion?.score || 0), [data.completion]);

  const changePassword = async () => {
    setPasswordMessage('');
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordMessage('New password and confirmation do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      const result = await apiRequest('/owner/change-password', token, {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword
        })
      });
      setPasswordMessage(result.message || 'Password updated.');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPasswordMessage(err.message);
    } finally {
      setPasswordBusy(false);
    }
  };

  const save = async event => {
    event.preventDefault();
    setSaving(true); setError(''); setMessage('');
    const gallery = galleryText.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    const payload = { ...data, business: { ...data.business, gallery } };
    try {
      await apiRequest('/owner/profile', token, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const refreshed = await apiRequest('/owner/profile', token);
      const next = {
        ...blank, ...refreshed,
        owner: { ...blank.owner, ...(refreshed.owner || {}) },
        tenant: { ...blank.tenant, ...(refreshed.tenant || {}) },
        business: { ...blank.business, ...(refreshed.business || {}) },
        hours: { ...blankHours, ...(refreshed.hours || {}) }
      };
      setData(next);
      setGalleryText((next.business.gallery || []).join('\n'));
      setMessage('Profile saved successfully.');
      onSaved?.(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <section className="bp-shell"><div className="bp-loading">Loading your profile…</div></section>;

  const owner = data.owner;
  const tenant = data.tenant;
  const business = data.business;

  return (
    <section className="bp-shell">
      <header className="bp-heading">
        <div>
          <span className="bp-eyebrow">BUSINESS PRESENCE</span>
          <h2>Owner & Business Profile</h2>
          <p>Manage the information customers see and keep your business identity up to date.</p>
        </div>
        <div className="bp-score">
          <strong>{score}%</strong>
          <span>Profile complete</span>
          <div className="bp-progress"><i style={{ width: `${score}%` }} /></div>
        </div>
      </header>

      {error && <div className="bp-alert bp-error" role="alert">{error}</div>}
      {message && <div className="bp-alert bp-success" role="status">{message}</div>}

      {data.completion?.missing?.length > 0 && (
        <div className="bp-missing">
          <strong>Improve your profile</strong>
          <span>Still missing: {data.completion.missing.join(' · ')}</span>
        </div>
      )}

      <form onSubmit={save}>
        <section className="bp-card">
          <div className="bp-card-title"><div><h3>Owner information</h3><p>Your account identity and contact details</p></div></div>
          <div className="bp-grid">
            <Field label="Full name *"><Input required maxLength={120} value={owner.name || ''} onChange={e => update('owner', 'name', e.target.value)} /></Field>
            <Field label="Email address" hint="Account email is managed by your sign-in credentials."><Input value={owner.email || ''} disabled /></Field>
            <Field label="Mobile number"><Input type="tel" value={tenant.phone || ''} onChange={e => update('tenant', 'phone', e.target.value)} /></Field>
            <Field label="Designation"><Input maxLength={120} placeholder="e.g. Founder, Clinic Manager" value={owner.designation || ''} onChange={e => update('owner', 'designation', e.target.value)} /></Field>
            <Field label="Preferred language">
              <select value={owner.preferred_language || 'English'} onChange={e => update('owner', 'preferred_language', e.target.value)}>
                {['English', 'Hindi', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Bengali', 'Kannada', 'Malayalam'].map(language => <option key={language}>{language}</option>)}
              </select>
            </Field>
            <Field label="Profile photo URL" hint="Paste a secure HTTPS image URL."><Input type="url" value={owner.avatar_url || ''} onChange={e => update('owner', 'avatar_url', e.target.value)} placeholder="https://…" /></Field>
          </div>
          <p className="bp-muted">Account created: {owner.created_at ? new Date(owner.created_at).toLocaleDateString() : 'Not available'} · Role: {owner.role || 'owner'}</p>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>Account security</h3><p>Change your owner account password</p></div></div>
          <div className="bp-grid">
            <Field label="Current password"><Input type="password" autoComplete="current-password" value={passwords.currentPassword} onChange={e => setPasswords(v => ({ ...v, currentPassword: e.target.value }))} /></Field>
            <Field label="New password" hint="Use at least 10 characters."><Input type="password" autoComplete="new-password" minLength={10} maxLength={100} value={passwords.newPassword} onChange={e => setPasswords(v => ({ ...v, newPassword: e.target.value }))} /></Field>
            <Field label="Confirm new password"><Input type="password" autoComplete="new-password" minLength={10} maxLength={100} value={passwords.confirmPassword} onChange={e => setPasswords(v => ({ ...v, confirmPassword: e.target.value }))} /></Field>
            <div className="bp-password-action"><button type="button" onClick={changePassword} disabled={passwordBusy}>{passwordBusy ? 'Updating…' : 'Update password'}</button>{passwordMessage && <span role="status">{passwordMessage}</span>}</div>
          </div>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>Business identity</h3><p>How your business appears to customers</p></div></div>
          <div className="bp-grid">
            <Field label="Business name *"><Input required maxLength={180} value={tenant.name || ''} onChange={e => update('tenant', 'name', e.target.value)} /></Field>
            <Field label="Business category"><Input value={business.business_type || ''} disabled /></Field>
            <Field label="Industry"><Input value={business.industry || ''} disabled /></Field>
            <Field label="Currency"><select value={business.currency || 'INR'} onChange={e => update('business', 'currency', e.target.value)}>{['INR','USD','GBP','EUR','AED','AUD','CAD','SGD'].map(c => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Business logo URL" hint="Paste a secure HTTPS image URL."><Input type="url" value={tenant.logo_url || ''} onChange={e => update('tenant', 'logo_url', e.target.value)} placeholder="https://…" /></Field>
            <Field label="Cover / banner image URL"><Input type="url" value={business.cover_url || ''} onChange={e => update('business', 'cover_url', e.target.value)} placeholder="https://…" /></Field>
            <Field label="Established year"><Input type="number" min="1800" max={new Date().getFullYear()} value={business.established_year || ''} onChange={e => update('business', 'established_year', e.target.value)} /></Field>
            <Field label="GSTIN (optional)"><Input maxLength={15} value={business.gstin || ''} onChange={e => update('business', 'gstin', e.target.value.toUpperCase())} /></Field>
            <Field label="Registration number"><Input maxLength={100} value={business.registration_number || ''} onChange={e => update('business', 'registration_number', e.target.value)} /></Field>
            <Field label="Website"><Input type="url" value={business.website_url || ''} onChange={e => update('business', 'website_url', e.target.value)} placeholder="https://…" /></Field>
            <Field label="Public email"><Input type="email" value={business.business_email || ''} onChange={e => update('business', 'business_email', e.target.value)} /></Field>
            <Field label="WhatsApp number"><Input type="tel" value={business.whatsapp_number || ''} onChange={e => update('business', 'whatsapp_number', e.target.value)} /></Field>
            <Field label="Business description"><Textarea rows={4} maxLength={4000} value={business.description || ''} onChange={e => update('business', 'description', e.target.value)} /></Field>
          </div>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>Address & location</h3><p>Help customers find your business</p></div></div>
          <div className="bp-grid">
            <Field label="Street address"><Textarea rows={2} value={tenant.address || ''} onChange={e => update('tenant', 'address', e.target.value)} /></Field>
            <Field label="Area / locality"><Input value={business.locality || ''} onChange={e => update('business', 'locality', e.target.value)} /></Field>
            <Field label="City"><Input value={business.city || ''} onChange={e => update('business', 'city', e.target.value)} /></Field>
            <Field label="State"><Input value={business.state || ''} onChange={e => update('business', 'state', e.target.value)} /></Field>
            <Field label="Country"><Input value={business.country || 'India'} onChange={e => update('business', 'country', e.target.value)} /></Field>
            <Field label="PIN / postal code"><Input value={business.postal_code || ''} onChange={e => update('business', 'postal_code', e.target.value)} /></Field>
            <Field label="Google Maps URL"><Input type="url" value={business.maps_url || ''} onChange={e => update('business', 'maps_url', e.target.value)} placeholder="https://maps.google.com/…" /></Field>
          </div>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>Business hours</h3><p>Set opening, closing and optional break times for each day</p></div></div>
          <div className="bp-hours">
            {DAYS.map(day => {
              const row = data.hours?.[day] || blankHours[day];
              return <div className={`bp-day ${row.closed ? 'is-closed' : ''}`} key={day}>
                <strong>{dayLabel(day)}</strong>
                <label className="bp-closed"><input type="checkbox" checked={Boolean(row.closed)} onChange={e => updateHour(day, 'closed', e.target.checked)} /> Closed</label>
                <label>Opens <Input type="time" disabled={row.closed} value={row.open || ''} onChange={e => updateHour(day, 'open', e.target.value)} /></label>
                <label>Closes <Input type="time" disabled={row.closed} value={row.close || ''} onChange={e => updateHour(day, 'close', e.target.value)} /></label>
                <label>Break start <Input type="time" disabled={row.closed} value={row.breakStart || ''} onChange={e => updateHour(day, 'breakStart', e.target.value)} /></label>
                <label>Break end <Input type="time" disabled={row.closed} value={row.breakEnd || ''} onChange={e => updateHour(day, 'breakEnd', e.target.value)} /></label>
              </div>;
            })}
          </div>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>Social media & gallery</h3><p>Connect your online presence and public images</p></div></div>
          <div className="bp-grid">
            {['instagram_url','facebook_url','youtube_url','linkedin_url','x_url'].map(key => <Field key={key} label={key.replace('_url','').replace('_',' ').replace(/\b\w/g, c => c.toUpperCase())}><Input type="url" value={business[key] || ''} onChange={e => update('business', key, e.target.value)} placeholder="https://…" /></Field>)}
            <Field label="Gallery image URLs" hint="Add one HTTPS image URL per line. Image file upload is not configured in this project yet."><Textarea rows={5} value={galleryText} onChange={e => setGalleryText(e.target.value)} placeholder="https://example.com/business-photo-1.jpg&#10;https://example.com/business-photo-2.jpg" /></Field>
          </div>
          <label className="bp-toggle"><input type="checkbox" checked={business.profile_visibility !== false} onChange={e => update('business', 'profile_visibility', e.target.checked)} /> Show enhanced business profile on public shop page</label>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>Branches & services</h3><p>Existing branches and service catalogue are managed in their dedicated modules.</p></div></div>
          {data.branches?.length ? <div className="bp-branches">{data.branches.map(branch => <article key={branch.id}><strong>{branch.name}</strong><span>{[branch.address, branch.city, branch.state].filter(Boolean).join(', ') || 'Address not set'}</span><small>{branch.active ? 'Active' : 'Inactive'}{branch.is_default ? ' · Default branch' : ''}</small></article>)}</div> : <p className="bp-muted">No additional branches have been created yet.</p>}
          <p className="bp-muted">Manage service names, prices, durations and active status from the Services section.</p>
        </section>

        <footer className="bp-savebar">
          <span>Changes are saved to this business account only.</span>
          <button type="submit" disabled={saving}>{saving ? 'Saving profile…' : 'Save all profile changes'}</button>
        </footer>
      </form>
    </section>
  );
}
