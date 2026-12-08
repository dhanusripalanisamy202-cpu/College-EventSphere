import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  Calendar,
  CreditCard,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PlusCircle,
  Search,
  Settings,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout({ title = 'EventSphere', children, onSearchSubmit }) {
  const { isAuthenticated, user, logout, unreadCount } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [gateNotice, setGateNotice] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const handleProtectedNav = (path) => {
    setMenuOpen(false);
    if (!isAuthenticated) {
      setGateNotice('Please register or login first to access any feature.');
      navigate('/register', { state: { message: 'Registration or login is required to access this page.' } });
      return;
    }
    navigate(path);
  };

  const handleSearchClick = () => {
    if (!isAuthenticated) {
      handleProtectedNav('/events');
      return;
    }
    setSearchOpen((prev) => !prev);
  };

  const submitSearch = (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      handleProtectedNav('/events');
      return;
    }
    if (onSearchSubmit) {
      onSearchSubmit(searchTerm);
    } else {
      navigate(`/events?search=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  const menuItems = [
    { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { label: 'Events', path: '/events', icon: Calendar },
    { label: 'Payments', path: '/payments', icon: CreditCard },
    { label: 'E-Certificate', path: '/certificates', icon: Award },
    { label: 'Student Registrations', path: '/organizer/registrations', icon: Users },
    { label: 'Settings', path: '/settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Mandatory Navigation Bar */}
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Top Left: Add Event button + Hamburger Menu + Brand/Title */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => handleProtectedNav('/add-event')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition"
              title="Add Event"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">Add Event</span>
            </button>

            <button
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 border border-slate-200 transition"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link
              to={isAuthenticated ? '/dashboard' : '/'}
              className="flex items-center gap-2 ml-1"
            >
              <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                {title}
              </span>
            </Link>
          </div>

          {/* Right: 1st Menus (Register/Login or Logout) + Notification, Search, Profile Icons */}
          <div className="flex items-center gap-2 sm:gap-3">
            {!isAuthenticated ? (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 text-brand-600 hover:bg-brand-50 text-sm font-semibold transition"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Register</span>
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Login</span>
                </Link>
              </>
            ) : (
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-semibold transition"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            )}

            {/* Mandatory Search Icon */}
            <button
              onClick={handleSearchClick}
              aria-label="Search events"
              title="Search"
              className="p-2 rounded-full text-slate-700 hover:bg-slate-100 border border-slate-200 transition"
            >
              <Search className="w-5 h-5" />
            </button>

            {/* Mandatory Notification Icon (always visible when logged in, and gated when logged out) */}
            <button
              onClick={() => handleProtectedNav('/notifications')}
              aria-label="Notifications"
              title="Notifications"
              className="relative p-2 rounded-full text-slate-700 hover:bg-slate-100 border border-slate-200 transition"
            >
              <Bell className="w-5 h-5" />
              {isAuthenticated && unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Mandatory Profile Icon */}
            <button
              onClick={() => handleProtectedNav('/profile')}
              aria-label="Profile"
              title="Profile"
              className="w-9 h-9 rounded-full overflow-hidden border border-slate-300 bg-slate-100 flex items-center justify-center hover:ring-2 hover:ring-brand-500 transition"
            >
              {isAuthenticated && user?.profile_logo ? (
                <img
                  src={user.profile_logo}
                  alt={user.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-5 h-5 text-slate-700" />
              )}
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && isAuthenticated && (
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5">
            <form onSubmit={submitSearch} className="max-w-3xl mx-auto flex gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search events by name, category, or organizer..."
                className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                autoFocus
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
              >
                Search
              </button>
            </form>
          </div>
        )}
      </header>

      {gateNotice && !isAuthenticated && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-800 px-4 py-2 text-sm text-center">
          {gateNotice}
        </div>
      )}

      {/* Slide-out Hamburger Menu Drawer */}
      {menuOpen && (
        <div className="no-print fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-900 text-lg">Menu</h2>
                <p className="text-xs text-slate-500">
                  {isAuthenticated ? `Signed in as ${user?.username}` : 'Register to unlock access'}
                </p>
              </div>
              <button
                onClick={() => setMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.path;
                return (
                  <button
                    key={item.path}
                    onClick={() => handleProtectedNav(item.path)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                      active
                        ? 'bg-brand-50 text-brand-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-3 mt-3 border-t border-slate-200">
                <button
                  onClick={() => handleProtectedNav('/add-event')}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Add New Event</span>
                </button>
              </div>
            </nav>

            <div className="p-3 border-t border-slate-200">
              {isAuthenticated ? (
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-sm font-semibold"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/register"
                    onClick={() => setMenuOpen(false)}
                    className="text-center px-3 py-2 rounded-xl border border-brand-600 text-brand-600 text-sm font-semibold"
                  >
                    Register
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMenuOpen(false)}
                    className="text-center px-3 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
                  >
                    Login
                  </Link>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
