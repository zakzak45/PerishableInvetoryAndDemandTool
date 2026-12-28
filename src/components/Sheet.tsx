import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { strings as S } from '../i18n/strings';

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="sheet">
        <div className="sheet-header">
          <div>
            {title && <div className="sheet-title">{title}</div>}
            {subtitle && <div className="sheet-subtitle">{subtitle}</div>}
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label={S.a11y.close}>
            <X />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}
