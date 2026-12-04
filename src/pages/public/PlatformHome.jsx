import React from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarCheck,
  Check,
  ChevronRight,
  Clock3,
  CreditCard,
  Globe2,
  MessageCircle,
  Package,
  Scissors,
  ShieldCheck,
  Users,
  Zap,
  Building2,
  ClipboardList,
  TrendingUp
} from 'lucide-react';
import '@/styles/platform-home.css';

const features = [
  {
    icon: CalendarCheck,
    title: 'Appointment booking',
    description: 'Organise appointments, walk-ins, availability and daily schedules from one place.'
  },
  {
    icon: Users,
    title: 'Customer management',
    description: 'Keep customer profiles, visit history, preferences and important notes together.'
  },
  {
    icon: CreditCard,
    title: 'POS & billing',
    description: 'Record sales, invoices, payments and everyday transactions in your business workspace.'
  },
  {
    icon: ShieldCheck,
    title: 'Staff management',
    description: 'Coordinate staff, shifts, attendance, commissions and service responsibilities.'
  },
  {
    icon: Package,
    title: 'Inventory & products',
    description: 'Keep track of products, stock movement and the items your business uses or sells.'
  },
  {
    icon: BarChart3,
    title: 'Reports & analytics',
    description: 'Review business activity, sales, bookings and performance with clear reports.'
  },
  {
    icon: Globe2,
    title: 'Online booking page',
    description: 'Give customers a convenient way to view your services and request appointments online.'
  },
  {
    icon: Building2,
    title: 'Branches & services',
    description: 'Organise business locations, service lists, resources and day-to-day operations.'
  },
  {
    icon: MessageCircle,
    title: 'Customer updates',
    description: 'Keep customers informed with booking-related updates and communication workflows.'
  }
];

const industries = [
  'Barber shops',
  'Hair & beauty salons',
  'Spas & wellness',
  'Clinics & dental',
  'Fitness & gyms',
  'Coaching & education',
  'Consultants',
  'Repair & local services',
  'Pet care',
  'Photography'
];

function DashboardPreview() {
  return (
    <div className="ph-dashboard">
      <div className="ph-dash-top">
        <div className="ph-dash-brand">
          <span className="ph-dash-logo"><img src="/bookier-mark.svg" alt="" /></span>
          <span>Bookier <small>BUSINESS</small></span>
        </div>
        <div className="ph-dash-user">
          <span className="ph-online-dot" />
          Dashboard preview
          <span className="ph-avatar">BB</span>
        </div>
      </div>

      <div className="ph-dash-body">
        <aside className="ph-sidebar">
          <span className="ph-side-active"><BarChart3 size={15} /> Overview</span>
          <span><CalendarCheck size={15} /> Bookings</span>
          <span><Users size={15} /> Customers</span>
          <span><CreditCard size={15} /> Billing</span>
          <span><Package size={15} /> Inventory</span>
          <span><Clock3 size={15} /> Staff</span>
        </aside>

        <div className="ph-dash-main">
          <div className="ph-dash-heading">
            <div>
              <span>BUSINESS OVERVIEW</span>
              <h3>Your business at a glance</h3>
            </div>
            <span className="ph-date">Today <ChevronRight size={13} /></span>
          </div>

          <div className="ph-stat-grid">
            <div className="ph-stat-card">
              <span>Total bookings</span>
              <strong>128</strong>
              <small>Booking overview</small>
            </div>
            <div className="ph-stat-card">
              <span>Sales overview</span>
              <strong>₹24,850</strong>
              <small>Illustrative value</small>
            </div>
            <div className="ph-stat-card">
              <span>Customers</span>
              <strong>86</strong>
              <small>Customer records</small>
            </div>
            <div className="ph-stat-card ph-stat-growth">
              <span>Business activity</span>
              <strong>+18%</strong>
              <small>Illustrative trend</small>
            </div>
          </div>

          <div className="ph-dash-lower">
            <div className="ph-chart-card">
              <div className="ph-chart-title">
                <strong>Booking activity</strong>
                <span>Weekly overview</span>
              </div>
              <div className="ph-chart">
                {[38, 58, 44, 76, 52, 88, 66, 96, 60, 78, 48, 85].map((height, i) => (
                  <span key={i} style={{ height: `${height}%` }} />
                ))}
              </div>
              <div className="ph-chart-days">
                <span>Mon</span><span>Tue</span><span>Wed</span>
                <span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
              </div>
            </div>
            <div className="ph-activity-card">
              <strong>Daily workspace</strong>
              <div><i /> Appointment <small>Booking activity</small></div>
              <div><i /> Payment <small>Sales activity</small></div>
              <div><i /> Customer <small>Profile activity</small></div>
            </div>
          </div>
          <p className="ph-preview-note">Illustrative dashboard preview · Sample figures</p>
        </div>
      </div>
    </div>
  );
}

