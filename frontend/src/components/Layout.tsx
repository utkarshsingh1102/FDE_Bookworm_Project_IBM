import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';

export function Layout() {
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[70] focus:bg-primary focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <Navbar />
      <main id="main"><Outlet /></main>
    </div>
  );
}
