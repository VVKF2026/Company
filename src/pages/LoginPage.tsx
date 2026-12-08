import React, { useState } from 'react';
import { useCrm } from '../context/CrmContext';

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, authError, settings, authReady, navigate } = useCrm();
  const [signingIn, setSigningIn] = useState(false);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-8 bg-light-background text-light-on-surface">
      <main className="w-full max-w-md flex flex-col gap-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-md bg-brand-navy text-on-brand-navy flex items-center justify-center font-headline text-headline-sm tracking-tight font-bold">
            VVK
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              Vijay Vallabh Knitfab
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Client Follow-up CRM
            </p>
          </div>
        </div>

        {/* Login Card */}
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-6 sm:p-8 flex flex-col gap-6">
          <header className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.18 7.21 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.5 0 9 0 11.68s.37 4.18 1.03 5.5l4-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.82 1.03 6.82l4 3.14c.98-2.94 3.73-5.21 6.97-5.21Z"
                />
              </svg>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Sign in with Google
              </h2>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Use your Vijay Vallabh Knitfab Google Workspace account to access assigned clients, daily follow-ups, and team reports.
            </p>
          </header>

          {authError && (
            <div
              role="alert"
              className="p-3 rounded bg-light-error-container text-light-on-error-container font-body text-body-sm flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                error
              </span>
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!authReady || signingIn}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded bg-brand-navy text-on-brand-navy font-label text-label-lg hover:bg-brand-navy-muted disabled:opacity-60 transition-colors"
          >
            <svg className="w-5 h-5 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.18 7.21 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.5 0 9 0 11.68s.37 4.18 1.03 5.5l4-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.82 1.03 6.82l4 3.14c.98-2.94 3.73-5.21 6.97-5.21Z"
              />
            </svg>
            <span>
              {!authReady
                ? 'Checking session...'
                : signingIn
                ? 'Signing in...'
                : 'Continue with Google'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-brand-navy text-brand-navy font-label text-label-md hover:bg-brand-navy/5 transition-colors"
          >
            <span>Open CRM Directly Without Sign-In</span>
            <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
          </button>

          {/* Security & Sync Footer */}
          <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-2">
            <div className="flex items-start gap-2.5">
              <span
                className="material-symbols-outlined text-[18px] text-success shrink-0 mt-0.5"
                aria-hidden="true"
              >
                verified_user
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Role-based workspace access connected with{' '}
                <span className="font-label text-light-on-surface">
                  {settings.spreadsheetName || 'VVK Client Directory'}
                </span>
                . Client source profiles remain read-only while follow-up history is managed inside the CRM.
              </p>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant pl-7">
              Workspace Administrator:{' '}
              <span className="font-mono text-mono-sm text-light-on-surface">
                info@vijayvallabhknitfab.com
              </span>
            </p>
          </div>
        </section>

        <footer className="text-center">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Vijay Vallabh Knitfab · Enterprise Sales &amp; Follow-up Platform
          </p>
        </footer>
      </main>
    </div>
  );
};
