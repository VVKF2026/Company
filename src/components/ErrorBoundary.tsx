import React from 'react';
import { firebaseProjectId, firestoreDatabaseId } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error.message || 'Unexpected application error';
    let display = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        display = `${parsed.error}${parsed.path ? ` (Path: ${parsed.path})` : ''}`;
      }
    } catch {
      // Plain error message
    }
    const isQuotaError = /Quota exceeded/i.test(display);
    return {
      hasError: true,
      message: display,
      isQuotaError,
    };
  }

  render() {
    if (this.state.hasError) {
      const upgradeUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/firestore/databases/${firestoreDatabaseId}/data?openUpgradeDialog=true`;
      return (
        <div className="min-h-screen bg-light-background flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-light-surface border border-light-outline-variant rounded-lg p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-light-error text-[24px]">
                error
              </span>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                {this.state.isQuotaError ? 'Service Usage Limit Reached' : 'Something went wrong'}
              </h2>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant break-words">
              {this.state.message}
            </p>
            {this.state.isQuotaError && (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Daily usage limits reset at midnight Pacific. Administrators can review usage in{' '}
                <a
                  href={upgradeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand-navy underline"
                >
                  Workspace Console
                </a>
                .
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded bg-brand-navy text-on-brand-navy font-label text-label-md hover:opacity-90"
              >
                Reload CRM
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