export default function PlatformHome({ navigate }) {
  return (
    <div className="ph-page">
      <header className="ph-header">
        <a className="ph-brand" href="#top" aria-label="Bookier home">
          <img className="ph-brand-image" src="/bookier-logo.svg" alt="Bookier" />
          <span>Bookier<small>BUSINESS MANAGEMENT</small></span>
        </a>

        <nav className="ph-nav" aria-label="Main navigation">
          <a href="#features">Features</a>
          <a href="#industries">Industries</a>
          <a href="#how-it-works">How it works</a>
        </nav>

        <div className="ph-header-actions">
          <button className="ph-login" onClick={() => navigate('/owner')}>Login</button>
          <button className="ph-header-cta" onClick={() => navigate('/owner')}>
            Get started <ArrowUpRight size={16} />
          </button>
        </div>
      </header>

      <main id="top">
        <section className="ph-hero">
          <div className="ph-hero-glow" />
          <div className="ph-hero-content">
            <div className="ph-kicker">
              <CalendarCheck size={14} /> THE EVERYDAY BUSINESS WORKSPACE
            </div>

            <h1>
              One place to run
              <br />
              <span>your entire business.</span>
            </h1>

            <p className="ph-hero-description">
              Bring bookings, customers, billing, staff and daily operations together.
              Bookier helps service businesses stay organised from one connected workspace.
            </p>

            <div className="ph-hero-actions">
              <button className="ph-primary" onClick={() => navigate('/owner')}>
                Get started with Bookier <ArrowRight size={17} />
              </button>
              <a className="ph-secondary" href="#features">
                Explore features <ChevronRight size={17} />
              </a>
            </div>

            <div className="ph-trust-points">
              <span><Check size={15} /> Online booking</span>
              <span><Check size={15} /> Daily operations</span>
              <span><Check size={15} /> One workspace</span>
            </div>
          </div>

          <div className="ph-hero-visual">
            <div className="ph-visual-orbit ph-orbit-one" />
            <div className="ph-visual-orbit ph-orbit-two" />
            <DashboardPreview />
            <div className="ph-floating-card ph-float-booking">
              <span className="ph-float-icon"><CalendarCheck size={17} /></span>
              <span><strong>Booking management</strong><small>Appointments in one place</small></span>
              <Check size={17} className="ph-float-check" />
            </div>
            <div className="ph-floating-card ph-float-payment">
              <span className="ph-float-icon"><CreditCard size={17} /></span>
              <span><strong>POS & billing</strong><small>Keep sales organised</small></span>
            </div>
          </div>
        </section>

        <section className="ph-metrics" aria-label="Platform highlights">
          <div><strong>01</strong><span>Bookings & appointments</span></div>
          <div><strong>02</strong><span>Customers & relationships</span></div>
          <div><strong>03</strong><span>Billing & operations</span></div>
          <div><strong>04</strong><span>Reports & insights</span></div>
        </section>

        <section className="ph-section" id="features">
          <div className="ph-section-heading">
            <span className="ph-kicker">EVERYTHING IN ONE WORKSPACE</span>
            <h2>Less tool switching.<br /><span>More business control.</span></h2>
            <p>Manage the everyday work behind your service business without jumping between disconnected tools.</p>
          </div>

          <div className="ph-feature-grid">
            {features.map(({ icon: Icon, title, description }, index) => (
              <article className="ph-feature-card" key={title}>
                <div className="ph-feature-icon"><Icon size={21} /></div>
                <span className="ph-feature-number">{String(index + 1).padStart(2, '0')}</span>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="ph-feature-line" />
              </article>
            ))}
          </div>
        </section>

        <section className="ph-industries" id="industries">
          <div className="ph-industry-copy">
            <span className="ph-kicker">MADE FOR SERVICE BUSINESSES</span>
            <h2>Different businesses.<br /><span>One flexible platform.</span></h2>
            <p>From appointment-led businesses to teams managing multiple services, set up Bookier around your day-to-day workflow.</p>
            <button className="ph-text-link" onClick={() => navigate('/owner')}>
              Set up your business <ArrowRight size={17} />
            </button>
          </div>

          <div className="ph-industry-grid">
            {industries.map((industry, index) => (
              <div className="ph-industry-item" key={industry}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <strong>{industry}</strong>
                <ArrowUpRight size={16} />
              </div>
            ))}
          </div>
        </section>

        <section className="ph-workflow" id="how-it-works">
          <div className="ph-section-heading">
            <span className="ph-kicker">A SIMPLE DAILY WORKFLOW</span>
            <h2>Book. Manage.<br /><span>Grow with clarity.</span></h2>
            <p>Start with the essentials, then organise more of your operations as your business grows.</p>
          </div>
          <div className="ph-steps">
            <article>
              <span>01</span><Globe2 size={24} />
              <h3>Set up your business</h3>
              <p>Add your business profile, category, services, staff and operating details.</p>
            </article>
            <article>
              <span>02</span><ClipboardList size={24} />
              <h3>Manage daily work</h3>
              <p>Handle appointments, customer records, billing and team operations.</p>
            </article>
            <article>
              <span>03</span><TrendingUp size={24} />
              <h3>Understand performance</h3>
              <p>Use business reports to review activity and make informed decisions.</p>
            </article>
          </div>
        </section>

        <section className="ph-final-cta">
          <div>
            <span className="ph-kicker">BRING YOUR BUSINESS TOGETHER</span>
            <h2>Ready for a more organised workday?</h2>
            <p>Explore Bookier and bring your business operations into one workspace.</p>
          </div>
          <button className="ph-primary" onClick={() => navigate('/owner')}>
            Open Bookier <ArrowRight size={17} />
          </button>
        </section>
      </main>

      <footer className="ph-footer">
        <a className="ph-brand" href="#top">
          <img className="ph-brand-image" src="/bookier-logo.svg" alt="Bookier" />
          <span>Bookier<small>BUSINESS MANAGEMENT</small></span>
        </a>
        <span>© {new Date().getFullYear()} Bookier · A Kasturag Tech product</span>
        <button onClick={() => navigate('/owner')}>Owner login <ArrowUpRight size={14} /></button>
      </footer>
    </div>
  );
}
