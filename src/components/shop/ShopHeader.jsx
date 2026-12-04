import React from 'react';

export default function ShopHeader({ shop, settings, slug, navigate, presentation = {} }) {
  const name = settings.shopName || shop.name || 'BARBERBOOK';
  const logo = settings.logoImage || shop.logo_url;
  const categoryLabel = presentation.label || 'BOOKING';
  const categoryIcon = presentation.icon || '\u2702\uFE0F';
  const actionLabel = presentation.actionLabel || 'Book appointment';

  return (
    <header>
      <button
        className="brand"
        onClick={() => navigate(`/shop/${slug}`)}
      >
        {logo ? (
          <img
            className="brandlogo"
            src={logo}
            alt={`${name} logo`}
          />
        ) : (
          <span className="brandicon">
            <span>{categoryIcon}</span>
          </span>
        )}

        <span>
          {name}
          <small>{categoryLabel} &#183; ONLINE BOOKING</small>
        </span>
      </button>

      <nav>
        <a href="#services">Services</a>
        <a href="#visit">Contact</a>

        <button
          className="btn"
          onClick={() => navigate(`/shop/${slug}/book`)}
        >
          {actionLabel} &#8594;
        </button>
      </nav>
    </header>
  );
}
