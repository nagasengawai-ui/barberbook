$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (!(Test-Path (Join-Path $root "package.json")) -or !(Test-Path (Join-Path $root "src\App.jsx"))) {
  throw "Run this script from the BarberBook project root (package.json and src\App.jsx must exist)."
}
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $root ".deploy-backups\phase1-$stamp"
New-Item -ItemType Directory -Force -Path $backup | Out-Null
foreach ($f in @("src\App.jsx","server\app.js")) {
  $p = Join-Path $root $f
  if (Test-Path $p) { $dest = Join-Path $backup $f; New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null; Copy-Item $p $dest }
}
function Add-ImportOnce($path, $line, $anchor) {
  $s = Get-Content $path -Raw
  if ($s.Contains($line)) { return }
  if (!$s.Contains($anchor)) { throw "Expected source anchor missing in $path. No automatic patch applied." }
  $s = $s.Replace($anchor, $line + "`r`n" + $anchor)
  Set-Content -Path $path -Value $s -Encoding UTF8
}
New-Item -ItemType Directory -Force -Path "src\pages\public","src\styles","server\routes","server\db\migrations\marketplace-upgrade" | Out-Null

@'
import { query } from '../db/index.js';
import { asyncRoute } from '../middleware/asyncRoute.js';
import { publicLimiter } from '../middleware/rateLimiters.js';

export function registerMarketplaceRoutes(app) {
  app.get('/api/marketplace/businesses', publicLimiter, asyncRoute(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 100);
    const category = String(req.query.category || '').trim().slice(0, 60);
    const city = String(req.query.city || '').trim().slice(0, 100);
    const area = String(req.query.area || '').trim().slice(0, 100);
    const sort = String(req.query.sort || 'recommended');
    const minPrice = req.query.minPrice === undefined ? null : Math.max(0, Number(req.query.minPrice) || 0);
    const maxPrice = req.query.maxPrice === undefined ? null : Math.max(0, Number(req.query.maxPrice) || 0);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 24));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    const orderBy = ({
      'name': 'business_name ASC',
      'price-low': 'starting_price ASC NULLS LAST',
      'price-high': 'starting_price DESC NULLS LAST',
      'newest': 'created_at DESC',
      'recommended': 'created_at DESC'
    })[sort] || 'created_at DESC';

    const result = await query(`
      SELECT
        t.id, t.name, t.slug, t.phone, t.address, t.logo_url,
        COALESCE(NULLIF(bp.display_name, ''), t.name) AS business_name,
        bp.business_type AS category,
        bp.industry,
        bp.description,
        COALESCE(NULLIF(bb.city, ''), NULLIF(bb.address, ''), t.address) AS locality,
        bb.state,
        bb.postal_code,
        (SELECT MIN(s.price) FROM services s WHERE s.tenant_id = t.id AND s.active = TRUE) AS starting_price,
        (SELECT COUNT(*)::int FROM services s WHERE s.tenant_id = t.id AND s.active = TRUE) AS service_count,
        t.created_at
      FROM tenants t
      LEFT JOIN business_profiles bp ON bp.tenant_id = t.id
      LEFT JOIN LATERAL (
        SELECT city, state, postal_code, address
        FROM business_branches
        WHERE tenant_id = t.id AND active = TRUE
        ORDER BY is_default DESC, created_at ASC
        LIMIT 1
      ) bb ON TRUE
      WHERE t.status = 'active'
        AND ($1 = '' OR t.name ILIKE '%' || $1 || '%' OR bp.display_name ILIKE '%' || $1 || '%' OR bp.description ILIKE '%' || $1 || '%')
        AND ($2 = '' OR bp.business_type ILIKE $2 OR bp.industry ILIKE $2)
        AND ($3 = '' OR COALESCE(bb.city, '') ILIKE '%' || $3 || '%' OR COALESCE(t.address, '') ILIKE '%' || $3 || '%')
        AND ($4 = '' OR COALESCE(bb.address, '') ILIKE '%' || $4 || '%' OR COALESCE(t.address, '') ILIKE '%' || $4 || '%')
        AND ($5::numeric IS NULL OR (SELECT MIN(s.price) FROM services s WHERE s.tenant_id=t.id AND s.active=TRUE) >= $5)
        AND ($6::numeric IS NULL OR (SELECT MIN(s.price) FROM services s WHERE s.tenant_id=t.id AND s.active=TRUE) <= $6)
      ORDER BY ${orderBy}
      LIMIT $7 OFFSET $8
    `, [q, category, city, area, minPrice, maxPrice, limit, offset]);

    res.json({ businesses: result.rows, limit, offset, hasMore: result.rows.length === limit });
  }));
}
'@ | Set-Content "server\routes\marketplace.js" -Encoding UTF8

