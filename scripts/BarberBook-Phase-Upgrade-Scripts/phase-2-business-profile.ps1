$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (!(Test-Path "package.json") -or !(Test-Path "src\pages\owner\OwnerAdmin.jsx")) { throw "Run from BarberBook project root." }
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"; $backup = ".deploy-backups\phase2-$stamp"
New-Item -ItemType Directory -Force -Path $backup | Out-Null
foreach($f in @("server\app.js","src\pages\owner\OwnerAdmin.jsx")){ if(Test-Path $f){$d=Join-Path $backup $f;New-Item -ItemType Directory -Force -Path (Split-Path $d)|Out-Null;Copy-Item $f $d}}
New-Item -ItemType Directory -Force -Path "server\routes\owner","server\db\migrations\marketplace-upgrade","src\features\business-profile" | Out-Null
@'
CREATE TABLE IF NOT EXISTS business_public_profiles (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  tagline VARCHAR(180),
  public_description TEXT,
  email VARCHAR(180),
  website_url TEXT,
  instagram_url TEXT,
  facebook_url TEXT,
  whatsapp_number VARCHAR(30),
  public_phone BOOLEAN NOT NULL DEFAULT TRUE,
  public_email BOOLEAN NOT NULL DEFAULT FALSE,
  public_address BOOLEAN NOT NULL DEFAULT TRUE,
  gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  policies JSONB NOT NULL DEFAULT '{}'::jsonb,
  languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  established_year INTEGER,
  verified_status VARCHAR(20) NOT NULL DEFAULT 'unverified',
  profile_visibility BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_business_public_visibility ON business_public_profiles(profile_visibility, verified_status);
'@ | Set-Content "server\db\migrations\marketplace-upgrade\phase2-business-profile.sql" -Encoding UTF8

@'
import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';

export function registerOwnerProfileRoutes(app, { authenticate, requireTenant, checkTenant, requireOwner }) {
  app.get('/api/owner/business-profile', authenticate, requireTenant, checkTenant, asyncRoute(async (req, res) => {
    const result = await query(`
      SELECT t.id, t.name, t.slug, t.phone, t.address, t.logo_url,
             bp.business_type, bp.industry, bp.display_name, bp.description,
             pub.tagline, pub.public_description, pub.email, pub.website_url,
             pub.instagram_url, pub.facebook_url, pub.whatsapp_number,
             pub.public_phone, pub.public_email, pub.public_address,
             pub.gallery, pub.amenities, pub.policies, pub.languages,
             pub.established_year, pub.verified_status, pub.profile_visibility
      FROM tenants t
      LEFT JOIN business_profiles bp ON bp.tenant_id=t.id
      LEFT JOIN business_public_profiles pub ON pub.tenant_id=t.id
      WHERE t.id=$1
    `, [req.tenantId]);
    if (!result.rowCount) return res.status(404).json({ error: 'Business not found' });
    res.json({ profile: result.rows[0] });
  }));

  app.put('/api/owner/business-profile', authenticate, requireTenant, checkTenant, requireOwner, asyncRoute(async (req, res) => {
    const body = req.body || {};
    const clean = (value, max=2000) => String(value ?? '').trim().slice(0, max);
    const gallery = Array.isArray(body.gallery) ? body.gallery.slice(0, 30).map(x => clean(x, 1000)).filter(Boolean) : [];
    const amenities = Array.isArray(body.amenities) ? body.amenities.slice(0, 40).map(x => clean(x, 80)).filter(Boolean) : [];
    const languages = Array.isArray(body.languages) ? body.languages.slice(0, 20).map(x => clean(x, 40)).filter(Boolean) : [];
    const year = body.established_year ? Number(body.established_year) : null;
    if (year && (year < 1800 || year > new Date().getFullYear())) return res.status(400).json({ error: 'Invalid established year' });
    await query(`
      INSERT INTO business_public_profiles
        (tenant_id, tagline, public_description, email, website_url, instagram_url, facebook_url,
         whatsapp_number, public_phone, public_email, public_address, gallery, amenities, policies,
         languages, established_year, profile_visibility, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16,$17,NOW())
      ON CONFLICT (tenant_id) DO UPDATE SET
        tagline=EXCLUDED.tagline, public_description=EXCLUDED.public_description, email=EXCLUDED.email,
        website_url=EXCLUDED.website_url, instagram_url=EXCLUDED.instagram_url, facebook_url=EXCLUDED.facebook_url,
        whatsapp_number=EXCLUDED.whatsapp_number, public_phone=EXCLUDED.public_phone,
        public_email=EXCLUDED.public_email, public_address=EXCLUDED.public_address,
        gallery=EXCLUDED.gallery, amenities=EXCLUDED.amenities, policies=EXCLUDED.policies,
        languages=EXCLUDED.languages, established_year=EXCLUDED.established_year,
        profile_visibility=EXCLUDED.profile_visibility, updated_at=NOW()
    `, [
      req.tenantId, clean(body.tagline,180), clean(body.public_description), clean(body.email,180),
      clean(body.website_url,500), clean(body.instagram_url,500), clean(body.facebook_url,500),
      clean(body.whatsapp_number,30), body.public_phone !== false, body.public_email === true,
      body.public_address !== false, JSON.stringify(gallery), JSON.stringify(amenities),
      JSON.stringify(body.policies && typeof body.policies === 'object' ? body.policies : {}),
      JSON.stringify(languages), year, body.profile_visibility !== false
    ]);
    res.json({ success: true });
  }));
}
'@ | Set-Content "server\routes\owner\businessProfile.js" -Encoding UTF8

$app = Get-Content "server\app.js" -Raw
if (!$app.Contains("registerOwnerProfileRoutes")) {
  $anchor = "import { registerPublicRoutes } from './routes/public.js';"
  if (!$app.Contains($anchor)) { throw "Expected public routes import anchor missing." }
  $app = $app.Replace($anchor, $anchor + "`r`nimport { registerOwnerProfileRoutes } from './routes/owner/businessProfile.js';")
  $anchor2 = "registerPublicRoutes(app);"
  if (!$app.Contains($anchor2)) { throw "Expected public routes registration anchor missing." }
  $app = $app.Replace($anchor2, $anchor2 + "`r`n  registerOwnerProfileRoutes(app, tenantMiddleware);")
  Set-Content "server\app.js" $app -Encoding UTF8
}

@'
import React, { useEffect, useState } from 'react';
import { apiRequest } from '@/config/api';

const fields = [
  ['display_name','Business display name'], ['tagline','Tagline'], ['public_description','About your business'],
  ['email','Public email'], ['website_url','Website URL'], ['instagram_url','Instagram URL'],
  ['facebook_url','Facebook URL'], ['whatsapp_number','WhatsApp number'], ['established_year','Established year']
];

export default function BusinessProfileManager({ token }) {
  const [data,setData] = useState({});
  const [busy,setBusy] = useState(true);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');
  useEffect(()=>{ apiRequest('/owner/business-profile',token).then(r=>setData(r.profile||{})).catch(e=>setMessage(e.message)).finally(()=>setBusy(false)); },[token]);
  const update=(key,value)=>setData(old=>({...old,[key]:value}));
  const save=async()=>{setSaving(true);setMessage('');try{await apiRequest('/owner/business-profile',token,{method:'PUT',body:JSON.stringify(data)});setMessage('Business profile saved.');}catch(e){setMessage(e.message);}finally{setSaving(false);}};
  if(busy) return <div className="oa-card">Loading business profile…</div>;
  return <section className="oa-card" style={{padding:24}}>
    <h2>Public business profile</h2><p>These details help customers understand your business before booking.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:14}}>
      {fields.map(([key,label])=><label key={key} style={{display:'grid',gap:6,fontWeight:600}}>{label}
        {key==='public_description'?<textarea rows="5" value={data[key]||''} onChange={e=>update(key,e.target.value)}/>:<input value={data[key]||''} onChange={e=>update(key,e.target.value)}/>}
      </label>)}
    </div>
    <div style={{display:'grid',gap:10,marginTop:18}}>
      <label><input type="checkbox" checked={data.public_phone!==false} onChange={e=>update('public_phone',e.target.checked)}/> Show phone number publicly</label>
      <label><input type="checkbox" checked={data.public_email===true} onChange={e=>update('public_email',e.target.checked)}/> Show email publicly</label>
      <label><input type="checkbox" checked={data.public_address!==false} onChange={e=>update('public_address',e.target.checked)}/> Show address publicly</label>
      <label><input type="checkbox" checked={data.profile_visibility!==false} onChange={e=>update('profile_visibility',e.target.checked)}/> Make profile visible in marketplace</label>
    </div>
    <button style={{marginTop:18}} disabled={saving} onClick={save}>{saving?'Saving…':'Save business profile'}</button>
    {message&&<p role="status">{message}</p>}
  </section>;
}
'@ | Set-Content "src\features\business-profile\BusinessProfileManager.jsx" -Encoding UTF8

