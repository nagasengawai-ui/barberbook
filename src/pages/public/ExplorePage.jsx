import React, { useEffect, useState } from 'react';
import { Search, MapPin, ArrowUpRight, ArrowRight, Star, Store, SlidersHorizontal, RefreshCw } from 'lucide-react';
import { publicApi } from '@/config/api';
import '@/styles/marketplace.css';

const categories = [
  { value: '', label: 'All businesses' },
  { value: 'barber', label: 'Barber shops' },
  { value: 'salon', label: 'Salons & beauty' },
  { value: 'spa', label: 'Spa & wellness' },
  { value: 'clinic', label: 'Clinics' },
  { value: 'dental', label: 'Dental care' },
  { value: 'fitness', label: 'Fitness & gyms' },
  { value: 'education', label: 'Education' },
  { value: 'professional_services', label: 'Professional services' },
  { value: 'repair', label: 'Repair services' },
  { value: 'other_services', label: 'Other services' }
];

function formatPrice(price) {
  if (price === null || price === undefined || price === '') return null;
  const number = Number(price);
  if (!Number.isFinite(number)) return null;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(number);
}

function getBusinessName(business) {
  return business.display_name || business.name || 'Business';
}

function getInitials(name) {
  return String(name || 'B')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();
}

function getCategoryName(business) {
  const value = String(business.business_type || business.industry || '')
    .toLowerCase()
    .replace(/-/g, '_');

  const match = categories.find(item => item.value === value);
  if (match) return match.label;

  return value
    ? value.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())
    : 'Service business';
}

