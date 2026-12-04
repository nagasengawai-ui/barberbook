import React from 'react';

export default function StatusBadge({ value, classPrefix = '' }) {
  const raw = String(value || 'unknown').toLowerCase();
  const slug = raw.replace(/\s+/g, '-');
  const legacyClass = classPrefix ? `${classPrefix} ${raw}` : '';

  return (
    <span className={`saas-status ${slug} ${legacyClass}`.trim()}>
      <span className="saas-status-dot" aria-hidden="true" />
      {raw.replaceAll('_', ' ')}
    </span>
  );
}
