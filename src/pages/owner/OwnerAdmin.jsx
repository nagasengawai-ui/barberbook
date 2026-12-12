import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  CalendarPlus,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  QrCode,
  Receipt,
  RefreshCw,
  Scissors,
  Settings,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
  Clock,
} from 'lucide-react';
import { apiRequest as request } from '@/config/api';
import { getRows } from '@/utils/format';
import { loadRazorpay } from '@/utils/razorpay';
import ConfirmDialog from '@/components/ui/ConfirmDialog.jsx';
import ToastRegion from '@/components/ui/ToastRegion.jsx';
import OwnerAdvanced from '@/features/advanced/OwnerAdvanced.jsx';
import CustomerIntelligence from '@/features/customers/CustomerIntelligence.jsx';
import FinanceCenter from '@/features/finance/FinanceCenter.jsx';
import GrowthCenter from '@/features/growth/GrowthCenter.jsx';
import ShareAndPromote from '@/features/share/ShareAndPromote.jsx';
import LoyaltyRewards from '@/features/loyalty/LoyaltyRewards.jsx';
import BookingNotifications from '@/features/notifications/BookingNotifications.jsx';
import OwnerOperations from '@/features/operations/OwnerOperations.jsx';
import StaffAdvanced from '@/features/staff/StaffAdvanced.jsx';
import UniversalBusiness from '@/features/universal/UniversalBusiness.jsx';
import SmartQueue from '@/features/queue/SmartQueue.jsx';
import OwnerProfileManager from '@/features/business-profile/OwnerProfileManager.jsx';
import OwnerAuth from './components/OwnerAuth.jsx';
import OwnerBookings from './components/OwnerBookings.jsx';
import OwnerCatalog from './components/OwnerCatalog.jsx';
import OwnerDashboard from './components/OwnerDashboard.jsx';
import OwnerOnboarding from './components/OwnerOnboarding.jsx';
import OwnerSettings from './components/OwnerSettings.jsx';
import OwnerSubscription from './components/OwnerSubscription.jsx';
import '@/styles/owner-admin.css';
import '@/styles/universal-business.css';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'bookings', label: 'Bookings', icon: Calendar },
      { id: 'calendar', label: 'Calendar', icon: Clock },
      { id: 'walkins', label: 'Walk-ins', icon: CalendarPlus },
      { id: 'queue', label: 'Smart Queue', icon: Users },
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'customer-intelligence', label: 'Intelligence', icon: Sparkles },
    ],
  },
  {
    label: 'Operations & Team',
    items: [
      { id: 'staff', label: 'Staff & HR', icon: UserCheck },
      { id: 'pos', label: 'POS & Billing', icon: Receipt },
      { id: 'inventory', label: 'Inventory', icon: Package },
      { id: 'memberships', label: 'Memberships', icon: CreditCard },
      { id: 'expenses', label: 'Expenses', icon: Wallet },
      { id: 'reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Growth & Engagement',
    items: [
      { id: 'growth', label: 'Growth Center', icon: TrendingUp },
      { id: 'share-promote', label: 'Share & Promote', icon: QrCode },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'loyalty-rewards', label: 'Loyalty Rewards', icon: Award },
    ],
  },
  {
    label: 'Catalog & Settings',
    items: [
      { id: 'services', label: 'Services', icon: Scissors },
      { id: 'addons', label: 'Add-ons', icon: PlusCircle },
      { id: 'business', label: 'Business Setup', icon: Briefcase },
      { id: 'profile', label: 'Owner & Business Profile', icon: UserCheck },
      { id: 'subscription', label: 'Subscription', icon: CreditCard },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export default function OwnerAdmin() {
  const [token, setToken] = useState(() => sessionStorage.getItem('owner_token') || '');
  const [publicBookingUrl, setPublicBookingUrl] = useState('');

  useEffect(() => {
    let active = true;

    if (!token) {
      setPublicBookingUrl('');
      return () => {
        active = false;
      };
    }

    request('/owner/profile', token)
      .then((profile) => {
        const slug = profile?.tenant?.slug;

        if (active && slug) {
          setPublicBookingUrl(
            `${window.location.origin}/shop/${encodeURIComponent(slug)}`
          );
        } else if (active) {
          setPublicBookingUrl('');
        }
      })
      .catch(() => {
        if (active) setPublicBookingUrl('');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registerMode, setRegisterMode] = useState(false);
  const [shopNameInput, setShopNameInput] = useState('');
  const [accountTypeInput, setAccountTypeInput] = useState('business');
  const [businessTypeInput, setBusinessTypeInput] = useState('');
  const [ownerNameInput, setOwnerNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [user, setUser] = useState(null);
  const [isNewRegistration, setIsNewRegistration] = useState(false);

  const [dashboard, setDashboard] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [services, setServices] = useState([]);
  const [addons, setAddons] = useState([]);
  const [settings, setSettings] = useState({});
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);

  const [section, setSection] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  const [serviceName, setServiceName] = useState('');
  const [servicePrice, setServicePrice] = useState('');
  const [addonName, setAddonName] = useState('');
  const [addonPrice, setAddonPrice] = useState('');
  const [editing, setEditing] = useState(null);

  const [forgotMode, setForgotMode] = useState(false);
  const [resetToken, setResetToken] = useState(
    () => new URLSearchParams(window.location.search).get('resetToken') || ''
  );
  const [resetPassword, setResetPassword] = useState('');
  const [passwordResetMessage, setPasswordResetMessage] = useState('');

  const [clockLabel, setClockLabel] = useState(() =>
    new Date().toLocaleString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockLabel(
        new Date().toLocaleString('en-IN', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const pushToast = useCallback((message, type = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const logout = () => {
    sessionStorage.removeItem('owner_token');
    setToken('');
    setUser(null);
    setDashboard(null);
    setBookings([]);
    setServices([]);
    setAddons([]);
    setSettings({});
    setSubscription(null);
    setPlans([]);
    setEditing(null);
    setError('');
    setNotice('');
  };

  const load = useCallback(async (page = section) => {
    if (!token) return;

    setLoading(true);
    setError('');
    setNotice('');

    try {
      if (page === 'dashboard') {
        const [dashboardData, servicesData] = await Promise.all([
          request('/admin/dashboard', token),
          request('/admin/services', token),
        ]);
        setDashboard(dashboardData);
        setServices(getRows(servicesData, 'services'));
      } else if (page === 'bookings') {
        const data = await request('/admin/bookings', token);
        setBookings(getRows(data, 'bookings'));
      } else if (page === 'services') {
        const data = await request('/admin/services', token);
        setServices(getRows(data, 'services'));
      } else if (page === 'addons') {
        const data = await request('/admin/addons', token);
        setAddons(getRows(data, 'addons'));
      } else if (page === 'settings') {
        const data = await request('/admin/settings', token);
        setSettings(data.settings || data || {});
      } else if (page === 'subscription') {
        const [accountData, plansData] = await Promise.all([
          request('/auth/me', token),
          request('/plans', token),
        ]);
        setSubscription(accountData.subscription || null);
        setPlans(getRows(plansData, 'plans'));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, section]);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    request('/auth/me', token)
      .then(async (data) => {
        if (cancelled) return;

        const currentUser = data.user || data;
        if (!['owner', 'manager'].includes(currentUser.role)) {
          throw new Error('This account does not have shop-owner access.');
        }

        setUser(currentUser);
        setSubscription(data.subscription || null);

        if (data.subscription?.active) {
          const settingsData = await request('/admin/settings', token);
          const currentSettings = settingsData.settings || settingsData || {};
          setSettings(currentSettings);
          setSection(currentSettings.onboardingCompleted === false ? 'onboarding' : 'dashboard');
        } else {
          setSection('subscription');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        logout();
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (token && user) {
      load(section);
    }
  }, [token, user, section, load]);

  const navigateSection = (id) => {
    setSection(id);
    setEditing(null);
    setMobileMenuOpen(false);
  };

  const login = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const data = await request('/auth/login', '', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      if (!data.token) {
        throw new Error('Login response did not contain a token.');
      }

      const currentUser = data.user || data;
      if (!['owner', 'manager'].includes(currentUser.role)) {
        throw new Error('Use a shop owner or manager account to sign in here.');
      }

      sessionStorage.setItem('owner_token', data.token);
      setUser(currentUser);
      setSubscription(data.subscription || null);

      if (data.subscription?.active) {
        const settingsData = await request('/admin/settings', data.token);
        const currentSettings = settingsData.settings || settingsData || {};
        setSettings(currentSettings);
        setSection(currentSettings.onboardingCompleted === false ? 'onboarding' : 'dashboard');
      } else {
        setSection('subscription');
      }

      setToken(data.token);
      setPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const register = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const data = await request('/auth/register', '', {
        method: 'POST',
        body: JSON.stringify({
          shopName: shopNameInput.trim(),
          accountType: accountTypeInput,
          businessType: businessTypeInput,
          name: ownerNameInput.trim(),
          email: email.trim().toLowerCase(),
          phone: phoneInput.trim(),
          password,
        }),
      });

      if (!data.token || !data.user) {
        throw new Error('Registration response is incomplete.');
      }

      if (!['owner', 'manager'].includes(data.user.role)) {
        throw new Error('This account does not have shop-owner access.');
      }

      sessionStorage.setItem('owner_token', data.token);
      setUser(data.user);
      setSubscription(data.subscription || null);
      setSettings({
        shopName: shopNameInput.trim(),
        accountType: accountTypeInput,
        phone: phoneInput.trim(),
        whatsapp: phoneInput.trim(),
        openingHours: '10:00 AM - 9:00 PM',
        bookingFee: 50,
        maxBookingsPerSlot: 3,
        address: '',
        tagline: '',
        onboardingCompleted: false
      });
      setOnboardingStep(1);
      setIsNewRegistration(true);
      setSection(data.subscription?.active ? 'profile-setup' : 'subscription');
      setToken(data.token);
      setPassword('');

      const msg =
        data.message ||
        (data.subscription?.active
          ? 'Your Starter trial is active.'
          : 'Registration successful. Choose a subscription plan.');
      setNotice(msg);
      pushToast(msg);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const paySubscription = async (selectedPlan) => {
    if (!selectedPlan?.id) {
      setError('Please select a subscription plan.');
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');

    try {
      await loadRazorpay();

      const order = await request('/subscription/create-order', token, {
        method: 'POST',
        body: JSON.stringify({ planId: selectedPlan.id }),
      });

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'Kasturag Tech',
        description: `${selectedPlan.name} Subscription`,
        order_id: order.orderId,
        handler: async (paymentResponse) => {
          setLoading(true);
          setError('');
          try {
            await request('/subscription/verify', token, {
              method: 'POST',
              body: JSON.stringify(paymentResponse),
            });

            const accountData = await request('/auth/me', token);
            setSubscription(accountData.subscription || null);
            setNotice('Payment successful! Your subscription is active.');
            pushToast('Subscription activated successfully.');
            setSection(isNewRegistration ? 'profile-setup' : 'subscription');
            setIsNewRegistration(false);
          } catch (err) {
            setError(`Payment verification failed: ${err.message}`);
            pushToast(err.message, 'error');
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => setNotice('Payment window closed.'),
        },
        theme: { color: '#4f46e5' },
      });

      checkout.on('payment.failed', (response) => {
        setError(response.error?.description || 'Payment failed. Please try again.');
      });

      checkout.open();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateBooking = async (booking, status) => {
    setLoading(true);
    setError('');

    try {
      await request(`/admin/bookings/${booking.id}/status`, token, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice('Booking status updated.');
      pushToast(`Booking marked as ${status}.`);
      await load('bookings');
    } catch (err) {
      setError(err.message);
      pushToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const verifyBookingPayment = (booking, action) => {
    const isApprove = action === 'approve';
    setConfirmState({
      title: isApprove ? 'Approve UPI Payment' : 'Reject UPI Payment',
      message: isApprove
        ? `Confirm payment receipt for ${booking.customer_name || 'this customer'} (UTR: ${booking.transaction_id || 'N/A'})?`
        : `Reject this UPI payment verification for ${booking.customer_name || 'this customer'}?`,
      confirmLabel: isApprove ? 'Approve Payment' : 'Reject Payment',
      variant: isApprove ? 'primary' : 'danger',
      onConfirm: async () => {
        setLoading(true);
        setError('');
        setNotice('');
        try {
          await request(`/admin/bookings/${booking.id}/payment-verification`, token, {
            method: 'PATCH',
            body: JSON.stringify({ action }),
          });
          const msg = isApprove ? 'Payment approved successfully.' : 'Payment rejected.';
          setNotice(msg);
          pushToast(msg);
          await load('bookings');
        } catch (err) {
          setError(err.message);
          pushToast(err.message, 'error');
        } finally {
          setLoading(false);
          setConfirmState(null);
        }
      },
    });
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const payload = {
        ...settings,
        bookingFee: Number(settings.bookingFee ?? 50),
        maxBookingsPerSlot: Number(settings.maxBookingsPerSlot ?? 3),
      };

      const data = await request('/admin/settings', token, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      setSettings(data.settings || payload);
      setNotice('Shop settings saved successfully.');
      pushToast('Settings saved.');
    } catch (err) {
      setError(err.message);
      pushToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const completeOnboarding = async () => {
    const upiId = String(settings.upiId || '').trim();
    const paymentMode =
      settings.paymentMode === 'both' && !upiId
        ? 'shop'
        : (settings.paymentMode || 'shop');

    const payload = {
      shopName: String(settings.shopName || '').trim(),
      tagline: String(settings.tagline || '').trim(),
      address: String(settings.address || '').trim(),
      phone: String(settings.phone || '').trim(),
      whatsapp: String(settings.whatsapp || '').trim(),
      openingHours: String(settings.openingHours || '').trim(),
      paymentMode,
      upiId,
      upiQrUrl: String(settings.upiQrUrl || '').trim(),
      accountType: settings.accountType === 'individual_professional'
        ? 'individual_professional'
        : 'business',
      onboardingCompleted: true
    };

    if (!payload.shopName) {
      setError('Please enter your business name.');
      setOnboardingStep(1);
      return;
    }

    if (!payload.address && payload.accountType !== 'individual_professional') {
      setError('Please enter your complete business address so customers can find you on Google Maps.');
      setOnboardingStep(2);
      return;
    }

    if (
      ['upi', 'both'].includes(payload.paymentMode) &&
      !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$/.test(payload.upiId)
    ) {
      setError('Please enter a valid UPI ID, or choose Pay at Shop.');
      setOnboardingStep(3);
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');

    try {
      const data = await request('/admin/settings', token, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });

      setSettings(data.settings || { ...settings, ...payload });
      setSection('dashboard');
      setNotice(
        payload.accountType === 'individual_professional'
          ? 'Professional setup completed. Your booking page is ready for clients.'
          : 'Business setup completed. Your booking page is ready for customers.'
      );
      pushToast(
        payload.accountType === 'individual_professional'
          ? 'Professional setup completed!'
          : 'Business setup completed!'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const createItem = async (type, event) => {
    event.preventDefault();

    const isService = type === 'services';
    const name = isService ? serviceName.trim() : addonName.trim();
    const price = Number(isService ? servicePrice : addonPrice);

    if (!name || !Number.isFinite(price) || price < 0) {
      setError('Enter a valid name and price.');
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');

    try {
      await request(`/admin/${type}`, token, {
        method: 'POST',
        body: JSON.stringify({ name, price }),
      });

      if (isService) {
        setServiceName('');
        setServicePrice('');
      } else {
        setAddonName('');
        setAddonPrice('');
      }

      const msg = `${isService ? 'Service' : 'Add-on'} added successfully.`;
      setNotice(msg);
      pushToast(msg);
      await load(type);
    } catch (err) {
      setError(err.message);
      pushToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const startEditing = (type, item) => {
    setError('');
    setNotice('');
    setEditing({
      type,
      id: item.id,
      name: item.name || '',
      price: String(item.price ?? ''),
      description: item.description || '',
      duration: String(item.duration ?? 30),
      category: item.category || '',
    });
  };

  const saveEditing = async (event) => {
    event.preventDefault();
    if (!editing) return;

    const name = editing.name.trim();
    const price = Number(editing.price);

    if (!name || !Number.isFinite(price) || price < 0) {
      setError('Enter a valid name and price.');
      return;
    }

    const payload = {
      name,
      price,
      description: editing.description,
    };

    if (editing.type === 'services') {
      const duration = Number(editing.duration);
      if (!Number.isInteger(duration) || duration < 5 || duration > 600) {
        setError('Duration must be between 5 and 600 minutes.');
        return;
      }
      payload.duration = duration;
      payload.category = editing.category;
    }

    setLoading(true);
    setError('');
    setNotice('');

    try {
      await request(`/admin/${editing.type}/${editing.id}`, token, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      const type = editing.type;
      setEditing(null);
      const msg = `${type === 'services' ? 'Service' : 'Add-on'} updated successfully.`;
      setNotice(msg);
      pushToast(msg);
      await load(type);
    } catch (err) {
      setError(err.message);
      pushToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const toggleItem = (type, item) => {
    const isActive = item.active !== false;
    const action = isActive ? 'deactivate' : 'reactivate';
    const label = type === 'services' ? 'Service' : 'Add-on';

    setConfirmState({
      title: `${isActive ? 'Deactivate' : 'Reactivate'} ${label}`,
      message: `Are you sure you want to ${action} "${item.name}"?`,
      confirmLabel: isActive ? 'Deactivate' : 'Reactivate',
      variant: isActive ? 'danger' : 'primary',
      onConfirm: async () => {
        setLoading(true);
        setError('');
        setNotice('');

        try {
          await request(`/admin/${type}/${item.id}`, token, {
            method: isActive ? 'DELETE' : 'PUT',
            ...(isActive ? {} : { body: JSON.stringify({ active: true }) }),
          });

          const msg = `${label} ${action}d successfully.`;
          setNotice(msg);
          pushToast(msg);
          if (editing?.id === item.id) {
            setEditing(null);
          }
          await load(type);
        } catch (err) {
          setError(err.message);
          pushToast(err.message, 'error');
        } finally {
          setLoading(false);
          setConfirmState(null);
        }
      },
    });
  };

  const submitForgotPassword = async (event) => {
    event.preventDefault();
    setError('');
    setPasswordResetMessage('');
    setLoading(true);

    try {
      const data = await request('/auth/forgot-password', '', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      setPasswordResetMessage(data.message || 'Please check your email.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitResetPassword = async (event) => {
    event.preventDefault();
    setError('');
    setPasswordResetMessage('');
    setLoading(true);

    try {
      const data = await request('/auth/reset-password', '', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, password: resetPassword })
      });
      setPasswordResetMessage(data.message || 'Password changed successfully.');
      setResetPassword('');
      setResetToken('');
      window.history.replaceState({}, '', '/owner');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <OwnerAuth
        loading={loading}
        error={error}
        passwordResetMessage={passwordResetMessage}
        resetToken={resetToken}
        resetPassword={resetPassword}
        setResetPassword={setResetPassword}
        forgotMode={forgotMode}
        setForgotMode={setForgotMode}
        registerMode={registerMode}
        setRegisterMode={setRegisterMode}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        shopNameInput={shopNameInput}
        setShopNameInput={setShopNameInput}
        accountTypeInput={accountTypeInput}
        setAccountTypeInput={setAccountTypeInput}
        businessTypeInput={businessTypeInput}
        setBusinessTypeInput={setBusinessTypeInput}
        ownerNameInput={ownerNameInput}
        setOwnerNameInput={setOwnerNameInput}
        phoneInput={phoneInput}
        setPhoneInput={setPhoneInput}
        setError={setError}
        setPasswordResetMessage={setPasswordResetMessage}
        onLogin={login}
        onRegister={register}
        onForgotPassword={submitForgotPassword}
        onResetPassword={submitResetPassword}
      />
    );
  }

  const stats = dashboard?.stats || dashboard || {};
  const shopName =
    user?.shop_name ||
    user?.tenant_name ||
    user?.name ||
    'My Workspace';
  const currentNavItem = ALL_NAV_ITEMS.find((item) => item.id === section);
  const sectionTitle =
    section === 'onboarding'
      ? (settings.accountType === 'individual_professional'
          ? 'Professional Setup'
          : 'Business Setup')
      : currentNavItem?.label || section.charAt(0).toUpperCase() + section.slice(1);
  const avatarInitials = shopName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'B';

  return (
    <div className="oa-layout">
      {!['onboarding', 'profile-setup'].includes(section) && (
        <>
          <div
            className={`oa-sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className={`oa-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
            <div className="oa-sidebar-header">
              <div className="oa-brand">
                <div className="oa-logo">
                  <img src="/bookier-mark.svg" alt="Bookier" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </div>
                <div>
                  <strong>Bookier</strong>
                  <small>
                    {settings.accountType === 'individual_professional'
                      ? 'Professional Workspace'
                      : user?.business_type === 'clinic'
                        ? 'Clinic Workspace'
                        : 'Business Workspace'}
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="oa-sidebar-close"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {NAV_GROUPS.map((group) => (
              <div className="oa-nav-group" key={group.label}>
                <div className="oa-nav-label">{group.label}</div>
                {group.items.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`oa-nav ${section === id ? 'active' : ''}`}
                    onClick={() => navigateSection(id)}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            ))}

            <div className="oa-sidebar-bottom">
              <div className="oa-sidebar-profile">
                <div className="oa-sidebar-avatar">{avatarInitials}</div>
                <div style={{ minWidth: 0 }}>
                  <strong>{shopName}</strong>
                  <small>{user?.email || ''}</small>
                </div>
              </div>

              <button type="button" className="oa-logout" onClick={logout}>
                <LogOut size={14} /> Sign out
              </button>
            </div>
          </aside>
        </>
      )}

      <div className="oa-main-wrap">
        {!['onboarding', 'profile-setup'].includes(section) && (
          <header className="oa-topbar">
            <div className="oa-topbar-left">
              <button
                type="button"
                className="oa-menu-btn"
                aria-label="Open menu"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu size={18} />
              </button>
              <div style={{ minWidth: 0 }}>
                <p className="oa-eyebrow">
                  {user?.business_type === 'clinic' ? 'Clinic Management' : shopName}
                </p>
                <h1>{sectionTitle}</h1>
              </div>
            </div>

            <div className="oa-topbar-right">
              <span className="oa-datetime-pill tabular-nums">
                <Clock size={13} />
                {clockLabel}
              </span>
              <button
                type="button"
                className="saas-btn"
                onClick={() => setSection('share-promote')}
                title="Open Share & Promote"
              >
                <ExternalLink size={14} />
                Share Booking Page
              </button>
              <button
                type="button"
                className="saas-btn"
                onClick={() => load(section)}
                disabled={loading}
              >
                <RefreshCw size={14} className={loading ? 'spin' : undefined} />
                Refresh
              </button>
            </div>
          </header>
        )}

        <main
          className="oa-main"
          style={['onboarding', 'profile-setup'].includes(section) ? { maxWidth: section === 'onboarding' ? 880 : 1180 } : undefined}
        >
          {error && <div className="oa-alert error" role="alert">{error}</div>}
          {notice && <div className="oa-alert success" role="status">{notice}</div>}

          {section === 'profile-setup' && (
            <OwnerProfileManager
              token={token}
              onSaved={(profile) => {
                setUser((current) => current ? {
                  ...current,
                  name: profile.owner?.name || current.name
                } : current);

                setSettings((current) => ({
                  ...current,
                  shopName: profile.tenant?.name || current.shopName,
                  phone: profile.tenant?.phone || current.phone,
                  whatsapp: profile.business?.whatsapp_number || profile.tenant?.phone || current.whatsapp,
                  address: profile.tenant?.address || current.address
                }));

                setSection('onboarding');
                setIsNewRegistration(false);
                setNotice('Business profile saved. Complete your business setup.');
              }}
            />
          )}

          {section === 'onboarding' && (
            <OwnerOnboarding
              settings={settings}
              setSettings={setSettings}
              token={token}
              onboardingStep={onboardingStep}
              setOnboardingStep={setOnboardingStep}
              loading={loading}
              setError={setError}
              onComplete={completeOnboarding}
            />
          )}

          {section === 'dashboard' && (
            <OwnerDashboard
              shopName={shopName}
              user={user}
              stats={stats}
              dashboard={dashboard}
              subscription={subscription}
              loading={loading}
              onNavigate={navigateSection}
            />
          )}

          {section === 'customer-intelligence' && <CustomerIntelligence token={token} />}
          {section === 'queue' && <SmartQueue token={token} shopSlug={publicBookingUrl.split('/').filter(Boolean).pop() || ''} />}
          {['customers', 'calendar', 'walkins'].includes(section) && (
            <OwnerAdvanced section={section} token={token} />
          )}
          {['staff', 'inventory', 'memberships', 'expenses', 'reports'].includes(section) && (
            <OwnerOperations section={section} token={token} />
          )}
          {section === 'pos' && (
            <>
              <OwnerOperations section="pos" token={token} />
              <FinanceCenter token={token} />
            </>
          )}
          {section === 'staff' && <StaffAdvanced token={token} />}
          {section === 'growth' && <GrowthCenter token={token} />}
          {section === 'share-promote' && <ShareAndPromote token={token} />}
          {section === 'notifications' && <BookingNotifications token={token} />}
          {section === 'loyalty-rewards' && <LoyaltyRewards token={token} />}
          {section === 'business' && <UniversalBusiness token={token} />}
          {section === 'profile' && <OwnerProfileManager token={token} onSaved={(profile) => {
            setUser((current) => current ? { ...current, name: profile.owner?.name || current.name } : current);
            setNotice('Owner and business profile updated successfully.');
          }} />}

          {section === 'bookings' && (
            <OwnerBookings
              bookings={bookings}
              user={user}
              loading={loading}
              onUpdateStatus={updateBooking}
              onVerifyPayment={verifyBookingPayment}
            />
          )}

          {section === 'services' && (
            <OwnerCatalog
              type="services"
              title="Services"
              namePlaceholder="Service name (e.g. Haircut & Styling)"
              submitLabel="Add Service"
              items={services}
              itemName={serviceName}
              setItemName={setServiceName}
              itemPrice={servicePrice}
              setItemPrice={setServicePrice}
              editing={editing}
              setEditing={setEditing}
              loading={loading}
              onCreate={createItem}
              onStartEditing={startEditing}
              onSaveEditing={saveEditing}
              onToggleItem={toggleItem}
            />
          )}

          {section === 'addons' && (
            <OwnerCatalog
              type="addons"
              title="Optional Add-ons"
              namePlaceholder="Add-on name (e.g. Beard Trim)"
              submitLabel="Add Add-on"
              items={addons}
              itemName={addonName}
              setItemName={setAddonName}
              itemPrice={addonPrice}
              setItemPrice={setAddonPrice}
              editing={editing}
              setEditing={setEditing}
              loading={loading}
              onCreate={createItem}
              onStartEditing={startEditing}
              onSaveEditing={saveEditing}
              onToggleItem={toggleItem}
            />
          )}

          {section === 'subscription' && (
            <OwnerSubscription
              subscription={subscription}
              plans={plans}
              loading={loading}
              onPaySubscription={paySubscription}
            />
          )}

          {section === 'settings' && (
            <OwnerSettings
              settings={settings}
              setSettings={setSettings}
              loading={loading}
              onSave={saveSettings}
              token={token}
            />
          )}

          <footer className="oa-footer">
            Powered by Kasturag Tech · Bookier
          </footer>
        </main>
      </div>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        loading={loading}
        onConfirm={confirmState?.onConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