@'
import React, { useEffect, useState } from 'react';
import { Search, MapPin, SlidersHorizontal, Store, ArrowUpRight } from 'lucide-react';
import { publicApi } from '@/config/api';
import '@/styles/marketplace.css';

const categories = [
  ['all', 'All categories'], ['barber', 'Barber shops'], ['salon', 'Salons'],
  ['spa', 'Spa & wellness'], ['clinic', 'Clinics'], ['dental', 'Dental care'],
  ['gym', 'Gyms & fitness'], ['education', 'Education'], ['repair', 'Repair services'],
  ['consultant', 'Professional services'], ['pet', 'Pet care']
];

export default function MarketplaceHome({ navigate }) {
  const [filters, setFilters] = useState({ q: '', category: '', city: '', area: '', sort: 'recommended', minPrice: '', maxPrice: '' });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);

  const update = (key, value) => setFilters(old => ({ ...old, [key]: value }));
  const search = async (event) => {
    event?.preventDefault();
    setLoading(true); setError(''); setSearched(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => { if (value && value !== 'all') params.set(key, value); });
      const data = await publicApi(`/api/marketplace/businesses?${params.toString()}`);
      setItems(data.businesses || []);
    } catch (e) { setError(e.message || 'Could not load businesses'); setItems([]); }
    finally { setLoading(false); }
  };
  useEffect(() => { search(); }, []);

  return <main className="market-page">
    <header className="market-header">
      <a className="market-brand" href="/">BarberBook <small>DISCOVER · CONNECT · BOOK</small></a>
      <nav><a href="/explore">Explore</a><a href="/for-businesses">For businesses</a><button onClick={() => navigate('/owner')}>Owner login</button></nav>
    </header>
    <section className="market-hero">
      <span className="market-kicker">YOUR LOCAL SERVICES, ALL IN ONE PLACE</span>
      <h1>Find the right service.<br/><em>Book with confidence.</em></h1>
      <p>Discover local salons, clinics, fitness studios and service professionals.</p>
      <form className="market-search" onSubmit={search}>
        <label><Search size={17}/><input value={filters.q} onChange={e => update('q', e.target.value)} placeholder="Service or business name"/></label>
        <label><MapPin size={17}/><input value={filters.city} onChange={e => update('city', e.target.value)} placeholder="City or locality"/></label>
        <button type="submit"><Search size={16}/> Search</button>
      </form>
    </section>
    <section className="market-content">
      <div className="market-heading"><div><span>DISCOVER BUSINESSES</span><h2>Explore near you</h2></div><span>{items.length} results</span></div>
      <div className="market-filters">
        <select value={filters.category} onChange={e => update('category', e.target.value)}>{categories.map(([v,l]) => <option key={v} value={v === 'all' ? '' : v}>{l}</option>)}</select>
        <input value={filters.area} onChange={e => update('area', e.target.value)} placeholder="Area / neighbourhood"/>
        <input type="number" min="0" value={filters.minPrice} onChange={e => update('minPrice', e.target.value)} placeholder="Min price"/>
        <input type="number" min="0" value={filters.maxPrice} onChange={e => update('maxPrice', e.target.value)} placeholder="Max price"/>
        <select value={filters.sort} onChange={e => update('sort', e.target.value)}><option value="recommended">Recommended</option><option value="name">Name A–Z</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="newest">Recently added</option></select>
        <button onClick={search}><SlidersHorizontal size={15}/> Apply filters</button>
      </div>
      {error && <p className="market-error">{error}</p>}
      {loading ? <p className="market-empty">Finding businesses…</p> : !items.length ? <div className="market-empty"><Store size={28}/><h3>{searched ? 'No businesses found yet' : 'Discover local businesses'}</h3><p>Try another category, city or search term.</p></div> :
        <div className="market-grid">{items.map(item => <article className="market-card" key={item.id}>
          <div className="market-card-cover">{item.logo_url ? <img src={item.logo_url} alt=""/> : <Store size={34}/>}</div>
          <div className="market-card-body"><span className="market-category">{(item.category || item.industry || 'Local service').replaceAll('_',' ')}</span>
            <h3>{item.business_name}</h3><p>{[item.locality, item.state].filter(Boolean).join(', ') || item.address || 'Location not added'}</p>
            <div className="market-card-foot"><span>{item.starting_price != null ? `From ₹${Number(item.starting_price).toLocaleString('en-IN')}` : 'View services'}</span><button onClick={() => navigate(`/shop/${item.slug}`)}>View profile <ArrowUpRight size={15}/></button></div>
          </div></article>)}</div>}
    </section>
    <footer className="market-footer">© {new Date().getFullYear()} BarberBook · Discover local services</footer>
  </main>;
}
'@ | Set-Content "src\pages\public\MarketplaceHome.jsx" -Encoding UTF8

