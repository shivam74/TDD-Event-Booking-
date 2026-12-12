import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition ${
      isActive ? 'text-stone-950' : 'text-stone-600 hover:text-stone-950'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-xs font-bold tracking-wider text-white">
              ST
            </span>
            <span className="text-base font-semibold tracking-tight text-stone-950">
              StagePass
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 sm:flex">
            <NavLink to="/" end className={linkClass}>
              Events
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/bookings" className={linkClass}>
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={linkClass}>
                Admin
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {isAuthenticated && user ? (
            <>
              <span className="hidden text-sm text-stone-600 md:inline">
                {user.name}
                {isAdmin && (
                  <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-stone-700">
                    Admin
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 hover:text-stone-950"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-stone-900 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-stone-800"
              >
                Create account
              </Link>
            </>
          )}
        </div>
      </div>

      {isAuthenticated && (
        <nav
          aria-label="Mobile navigation"
          className="flex items-center gap-5 border-t border-stone-100 px-4 py-2 sm:hidden"
        >
          <NavLink to="/" end className={linkClass}>
            Events
          </NavLink>
          <NavLink to="/bookings" className={linkClass}>
            My Bookings
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={linkClass}>
              Admin
            </NavLink>
          )}
        </nav>
      )}
    </header>
  );
}
