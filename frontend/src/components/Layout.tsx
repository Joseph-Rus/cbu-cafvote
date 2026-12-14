import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user, logout, toasts, confirmMessage, resolveConfirm } = useApp();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (confirmMessage) {
      dialog.returnValue = '';
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [confirmMessage]);

  function handleDialogClose() {
    const dialog = dialogRef.current;
    resolveConfirm(dialog?.returnValue === 'ok');
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate('/');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="top-bar">
        <div className="container">
          <Link to="/" className="brand">
            <i className="bi bi-cup-hot" aria-hidden="true" /> CafVote
          </Link>

          <nav aria-label="Main">
            <NavLink to="/" end>
              Menu
            </NavLink>
            <NavLink to="/leaderboard">Leaderboard</NavLink>
            <NavLink to="/polls">Dish battles</NavLink>
            <NavLink to="/suggestions">Suggestions</NavLink>
            {user && <NavLink to="/favorites">Watchlist</NavLink>}
            {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
          </nav>

          <div className="account">
            {user ? (
              <>
                <NavLink to="/profile">
                  <i className="bi bi-person-circle" aria-hidden="true" /> {user.display_name}
                </NavLink>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  aria-busy={loggingOut}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login">Sign in</Link>
                <Link to="/register" className="btn btn-sm">
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="container">
        {children}
      </main>

      <footer className="container footer">
        <p>CafVote for CBU campus dining. Nutrition data from USDA FoodData Central.</p>
      </footer>

      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast toast-${item.type}`}>
            {item.message}
          </div>
        ))}
      </div>

      <dialog ref={dialogRef} aria-labelledby="confirm-text" onClose={handleDialogClose}>
        <p id="confirm-text">{confirmMessage ?? ''}</p>
        <form method="dialog">
          <button value="cancel" className="btn btn-secondary">
            Cancel
          </button>
          <button value="ok" className="btn btn-danger">
            Confirm
          </button>
        </form>
      </dialog>
    </>
  );
}
