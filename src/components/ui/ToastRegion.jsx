import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function ToastRegion({ toasts = [], onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="saas-toast-region" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`saas-toast ${toast.type || 'success'}`} role="status">
          {toast.type === 'error' ? (
            <AlertCircle size={17} color="var(--saas-danger-fg)" style={{ flexShrink: 0, marginTop: 1 }} />
          ) : (
            <CheckCircle2 size={17} color="var(--saas-success-fg)" style={{ flexShrink: 0, marginTop: 1 }} />
          )}
          <span style={{ lineHeight: 1.45 }}>{toast.message}</span>
          {onDismiss && (
            <button
              type="button"
              className="saas-toast-close"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(toast.id)}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
