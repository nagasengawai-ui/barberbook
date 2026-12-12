import React from 'react';

export default function OwnerAuth({
  loading,
  error,
  passwordResetMessage,
  resetToken,
  resetPassword,
  setResetPassword,
  forgotMode,
  setForgotMode,
  registerMode,
  setRegisterMode,
  email,
  setEmail,
  password,
  setPassword,
  shopNameInput,
  setShopNameInput,
  accountTypeInput,
  setAccountTypeInput,
  businessTypeInput,
  setBusinessTypeInput,
  ownerNameInput,
  setOwnerNameInput,
  phoneInput,
  setPhoneInput,
  setError,
  setPasswordResetMessage,
  onLogin,
  onRegister,
  onForgotPassword,
  onResetPassword,
}) {
  if (resetToken) {
    return (
      <main className="oa-login-page">
        <form className="oa-login-card" onSubmit={onResetPassword}>
          <div className="oa-logo">
            <img src="/bookier-mark.svg" alt="Bookier" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <p className="oa-eyebrow">BOOKIER SAAS</p>
          <h1>Reset Your Password</h1>
          <p className="oa-muted">Choose a new password for your owner account.</p>

          {error && <div className="oa-alert error">{error}</div>}
          {passwordResetMessage && <div className="oa-alert">{passwordResetMessage}</div>}

          <label>New Password</label>
          <input
            type="password"
            value={resetPassword}
            onChange={(e) => setResetPassword(e.target.value)}
            minLength={10}
            maxLength={100}
            autoComplete="new-password"
            placeholder="Minimum 10 characters"
            required
          />

          <button className="oa-primary" type="submit" disabled={loading}>
            {loading ? 'Updating Password...' : 'Update Password'}
          </button>
        </form>
      </main>
    );
  }

  if (forgotMode) {
    return (
      <main className="oa-login-page">
        <form className="oa-login-card" onSubmit={onForgotPassword}>
          <div className="oa-logo">
            <img src="/bookier-mark.svg" alt="Bookier" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <p className="oa-eyebrow">BOOKIER SAAS</p>
          <h1>Forgot Password?</h1>
          <p className="oa-muted">Enter your account email to receive a secure reset link.</p>

          {error && <div className="oa-alert error">{error}</div>}
          {passwordResetMessage && <div className="oa-alert">{passwordResetMessage}</div>}

          <label>Email address</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            required
          />

          <button className="oa-primary" type="submit" disabled={loading}>
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>

          <div className="oa-auth-switch">
            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setError('');
                setPasswordResetMessage('');
              }}
            >
              Back to Login
            </button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="oa-login-page">
      <form
        className="oa-login-card"
        onSubmit={registerMode ? onRegister : onLogin}
      >
        <div className="oa-logo">
          <img src="/bookier-mark.svg" alt="Bookier" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>

        <p className="oa-eyebrow">BOOKIER SAAS</p>

        <h1>
          {registerMode
            ? (accountTypeInput === 'individual_professional'
                ? 'Create Professional Account'
                : 'Create Business Account')
            : 'Business Login'}
        </h1>

        <p className="oa-muted">
          {registerMode
            ? (accountTypeInput === 'individual_professional'
                ? 'Create your professional profile and manage appointments in one place.'
                : 'Register your business and manage your operations in one place.')
            : 'Sign in to manage your workspace and bookings.'}
        </p>

        {error && <div className="oa-alert error">{error}</div>}

        {registerMode && (
          <>
            <label>Account Type</label>
            <select
              value={accountTypeInput}
              onChange={(e) => {
                setAccountTypeInput(e.target.value);
                setBusinessTypeInput('');
              }}
              required
            >
              <option value="business">Business / Organization</option>
              <option value="individual_professional">Individual Professional</option>
            </select>

            <label>
              {accountTypeInput === 'individual_professional'
                ? 'Professional / Practice Name'
                : 'Business Name'}
            </label>
            <input
              type="text"
              value={shopNameInput}
              onChange={(e) => setShopNameInput(e.target.value)}
              placeholder={accountTypeInput === 'individual_professional'
                ? 'Example: Your Professional Practice'
                : 'Example: Your Business'}
              maxLength={150}
              required
            />

            <label>
              {accountTypeInput === 'individual_professional'
                ? 'Profession'
                : 'Business Category'}
            </label>
            <select
              value={businessTypeInput}
              onChange={(e) => setBusinessTypeInput(e.target.value)}
              required
            >
              <option value="">
                {accountTypeInput === 'individual_professional'
                  ? 'Select your profession'
                  : 'Select your business category'}
              </option>

              {accountTypeInput === 'individual_professional' ? (
                <optgroup label="Professional Services">
                  <option value="lawyer">Lawyer / Advocate</option>
                  <option value="accountant">CA / Accountant</option>
                  <option value="consulting">Consultant</option>
                  <option value="architect">Architect</option>
                  <option value="tutor">Private Tutor</option>
                  <option value="other_professional">Other Professional</option>
                </optgroup>
              ) : (
                <>
                  <optgroup label="Beauty & Personal Care">
                    <option value="barber">Barber Shop</option>
                    <option value="salon">Salon</option>
                    <option value="beauty">Beauty Studio</option>
                    <option value="spa">Spa & Wellness</option>
                    <option value="nail_studio">Nail Studio</option>
                  </optgroup>
                  <optgroup label="Healthcare">
                    <option value="clinic">Clinic</option>
                    <option value="dental">Dental Clinic</option>
                    <option value="physiotherapy">Physiotherapy</option>
                  </optgroup>
                  <optgroup label="Fitness">
                    <option value="fitness">Gym & Fitness</option>
                    <option value="yoga">Yoga Studio</option>
                  </optgroup>
                  <optgroup label="Education">
                    <option value="education">Classes & Coaching</option>
                    <option value="tutor">Private Tutor</option>
                    <option value="academy">Training Academy</option>
                  </optgroup>
                  <optgroup label="Professional Services">
                    <option value="consulting">Consulting Business</option>
                    <option value="photographer">Photography Studio</option>
                  </optgroup>
                  <optgroup label="Repair & Maintenance">
                    <option value="repair">Repair & Maintenance</option>
                    <option value="home_services">Home Services</option>
                  </optgroup>
                  <optgroup label="Other Services">
                    <option value="pet_care">Pet Care</option>
                    <option value="other_services">Other Services</option>
                  </optgroup>
                </>
              )}
            </select>

            <label>Owner Full Name</label>
            <input
              type="text"
              value={ownerNameInput}
              onChange={(e) => setOwnerNameInput(e.target.value)}
              placeholder="Your full name"
              maxLength={120}
              required
            />
          </>
        )}

        <label>Email address</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          required
        />

        {registerMode && (
          <>
            <label>Phone Number (Optional)</label>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Your contact number"
              maxLength={20}
            />
          </>
        )}

        <label>Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={registerMode ? 'Minimum 10 characters' : 'Enter password'}
          minLength={registerMode ? 10 : undefined}
          maxLength={100}
          autoComplete={registerMode ? 'new-password' : 'current-password'}
          required
        />

        <button className="oa-primary" type="submit" disabled={loading}>
          {loading
            ? (registerMode ? 'Creating Account...' : 'Signing in...')
            : (registerMode
                ? (accountTypeInput === 'individual_professional'
                    ? 'Create Professional Account'
                    : 'Create Business Account')
                : 'Login to Dashboard')}
        </button>

        {!registerMode && (
          <div style={{ textAlign: 'right', margin: '10px 0' }}>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setForgotMode(true);
                setError('');
                setPasswordResetMessage('');
              }}
              style={{
                background: 'none',
                border: 0,
                cursor: 'pointer',
                textDecoration: 'underline'
              }}
            >
              Forgot Password?
            </button>
          </div>
        )}

        <div className="oa-auth-switch">
          {registerMode ? 'Already have an account?' : 'New to Bookier?'}

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setRegisterMode(!registerMode);
              setError('');
              setPassword('');
            }}
          >
            {registerMode ? 'Login here' : 'Create an account'}
          </button>
        </div>

        {registerMode && (
          <p className="oa-register-note">
            Start with a 15-day free trial. No automatic payment or auto-renewal.
            Choose a paid plan whenever you are ready. After the trial expires,
            subscription payment is required to continue using your workspace.
          </p>
        )}
      </form>
    </main>
  );
}
