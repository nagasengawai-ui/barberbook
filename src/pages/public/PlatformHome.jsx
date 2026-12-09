import React, { useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Search, MapPin, Scissors,
  Sparkles, HeartPulse, Dumbbell, GraduationCap, Wrench,
  Store, CalendarCheck, ShieldCheck, Clock3
} from 'lucide-react';
import '@/styles/platform-home.css';

const categories = [
  { value: 'barber', label: 'Barber shops', icon: Scissors, description: 'Haircuts & grooming' },
  { value: 'salon', label: 'Salons & beauty', icon: Sparkles, description: 'Beauty & styling' },
  { value: 'spa', label: 'Spa & wellness', icon: HeartPulse, description: 'Relax & recharge' },
  { value: 'clinic', label: 'Clinics', icon: HeartPulse, description: 'Healthcare services' },
  { value: 'fitness', label: 'Fitness & gyms', icon: Dumbbell, description: 'Fitness & training' },
  { value: 'education', label: 'Education', icon: GraduationCap, description: 'Classes & coaching' },
  { value: 'repair', label: 'Repair services', icon: Wrench, description: 'Repairs & maintenance' },
  { value: 'professional_services', label: 'Professional services', icon: Store, description: 'Expert services' }
];

export default function PlatformHome({ navigate }) {
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');

  const openExplore = (category = '') => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (city.trim()) params.set('city', city.trim());
    if (category) params.set('category', category);
    const query = params.toString();
    navigate(`/explore${query ? `?${query}` : ''}`);
  };

  return (
    <div className="ph-page ph-market-home">
      <header className="ph-header">
        <a className="ph-brand" href="#top" aria-label="Bookier home">
          <img className="ph-brand-image" src="/bookier-logo.svg" alt="Bookier" />
          <span>Bookier<small>DISCOVER & BOOK</small></span>
        </a>

        <nav className="ph-nav" aria-label="Main navigation">
          <a href="#categories">Categories</a>
          <a href="#how-it-works">How it works</a>
          <a href="#business">For businesses</a>
        </nav>

        <div className="ph-header-actions">
          <button className="ph-login" onClick={() => navigate('/owner')}>Business login</button>
          <button className="ph-header-cta" onClick={() => navigate('/owner')}>
            List your business <ArrowUpRight size={16} />
          </button>
        </div>
      </header>

      <main id="top">
        <section className="ph-dual-hero">
          <div className="ph-dual-grid">

            <div className="ph-dual-customer">
              <span className="ph-customer-eyebrow">
                <Sparkles size={15} /> FOR CUSTOMERS
              </span>

              <h1>Find your service.<br /><span>Book your time.</span></h1>

              <p>Discover local businesses, compare services and book appointments with ease.</p>

              <form className="ph-customer-search" onSubmit={event => {
                event.preventDefault();
                openExplore();
              }}>
                <label>
                  <Search size={20} />
                  <input
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder="What service are you looking for?"
                    aria-label="Search service or business"
                  />
                </label>

                <label>
                  <MapPin size={20} />
                  <input
                    value={city}
                    onChange={event => setCity(event.target.value)}
                    placeholder="City or area"
                    aria-label="City or area"
                  />
                </label>

                <button type="submit">
                  Find services <ArrowRight size={17} />
                </button>
              </form>

              <div className="ph-customer-trust">
                <span><ShieldCheck size={16} /> Discover businesses</span>
                <span><CalendarCheck size={16} /> Easy booking</span>
              </div>
            </div>

            <div className="ph-dual-owner">
              <div className="ph-dual-owner-icon">
                <Store size={30} />
              </div>

              <span className="ph-dual-owner-label">FOR SHOP OWNERS</span>

              <h2>Own a business?<br /><span>Grow with Bookier.</span></h2>

              <p>Bring your business online, manage appointments and customers, and make your services easier to discover.</p>

              <div className="ph-dual-owner-benefits">
                <div><CalendarCheck size={19} /><span>Manage appointments</span></div>
                <div><Store size={19} /><span>Showcase your business</span></div>
                <div><ShieldCheck size={19} /><span>Manage your business workspace</span></div>
              </div>

              <div className="ph-dual-owner-actions">
                <button onClick={() => navigate('/owner')}>
                  List your business <ArrowRight size={17} />
                </button>
                <button className="ph-dual-owner-login" onClick={() => navigate('/owner')}>
                  Already registered? Login <ArrowUpRight size={16} />
                </button>
              </div>
            </div>

          </div>
        </section>
        <section className="ph-customer-categories" id="categories">
          <div className="ph-customer-section-heading">
            <div>
              <span className="ph-customer-eyebrow">EXPLORE BY CATEGORY</span>
              <h2>What are you looking for?</h2>
              <p>Choose a category to discover businesses and services.</p>
            </div>
            <button onClick={() => openExplore()}>Explore all <ArrowRight size={16} /></button>
          </div>

          <div className="ph-customer-category-grid">
            {categories.map(({ value, label, icon: Icon, description }) => (
              <button className="ph-customer-category" key={value} onClick={() => openExplore(value)}>
                <span className="ph-category-icon"><Icon size={23} /></span>
                <strong>{label}</strong>
                <small>{description}</small>
                <ArrowUpRight className="ph-category-arrow" size={17} />
              </button>
            ))}
          </div>
        </section>

        <section className="ph-customer-how" id="how-it-works">
          <div className="ph-customer-section-heading">
            <div>
              <span className="ph-customer-eyebrow">SIMPLE AND CONVENIENT</span>
              <h2>Booking made easier.</h2>
              <p>Find a business and take the next step in just a few clicks.</p>
            </div>
          </div>
          <div className="ph-customer-steps">
            <article><span>01</span><Search size={23} /><h3>Discover</h3><p>Search for services and businesses by category or location.</p></article>
            <article><span>02</span><Store size={23} /><h3>Choose</h3><p>Explore business profiles, available services and prices.</p></article>
            <article><span>03</span><CalendarCheck size={23} /><h3>Book</h3><p>Continue to the business booking page and request your appointment.</p></article>
          </div>
        </section>

        <section className="ph-customer-business" id="business">
          <div>
            <span className="ph-customer-eyebrow">FOR BUSINESS OWNERS</span>
            <h2>Run your business.<br /><span>Grow with Bookier.</span></h2>
            <p>Manage appointments, customers, staff and daily operations from one business workspace. Make your services discoverable to customers.</p>
            <div className="ph-business-actions">
              <button onClick={() => navigate('/owner')}>Get started <ArrowRight size={17} /></button>
              <button className="ph-business-login" onClick={() => navigate('/owner')}>Business login <ArrowUpRight size={16} /></button>
            </div>
          </div>
          <div className="ph-business-benefits">
            <div><CalendarCheck size={20} /><span><strong>Appointment management</strong><small>Organise bookings and schedules</small></span></div>
            <div><UsersIcon /><span><strong>Customer management</strong><small>Keep customer details together</small></span></div>
            <div><ShieldCheck size={20} /><span><strong>Business workspace</strong><small>Manage everyday operations</small></span></div>
          </div>
        </section>
      </main>

      <footer className="ph-footer">
        <a className="ph-brand" href="#top">
          <img className="ph-brand-image" src="/bookier-logo.svg" alt="Bookier" />
          <span>Bookier<small>DISCOVER & BOOK</small></span>
        </a>
        <span>© {new Date().getFullYear()} Bookier · A Kasturag Tech product</span>
        <button onClick={() => navigate('/owner')}>Business login <ArrowUpRight size={14} /></button>
      </footer>
    </div>
  );
}

function UsersIcon() {
  return <Store size={20} />;
}
