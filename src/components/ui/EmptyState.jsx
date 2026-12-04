import React from 'react';
import { Inbox } from 'lucide-react';

export default function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="saas-empty">
      <div className="saas-empty-icon">
        <Icon size={20} />
      </div>
      {title && <h4>{title}</h4>}
      {description && <p>{description}</p>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}
