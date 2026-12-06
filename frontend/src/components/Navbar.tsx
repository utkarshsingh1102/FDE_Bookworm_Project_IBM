import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { BookIcon, CartIcon, CloseIcon, MenuIcon, MoonIcon, SunIcon, UserIcon } from './Icons';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';

const links = [
  { to: '/orders', label: 'My Orders' },
  { to: '/wishlist', label: 'My Wishlist' },
  { to: '/writers', label: 'My Writers' },
];

export function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const { theme, toggle } = useTheme();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDoc = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [menu]);

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `px-1 py-1 text-sm transition-colors hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${isActive ? 'text-fg' : 'text-muted'}`;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-nav">
      <div className="flex h-12 items-center gap-4 px-4">
        <button type="button" className="md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)}>
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
        <Link to="/" className="flex items-center gap-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <BookIcon /> <span>Book Worm</span>
        </Link>
        <span className="hidden h-6 w-px bg-line md:block" aria-hidden="true" />
        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          {links.map((l) => <NavLink key={l.to} to={l.to} className={linkCls}>{l.label}</NavLink>)}
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <button type="button" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} className="hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <Link to="/cart" className="relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-label={`Shopping cart, ${count} item${count === 1 ? '' : 's'}`}>
            <CartIcon />
            {count > 0 && (
              <span data-testid="cart-badge" className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-badge px-1 text-[10px] font-semibold text-white">{count}</span>
            )}
          </Link>
          {user ? (
            <div className="relative" ref={menuRef}>
              <button type="button" aria-haspopup="menu" aria-expanded={menu} aria-label="User menu" onClick={() => setMenu((m) => !m)} className="flex focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <UserIcon />
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 mt-3 w-60 border border-line bg-surface py-2 text-sm shadow-lg">
                  <div className="border-b border-line px-4 pb-2">
                    <div className="font-semibold">{user.name}</div>
                    <div className="truncate text-muted">{user.email}</div>
                    <div className="mt-1 text-xs text-muted">{user.giftPoints} gift points &middot; Wallet ₹{user.walletBalance}</div>
                  </div>
                  <Link role="menuitem" to="/orders" className="block px-4 py-2 hover:bg-field" onClick={() => setMenu(false)}>My Orders</Link>
                  <button role="menuitem" type="button" className="block w-full px-4 py-2 text-left hover:bg-field" onClick={() => { setMenu(false); logout(); nav('/'); }}>Log out</button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="text-sm hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Log in</Link>
          )}
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line bg-nav px-4 py-2 md:hidden">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => `block py-3 text-sm ${isActive ? 'text-fg' : 'text-muted'}`} onClick={() => setOpen(false)}>{l.label}</NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
