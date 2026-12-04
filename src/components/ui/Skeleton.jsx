import React from 'react';

export function SkeletonBlock({ width = '100%', height = 16, style }) {
  return (
    <span
      className="saas-skeleton"
      style={{ width, height, ...style }}
      aria-hidden="true"
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard">
      <div className="oa-stats">
        {[1, 2, 3, 4].map((i) => (
          <div key={i}>
            <SkeletonBlock width="55%" height={12} />
            <SkeletonBlock width="40%" height={28} style={{ marginTop: 14 }} />
          </div>
        ))}
      </div>
      <div className="oa-panel">
        <SkeletonBlock width="180px" height={18} />
        <SkeletonBlock width="100%" height={140} style={{ marginTop: 16 }} />
      </div>
    </div>
  );
}
