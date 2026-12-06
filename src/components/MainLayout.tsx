import { ReactNode } from 'react';
import Header from './Header';
import Footer from './Footer';
import { CommandPalette } from './ui/CommandPalette';
import { VisitorModal } from './VisitorModal';
import { PageViewTracker } from './PageViewTracker';

interface MainLayoutProps {
  children: ReactNode;
}

/**
 * Main public layout — wraps Header, content, and Footer.
 * Used by all public-facing pages.
 */
const MainLayout = ({ children }: MainLayoutProps) => {
  return (
    <div className="min-h-screen w-full max-w-full flex flex-col overflow-x-clip">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:bg-card focus:p-3 print:hidden">Skip to main content</a>
      <Header />
      <main id="main-content" tabIndex={-1} className="flex-grow w-full max-w-full min-w-0">{children}</main>
      <Footer />
      <VisitorModal />
      <CommandPalette />
      <PageViewTracker />
    </div>
  );
};

export default MainLayout;
