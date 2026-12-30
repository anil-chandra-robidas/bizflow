import Button from './Button.jsx';
import Modal from './Modal.jsx';

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
  error = null,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={loading ? undefined : onClose}
      title={title}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant="danger-outline" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-full bg-danger-bg text-danger flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            warning
          </span>
        </span>
        <div className="flex flex-col gap-2 min-w-0">
          <p className="font-body text-body-md text-on-surface leading-relaxed">{message}</p>
          {error && (
            <p className="font-body text-label-sm text-danger" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
