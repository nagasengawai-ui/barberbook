import React, { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { publicApi as api } from '@/config/api';
import BookingPage from '@/pages/public/BookingPage.jsx';
import PlatformHome from '@/pages/public/PlatformHome.jsx';
import ReceiptPage from '@/pages/public/ReceiptPage.jsx';
import BookingTrackingPage from '@/pages/public/BookingTrackingPage.jsx';
import ShopHomePage from '@/pages/public/ShopHomePage.jsx';
import ExplorePage from '@/pages/public/ExplorePage.jsx';
import QueueJoinPage from '@/pages/public/QueueJoinPage.jsx';
import '@/styles/style.css';

const DEFAULT_SHOP_SLUG = import.meta.env.VITE_DEFAULT_SHOP_SLUG || '';

export default function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [shopData, setShopData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [shopError, setShopError] = useState('');

  useEffect(() => {
    const handlePopState = () => {
      setPath(window.location.pathname);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = nextPath => {
    if (nextPath.startsWith('/owner') || nextPath.startsWith('/platform')) {
      window.location.assign(nextPath);
      return;
    }

    window.history.pushState({}, '', nextPath);
    setPath(window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const slug = useMemo(() => {
    const match = path.match(/^\/shop\/([^/]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  }, [path]);

  const isReceipt = path.startsWith('/receipt/');
  const bookingTrackMatch = path.match(/^\/booking\/track\/([a-f0-9]{64})$/i);
  const queueTrackMatch = path.match(/^\/queue\/track\/([a-f0-9]{64})$/i);
  const queueJoinMatch = path.match(/^\/queue\/([^/]+)\/?$/);

  useEffect(() => {
    if (isReceipt) {
      setLoading(false);
      return;
    }

    if (!path.startsWith('/shop/')) {
      setShopData(null);
      setShopError('');
      setLoading(false);
      return;
    }

    if (!slug) {
      setShopData(null);
      setShopError('Shop URL is missing. Open /shop/your-shop-slug.');
      setLoading(false);
      return;
    }

    let active = true;

    setLoading(true);
    setShopError('');

    api(`/api/public/${encodeURIComponent(slug)}`)
      .then(data => {
        if (!active) return;
        setShopData(data);
        sessionStorage.setItem('bb_last_shop_slug', slug);
      })
      .catch(error => {
        if (!active) return;
        setShopData(null);
        setShopError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, isReceipt, path]);

  if (isReceipt) {
    return (
      <ReceiptPage
        trackingToken={decodeURIComponent(path.split('/').pop())}
        slug={sessionStorage.getItem('bb_last_shop_slug') || DEFAULT_SHOP_SLUG}
        navigate={navigate}
      />
    );
  }

  if (bookingTrackMatch) return <BookingTrackingPage trackingToken={bookingTrackMatch[1]} />;

  if (queueTrackMatch) return <QueueJoinPage trackingToken={queueTrackMatch[1]} />;
  if (queueJoinMatch) return <QueueJoinPage slug={decodeURIComponent(queueJoinMatch[1])} />;

  if (path === '/') {
    return <PlatformHome navigate={navigate} />;
  }

  if (path === '/explore' || path === '/explore/') {
    return <ExplorePage navigate={navigate} />;
  }

  if (loading) {
    return (
      <div className="formwrap">
        <Loader2 className="spin" />
        <p>Loading shop...</p>
      </div>
    );
  }

  if (shopError || !shopData) {
    return (
      <main className="formwrap">
        <div className="success">
          <span className="eyebrow">BARBERBOOK</span>
          <h1>Shop <i>unavailable.</i></h1>
          <p>{shopError || 'Shop could not be loaded.'}</p>
        </div>
      </main>
    );
  }

  if (path.endsWith('/book')) {
    return <BookingPage data={shopData} slug={slug} navigate={navigate} />;
  }

  return <ShopHomePage data={shopData} slug={slug} navigate={navigate} />;
}
