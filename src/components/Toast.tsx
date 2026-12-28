export function Toast({ message, tone, onClose }: { message: string; tone: 'success' | 'error' | 'info'; onClose: () => void }) {
  return (
    <div className={`toast ${tone}`} role="status" aria-live="polite" onClick={onClose}>
      {message}
    </div>
  );
}
