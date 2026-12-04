import React from 'react';
import { Clock, MapPin, MessageCircle, Phone } from 'lucide-react';
import ShopHeader from '@/components/shop/ShopHeader.jsx';
import { getHomePresentation } from '@/config/businessPresentations.jsx';
import { money as formatMoney, whatsappUrl } from '@/utils/format';

const money = value => formatMoney(value, { maximumFractionDigits: 0 });

export default function ShopHomePage({ data, slug, navigate }) {
  const shop = data.shop || {};
  const settings = data.settings || {};
  const services = data.services || [];
  const mapAddress = String(shop.address || settings.address || '').trim();
  const businessProfile = data.businessProfile || {};

  const { selectedType, presentation } = getHomePresentation(
    businessProfile.business_type
  );

  const name =
    settings.shopName ||
    businessProfile.display_name ||
    shop.name ||
    'BARBERBOOK';

  const description =
    businessProfile.description ||
    settings.tagline ||
    presentation.tagline;

  const phone =
    settings.whatsapp ||
    settings.phone ||
    shop.phone;

  return (
    <>
      <ShopHeader
        shop={shop}
        settings={settings}
        slug={slug}
        navigate={navigate}
        presentation={presentation}
      />

      <main className={`industry-home industry-${selectedType}`}>
        <section
          className="hero"
          style={{ background: presentation.heroBackground }}
        >
          <div className="hero-copy">
            <span
              className="eyebrow"
              style={{ color: presentation.accent }}
            >
              {presentation.eyebrow}
            </span>

            <div
              className="business-name"
              style={{
                color: '#ffffff',
                fontSize: 'clamp(24px, 4vw, 42px)',
                fontWeight: 800,
                lineHeight: 1.15,
                margin: '14px 0'
              }}
            >
              {name}
            </div>

            <h1>
              {presentation.headline}
              <br />
              <i>{presentation.secondLine}</i>
            </h1>

            <p>{description}</p>

            <button
              className="btn gold"
              onClick={() => navigate(`/shop/${slug}/book`)}
            >
              {presentation.actionLabel} &#8594;
            </button>

            <div className="hero-proof">
              <span>&#10003; Easy online booking</span>
              <span>&#10003; Clear service details</span>
              <span>&#10003; Convenient appointments</span>
            </div>
          </div>

          <div
            className="hero-art"
            style={{
              background: 'rgba(255,255,255,0.08)',
              borderRadius: '24px'
            }}
          >
            <div
              className="art-circle"
              style={{
                color: presentation.accent,
                fontSize: 'clamp(64px, 10vw, 120px)'
              }}
            >
              {presentation.artIcon}
            </div>

            <div className="art-caption">
              {presentation.artTitle}
              <br />
              {presentation.artSubtitle}
            </div>
          </div>
        </section>

        <section className="section" id="services">
          <div className="sectionhead">
            <div>
              <span className="eyebrow">
                {presentation.serviceEyebrow}
              </span>

              <h2>{presentation.serviceHeading}</h2>
            </div>

            <p>Clear details. Easy booking.</p>
          </div>

          <div className="services">
            {services.map(service => (
              <article
                className="service"
                key={service.id}
              >
                <span className="service-tag">
                  {service.category || presentation.serviceLabel}
                </span>

                <h3>{service.name}</h3>

                <p>
                  {service.description ||
                    presentation.serviceDescription}
                </p>

                <div className="servicefoot">
                  <b>{money(service.price)}</b>

                  <span>
                    <Clock size={15} />
                    {service.duration || 30} min
                  </span>
                </div>

                <button
                  onClick={() => navigate(`/shop/${slug}/book`)}
                >
                  Book this service &#8594;
                </button>
              </article>
            ))}
          </div>

          {!services.length && (
            <p>{presentation.emptyMessage}</p>
          )}
        </section>

        <section className="visit" id="visit">
          <div>
            <span className="eyebrow">
              {presentation.visitEyebrow}
            </span>

            <h2>{presentation.visitHeading}</h2>
          </div>

          <div className="visitdetails">
            {mapAddress && (
              <>
                <p>
                  <MapPin />
                  {mapAddress}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '8px 0 18px' }}>
                  <a
                    className="adminlink"
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapAddress)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MapPin size={16} />
                    View on Google Maps
                  </a>

                  <a
                    className="btn gold"
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapAddress)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Get Directions &#8599;
                  </a>
                </div>
              </>
            )}

            <p>
              <Clock />
              {settings.openingHours || 'Opening hours'}
            </p>

            <p>
              <Phone />
              {settings.phone ||
                shop.phone ||
                'Contact number'}
            </p>

            <button
              className="btn gold"
              onClick={() => navigate(`/shop/${slug}/book`)}
            >
              {presentation.actionLabel} &#8594;
            </button>

            {phone && (
              <a
                className="adminlink"
                href={whatsappUrl(
                  phone,
                  `Hello ${name}, I would like to know more about your services.`
                )}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={16} />
                WhatsApp
              </a>
            )}
          </div>
        </section>
      </main>

      <footer>
        &#169; {new Date().getFullYear()} {name}
        {' '}&#183; Powered by BarberBook
      </footer>
    </>
  );
}
