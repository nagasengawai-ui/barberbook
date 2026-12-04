import React, { useEffect, useState, useCallback } from 'react';
import { Menu, RefreshCw, X } from 'lucide-react';
import PlanManagement from './PlanManagement.jsx';
import StatusBadge from '@/components/common/StatusBadge.jsx';
import ConfirmDialog from '@/components/ui/ConfirmDialog.jsx';
import { apiRequest as api } from '@/config/api';
import { formatDateTime as date, moneyFromPaise as money } from '@/utils/format';
import '@/styles/platform-admin.css';

function Status({ value }) {
  return <StatusBadge value={value} classPrefix="pa-status" />;
}
function Stat({ label, value, note }) {
  return <div className="pa-stat"><span>{label}</span><strong className="tabular-nums">{value ?? '—'}</strong>{note && <small>{note}</small>}</div>;
}
function PanelTitle({ title, description, count }) {
  return <div className="pa-panel-heading"><div><h2>{title}</h2><p>{description}</p></div>{count !== undefined && <span className="pa-count">{count}</span>}</div>;
}

const NAV = [
  ['dashboard','▦','Dashboard'],
  ['shops','▣','Tenants / Shops'],
  ['subscriptions','◈','Subscriptions'],
  ['plans','◇','Plans'],
  ['analytics','▥','Analytics'],
  ['payments','₹','Payments'],
  ['support','✉','Support Desk'],
  ['audit','≡','Audit Logs'],
  ['health','♥','System Health'],
  ['settings','⚙','Platform Settings'],
];

