import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/config/api';
import '@/styles/business-profile.css';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const dayLabel = day => day.charAt(0).toUpperCase() + day.slice(1);
const blankHours = Object.fromEntries(DAYS.map(day => [day, {
  open: '09:00', close: '18:00', closed: day === 'sunday', breakStart: '', breakEnd: ''
}]));
const blank = {
  accountType: 'business',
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
  const [uploading, setUploading] = useState({});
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

  const sendMedia = async (file, type) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (!allowed.includes(file.type)) throw new Error('Use JPEG, PNG, WebP or AVIF images.');
    if (file.size > 5 * 1024 * 1024) throw new Error('Image must be 5 MB or smaller.');

    const form = new FormData();
    form.append('type', type);
    form.append('file', file);

    const result = await apiRequest('/owner/profile/upload', token, {
      method: 'POST',
      body: form
    });
    return result.url;
  };

  const uploadImage = async (file, type) => {
    if (!file) return;
    setError('');
    setMessage('');
    setUploading(current => ({ ...current, [type]: true }));
    try {
      const url = await sendMedia(file, type);
      if (type === 'owner-avatar') update('owner', 'avatar_url', url);
      if (type === 'business-logo') update('tenant', 'logo_url', url);
      if (type === 'business-cover') update('business', 'cover_url', url);
      setMessage('Image uploaded. Click Save all profile changes to save it.');
    } catch (err) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(current => ({ ...current, [type]: false }));
    }
  };

  const uploadGallery = async files => {
    const selected = Array.from(files || []);
    if (!selected.length) return;

    const existing = galleryText.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    if (existing.length + selected.length > 20) {
      setError('Maximum 20 gallery images are allowed.');
      return;
    }

    setError('');
    setMessage('');
    setUploading(current => ({ ...current, gallery: true }));
    try {
      const urls = [];
      for (const file of selected) urls.push(await sendMedia(file, 'gallery'));
      setGalleryText(current => [...current.split(/\r?\n/).filter(Boolean), ...urls].join('\n'));
      setMessage(`${urls.length} gallery image(s) uploaded. Save your profile to finish.`);
    } catch (err) {
      setError(err.message || 'Gallery upload failed');
    } finally {
      setUploading(current => ({ ...current, gallery: false }));
    }
  };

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
  const isIndividual = data.accountType === 'individual_professional';

  return (
    <section className="bp-shell">
      <header className="bp-heading">
        <div>
          <span className="bp-eyebrow">{isIndividual ? 'PROFESSIONAL PRESENCE' : 'BUSINESS PRESENCE'}</span>
          <h2>{isIndividual ? 'Professional & Practice Profile' : 'Owner & Business Profile'}</h2>
          <p>
            {isIndividual
              ? 'Manage the information clients see and keep your professional profile up to date.'
              : 'Manage the information customers see and keep your business identity up to date.'}
          </p>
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
          <div className="bp-card-title"><div><h3>{isIndividual ? 'Professional information' : 'Owner information'}</h3><p>Your account identity and contact details</p></div></div>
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
            <Field label="Owner profile photo" hint="Choose from your phone Gallery or computer. Maximum 5 MB.">
              {owner.avatar_url && <img className="bp-media-preview bp-avatar-preview" src={owner.avatar_url} alt="Owner profile" />}
              <Input type="file" accept="image/*" disabled={uploading['owner-avatar']} onChange={e => uploadImage(e.target.files?.[0], 'owner-avatar')} />
              {uploading['owner-avatar'] && <small>Uploading…</small>}
              <Input type="url" value={owner.avatar_url || ''} onChange={e => update('owner', 'avatar_url', e.target.value)} placeholder="Or paste image URL" />
            </Field>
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
          <div className="bp-card-title"><div><h3>{isIndividual ? 'Professional identity' : 'Business identity'}</h3><p>{isIndividual ? 'How your practice appears to clients' : 'How your business appears to customers'}</p></div></div>
          <div className="bp-grid">
            <Field label={isIndividual ? 'Professional / practice name *' : 'Business name *'}><Input required maxLength={180} value={tenant.name || ''} onChange={e => update('tenant', 'name', e.target.value)} /></Field>
            <Field label={isIndividual ? 'Profession' : 'Business category'}><Input value={business.business_type || ''} disabled /></Field>
            <Field label="Industry"><Input value={business.industry || ''} disabled /></Field>
            <Field label="Currency"><select value={business.currency || 'INR'} onChange={e => update('business', 'currency', e.target.value)}>{['INR','USD','GBP','EUR','AED','AUD','CAD','SGD'].map(c => <option key={c}>{c}</option>)}</select></Field>
            <Field label={isIndividual ? 'Professional profile logo' : 'Business logo'} hint="Choose an image or paste its URL.">
              {tenant.logo_url && <img className="bp-media-preview bp-logo-preview" src={tenant.logo_url} alt="Business logo" />}
              <Input type="file" accept="image/*" disabled={uploading['business-logo']} onChange={e => uploadImage(e.target.files?.[0], 'business-logo')} />
              {uploading['business-logo'] && <small>Uploading…</small>}
              <Input type="url" value={tenant.logo_url || ''} onChange={e => update('tenant', 'logo_url', e.target.value)} placeholder="Or paste image URL" />
            </Field>
            <Field label={isIndividual ? 'Practice cover / banner' : 'Business cover / banner'} hint="A wide image works best on your public profile page.">
              {business.cover_url && <img className="bp-media-preview bp-cover-preview" src={business.cover_url} alt="Business cover" />}
              <Input type="file" accept="image/*" disabled={uploading['business-cover']} onChange={e => uploadImage(e.target.files?.[0], 'business-cover')} />
              {uploading['business-cover'] && <small>Uploading…</small>}
              <Input type="url" value={business.cover_url || ''} onChange={e => update('business', 'cover_url', e.target.value)} placeholder="Or paste image URL" />
            </Field>
            <Field label="Established year"><Input type="number" min="1800" max={new Date().getFullYear()} value={business.established_year || ''} onChange={e => update('business', 'established_year', e.target.value)} /></Field>
            <Field label="GSTIN (optional)"><Input maxLength={15} value={business.gstin || ''} onChange={e => update('business', 'gstin', e.target.value.toUpperCase())} /></Field>
            <Field label="Registration number"><Input maxLength={100} value={business.registration_number || ''} onChange={e => update('business', 'registration_number', e.target.value)} /></Field>
            <Field label="Website"><Input type="url" value={business.website_url || ''} onChange={e => update('business', 'website_url', e.target.value)} placeholder="https://…" /></Field>
            <Field label="Public email"><Input type="email" value={business.business_email || ''} onChange={e => update('business', 'business_email', e.target.value)} /></Field>
            <Field label="WhatsApp number"><Input type="tel" value={business.whatsapp_number || ''} onChange={e => update('business', 'whatsapp_number', e.target.value)} /></Field>
            <Field label={isIndividual ? 'Professional description' : 'Business description'}><Textarea rows={4} maxLength={4000} value={business.description || ''} onChange={e => update('business', 'description', e.target.value)} /></Field>
          </div>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>{isIndividual ? 'Practice address & location' : 'Address & location'}</h3><p>{isIndividual ? 'Add your practice location if you meet clients in person' : 'Help customers find your business'}</p></div></div>
          <div className="bp-grid">
            <Field label={isIndividual ? 'Practice address (optional)' : 'Street address'}><Textarea rows={2} value={tenant.address || ''} onChange={e => update('tenant', 'address', e.target.value)} /></Field>
            <Field label="Area / locality"><Input value={business.locality || ''} onChange={e => update('business', 'locality', e.target.value)} /></Field>
            <Field label="City"><Input value={business.city || ''} onChange={e => update('business', 'city', e.target.value)} /></Field>
            <Field label="State"><Input value={business.state || ''} onChange={e => update('business', 'state', e.target.value)} /></Field>
            <Field label="Country"><Input value={business.country || 'India'} onChange={e => update('business', 'country', e.target.value)} /></Field>
            <Field label="PIN / postal code"><Input value={business.postal_code || ''} onChange={e => update('business', 'postal_code', e.target.value)} /></Field>
            <Field label="Google Maps URL"><Input type="url" value={business.maps_url || ''} onChange={e => update('business', 'maps_url', e.target.value)} placeholder="https://maps.google.com/…" /></Field>
          </div>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>{isIndividual ? 'Availability hours' : 'Business hours'}</h3><p>Set opening, closing and optional break times for each day</p></div></div>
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
          <div className="bp-card-title"><div><h3>Social media & gallery</h3><p>{isIndividual ? 'Connect your professional online presence and portfolio images' : 'Connect your online presence and public images'}</p></div></div>
          <div className="bp-grid">
            {['instagram_url','facebook_url','youtube_url','linkedin_url','x_url'].map(key => <Field key={key} label={key.replace('_url','').replace('_',' ').replace(/\b\w/g, c => c.toUpperCase())}><Input type="url" value={business[key] || ''} onChange={e => update('business', key, e.target.value)} placeholder="https://…" /></Field>)}
            <Field label={isIndividual ? 'Portfolio / gallery' : 'Business gallery'} hint="Select multiple images from your phone or computer. Maximum 20 images, 5 MB each.">
              <Input type="file" multiple accept="image/*" disabled={uploading.gallery} onChange={e => uploadGallery(e.target.files)} />
              {uploading.gallery && <small>Uploading gallery images…</small>}
              <Textarea rows={5} value={galleryText} onChange={e => setGalleryText(e.target.value)} placeholder="Uploaded image URLs appear here, one per line." />
            </Field>
          </div>
          <label className="bp-toggle"><input type="checkbox" checked={business.profile_visibility !== false} onChange={e => update('business', 'profile_visibility', e.target.checked)} /> {isIndividual ? 'Show enhanced professional profile on public booking page' : 'Show enhanced business profile on public shop page'}</label>
        </section>

        <section className="bp-card">
          <div className="bp-card-title"><div><h3>{isIndividual ? 'Practice & services' : 'Branches & services'}</h3><p>{isIndividual ? 'Your appointment services are managed in their dedicated modules.' : 'Existing branches and service catalogue are managed in their dedicated modules.'}</p></div></div>
          {data.branches?.length ? <div className="bp-branches">{data.branches.map(branch => <article key={branch.id}><strong>{branch.name}</strong><span>{[branch.address, branch.city, branch.state].filter(Boolean).join(', ') || 'Address not set'}</span><small>{branch.active ? 'Active' : 'Inactive'}{branch.is_default ? ' · Default branch' : ''}</small></article>)}</div> : <p className="bp-muted">{isIndividual ? 'No additional practice locations have been created yet.' : 'No additional branches have been created yet.'}</p>}
          <p className="bp-muted">Manage service names, prices, durations and active status from the Services section.</p>
        </section>

        <footer className="bp-savebar">
          <span>{isIndividual ? 'Changes are saved to this professional account only.' : 'Changes are saved to this business account only.'}</span>
          <button type="submit" disabled={saving}>{saving ? 'Saving profile…' : 'Save all profile changes'}</button>
        </footer>
      </form>
    </section>
  );
}
