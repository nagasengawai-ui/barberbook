import React from 'react';
import Modal from './Modal.jsx';

export default function ConfirmDialog({
  open,
  title = 'Confirm action',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onCancel}
      title={title}
      footer={
        <>
          <button
            type="button"
            className="saas-btn"
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`saas-btn ${variant === 'danger' ? 'saas-btn-danger' : 'saas-btn-primary'}`}
            disabled={loading}
            onClick={onConfirm}
          >
            {loading ? 'Please wait...' : confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--saas-ink-secondary)' }}>
        {message}
      </p>
    </Modal>
  );
}
