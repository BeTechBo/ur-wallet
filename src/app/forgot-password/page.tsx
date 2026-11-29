'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { forgotPassword } from '@/app/actions';
import { SubmitButton } from '@/components/SubmitButton';

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const errorMsg = searchParams.get('error');
  const success = searchParams.get('success');

  return (
    <div className="flex flex-col justify-center py-20 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center mb-8">
          <div className="bg-white p-3 rounded-full shadow-md border border-secondary overflow-hidden">
            <img src="/logo.jpg" alt="The Upper Room Logo" className="h-36 w-36 object-cover rounded-full" />
          </div>
        </div>
        <h2 className="mt-2 text-center text-3xl font-extrabold text-foreground">
          Forgot your password?
        </h2>
        <p className="mt-2 text-center text-sm text-foreground/70">
          Enter your email and we will send you a reset link.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 border border-secondary">

          {success ? (
            <div className="text-center">
              <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm font-semibold">
                If an account exists with that email, we sent a password reset link to your inbox.
              </div>
              <Link
                href="/"
                className="text-sm font-semibold text-primary hover:text-primary/80 transition-colors"
              >
                Back to Sign In
              </Link>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm font-medium text-center">
                  {errorMsg}
                </div>
              )}

              <form className="space-y-6" action={forgotPassword}>
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-foreground">
                    Email address
                  </label>
                  <div className="mt-1">
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      className="appearance-none block w-full px-3 py-2 border border-secondary rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm bg-background/50"
                    />
                  </div>
                </div>

                <div>
                  <SubmitButton
                    loadingText="Sending..."
                    className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-primary-foreground bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary transition-colors"
                  >
                    Send Reset Link
                  </SubmitButton>
                </div>
              </form>

              <div className="mt-6 text-center">
                <Link
                  href="/"
                  className="text-sm font-semibold text-foreground/60 hover:text-foreground transition-colors"
                >
                  Back to Sign In
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20">Loading...</div>}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
