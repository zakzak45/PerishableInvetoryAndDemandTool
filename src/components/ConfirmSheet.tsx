import { strings as S } from '../i18n/strings';

export function ConfirmSheet({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      <div className="confirm-title">{title}</div>
      <div className="confirm-body">{body}</div>
      <div className="btn-row" style={{ marginTop: 18 }}>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          {S.common.cancel}
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </>
  );
}
