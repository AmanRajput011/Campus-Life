import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, AtSign, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { AuthLayout } from './AuthLayout.tsx';
import { BrandLogo, GoogleLogo } from '../../components/ui/BrandLogo.tsx';
import { MascotImage } from '../../components/ui/MascotImage.tsx';
import { CAMPUS_ASSETS } from '../../lib/assets.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';

export const RegisterPage: React.FC = () => {
  const { registerAccount, loginWithGoogle, showToast } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid college or personal email.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await registerAccount({
        fullName: fullName.trim(),
        username: username.trim() || undefined,
        email: email.trim(),
        password,
      });
      showToast('Account created! Let us set up your course and semester.');
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setSubmitting(true);
    try {
      const profile = await loginWithGoogle();
      navigate(profile.onboardingCompleted ? '/dashboard' : '/onboarding', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout showSideProps={false}>
      <BrandLogo size="md" />

      <div className="mt-3 flex items-center justify-center gap-3">
        <MascotImage
          src={CAMPUS_ASSETS.studentAvatar}
          alt="Campus Life student mascot"
          className="h-14 w-14 rounded-2xl object-cover shadow-sm"
        />
        <div className="text-left">
          <h2 className="font-heading text-lg font-bold text-[#102A66]">Create Student Account</h2>
          <p className="text-xs font-medium text-[#4A608A]">
            Access notes, PYQs & exam prep for your semester
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-4 rounded-[1.75rem] border border-white/80 bg-[#F7F3EC]/95 p-4 shadow-[0_14px_30px_-14px_rgba(16,42,102,0.18),inset_0_2px_0_rgba(255,255,255,0.9)] sm:p-5"
      >
        {error && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="relative flex items-center">
            <User className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type="text"
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-4 text-sm font-medium text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
            />
          </div>

          <div className="relative flex items-center">
            <AtSign className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type="text"
              placeholder="Username (optional)"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-4 text-sm font-medium text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
            />
          </div>

          <div className="relative flex items-center">
            <Mail className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-4 text-sm font-medium text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
            />
          </div>

          <div className="relative flex items-center">
            <Lock className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Password (min. 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-11 text-sm font-medium text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-full text-[#4A608A] hover:bg-[#EAF2FF]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="relative flex items-center">
            <Lock className="pointer-events-none absolute left-4 h-4.5 w-4.5 text-[#1454E8]" />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Confirm Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-11.5 w-full rounded-full border border-[#DCE5F5] bg-white pl-11 pr-4 text-sm font-medium text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:outline-none focus:ring-3 focus:ring-[#1454E8]/15"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="campus-btn-primary mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-white cursor-pointer disabled:opacity-70"
        >
          {submitting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <span>Create Account</span>
              <ArrowRight className="h-4.5 w-4.5" />
            </>
          )}
        </button>

        <div className="my-3.5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#102A66]/15" />
          <span className="text-xs font-semibold text-[#4A608A]">or</span>
          <div className="h-px flex-1 bg-[#102A66]/15" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-[#DCE5F5] bg-white text-sm font-semibold text-[#102A66] shadow-xs hover:bg-[#F8FAFF] cursor-pointer"
        >
          <GoogleLogo className="h-4.5 w-4.5" />
          <span>Sign Up with Google</span>
        </button>

        <p className="mt-4 text-center text-[13px] font-medium text-[#102A66]/85">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-[#1454E8] hover:underline">
            Login
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};