@'
.market-page{min-height:100vh;background:#f7f8fb;color:#172033;font-family:Inter,system-ui,sans-serif}.market-header{height:76px;padding:0 clamp(18px,5vw,72px);display:flex;align-items:center;justify-content:space-between;background:#fff;border-bottom:1px solid #e8ebf1}.market-brand{font-weight:850;font-size:22px;color:#172033;text-decoration:none}.market-brand small{display:block;font-size:9px;letter-spacing:2px;color:#7b8496}.market-header nav{display:flex;gap:24px;align-items:center}.market-header nav a{color:#4e586b;text-decoration:none;font-size:14px}.market-header button,.market-search button,.market-filters button{border:0;border-radius:12px;padding:12px 17px;background:#172b4d;color:#fff;font-weight:700;cursor:pointer}.market-hero{padding:76px 20px 64px;text-align:center;background:radial-gradient(circle at 50% 0,#e5edff,transparent 65%),#fff}.market-kicker,.market-heading span{font-size:11px;font-weight:800;letter-spacing:1.7px;color:#5474ad}.market-hero h1{font-size:clamp(38px,6vw,66px);line-height:1.05;letter-spacing:-2px;margin:18px 0}.market-hero h1 em{font-style:normal;color:#4775c5}.market-hero p{color:#6e7788}.market-search{max-width:900px;margin:30px auto 0;padding:9px;background:#fff;border:1px solid #e5e9f0;border-radius:17px;display:grid;grid-template-columns:1fr 1fr auto;gap:8px;box-shadow:0 14px 45px #233b6812}.market-search label{display:flex;align-items:center;gap:9px;padding:0 12px;color:#78869c}.market-search input,.market-filters input,.market-filters select{width:100%;min-width:0;border:1px solid #e2e6ed;border-radius:10px;padding:12px;background:#fff;color:#253047}.market-search label input{border:0;outline:0}.market-content{max-width:1200px;margin:auto;padding:54px 22px 70px}.market-heading{display:flex;align-items:end;justify-content:space-between;margin-bottom:22px}.market-heading h2{margin:7px 0 0;font-size:30px}.market-heading>span{color:#7b8496;letter-spacing:0}.market-filters{display:grid;grid-template-columns:1.1fr 1fr .7fr .7fr 1fr auto;gap:9px;margin-bottom:26px}.market-filters button{display:flex;align-items:center;gap:7px;justify-content:center}.market-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.market-card{overflow:hidden;border:1px solid #e6e9ef;border-radius:17px;background:#fff;box-shadow:0 6px 20px #182c4b08}.market-card-cover{height:145px;background:linear-gradient(135deg,#e9effa,#dce5f4);display:grid;place-items:center;color:#7c91b2}.market-card-cover img{width:100%;height:100%;object-fit:cover}.market-card-body{padding:17px}.market-category{font-size:10px;text-transform:uppercase;letter-spacing:1.1px;color:#5877af;font-weight:800}.market-card h3{margin:7px 0;font-size:19px}.market-card p{color:#778195;font-size:13px;min-height:36px}.market-card-foot{border-top:1px solid #edf0f4;padding-top:14px;margin-top:14px;display:flex;align-items:center;justify-content:space-between;font-weight:750;font-size:13px}.market-card-foot button{display:flex;align-items:center;gap:4px;background:none;border:0;color:#3e6ebc;font-weight:800;cursor:pointer}.market-empty{text-align:center;padding:65px 15px;color:#788397}.market-empty h3{color:#253047}.market-error{color:#b42318}.market-footer{text-align:center;padding:28px;color:#8992a3;font-size:12px}@media(max-width:900px){.market-filters{grid-template-columns:repeat(3,1fr)}.market-grid{grid-template-columns:repeat(2,1fr)}}@media(max-width:600px){.market-header nav a{display:none}.market-search{grid-template-columns:1fr}.market-search label{padding:10px}.market-filters{grid-template-columns:1fr 1fr}.market-grid{grid-template-columns:1fr}.market-hero{padding-top:52px}}
'@ | Set-Content "src\styles\marketplace.css" -Encoding UTF8

$appPath = "server\app.js"
$app = Get-Content $appPath -Raw
if (!$app.Contains("registerMarketplaceRoutes")) {
  $anchor = "import { registerPublicRoutes } from './routes/public.js';"
  if (!$app.Contains($anchor)) { throw "Could not find public-routes import anchor in server/app.js" }
  $app = $app.Replace($anchor, $anchor + "`r`nimport { registerMarketplaceRoutes } from './routes/marketplace.js';")
  $anchor2 = "registerPublicRoutes(app);"
  if (!$app.Contains($anchor2)) { throw "Could not find registerPublicRoutes anchor in server/app.js" }
  $app = $app.Replace($anchor2, $anchor2 + "`r`n  registerMarketplaceRoutes(app);")
  Set-Content $appPath $app -Encoding UTF8
}
$appPath = "src\App.jsx"
$app = Get-Content $appPath -Raw
if (!$app.Contains("MarketplaceHome")) {
  $anchor = "import PlatformHome from '@/pages/public/PlatformHome.jsx';"
  if (!$app.Contains($anchor)) { throw "Could not find PlatformHome import anchor in src/App.jsx" }
  $app = $app.Replace($anchor, "import MarketplaceHome from '@/pages/public/MarketplaceHome.jsx';`r`n" + $anchor)
  $anchor2 = "  if (path === '/') {`r`n    return <PlatformHome navigate={navigate} />;`r`n  }"
  if (!$app.Contains($anchor2)) { throw "Could not find root-route anchor in src/App.jsx" }
  $replacement = @"
  if (path === '/' || path === '/explore' || path === '/search' || path.startsWith('/categories/')) {
    return <MarketplaceHome navigate={navigate} />;
  }

  if (path === '/for-businesses') {
    return <PlatformHome navigate={navigate} />;
  }
"@
  $app = $app.Replace($anchor2, $replacement.TrimEnd())
  Set-Content $appPath $app -Encoding UTF8
}
@'
-- Phase 1 marketplace indexes. Run against PostgreSQL after backup.
CREATE INDEX IF NOT EXISTS idx_tenants_marketplace_status ON tenants(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_profiles_marketplace_type ON business_profiles(business_type, industry);
CREATE INDEX IF NOT EXISTS idx_branches_marketplace_city ON business_branches(city, active);
CREATE INDEX IF NOT EXISTS idx_services_marketplace_tenant_active_price ON services(tenant_id, active, price);
'@ | Set-Content "server\db\migrations\marketplace-upgrade\phase1-marketplace.sql" -Encoding UTF8
Write-Host "Phase 1 files installed. Review diff, apply SQL after DB backup, then run npm run build." -ForegroundColor Green
