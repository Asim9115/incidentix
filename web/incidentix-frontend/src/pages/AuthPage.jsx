import { AlertTriangle, ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  useGetAuthOptionsQuery,
  useLoginMutation,
  useSignupMutation,
} from '../store/api/incidentixApi';
import {
  clearSessionExpiredReason,
  setCredentials,
} from '../store/slices/consoleSlice';
import { formatApiError } from '../utils/formatters';
import { BrandLogo, Button, ErrorBanner, Input } from '../components/ui';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthPage({ mode = 'login', onNavigate }) {
  const dispatch = useDispatch();
  const sessionExpiredReason = useSelector(
    (state) => state.console.sessionExpiredReason
  );

  const isSignup = mode === 'signup';
  const { data: authOptions, isLoading: loadingOptions } = useGetAuthOptionsQuery();
  const signupEnabled = authOptions?.signup_enabled ?? true;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');

  const [login, { isLoading: isLoggingIn }] = useLoginMutation();
  const [signup, { isLoading: isSigningUp }] = useSignupMutation();
  const submitting = isLoggingIn || isSigningUp;

  const validate = () => {
    const errors = {};
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_RE.test(cleanEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (isSignup && password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    } else if (password.length > 72) {
      errors.password = 'Password must be 72 characters or fewer.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!validate()) return;

    try {
      const payload = isSignup
        ? { email: email.trim(), password, name: name.trim() }
        : { email: email.trim(), password };
      const res = isSignup
        ? await signup(payload).unwrap()
        : await login(payload).unwrap();

      if (!res?.token || !res?.user) {
        setFormError('Unexpected response from authentication service.');
        return;
      }

      dispatch(setCredentials({ token: res.token, user: res.user }));
      onNavigate('/dashboard', { replace: true });
    } catch (err) {
      setFormError(formatApiError(err, 'Authentication failed.'));
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#09090b] px-4 py-10">
      <div className="mx-auto w-full max-w-sm space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
          <BrandLogo size={18} />
        </div>

        <div className="rounded-lg border border-zinc-800 bg-[#111113] p-6">
          <div className="mb-5">
            <h1 className="text-base font-semibold text-zinc-100">
              {isSignup ? 'Create an Incidentix account' : 'Sign in to Incidentix'}
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              {isSignup
                ? 'Register an operator account to monitor hosts and manage alerts.'
                : 'Authenticate with your operator credentials to access the console.'}
            </p>
          </div>

          {sessionExpiredReason && (
            <div
              role="status"
              className="mb-4 flex items-start justify-between gap-2 rounded-md border border-amber-900/70 bg-amber-950/30 p-3 text-xs text-amber-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                <span>{sessionExpiredReason}</span>
              </div>
              <button
                type="button"
                onClick={() => dispatch(clearSessionExpiredReason())}
                className="text-[11px] text-amber-300 underline hover:text-amber-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {isSignup && !loadingOptions && !signupEnabled ? (
            <div className="space-y-4">
              <div className="rounded-md border border-zinc-800 bg-[#09090b] p-4 text-xs text-zinc-300 space-y-2">
                <div className="flex items-center gap-2 font-medium text-zinc-100">
                  <Lock className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  <span>Public Sign-Up Disabled</span>
                </div>
                <p className="text-zinc-400 leading-relaxed">
                  The backend administrator disabled self-service registration (
                  <code className="text-zinc-300">ALLOW_SIGNUP=false</code>). Contact an
                  administrator to provision an account.
                </p>
              </div>
              <Button
                variant="primary"
                className="w-full"
                onClick={() => onNavigate('/login')}
              >
                Go to Sign In
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {isSignup && (
                <Input
                  label="Display Name (optional)"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              )}

              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder="operator@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldErrors.email}
                required
              />

              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                placeholder={isSignup ? 'Minimum 8 characters' : 'Enter password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                required
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="rounded p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                }
              />

              {formError && (
                <ErrorBanner title="Authentication error" message={formError} />
              )}

              <Button
                type="submit"
                variant="primary"
                className="w-full"
                isLoading={submitting}
              >
                {isSignup ? 'Create Account' : 'Sign In'}
              </Button>
            </form>
          )}

          <div className="mt-5 border-t border-zinc-800/80 pt-4 text-center text-xs text-zinc-500">
            {isSignup ? (
              <span>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="font-medium text-zinc-200 hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </span>
            ) : signupEnabled ? (
              <span>
                Need an account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/signup')}
                  className="font-medium text-zinc-200 hover:underline cursor-pointer"
                >
                  Create one
                </button>
              </span>
            ) : (
              <span>Session tokens use bearer authentication with server-side validation.</span>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-zinc-600">
          Password resets are managed by your Incidentix workspace administrator.
        </p>
      </div>
    </div>
  );
}
