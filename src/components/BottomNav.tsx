import { ClipboardCheck, Home, MoreHorizontal, Plus, ShoppingCart } from 'lucide-react';
import { strings as S } from '../i18n/strings';

type Tab = 'today' | 'sell' | 'add' | 'count' | 'more';

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="Main">
      <button type="button" className={`nav-button ${tab === 'today' ? 'active' : ''}`} onClick={() => onChange('today')}>
        <Home />
        <span>{S.nav.today}</span>
      </button>
      <button type="button" className={`nav-button ${tab === 'sell' ? 'active' : ''}`} onClick={() => onChange('sell')}>
        <ShoppingCart />
        <span>{S.nav.sell}</span>
      </button>
      <button type="button" className="nav-add" onClick={() => onChange('add')} aria-label={S.nav.add}>
        <Plus />
      </button>
      <button type="button" className={`nav-button ${tab === 'count' ? 'active' : ''}`} onClick={() => onChange('count')}>
        <ClipboardCheck />
        <span>{S.nav.count}</span>
      </button>
      <button type="button" className={`nav-button ${tab === 'more' ? 'active' : ''}`} onClick={() => onChange('more')}>
        <MoreHorizontal />
        <span>{S.nav.more}</span>
      </button>
    </nav>
  );
}