$ownerPath="src\pages\owner\OwnerAdmin.jsx"; $owner=Get-Content $ownerPath -Raw
if (!$owner.Contains("BusinessProfileManager")) {
  $importAnchor="import UniversalBusiness from '@/features/universal/UniversalBusiness.jsx';"
  if (!$owner.Contains($importAnchor)) { throw "OwnerAdmin import anchor missing." }
  $owner=$owner.Replace($importAnchor,$importAnchor+"`r`nimport BusinessProfileManager from '@/features/business-profile/BusinessProfileManager.jsx';")
  $navAnchor="{ id: 'business', label: 'Business Setup', icon: Briefcase },"
  if (!$owner.Contains($navAnchor)) { throw "Owner navigation anchor missing." }
  $owner=$owner.Replace($navAnchor,$navAnchor+"`r`n      { id: 'public-profile', label: 'Public Profile', icon: Briefcase },")
  $renderAnchor="{section === 'business' && <UniversalBusiness token={token} />}"
  if (!$owner.Contains($renderAnchor)) { throw "Owner section render anchor missing." }
  $owner=$owner.Replace($renderAnchor,$renderAnchor+"`r`n          {section === 'public-profile' && <BusinessProfileManager token={token} />}")
  Set-Content $ownerPath $owner -Encoding UTF8
}
Write-Host "Phase 2 files installed. Apply phase2 SQL after reviewing and backing up PostgreSQL." -ForegroundColor Green
