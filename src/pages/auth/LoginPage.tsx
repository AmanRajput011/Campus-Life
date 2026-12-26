import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, User, AlertCircle } from 'lucide-react';
import { AuthLayout } from './AuthLayout.tsx';
import { BrandLogo, GoogleLogo } from '../../components/ui/BrandLogo.tsx';
import { MascotImage } from '../../components/ui/MascotImage.tsx';
import { CAMPUS_ASSETS } from '../../lib/assets.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';

export const LoginPage: React.FC = () => {
  const { loginWithCredentials, loginWithGoogle, showToast } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const routeAfterAuth = (profile: { onboardingCompleted: boolean }) => {
    if (!profile.onboardingCompleted) {
      navigate('/onboarding', { replace: true });
      return;
    }
    navigate('/dashboard', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim()) {
      setError('Please enter your email or username.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await loginWithCredentials(identifier.trim(), password);
      showToast(`Welcome back, ${profile.fullName.split(' ')[0]}!`);
      routeAfterAuth(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const profile = await loginWithGoogle();
      showToast(`Signed in as ${profile.fullName}`);
      routeAfterAuth(profile);
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Google sign-in was cancelled.'
          : err instanceof Error
            ? err.message
            : 'Google sign-in failed. Please try again.',
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthLayout showSideProps>
      {/* Top Brand Lockup with Graduation Cap & Spark Rays */}
      <BrandLogo size="lg" />

      {/* Mascot Duo Illustration seamlessly blended onto warm-white card */}
      <div className="relative mx-auto -mb-5 mt-1 w-full max-w-[360px] overflow-hidden">
        <MascotImage
          src={CAMPUS_ASSETS.mascotDuo}
          alt="Campus Life student mascot and AI robot holding Welcome Back sign"
          className="h-auto w-full object-contain mix-blend-multiply select-none"
        />
      </div>

      {/* Raised Soft Inner Form Container matching reference */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="relative z-10 rounded-[1.75rem] border border-white/80 bg-[#F7F3EC]/95 px-4 pb-5 pt-5 shadow-[0_14px_30px_-14px_rgba(16,42,102,0.22),inset_0_2px_0_rgba(255,255,255,0.95)] sm:px-5"
      >
        {error && (
          <div
            role="alert"
            className="mb-3.5 flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Email or Username Input with Circular Blue User Icon */}
        <div className="relative mb-3.5 flex items-center">
          <div className="pointer-events-none absolute left-0 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-b from-[#2B72FF] to-[#1454E8] text-white shadow-[0_6px_14px_-3px_rgba(20,84,232,0.5)]">
            <User className="h-5 w-5" />
          </div>
          <input
            id="login-identifier"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="Email or Username"
            aria-label="Email or Username"
            className="h-12 w-full rounded-full border border-[#DCE5F5] bg-white pl-15 pr-4 text-[15px] font-medium text-[#102A66] placeholder-[#5A6E94] shadow-[inset_0_2px_4px_rgba(16,42,102,0.05)] transition focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
          />
        </div>

        {/* Password Input with Circular Blue Lock Icon + Visibility Toggle */}
        <div className="relative flex items-center">
          <div className="pointer-events-none absolute left-0 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-b from-[#2B72FF] to-[#1454E8] text-white shadow-[0_6px_14px_-3px_rgba(20,84,232,0.5)]">
            <Lock className="h-5 w-5" />
          </div>
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            aria-label="Password"
            className="h-12 w-full rounded-full border border-[#DCE5F5] bg-white pl-15 pr-12 text-[15px] font-medium text-[#102A66] placeholder-[#5A6E94] shadow-[inset_0_2px_4px_rgba(16,42,102,0.05)] transition focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-full text-[#102A66]/70 transition hover:bg-[#EAF2FF] hover:text-[#1454E8] cursor-pointer"
          >
            {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
          </button>
        </div>

        {/* Forgot Password Link */}
        <div className="mb-4 mt-2 flex justify-end">
          <Link
            to="/forgot-password"
            className="text-[13px] font-semibold text-[#1454E8] transition hover:text-[#0E3EB5] hover:underline"
          >
            Forgot Password?
          </Link>
        </div>

        {/* Primary Royal Blue Login Button */}
        <button
          type="submit"
          disabled={submitting || googleLoading}
          className="campus-btn-primary flex h-12.5 w-full items-center justify-center gap-2 rounded-full text-base font-bold text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
        >
          {submitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Signing In...</span>
            </>
          ) : (
            <>
              <span>Login</span>
              <ArrowRight className="h-5 w-5" />
            </>
          )}
        </button>

        {/* Divider */}
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#102A66]/15" />
          <span className="text-xs font-semibold text-[#4A608A] whitespace-nowrap">
            or continue with
          </span>
          <div className="h-px flex-1 bg-[#102A66]/15" />
        </div>

        {/* Real Google Sign-In Button (Only configured provider — no fake Apple/Facebook buttons) */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={submitting || googleLoading}
          className="flex h-11.5 w-full items-center justify-center gap-3 rounded-full border border-[#DCE5F5] bg-white px-5 text-sm font-semibold text-[#102A66] shadow-[0_4px_12px_-4px_rgba(16,42,102,0.12)] transition hover:border-[#1454E8]/35 hover:bg-[#F8FAFF] active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
        >
          {googleLoading ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin text-[#1454E8]" />
          ) : (
            <GoogleLogo className="h-5 w-5 shrink-0" />
          )}
          <span>Continue with Google</span>
        </button>

        {/* Sign Up Footer */}
        <p className="mt-4 text-center text-[13.5px] font-medium text-[#102A66]/85">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-bold text-[#1454E8] hover:underline">
            Sign Up
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};