export default function PlatformAdmin() {
  const [token, setToken] = useState(() => sessionStorage.getItem('platform_token') || '');
  const [email, setEmail] = useState('kasturagtech@gmail.com');
  const [password, setPassword] = useState('');
  const [section, setSection] = useState('dashboard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [dashboard, setDashboard] = useState(null);
  const [overview, setOverview] = useState(null);
  const [shops, setShops] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [payments, setPayments] = useState([]);
  const [support, setSupport] = useState([]);
  const [audit, setAudit] = useState([]);
  const [health, setHealth] = useState(null);
  const [settings, setSettings] = useState({
    platform_name: 'Kasturag Tech',
    support_email: '',
    support_phone: '',
    maintenance_mode: false,
    announcement: ''
  });
  const [search, setSearch] = useState('');
  const [ticket, setTicket] = useState({ subject:'', message:'', contactEmail:'', priority:'normal' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmShop, setConfirmShop] = useState(null);

  const logout = () => {
    sessionStorage.removeItem('platform_token');
    setToken('');
    setPassword('');
    setDashboard(null);
    setOverview(null);
    setShops([]);
    setSubscriptions([]);
    setAnalytics(null);
    setPayments([]);
    setSupport([]);
    setAudit([]);
    setHealth(null);
    setError('');
    setNotice('');
  };

  const loadSection = useCallback(async (name = section) => {
    if (!token) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (name === 'dashboard') {
        const [a,b] = await Promise.all([
          api('/platform/dashboard', token),
          api('/platform/overview', token)
        ]);
        setDashboard(a);
        setOverview(b.overview || {});
      } else if (name === 'shops') {
        const data = await api('/platform/shops', token);
        setShops(Array.isArray(data) ? data : (data.shops || []));
      } else if (name === 'subscriptions') {
        const data = await api('/platform/subscriptions', token);
        setSubscriptions(data.subscriptions || []);
      } else if (name === 'analytics') {
        setAnalytics(await api('/platform/analytics', token));
      } else if (name === 'payments') {
        const data = await api('/platform/payments', token);
        setPayments(data.payments || []);
      } else if (name === 'support') {
        const data = await api('/platform/support', token);
        setSupport(data.tickets || []);
      } else if (name === 'audit') {
        const data = await api('/platform/audit?limit=250', token);
        setAudit(data.logs || []);
      } else if (name === 'health') {
        setHealth(await api('/platform/health', token));
      } else if (name === 'settings') {
        const data = await api('/platform/settings', token);
        const next = { ...settings };
        (data.settings || []).forEach(item => { next[item.setting_key] = item.setting_value; });
        setSettings(next);
      }
    } catch (err) {
      setError(err.message);
      if (/invalid or expired session|authentication required/i.test(err.message)) logout();
    } finally {
      setLoading(false);
    }
  }, [token, section]);

  useEffect(() => {
    if (token) loadSection(section);
  }, [token, section, loadSection]);

  const login = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await api('/auth/login', '', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!data.token) throw new Error('Login response did not contain a token.');
      sessionStorage.setItem('platform_token', data.token);
      setToken(data.token);
      setPassword('');
      setSection('dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const changeShopStatus = (shop) => {
    const nextStatus = String(shop.status).toLowerCase() === 'suspended' ? 'active' : 'suspended';
    setConfirmShop({ shop, nextStatus });
  };

  const confirmShopStatusChange = async () => {
    if (!confirmShop) return;
    const { shop, nextStatus } = confirmShop;
    setLoading(true);
    setError('');
    try {
      await api(`/platform/shops/${shop.id}/status`, token, {
        method: 'PATCH', body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`Tenant ${nextStatus} successfully.`);
      await loadSection('shops');
    } catch (err) { setError(err.message); }
    finally {
      setLoading(false);
      setConfirmShop(null);
    }
  };

  const createTicket = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api('/platform/support', token, { method:'POST', body:JSON.stringify(ticket) });
      setTicket({ subject:'', message:'', contactEmail:'', priority:'normal' });
      setNotice('Support ticket created.');
      await loadSection('support');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const updateTicket = async (item, status) => {
    setLoading(true);
    setError('');
    try {
      await api(`/platform/support/${item.id}`, token, {
        method:'PATCH', body:JSON.stringify({ status })
      });
      setNotice(`Ticket updated: ${status}`);
      await loadSection('support');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const saveSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/platform/settings', token, {
        method:'PUT', body:JSON.stringify({ settings })
      });
      setNotice('Platform settings saved.');
      setSettings(prev => {
        const next = { ...prev };
        (data.settings || []).forEach(item => { next[item.setting_key] = item.setting_value; });
        return next;
      });
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  if (!token) {
    return (
      <main className="pa-login-page">
        <form className="pa-login-card" onSubmit={login}>
          <div className="pa-brand-mark">KT</div>
          <p className="pa-eyebrow">KASTURAG TECH</p>
          <h1>Platform Admin</h1>
          <p className="pa-muted">Secure super administrator sign in.</p>
          {error && <div className="pa-alert error">{error}</div>}
          <label>Email address</label>
          <input type="email" value={email} onChange={e=>setEmail(e.target.value)} required />
          <label>Password</label>
          <input type="password" value={password} onChange={e=>setPassword(e.target.value)} required />
          <button className="pa-primary-btn" disabled={loading}>{loading ? 'Signing in...' : 'Sign in securely'}</button>
        </form>
      </main>
    );
  }

  const stats = dashboard?.stats || {};
  const summary = analytics?.summary || {};
  const filteredShops = shops.filter(shop =>
    `${shop.name || ''} ${shop.slug || ''} ${shop.owner_name || ''} ${shop.owner_email || ''}`
      .toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="pa-layout">
      <div
        className={`pa-sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />
      <aside className={`pa-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="pa-sidebar-brand">
          <div className="pa-brand-mark">KT</div>
          <div><strong>Kasturag Tech</strong><small>Universal SaaS Platform</small></div>
          <button
            type="button"
            className="pa-sidebar-close"
            aria-label="Close menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X size={16} />
          </button>
        </div>
        <div className="pa-nav-label">PLATFORM CONTROL</div>
        {NAV.map(([id,icon,label]) => (
          <button
            key={id}
            className={`pa-nav-item ${section===id?'active':''}`}
            onClick={() => { setSection(id); setMobileMenuOpen(false); }}
          >
            <span>{icon}</span>{label}
          </button>
        ))}
        <div className="pa-sidebar-bottom">
          <div className="pa-admin-profile"><div className="pa-avatar">A</div><div><strong>Platform Admin</strong><small>Super Admin</small></div></div>
          <button className="pa-logout-btn" onClick={logout}>↪ Sign out</button>
        </div>
      </aside>

      <main className="pa-main">
        <header className="pa-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="pa-menu-btn"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div>
              <p className="pa-eyebrow">KASTURAG TECH / PLATFORM</p>
              <h1>{NAV.find(x=>x[0]===section)?.[2] || 'Platform Admin'}</h1>
            </div>
          </div>
          <button className="saas-btn" onClick={()=>loadSection(section)} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : undefined} /> Refresh
          </button>
        </header>
        {error && <div className="pa-alert error">{error}</div>}
        {notice && <div className="pa-alert success">{notice}</div>}
        {loading && <div className="pa-loading">Loading data...</div>}

        {section === 'dashboard' && (
          <>
            <div className="pa-welcome">
              <div><h2>Platform overview</h2><p>Monitor tenants, subscriptions, revenue and support operations.</p></div>
              <Status value="active" />
            </div>
            <div className="pa-stats-grid">
              <Stat label="Total Tenants" value={stats.total_shops ?? overview?.total_tenants} />
              <Stat label="Active Tenants" value={stats.active_shops ?? overview?.active_tenants} />
              <Stat label="Suspended Tenants" value={stats.suspended_shops ?? overview?.suspended_tenants} />
              <Stat label="Active Subscriptions" value={stats.active_subscriptions ?? overview?.active_subscriptions} />
              <Stat label="Tenant Users" value={overview?.tenant_users} />
              <Stat label="Total Bookings" value={overview?.total_bookings} />
              <Stat label="Open Support Tickets" value={overview?.open_tickets} />
              <Stat label="Recorded Revenue" value={money(overview?.recorded_revenue_paise)} note="Based on recorded subscription payment IDs" />
              <Stat label="Active Plan Value" value={money(stats.active_plan_value_paise)} note="Current active plan value" />
            </div>
            <section className="pa-panel">
              <PanelTitle title="Platform operations" description="Use the sidebar to manage your SaaS platform." />
              <p className="pa-muted">Tenant administration, subscription plans, payment history, support desk, audit trail, system health and platform configuration are available here.</p>
            </section>
          </>
        )}

        {section === 'shops' && (
          <section className="pa-panel">
            <PanelTitle title="Registered tenants" description="Search tenants and control platform access." count={`${filteredShops.length} tenants`} />
            <input className="pa-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search tenant, slug or owner..." />
            <div className="pa-table-wrap"><table>
              <thead><tr><th>Tenant</th><th>Owner</th><th>Plan</th><th>Subscription</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {filteredShops.map(shop=><tr key={shop.id}>
                  <td><strong>{shop.name}</strong><small className="pa-cell-sub">/{shop.slug}</small></td>
                  <td>{shop.owner_name || '—'}<small className="pa-cell-sub">{shop.owner_email || shop.email || '—'}</small></td>
                  <td>{shop.plan_name || '—'}</td>
                  <td><Status value={shop.subscription_status} /></td>
                  <td><Status value={shop.status} /></td>
                  <td><button className={`pa-action-btn ${shop.status==='suspended'?'activate':'suspend'}`} onClick={()=>changeShopStatus(shop)} disabled={loading}>{shop.status==='suspended'?'Activate':'Suspend'}</button></td>
                </tr>)}
                {!filteredShops.length && <tr><td colSpan="6" className="pa-empty">No tenants found.</td></tr>}
              </tbody>
            </table></div>
          </section>
        )}

        {section === 'subscriptions' && (
          <section className="pa-panel">
            <PanelTitle title="Subscription records" description="Tenant plan, subscription status and billing dates." count={`${subscriptions.length} records`} />
            <div className="pa-table-wrap"><table>
              <thead><tr><th>Tenant</th><th>Plan</th><th>Price</th><th>Status</th><th>Start</th><th>End</th><th>Payment ID</th></tr></thead>
              <tbody>{subscriptions.map(sub=><tr key={sub.id}>
                <td>{sub.shop_name || sub.tenant_name || '—'}</td><td>{sub.plan_name || '—'}</td><td>{money(sub.price_paise)}</td>
                <td><Status value={sub.status}/></td><td>{date(sub.start_at || sub.created_at)}</td><td>{date(sub.end_at)}</td>
                <td className="pa-id-cell">{sub.razorpay_payment_id || '—'}</td>
              </tr>)}
              {!subscriptions.length && <tr><td colSpan="7" className="pa-empty">No subscription records.</td></tr>}</tbody>
            </table></div>
          </section>
        )}

        {section === 'plans' && <PlanManagement token={token} loading={loading} setLoading={setLoading} setError={setError} setNotice={setNotice} />}

        {section === 'analytics' && (
          <>
            <div className="pa-stats-grid">
              <Stat label="Recorded Paid Subscriptions" value={summary.total_paid_subscriptions}/>
              <Stat label="Recorded Revenue" value={money(summary.total_revenue_paise)}/>
              <Stat label="This Month Revenue" value={money(summary.current_month_revenue_paise)}/>
            </div>
            <section className="pa-panel">
              <PanelTitle title="Monthly revenue" description="Recorded subscription payments grouped by month."/>
              <div className="pa-table-wrap"><table><thead><tr><th>Month</th><th>Payments</th><th>Revenue</th></tr></thead>
                <tbody>{(analytics?.monthly||[]).map(item=><tr key={item.month}><td>{item.month}</td><td>{item.payments}</td><td>{money(item.revenue_paise)}</td></tr>)}
                {!analytics?.monthly?.length && <tr><td colSpan="3" className="pa-empty">No payment data available.</td></tr>}</tbody>
              </table></div>
              <p className="pa-footnote">Revenue is calculated from plan prices associated with recorded payment IDs. It is not a bank settlement reconciliation and does not deduct gateway fees or refunds.</p>
            </section>
          </>
        )}

        {section === 'payments' && (
          <section className="pa-panel">
            <PanelTitle title="Subscription payments" description="Gateway payment IDs recorded against subscriptions." count={`${payments.length} records`}/>
            <div className="pa-table-wrap"><table>
              <thead><tr><th>Tenant</th><th>Plan</th><th>Amount</th><th>Payment ID</th><th>Order ID</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>{payments.map(p=><tr key={p.id}>
                <td>{p.shop_name}<small className="pa-cell-sub">/{p.shop_slug}</small></td><td>{p.plan_name}</td><td>{money(p.price_paise)}</td>
                <td className="pa-id-cell">{p.razorpay_payment_id}</td><td className="pa-id-cell">{p.razorpay_order_id || '—'}</td>
                <td>{date(p.paid_at)}</td><td><Status value={p.status}/></td>
              </tr>)}
              {!payments.length && <tr><td colSpan="7" className="pa-empty">No recorded subscription payments.</td></tr>}</tbody>
            </table></div>
            <p className="pa-footnote">This screen is read-only. It does not initiate Razorpay refunds or represent settlement confirmation.</p>
          </section>
        )}

        {section === 'support' && (
          <>
            <section className="pa-panel">
              <PanelTitle title="Create support ticket" description="Record a platform support issue or internal follow-up."/>
              <form className="pa-ticket-form" onSubmit={createTicket}>
                <label>Subject</label><input value={ticket.subject} onChange={e=>setTicket({...ticket,subject:e.target.value})} maxLength="180" required/>
                <label>Contact email (optional)</label><input type="email" value={ticket.contactEmail} onChange={e=>setTicket({...ticket,contactEmail:e.target.value})}/>
                <label>Priority</label><select value={ticket.priority} onChange={e=>setTicket({...ticket,priority:e.target.value})}>
                  <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
                </select>
                <label>Message</label><textarea rows="4" value={ticket.message} onChange={e=>setTicket({...ticket,message:e.target.value})} required/>
                <button className="pa-primary-btn" disabled={loading}>Create ticket</button>
              </form>
            </section>
            <section className="pa-panel">
              <PanelTitle title="Support queue" description="Track and update ticket status." count={`${support.length} tickets`}/>
              <div className="pa-table-wrap"><table><thead><tr><th>Ticket</th><th>Tenant</th><th>Priority</th><th>Status</th><th>Created</th><th>Update</th></tr></thead>
                <tbody>{support.map(item=><tr key={item.id}>
                  <td><strong>{item.subject}</strong><small className="pa-cell-sub">{item.message}</small></td>
                  <td>{item.tenant_name || item.contact_email || 'Platform'}</td><td><Status value={item.priority}/></td><td><Status value={item.status}/></td><td>{date(item.created_at)}</td>
                  <td><select value={item.status} onChange={e=>updateTicket(item,e.target.value)} disabled={loading}>
                    <option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
                  </select></td>
                </tr>)}
                {!support.length && <tr><td colSpan="6" className="pa-empty">No support tickets yet.</td></tr>}</tbody>
              </table></div>
            </section>
          </>
        )}

        {section === 'audit' && (
          <section className="pa-panel">
            <PanelTitle title="Platform audit trail" description="Administrative events recorded by platform modules." count={`${audit.length} events`}/>
            <div className="pa-table-wrap"><table><thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Details</th></tr></thead>
              <tbody>{audit.map(item=><tr key={item.id}>
                <td>{date(item.created_at)}</td><td>{item.admin_name || item.admin_email || item.user_id || 'System'}</td><td><strong>{item.action}</strong></td>
                <td className="pa-audit-details">{JSON.stringify(item.details || {})}</td>
              </tr>)}
              {!audit.length && <tr><td colSpan="4" className="pa-empty">No platform audit events found.</td></tr>}</tbody>
            </table></div>
          </section>
        )}

        {section === 'health' && (
          <section className="pa-panel">
            <PanelTitle title="System health" description="Live database connectivity and API response check."/>
            <div className="pa-stats-grid">
              <Stat label="API" value={health?.api || 'Not checked'}/>
              <Stat label="Database" value={health?.database || 'Not checked'}/>
              <Stat label="Response Time" value={health ? `${health.response_ms} ms` : '—'}/>
              <Stat label="Application Tables" value={health?.application_tables ?? '—'}/>
              <Stat label="Database" value={health?.database_name || '—'}/>
              <Stat label="Last Checked" value={health ? date(health.checked_at) : '—'}/>
            </div>
            {health && <div className="pa-alert success">Database connectivity check passed.</div>}
          </section>
        )}

        {section === 'settings' && (
          <section className="pa-panel">
            <PanelTitle title="Platform configuration" description="Save basic public platform information and maintenance flag."/>
            <div className="pa-settings-form">
              <label>Platform name</label>
              <input value={settings.platform_name ?? ''} onChange={e=>setSettings({...settings,platform_name:e.target.value})}/>
              <label>Support email</label>
              <input type="email" value={settings.support_email ?? ''} onChange={e=>setSettings({...settings,support_email:e.target.value})}/>
              <label>Support phone</label>
              <input value={settings.support_phone ?? ''} onChange={e=>setSettings({...settings,support_phone:e.target.value})}/>
              <label>Announcement</label>
              <textarea rows="3" value={settings.announcement ?? ''} onChange={e=>setSettings({...settings,announcement:e.target.value})}/>
              <label className="pa-toggle-label"><input type="checkbox" checked={Boolean(settings.maintenance_mode)} onChange={e=>setSettings({...settings,maintenance_mode:e.target.checked})}/> Maintenance mode flag</label>
              <button className="pa-primary-btn" onClick={saveSettings} disabled={loading}>Save platform settings</button>
              <p className="pa-footnote">These values are stored as platform configuration. Enabling the maintenance flag does not automatically block customer traffic until a maintenance middleware is separately configured.</p>
            </div>
          </section>
        )}

        <footer className="pa-footer">© {new Date().getFullYear()} Kasturag Tech · Universal SaaS Platform</footer>
      </main>
      <ConfirmDialog
        open={Boolean(confirmShop)}
        title={confirmShop?.nextStatus === 'active' ? 'Activate Tenant' : 'Suspend Tenant'}
        message={
          confirmShop
            ? `Are you sure you want to ${confirmShop.nextStatus === 'active' ? 'activate' : 'suspend'} ${confirmShop.shop.name || 'this tenant'}?`
            : ''
        }
        confirmLabel={confirmShop?.nextStatus === 'active' ? 'Activate' : 'Suspend'}
        variant={confirmShop?.nextStatus === 'active' ? 'primary' : 'danger'}
        loading={loading}
        onConfirm={confirmShopStatusChange}
        onCancel={() => setConfirmShop(null)}
      />
    </div>
  );
}