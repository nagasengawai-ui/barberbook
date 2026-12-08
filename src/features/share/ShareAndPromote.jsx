import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/config/api';
import {
  Copy,
  Download,
  ExternalLink,
  LoaderCircle,
  MessageCircle,
  QrCode,
  RefreshCw,
  Share2
} from 'lucide-react';
import QRCode from 'qrcode';
import '@/styles/share-promote.css';

export default function ShareAndPromote({ token }) {
  const [shop, setShop] = useState(null);
  const [qrData, setQrData] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const bookingUrl = shop?.slug
    ? `${window.location.origin}/shop/${encodeURIComponent(shop.slug)}`
    : '';

  const loadShop = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const result = await apiRequest('/owner/profile', token);
      const tenant = result?.tenant;

      if (!tenant?.slug) {
        throw new Error(
          'Your shop URL is not available. Please complete your business profile first.'
        );
      }

      setShop({
        name: tenant.name || 'Your Business',
        slug: tenant.slug
      });
    } catch (err) {
      setError(err.message || 'Unable to load your shop details.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadShop();
  }, [loadShop]);

  useEffect(() => {
    let active = true;

    async function generateQR() {
      if (!bookingUrl) {
        setQrData('');
        return;
      }

      try {
        const data = await QRCode.toDataURL(bookingUrl, {
          errorCorrectionLevel: 'H',
          type: 'image/png',
          width: 640,
          margin: 3,
          color: {
            dark: '#111827',
            light: '#FFFFFF'
          }
        });

        if (active) setQrData(data);
      } catch {
        if (active) setError('QR code could not be generated. Please retry.');
      }
    }

    generateQR();

    return () => {
      active = false;
    };
  }, [bookingUrl]);

  async function copyLink() {
    if (!bookingUrl) return;

    try {
      await navigator.clipboard.writeText(bookingUrl);
      setNotice('Booking link copied successfully.');
    } catch {
      setNotice('Clipboard access unavailable. Please copy the link manually.');
    }
  }

  function downloadQR() {
    if (!qrData || !shop) return;

    const anchor = document.createElement('a');
    anchor.href = qrData;
    anchor.download = `${shop.slug}-booking-qr.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setNotice('QR code download started.');
  }

  function shareWhatsApp() {
    if (!bookingUrl || !shop) return;

    const message =
      `Book your appointment at ${shop.name} online:\n${bookingUrl}`;

    const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function shareNative() {
    if (!bookingUrl || !shop) return;

    const shareData = {
      title: `${shop.name} - Online Booking`,
      text: `Book your appointment at ${shop.name}.`,
      url: bookingUrl
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setNotice('Sharing was not completed.');
        }
      }
    } else {
      await copyLink();
    }
  }

  if (loading) {
    return (
      <div className="sp-state">
        <LoaderCircle className="sp-spin" size={24} />
        <p>Loading your shop booking link...</p>
      </div>
    );
  }

  if (error && !shop) {
    return (
      <section className="sp-page">
        <div className="sp-alert sp-alert-error">{error}</div>
        <button className="sp-btn sp-btn-primary" onClick={loadShop}>
          <RefreshCw size={16} /> Retry
        </button>
      </section>
    );
  }

  return (
    <main className="sp-page">
      <header className="sp-heading">
        <div>
          <span className="sp-kicker">GROW YOUR BUSINESS</span>
          <h2>Share & Promote</h2>
          <p>
            Let customers discover your business and book appointments
            directly through your online booking page.
          </p>
        </div>
        <div className="sp-heading-icon">
          <Share2 size={25} />
        </div>
      </header>

      {error && <div className="sp-alert sp-alert-error">{error}</div>}
      {notice && <div className="sp-alert sp-alert-success">{notice}</div>}

      <section className="sp-link-panel">
        <div className="sp-panel-title">
          <div className="sp-icon-box"><ExternalLink size={19} /></div>
          <div>
            <h3>Your public booking page</h3>
            <p>Share this link with customers to receive online bookings.</p>
          </div>
        </div>

        <div className="sp-url-box">
          <span>{bookingUrl}</span>
          <button
            type="button"
            className="sp-btn sp-btn-primary"
            onClick={copyLink}
          >
            <Copy size={16} /> Copy link
          </button>
        </div>

        <div className="sp-actions">
          <a
            className="sp-btn sp-btn-secondary"
            href={bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={16} /> Open booking page
          </a>

          <button
            type="button"
            className="sp-btn sp-btn-whatsapp"
            onClick={shareWhatsApp}
          >
            <MessageCircle size={16} /> Share on WhatsApp
          </button>

          <button
            type="button"
            className="sp-btn sp-btn-secondary"
            onClick={shareNative}
          >
            <Share2 size={16} /> Share
          </button>
        </div>
      </section>

      <section className="sp-qr-layout">
        <div className="sp-qr-panel">
          <div className="sp-panel-title">
            <div className="sp-icon-box"><QrCode size={19} /></div>
            <div>
              <h3>Your booking QR code</h3>
              <p>Customers can scan this code to open your booking page.</p>
            </div>
          </div>

          <div className="sp-qr-preview">
            {qrData ? (
              <img src={qrData} alt={`${shop?.name} booking QR code`} />
            ) : (
              <LoaderCircle className="sp-spin" size={25} />
            )}
          </div>

          <div className="sp-qr-caption">
            <strong>{shop?.name}</strong>
            <span>Scan to book an appointment</span>
          </div>

          <button
            type="button"
            className="sp-btn sp-btn-primary sp-download"
            onClick={downloadQR}
            disabled={!qrData}
          >
            <Download size={17} /> Download QR as PNG
          </button>

          <p className="sp-small-note">
            High-resolution PNG with a white background. Suitable for
            printing, shop displays and digital sharing.
          </p>
        </div>

        <aside className="sp-tips-panel">
          <h3>How to use your QR code</h3>

          <div className="sp-tip">
            <span>01</span>
            <div>
              <strong>Display in your shop</strong>
              <p>Print it and place it at your reception or billing counter.</p>
            </div>
          </div>

          <div className="sp-tip">
            <span>02</span>
            <div>
              <strong>Share on WhatsApp</strong>
              <p>Send your booking link to existing and new customers.</p>
            </div>
          </div>

          <div className="sp-tip">
            <span>03</span>
            <div>
              <strong>Add to social profiles</strong>
              <p>Use the booking link in your Instagram or Facebook bio.</p>
            </div>
          </div>

          <div className="sp-domain-note">
            <strong>Ready for your own domain</strong>
            <p>
              Your booking link uses your active website domain automatically.
              When your business runs on a custom domain, the generated link
              will use that domain too.
            </p>
          </div>
        </aside>
      </section>
    </main>
  );
}