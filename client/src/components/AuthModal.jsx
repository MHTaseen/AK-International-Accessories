import { memo, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import './AuthModal.css';

const AuthModal = memo(function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    setAuthModalMode,
    closeAuthModal,
    login,
    register,
    requestPasswordReset,
    resetPassword,
  } = useAuth();

  // Sign In fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Password Reset fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetStep, setResetStep] = useState('request'); // 'request' | 'confirm'
  const [devCodeHint, setDevCodeHint] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authModalOpen) return;
    setError('');
    setSuccess('');
    setDevCodeHint('');
    setResetStep('request');

    const handleKey = (e) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const switchMode = (mode) => {
    setAuthModalMode(mode);
    setError('');
    setSuccess('');
    setDevCodeHint('');
    if (mode === 'reset') setResetStep('request');
  };

  const handleSignInSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    const result = await login({ email: loginEmail, password: loginPassword });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setLoginPassword('');
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    const result = await register({
      name: regName,
      email: regEmail,
      phone: regPhone,
      address: regAddress,
      password: regPassword,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRegPassword('');
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    const result = await requestPasswordReset(resetEmail);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSuccess(result.message);
    if (result.devResetCode) {
      setDevCodeHint(result.devResetCode);
    }
    setResetStep('confirm');
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (resetNewPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    const result = await resetPassword({
      email: resetEmail,
      code: resetCode,
      newPassword: resetNewPassword,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSuccess(result.message);
    setResetCode('');
    setResetNewPassword('');
    setDevCodeHint('');
    setLoginEmail(resetEmail);
    setAuthModalMode('signin');
  };

  return (
    <div
      className="auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Account authentication"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div className="auth-modal">
        <div className="auth-modal__header">
          <h2 className="auth-modal__title">
            {authModalMode === 'signin' && 'Sign In'}
            {authModalMode === 'register' && 'Create Account'}
            {authModalMode === 'reset' && 'Reset Password'}
          </h2>
          <button
            type="button"
            className="auth-modal__close"
            onClick={closeAuthModal}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>

        <div className="auth-modal__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={authModalMode === 'signin'}
            className={`auth-modal__tab${authModalMode === 'signin' ? ' is-active' : ''}`}
            onClick={() => switchMode('signin')}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={authModalMode === 'register'}
            className={`auth-modal__tab${authModalMode === 'register' ? ' is-active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="auth-modal__alert auth-modal__alert--error" role="alert">
            {error}
          </div>
        )}
        {success && (
          <div className="auth-modal__alert auth-modal__alert--success" role="status">
            {success}
          </div>
        )}
        {devCodeHint && (
          <div className="auth-modal__dev-code">
            Dev Reset Code: <strong>{devCodeHint}</strong>
          </div>
        )}

        {authModalMode === 'signin' && (
          <form className="auth-modal__form" onSubmit={handleSignInSubmit}>
            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="signin-email">
                Email
              </label>
              <input
                id="signin-email"
                type="email"
                className="auth-modal__input"
                placeholder="you@example.com"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                autoComplete="email"
                maxLength={120}
                required
                autoFocus
              />
            </div>

            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="signin-password">
                Password
              </label>
              <input
                id="signin-password"
                type="password"
                className="auth-modal__input"
                placeholder="Enter your password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                autoComplete="current-password"
                maxLength={128}
                required
              />
            </div>

            <div className="auth-modal__forgot-row">
              <button
                type="button"
                className="auth-modal__link-btn"
                onClick={() => {
                  setResetEmail(loginEmail);
                  switchMode('reset');
                }}
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              className="auth-modal__submit"
              disabled={submitting}
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}

        {authModalMode === 'register' && (
          <form className="auth-modal__form" onSubmit={handleRegisterSubmit}>
            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reg-name">
                Name
              </label>
              <input
                id="reg-name"
                type="text"
                className="auth-modal__input"
                placeholder="Full Name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                autoComplete="name"
                minLength={2}
                maxLength={80}
                required
                autoFocus
              />
            </div>

            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reg-email">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                className="auth-modal__input"
                placeholder="you@example.com"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                autoComplete="email"
                maxLength={120}
                required
              />
            </div>

            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reg-phone">
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                className="auth-modal__input"
                placeholder="01XXXXXXXXX"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                autoComplete="tel"
                minLength={7}
                maxLength={20}
                required
              />
            </div>

            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reg-address">
                Address
              </label>
              <input
                id="reg-address"
                type="text"
                className="auth-modal__input"
                placeholder="House, Road, City"
                value={regAddress}
                onChange={(e) => setRegAddress(e.target.value)}
                autoComplete="street-address"
                minLength={4}
                maxLength={250}
                required
              />
            </div>

            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reg-password">
                Password <span className="auth-modal__hint">(min. 8 characters)</span>
              </label>
              <input
                id="reg-password"
                type="password"
                className="auth-modal__input"
                placeholder="At least 8 characters"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </div>

            <button
              type="submit"
              className="auth-modal__submit"
              disabled={submitting}
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        {authModalMode === 'reset' && resetStep === 'request' && (
          <form className="auth-modal__form" onSubmit={handleRequestReset}>
            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reset-email">
                Account Email
              </label>
              <input
                id="reset-email"
                type="email"
                className="auth-modal__input"
                placeholder="Enter your registered email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                autoComplete="email"
                maxLength={120}
                required
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="auth-modal__submit"
              disabled={submitting}
            >
              {submitting ? 'Sending Code...' : 'Send Reset Code'}
            </button>

            <div className="auth-modal__forgot-row">
              <button
                type="button"
                className="auth-modal__link-btn"
                onClick={() => switchMode('signin')}
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}

        {authModalMode === 'reset' && resetStep === 'confirm' && (
          <form className="auth-modal__form" onSubmit={handleConfirmReset}>
            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reset-code">
                6-Digit Reset Code
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                className="auth-modal__input"
                placeholder="Enter 6-digit code"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
              />
            </div>

            <div className="auth-modal__field">
              <label className="auth-modal__label" htmlFor="reset-new-password">
                New Password <span className="auth-modal__hint">(min. 8 characters)</span>
              </label>
              <input
                id="reset-new-password"
                type="password"
                className="auth-modal__input"
                placeholder="At least 8 characters"
                value={resetNewPassword}
                onChange={(e) => setResetNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </div>

            <button
              type="submit"
              className="auth-modal__submit"
              disabled={submitting}
            >
              {submitting ? 'Resetting...' : 'Reset Password'}
            </button>

            <div className="auth-modal__forgot-row">
              <button
                type="button"
                className="auth-modal__link-btn"
                onClick={() => setResetStep('request')}
              >
                Request a new code
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
});

export default AuthModal;
