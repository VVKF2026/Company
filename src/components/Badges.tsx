import React from 'react';
import { CadenceStatus, FollowUpStatus, TierCode } from '../types/crm';

const STATUS_LABELS: Record<FollowUpStatus, string> = {
  OVERDUE: 'Overdue',
  'DUE TODAY': 'Due Today',
  'NO DATE': 'No Date',
  'THIS WEEK': 'This Week',
  UPCOMING: 'Upcoming',
};

const FREQUENCY_LABELS: Record<CadenceStatus, string> = {
  'NEVER CONTACTED': 'Never Contacted',
  EXCEEDED: 'Frequency Exceeded',
  OK: 'On Schedule',
};

export const TierBadge: React.FC<{ tier: TierCode; labelSuffix?: string }> = ({
  tier,
  labelSuffix,
}) => {
  const classes =
    tier === 'A'
      ? 'bg-info-container text-on-info-container'
      : tier === 'B'
      ? 'bg-light-secondary-container text-light-on-secondary-container'
      : 'bg-light-surface-container text-light-on-surface-variant';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded font-label text-label-sm whitespace-nowrap ${classes}`}
    >
      Tier {tier}
      {labelSuffix ? ` · ${labelSuffix}` : ''}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: FollowUpStatus; labelOverride?: string }> = ({
  status,
  labelOverride,
}) => {
  let classes = 'bg-light-surface-container text-light-on-surface-variant';
  if (status === 'OVERDUE') {
    classes = 'bg-light-error-container text-light-on-error-container';
  } else if (status === 'DUE TODAY') {
    classes = 'bg-warning-container text-on-warning-container';
  } else if (status === 'THIS WEEK') {
    classes = 'bg-info-container text-on-info-container';
  } else if (status === 'UPCOMING') {
    classes = 'bg-success-container text-on-success-container';
  }

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded font-label text-label-sm whitespace-nowrap ${classes}`}
    >
      {labelOverride ?? STATUS_LABELS[status] ?? status}
    </span>
  );
};

export const CadenceBadge: React.FC<{ cadence: CadenceStatus }> = ({ cadence }) => {
  let classes = 'bg-success-container text-on-success-container';
  if (cadence === 'EXCEEDED') {
    classes = 'bg-light-error-container text-light-on-error-container';
  } else if (cadence === 'NEVER CONTACTED') {
    classes = 'bg-warning-container text-on-warning-container';
  }

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded font-label text-label-sm whitespace-nowrap ${classes}`}
    >
      {FREQUENCY_LABELS[cadence] ?? cadence}
    </span>
  );
};
