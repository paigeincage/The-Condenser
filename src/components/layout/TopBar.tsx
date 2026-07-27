import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';

interface TopBarProps {
  title: string;
  back?: boolean;
  right?: React.ReactNode;
}

export function TopBar({ title, back, right }: TopBarProps) {
  const nav = useNavigate();

  return (
    <header className="app-topbar">
      <div className="app-topbar__leading">
        {back && (
          <button
            type="button"
            onClick={() => nav(-1)}
            aria-label="Go back"
            className="app-topbar__back"
          >
            <ChevronLeft aria-hidden="true" size={20} strokeWidth={2} />
          </button>
        )}
        <h1 className="app-topbar__title">{title}</h1>
      </div>
      {right && <div className="app-topbar__right">{right}</div>}
    </header>
  );
}