function BusinessCard({ business, navigate }) {
  const name = getBusinessName(business);
  const location = [business.city, business.state, business.country]
    .filter(Boolean)
    .join(', ');

  const price = formatPrice(business.starting_price);
  const ownerName = business.owner_name || '';
  const ownerAvatar = business.owner_avatar_url || '';
  const ownerDesignation = business.owner_designation || '';

  const reviewCount = Number(business.review_count || 0);
  const averageRating = Number(business.average_rating);
  const hasRating =
    reviewCount > 0 &&
    Number.isFinite(averageRating) &&
    averageRating >= 1 &&
    averageRating <= 5;

  const serviceCount = Number(business.service_count || 0);

  const openBusiness = () => {
    navigate(`/shop/${encodeURIComponent(business.slug)}`);
  };

  return (
    <article
      className="mk-business-card"
      role="link"
      tabIndex={0}
      aria-label={`View ${name}`}
      onClick={openBusiness}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openBusiness();
        }
      }}
    >
      <div className="mk-card-visual">
        {business.cover_url ? (
          <img
            className="mk-card-cover"
            src={business.cover_url}
            alt={`${name} cover`}
            loading="lazy"
          />
        ) : (
          <div className="mk-card-placeholder">
            <span>{getInitials(name)}</span>
          </div>
        )}

        <div className="mk-card-cover-overlay" />

        <span className="mk-category-tag">
          {getCategoryName(business)}
        </span>

        {business.logo_url && (
          <img
            className="mk-card-logo"
            src={business.logo_url}
            alt={`${name} logo`}
            loading="lazy"
          />
        )}

        {hasRating && (
          <span className="mk-cover-rating">
            <Star size={13} fill="currentColor" />
            {averageRating.toFixed(1)}
          </span>
        )}
      </div>

      <div className="mk-card-content">
        <div className="mk-card-title-row">
          <h3>{name}</h3>
          <span className="mk-card-open-icon">
            <ArrowUpRight size={18} />
          </span>
        </div>

        <div className="mk-card-location">
          <MapPin size={14} />
          <span>{location || business.address || 'Location not added'}</span>
        </div>

        {hasRating && (
          <div className="mk-card-rating">
            <Star size={14} fill="currentColor" />
            <strong>{averageRating.toFixed(1)}</strong>
            <span>({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})</span>
          </div>
        )}

        {ownerName && (
          <div className="mk-owner-row">
            {ownerAvatar ? (
              <img
                className="mk-owner-avatar"
                src={ownerAvatar}
                alt={ownerName}
                loading="lazy"
              />
            ) : (
              <span className="mk-owner-avatar mk-owner-initials">
                {getInitials(ownerName)}
              </span>
            )}

            <span className="mk-owner-details">
              <strong>{ownerName}</strong>
              {ownerDesignation && (
                <small>{ownerDesignation}</small>
              )}
            </span>
          </div>
        )}

        {business.description && (
          <p className="mk-card-description">
            {business.description}
          </p>
        )}

        <div className="mk-card-footer">
          <div className="mk-card-service-info">
            <strong>{serviceCount}</strong>
            <span>{serviceCount === 1 ? 'Service' : 'Services'}</span>
          </div>

          <div className="mk-card-price">
            <small>{price ? 'Starting from' : 'Explore services'}</small>
            <strong>{price || 'View prices'}</strong>
          </div>

          <span className="mk-card-cta" aria-hidden="true">
            <ArrowRight size={17} />
          </span>
        </div>
      </div>
    </article>
  );
}
export default function ExplorePage({ navigate }) {
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('q') || '');
  const [category, setCategory] = useState(() => new URLSearchParams(window.location.search).get('category') || '');
  const [city, setCity] = useState(() => new URLSearchParams(window.location.search).get('city') || '');
  const [businesses, setBusinesses] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
    hasNextPage: false
  });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      setBusinesses([]);

      const params = new URLSearchParams({
        page: '1',
        limit: '24',
        sort: 'name'
      });

      if (search.trim()) params.set('q', search.trim());
      if (category) params.set('category', category);
      if (city.trim()) params.set('city', city.trim());

      try {
        const result = await publicApi(
          `/api/marketplace/businesses?${params.toString()}`
        );

        if (!active) return;

        const rows = Array.isArray(result)
          ? result
          : result.businesses ||
            result.data?.businesses ||
            result.data ||
            [];

        setBusinesses(Array.isArray(rows) ? rows : []);

        setPagination(
          result.pagination ||
          result.data?.pagination || {
            page: 1,
            total: rows.length,
            totalPages: 1,
            hasNextPage: false
          }
        );
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Unable to load businesses.');
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, category, city, refreshKey]);

  const loadMore = async () => {
    if (loadingMore || !pagination.hasNextPage) return;

    setLoadingMore(true);
    setError('');

    const nextPage = Number(pagination.page || 1) + 1;
    const params = new URLSearchParams({
      page: String(nextPage),
      limit: '24',
      sort: 'name'
    });

    if (search.trim()) params.set('q', search.trim());
    if (category) params.set('category', category);
    if (city.trim()) params.set('city', city.trim());

    try {
      const result = await publicApi(
        `/api/marketplace/businesses?${params.toString()}`
      );

      const rows = Array.isArray(result)
        ? result
        : result.businesses ||
          result.data?.businesses ||
          result.data ||
          [];

      setBusinesses(previous => [
        ...previous,
        ...(Array.isArray(rows) ? rows : [])
      ]);

      if (result.pagination || result.data?.pagination) {
        setPagination(result.pagination || result.data.pagination);
      } else {
        setPagination(previous => ({
          ...previous,
          page: nextPage,
          hasNextPage: false
        }));
      }
    } catch (err) {
      setError(err.message || 'Unable to load more businesses.');
    } finally {
      setLoadingMore(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setCategory('');
    setCity('');
  };

  return (
    <main className="mk-page">
      <header className="mk-header">
        <button className="mk-brand" onClick={() => navigate('/')}>
          <span className="mk-brand-icon">B</span>
          <span>Bookier <small>EXPLORE</small></span>
        </button>

        <nav className="mk-header-actions">
          <button className="mk-owner-link" onClick={() => navigate('/owner')}>
            Business login
          </button>
          <button className="mk-list-button" onClick={() => navigate('/owner')}>
            List your business <ArrowUpRight size={16} />
          </button>
        </nav>
      </header>

      <section className="mk-hero">
        <div className="mk-hero-inner">
          <span className="mk-eyebrow">
            <Store size={15} /> DISCOVER LOCAL BUSINESSES
          </span>

          <h1>Find the right service.<br />
            <span>Book it your way.</span>
          </h1>

          <p>
            Discover businesses, explore their services and find the right
            place for your next appointment.
          </p>

          <div className="mk-search-panel">
            <label className="mk-search-field">
              <Search size={19} />
              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search business or service..."
                aria-label="Search businesses"
              />
            </label>

            <label className="mk-search-field mk-city-field">
              <MapPin size={19} />
              <input
                value={city}
                onChange={event => setCity(event.target.value)}
                placeholder="Enter city..."
                aria-label="Filter by city"
              />
            </label>

            <button
              className="mk-search-button"
              onClick={() => setRefreshKey(value => value + 1)}
            >
              Search <Search size={17} />
            </button>
          </div>
        </div>
      </section>

      <section className="mk-results">
        <div className="mk-results-heading">
          <div>
            <span className="mk-eyebrow">EXPLORE THE DIRECTORY</span>
            <h2>Businesses near your search</h2>
            <p>
              {loading
                ? 'Finding businesses...'
                : `${pagination.total ?? businesses.length} businesses found`}
            </p>
          </div>
          <span className="mk-results-icon"><SlidersHorizontal size={20} /></span>
        </div>

        <div className="mk-filters">
          <label>
            <span>Category</span>
            <select
              value={category}
              onChange={event => setCategory(event.target.value)}
            >
              {categories.map(item => (
                <option value={item.value} key={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <button className="mk-clear-button" onClick={clearFilters}>
            Clear filters
          </button>
        </div>

        {error && (
          <div className="mk-error">
            <p>{error}</p>
            <button onClick={() => setRefreshKey(value => value + 1)}>
              <RefreshCw size={15} /> Try again
            </button>
          </div>
        )}

        {loading ? (
          <div className="mk-loading">
            <span className="mk-spinner" />
            <p>Discovering businesses...</p>
          </div>
        ) : businesses.length > 0 ? (
          <>
            <div className="mk-business-grid">
              {businesses.map((business, index) => (
                <BusinessCard
                  key={business.id || business.slug || index}
                  business={business}
                  navigate={navigate}
                />
              ))}
            </div>

            {pagination.hasNextPage && (
              <div className="mk-load-more-wrap">
                <button
                  className="mk-load-more"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Loading...' : 'Load more businesses'}
                </button>
              </div>
            )}
          </>
        ) : (
          !error && (
            <div className="mk-empty">
              <span><Store size={28} /></span>
              <h3>No businesses found</h3>
              <p>Try another search term, category or city.</p>
              <button onClick={clearFilters}>Clear filters</button>
            </div>
          )
        )}
      </section>

      <footer className="mk-footer">
        <button className="mk-footer-brand" onClick={() => navigate('/')}>
          Bookier
        </button>
        <span>Discover services. Connect with businesses.</span>
        <span>A Kasturag Tech product</span>
      </footer>
    </main>
  );
}
