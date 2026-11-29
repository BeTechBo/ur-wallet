'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { logout } from '@/app/actions';
import { LogOut } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';

interface NavbarProps {
  initialIsLoggedIn?: boolean;
}

export default function Navbar({ initialIsLoggedIn = false }: NavbarProps) {
  const pathname = usePathname();
  const [isLoggedIn, setIsLoggedIn] = useState(initialIsLoggedIn);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    supabase.auth.getUser().then(({ data }) => {
      if (active) {
        setIsLoggedIn(Boolean(data?.user));
      }
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setIsLoggedIn(Boolean(session?.user));
      }
    });

    return () => {
      active = false;
      subscription?.subscription?.unsubscribe();
    };
  }, [pathname]);

  const isPublicAuthPage =
    pathname === '/' ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/auth');

  const showLogout = isLoggedIn && !isPublicAuthPage;

  const logoHref = pathname.startsWith('/admin')
    ? '/admin'
    : showLogout
      ? '/wallet'
      : '/';

  return (
    <nav className="w-full bg-white border-b border-secondary shadow-sm">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-24 items-center">

          <Link href={logoHref} className="flex items-center space-x-4">
            <div className="bg-white rounded-full overflow-hidden border border-secondary shadow-sm">
              <img src="/logo.jpg" alt="Logo" className="h-20 w-20 object-cover" />
            </div>
            <div>
              <span className="text-xl font-bold text-foreground block">
                The Upper Room
              </span>
              <span className="text-xs text-primary font-medium tracking-widest uppercase">
                AUC dorms Community
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <a
              href="https://www.instagram.com/the_upper_room_gathering"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-purple-600 hover:text-purple-700 transition-colors p-2 bg-purple-50 hover:bg-purple-100 rounded-full border border-purple-200"
              title="Follow us on Instagram"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
              </svg>
            </a>

            {showLogout && (
              <form action={logout}>
                <button
                  type="submit"
                  title="Log out"
                  className="flex items-center gap-2 text-sm font-semibold text-foreground/60 hover:text-red-600 transition-colors px-3 py-2 bg-secondary/40 hover:bg-red-50 rounded-full border border-secondary hover:border-red-200"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </form>
            )}
          </div>

        </div>
      </div>
    </nav>
  );
}
