import React from 'react';
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import ShopHeader from '@/components/shop/ShopHeader.jsx';
import { getHomePresentation } from '@/config/businessPresentations.jsx';
import { money as formatMoney, whatsappUrl } from '@/utils/format';

const money = value => formatMoney(value, { maximumFractionDigits: 0 });

export default function ShopHomePage({ data, slug, navigate }) {
  const shop = data.shop || {};
  const settings = data.settings || {};
  const services = data.services || [];
  const businessProfile = data.businessProfile || {};
  const enhancedProfile = businessProfile.profile_visibility !== false;
  const { selectedType, presentation } = getHomePresentation(
    businessProfile.business_type
  );
  const mapAddress = [
    shop.address || settings.address,
    enhancedProfile ? businessProfile.locality : '',
    enhancedProfile ? businessProfile.city : '',
    enhancedProfile ? businessProfile.state : '',
    enhancedProfile ? businessProfile.postal_code : '',
    enhancedProfile ? businessProfile.country : ''
  ].filter(Boolean).join(', ').trim();

  const name =
    settings.shopName ||
    businessProfile.display_name ||
    shop.name ||
    'BARBERBOOK';

  const description =
    enhancedProfile && businessProfile.description
      ? businessProfile.description
      : (settings.tagline || presentation.tagline);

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
          style={{
            background: enhancedProfile && businessProfile.cover_url
              ? `linear-gradient(90deg, rgba(8,15,30,.88), rgba(8,15,30,.35)), url("${businessProfile.cover_url}") center/cover`
              : presentation.heroBackground
          }}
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

            {enhancedProfile && businessProfile.business_hours && Object.keys(businessProfile.business_hours).length > 0 && (
              <div className="business-public-hours" style={{ display: 'grid', gap: 6, margin: '10px 0' }}>
                {['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(day => {
                  const hours = businessProfile.business_hours[day];
                  if (!hours) return null;
                  return (
                    <div key={day} style={{ display: 'flex', justifyContent: 'space-between', gap: 18, fontSize: 13 }}>
                      <strong>{day.charAt(0).toUpperCase() + day.slice(1)}</strong>
                      <span>{hours.closed ? 'Closed' : `${hours.open || ''} – ${hours.close || ''}`}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {enhancedProfile && businessProfile.business_email && (
              <p><Mail />{businessProfile.business_email}</p>
            )}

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

      {enhancedProfile && (businessProfile.gallery?.length > 0 || businessProfile.instagram_url || businessProfile.facebook_url || businessProfile.youtube_url || businessProfile.linkedin_url) && (
        <section className="section" aria-label="Business photos and social links">
          {businessProfile.gallery?.length > 0 && (
            <>
              <div className="sectionhead"><div><span className="eyebrow">INSIDE OUR BUSINESS</span><h2>Gallery</h2></div></div>
              <div className="services">
                {businessProfile.gallery.slice(0, 12).map((url, index) => (
                  <a className="service" href={url} target="_blank" rel="noopener noreferrer" key={`${url}-${index}`}>
                    <img src={url} alt={`${name} gallery ${index + 1}`} loading="lazy" style={{ width: '100%', height: 190, objectFit: 'cover', borderRadius: 10 }} />
                  </a>
                ))}
              </div>
            </>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 18 }}>
            {[['Instagram', businessProfile.instagram_url], ['Facebook', businessProfile.facebook_url], ['YouTube', businessProfile.youtube_url], ['LinkedIn', businessProfile.linkedin_url]].filter(([, url]) => url).map(([label, url]) => (
              <a className="adminlink" href={url} target="_blank" rel="noopener noreferrer" key={label}>{label} ↗</a>
            ))}
            {businessProfile.website_url && <a className="adminlink" href={businessProfile.website_url} target="_blank" rel="noopener noreferrer">Website ↗</a>}
          </div>
        </section>
      )}

      <footer>
        &#169; {new Date().getFullYear()} {name}
        {' '}&#183; Powered by BarberBook
      </footer>
    </>
  );
}
