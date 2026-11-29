import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";

export function Loading({ label = "Loading live data" }: { label?: string }) {
  return (
    <div className="loading-block" role="status" aria-label={label}>
      <div className="feedback loading-state">
        <LoaderCircle size={16} className="spin" />
        <span>{label}</span>
      </div>
      <div className="skeleton-lines" aria-hidden="true">
        <i /><i /><i />
      </div>
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="feedback error-state" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
    </div>
  );
}

export function SuccessToast({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="toast-success" role="status" aria-live="polite">
      <CheckCircle2 size={16} />
      <span>{message}</span>
      <button onClick={onDismiss} aria-label="Dismiss notification"><X size={14} /></button>
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">—</div>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
