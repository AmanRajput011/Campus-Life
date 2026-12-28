import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Lock, Mail } from 'lucide-react';
import { AuthLayout } from './AuthLayout.tsx';
import { BrandLogo } from '../../components/ui/BrandLogo.tsx';
import { MascotImage } from '../../components/ui/MascotImage.tsx';
import { CAMPUS_ASSETS } from '../../lib/assets.ts';
import { apiRequest } from '../../lib/api.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [resetToken, setResetToken] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setResetToken('');
    if (!email.includes('@')) {
      setError('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; resetToken?: string; resetNote?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        },
      );
      setMessage(res.message);
      if (res.resetToken) setResetToken(res.resetToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout showSideProps={false}>
      <BrandLogo size="md" />
      <div className="mt-3 flex justify-center">
        <MascotImage
          src={CAMPUS_ASSETS.robotHelper}
          alt="Campus Life AI robot helper"
          className="h-24 w-24 rounded-2xl object-contain mix-blend-multiply"
        />
      </div>

      <div className="mt-2 rounded-[1.75rem] border border-white/80 bg-[#F7F3EC]/95 p-5 shadow-md">
        <h2 className="font-heading text-lg font-bold text-[#102A66]">Forgot Password?</h2>
        <p className="mt-1 text-xs leading-relaxed text-[#4A608A]">
          Enter your email address and we&apos;ll help you reset your Campus Life password.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {error && (
            <div className="flex items-start gap-2 rounded-2xl bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {message && (
            <div className="space-y-2 rounded-2xl bg-[#ECFDF5] px-3.5 py-3 text-xs font-medium text-[#065F46]">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                <span>{message}</span>
              </div>
              {resetToken && (
                <Link
                  to={`/reset-password?token=${encodeURIComponent(resetToken)}`}
                  className="inline-block font-bold text-[#1454E8] underline"
                >
                  Open Password Reset Form →
                </Link>
              )}
            </div>
          )}

          <div className="relative flex items-center">
            <Mail className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Registered Email Address"
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-4 text-sm font-medium text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="campus-btn-primary flex h-11.5 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-white cursor-pointer disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Send Reset Link</span>
          </button>
        </form>

        <Link
          to="/login"
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1454E8] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token.trim()) {
      setError('Reset token is missing.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });
      showToast('Password updated! Please sign in with your new password.');
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout showSideProps={false}>
      <BrandLogo size="md" />
      <div className="mt-4 rounded-[1.75rem] border border-white/80 bg-[#F7F3EC]/95 p-5 shadow-md">
        <h2 className="font-heading text-lg font-bold text-[#102A66]">Set New Password</h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {error && (
            <div className="flex items-start gap-2 rounded-2xl bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <input
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Reset Token"
            className="h-11 w-full rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-mono text-[#102A66]"
          />
          <div className="relative flex items-center">
            <Lock className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password (min 8 chars)"
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-4 text-sm text-[#102A66]"
            />
          </div>
          <div className="relative flex items-center">
            <Lock className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm New Password"
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-4 text-sm text-[#102A66]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="campus-btn-primary flex h-11.5 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-white cursor-pointer"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Update Password</span>
          </button>
        </form>
        <Link to="/login" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1454E8]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Login
        </Link>
      </div>
    </AuthLayout>
  );
};

export const VerifyEmailPage: React.FC = () => {
  const [params] = useSearchParams();
  const { refreshProfile, showToast, clearVerificationHint } = useAuth();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim() }),
      });
      setDone(true);
      clearVerificationHint();
      await refreshProfile();
      showToast('Email verified successfully!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout showSideProps={false}>
      <BrandLogo size="md" />
      <div className="mt-4 rounded-[1.75rem] border border-white/80 bg-[#F7F3EC]/95 p-5 shadow-md">
        <h2 className="font-heading text-lg font-bold text-[#102A66]">Verify Your Email</h2>
        {done ? (
          <div className="mt-4 space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#52C878]" />
            <p className="text-sm font-medium text-[#102A66]">Your Campus Life email is verified.</p>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="campus-btn-primary h-11 w-full rounded-full text-sm font-bold text-white cursor-pointer"
            >
              Go to Dashboard
            </button>
          </div>
        ) : (
          <form onSubmit={handleVerify} className="mt-4 space-y-3">
            {error && (
              <div className="rounded-2xl bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
                {error}
              </div>
            )}
            <input
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste verification token"
              className="h-11 w-full rounded-full border border-[#DCE5F5] bg-white px-4 text-xs font-mono text-[#102A66]"
            />
            <button
              type="submit"
              disabled={loading}
              className="campus-btn-primary flex h-11.5 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-white cursor-pointer"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Verify Email</span>
            </button>
          </form>
        )}
      </div>
    </AuthLayout>
  );
};
