'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { updatePassword } from '@/app/actions';
import { SubmitButton } from '@/components/SubmitButton';
import { createClient } from '@/utils/supabase/client';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const errorMsg = searchParams.get('error');
  const tokenHash = searchParams.get('token_hash') || '';
  const code = searchParams.get('code') || '';

  useEffect(() => {
    if (!code) return;
    const supabase = createClient();
    supabase.auth.exchangeCodeForSession(code).catch(() => {});
  }, [code]);

  return (
    <div className="flex flex-col justify-center py-20 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center mb-8">
          <div className="bg-white p-3 rounded-full shadow-md border border-secondary overflow-hidden">
            <img src="/logo.jpg" alt="The Upper Room Logo" className="h-36 w-36 object-cover rounded-full" />
          </div>
        </div>
        <h2 className="mt-2 text-center text-3xl font-extrabold text-foreground">
          Set a new password
        </h2>
        <p className="mt-2 text-center text-sm text-foreground/70">
          Choose a strong password for your account.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 border border-secondary">
          {errorMsg && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm font-medium text-center">
              {errorMsg}
            </div>
          )}

          <form className="space-y-6" action={updatePassword}>
            <input type="hidden" name="tokenHash" value={tokenHash} />

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-foreground">
                New Password
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  className="appearance-none block w-full px-3 py-2 border border-secondary rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm bg-background/50"
                />
              </div>
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-foreground">
                Confirm New Password
              </label>
              <div className="mt-1">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  className="appearance-none block w-full px-3 py-2 border border-secondary rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm bg-background/50"
                />
              </div>
            </div>

            <div>
              <SubmitButton
                loadingText="Updating..."
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-primary-foreground bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary transition-colors"
              >
                Update Password
              </SubmitButton>
            </div>
          </form>

          <div className="mt-6 text-center">
            <Link
              href="/forgot-password"
              className="text-sm font-semibold text-foreground/60 hover:text-foreground transition-colors"
            >
              Request a new reset link
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20">Loading...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
