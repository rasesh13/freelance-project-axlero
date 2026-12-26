import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import SearchModal from './components/SearchModal';
import KeyboardShortcutsModal from './components/KeyboardShortcutsModal';
import PageLoader from './components/PageLoader';
import useDocumentTitle from './hooks/useDocumentTitle';
import { normalizeTalent } from './utils/marketplaceRecords';
import {
  getStoredUser,
  authGetMe,
  authLogout,
  completeOAuthSignIn,
  getAuthToken,
  fetchTalents,
  //fetchProjects,
  subscribeNetworkStatus,
} from './api/client';

// Pages are loaded on demand so the first visit downloads less code
const HomePage = lazy(() => import('./pages/HomePage'));
const FindTalentPage = lazy(() => import('./pages/FindTalentPage'));
const FindWorkPage = lazy(() => import('./pages/FindWorkPage'));
const ProjectsHubPage = lazy(() => import('./pages/ProjectsHubPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const ResourcesPage = lazy(() => import('./pages/ResourcesPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const FreelancerProfilePage = lazy(() => import('./pages/FreelancerProfilePage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const PROTECTED_PAGES = new Set(['projects']);

function setHash(hash) {
  window.location.hash = hash;
}

const VALID_PAGES = ['home', 'talent', 'work', 'projects', 'pricing', 'resources', 'auth', 'profile'];

const PAGE_TITLES = {
  home: 'Hire Freelancers',
  talent: 'Find Talent',
  work: 'Find Work',
  projects: 'Projects Hub',
  pricing: 'Pricing',
  resources: 'Resources',
  auth: 'Sign In',
  notfound: 'Page not found',
};

export default function App() {
  const [currentPage, setCurrentPage] = useState('home');
  const [selectedFreelancer, setSelectedFreelancer] = useState(() => {
    try {
      const saved = sessionStorage.getItem('wv_selected_freelancer');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      const normalized = normalizeTalent(parsed);
      return typeof normalized?.id === 'string' && normalized.id.trim() ? normalized : null;
    } catch {
      return null;
    }
  });
  const [, setSelectedProject] = useState(null);
  const [projectsInitialTab, setProjectsInitialTab] = useState('projects');
  const [projectsTabNonce, setProjectsTabNonce] = useState(0);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [pendingRedirect, setPendingRedirect] = useState(null);
  const [authNotice, setAuthNotice] = useState('');

  const [currentUser, setCurrentUser] = useState(() => getStoredUser());

  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    try {
      return !!getAuthToken();
    } catch {
      return false;
    }
  });

  const [userRole, setUserRole] = useState(() => {
    try {
      const stored = getStoredUser();
      const role = stored?.role || localStorage.getItem("wv_user_role") || "client";
      return String(role).trim().toLowerCase();
    } catch {
      return "client";
    }
  });

  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  // Always points at the latest navigateToPage so global shortcuts never use stale login state
  const navigateRef = useRef(null);

  // Browser tab title for the current page
  const pageTitle =
    currentPage === 'profile' && selectedFreelancer?.name
      ? selectedFreelancer.name
      : PAGE_TITLES[currentPage];
  useDocumentTitle(pageTitle);

  useEffect(() => {
    return subscribeNetworkStatus((online) => {
      setIsOnline(online);
    });
  }, []);

  // Remember the selected freelancer for this browser tab so a refresh (F5)
  // keeps showing the same profile instead of falling back to the first talent.
  useEffect(() => {
    try {
      if (selectedFreelancer) {
        sessionStorage.setItem('wv_selected_freelancer', JSON.stringify(selectedFreelancer));
      } else {
        sessionStorage.removeItem('wv_selected_freelancer');
      }
    } catch {
      // ignore storage errors
    }
  }, [selectedFreelancer]);

  // Sign the user out cleanly when client.js reports a rejected/expired token.
  useEffect(() => {
    const handleUnauthorized = () => {
      const page = window.location.hash.replace('#', '');
      setCurrentUser(null);
      setIsLoggedIn(false);
      setUserRole('client');
      if (PROTECTED_PAGES.has(page)) {
        setAuthNotice('Your session expired. Please sign in again.');
        setPendingRedirect({ page, options: {} });
        setCurrentPage('auth');
        window.location.hash = 'auth';
      }
    };
    window.addEventListener('workverse:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('workverse:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (!window.location.hash.startsWith('#oauth=')) return;
    const code = window.location.hash.slice('#oauth='.length);
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#auth`);
    authLogout();
    completeOAuthSignIn(code)
      .then(({ user }) => {
        if (!user) throw new Error('No account was returned');
        setCurrentUser(user);
        setUserRole(user.role);
        setIsLoggedIn(true);
        setAuthNotice('');
        setCurrentPage('projects');
        setHash('projects');
      })
      .catch(() => {
        setAuthNotice('Social sign-in expired or failed. Please try again.');
        setCurrentPage('auth');
        setHash('auth');
      });
  }, []);

  // Verify session and hydrate initial defaults from live backend on mount
  useEffect(() => {
    let active = true;
    const token = getAuthToken();
    if (token) {
      authGetMe()
        .then((user) => {
          if (active && user) {
            setCurrentUser(user);
            setIsLoggedIn(true);
            if (user.role) setUserRole(user.role);
          }
        })
        .catch(() => {
          if (!active) return;
          console.warn('Session expired, logging out');
          authLogout();
          setCurrentUser(null);
          setIsLoggedIn(false);
          if (window.location.hash === '#projects') {
            setAuthNotice('Your session expired. Please sign in to access your Workspace.');
            setPendingRedirect({ page: 'projects', options: {} });
            setCurrentPage('auth');
            setHash('auth');
          }
        });
    }

    fetchTalents()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const talents = list
          .map(normalizeTalent)
          .filter((talent) => talent && typeof talent.id === 'string' && talent.id.trim());
        setSelectedFreelancer((previous) =>
          talents.find((talent) => talent.id === previous?.id) || talents[0] || null
        );
      })
      .catch(() => {});

    //fetchProjects()
      //.then((list) => {
        //if (Array.isArray(list) && list.length) {
          //setSelectedProject((prev) => prev || list[0]);
        //}
      //})
      //.catch(() => {});
    return () => { active = false; };
  }, []);

  const handleSetIsLoggedIn = (val) => {
    setIsLoggedIn(val);
    try {
      localStorage.setItem('wv_is_logged_in', String(val));
    } catch {
      // ignore
    }
  };

  const handleSetUserRole = (role) => {
    const normalizedRole = String(role || "client").trim().toLowerCase();
    setUserRole(normalizedRole);
    try {
      localStorage.setItem("wv_user_role", normalizedRole);
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    authLogout();
    setCurrentUser(null);
    setIsLoggedIn(false);
    setUserRole('client');
    setPendingRedirect(null);
    setAuthNotice('');
    if (currentPage === 'projects' || window.location.hash === '#projects') {
      setCurrentPage('home');
      setHash('home');
    }
  };

  // Global Hotkeys: Ctrl+K (Search), ? (Shortcuts Guide), Alt+1..5 (Quick Jump)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      const isInput = activeTag === 'input' || activeTag === 'textarea' || document.activeElement?.isContentEditable;

      // Ctrl/Cmd + K -> Toggle Global Search
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
        return;
      }

      // '?' (Shift + /) when not typing in an input field -> Toggle Shortcuts Modal
      if (e.key === '?' && !isInput && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }

      // Alt + Number Keys for fast page navigation
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
       if (e.key === '1') { e.preventDefault(); navigateRef.current?.('home'); }
if (e.key === '2') { e.preventDefault(); navigateRef.current?.('talent'); }
if (e.key === '3') { e.preventDefault(); navigateRef.current?.('work'); }
if (e.key === '4') { e.preventDefault(); navigateRef.current?.('projects'); }
if (e.key === '5') { e.preventDefault(); navigateRef.current?.('pricing'); }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Sync hash with page for browser back/forward navigation & enforce protected route guard
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');

      if (!hash) {
        setCurrentPage('home');
        return;
      }

      if (VALID_PAGES.includes(hash)) {
        if (PROTECTED_PAGES.has(hash) && !getAuthToken()) {
          setPendingRedirect({ page: hash, options: {} });
          setAuthNotice('Sign in to access your Client Projects Hub or Freelancer Workspace.');
          setCurrentPage('auth');
          setHash('auth');
          return;
        }
        setCurrentPage(hash);
      } else {
        setCurrentPage('notfound');
      }
    };

    if (window.location.hash) {
      handleHashChange();
    }

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigateToPage = (page, options = {}) => {
    const authed = isLoggedIn && !!getAuthToken();
    if (PROTECTED_PAGES.has(page) && !authed) {
      setPendingRedirect({ page, options });
      setAuthNotice(
        options?.notice || 'Sign in to access your Client Projects Hub or Freelancer Workspace.'
      );
      setCurrentPage('auth');
      setHash('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (page === 'profile' && options?.ownProfile) {
      fetchTalents()
        .then((list) => {
          const own = Array.isArray(list) ? list.find((talent) => talent.userId === currentUser?.id) : null;
          if (own) {
            setSelectedFreelancer(own);
            navigateToPage('profile');
          } else navigateToPage('projects', { tab: 'profile' });
        })
        .catch(() => navigateToPage('projects', { tab: 'profile' }));
      return;
    }

    if (page === 'auth') {
      setAuthNotice(options?.notice || '');
      if (options?.returnTo) {
        setPendingRedirect({ page: options.returnTo, options: options.returnOptions || {} });
      }
    } else {
      setAuthNotice('');
    }

    if (options && options.tab) {
      setProjectsInitialTab(options.tab);
      setProjectsTabNonce((n) => n + 1);
    } else if (page === 'projects') {
      setProjectsInitialTab('projects');
      setProjectsTabNonce((n) => n + 1);
    }
    setCurrentPage(page);
    setHash(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Keep the ref pointing at the newest navigateToPage after every render
useEffect(() => {
  navigateRef.current = navigateToPage;
});

  const handleAuthSuccess = (user, selectedRole) => {
    const effectiveRole = user?.role || selectedRole || 'client';
    if (user) setCurrentUser(user);
    handleSetUserRole(effectiveRole);
    handleSetIsLoggedIn(true);
    setAuthNotice('');

    const targetPage = pendingRedirect?.page || 'projects';
    const targetOpts = pendingRedirect?.options || {};
    setPendingRedirect(null);

    if (targetOpts?.tab) {
      setProjectsInitialTab(targetOpts.tab);
      setProjectsTabNonce((n) => n + 1);
    } else if (targetPage === 'projects') {
      setProjectsInitialTab('projects');
      setProjectsTabNonce((n) => n + 1);
    }
    setCurrentPage(targetPage);
    setHash(targetPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchResultSelect = (targetPage, item) => {
    setIsSearchOpen(false);
    if (targetPage === 'profile' && item) {
      setSelectedFreelancer(item);
    }
    if (targetPage === 'work' && item) {
      setSelectedProject(item);
    }
    navigateToPage(targetPage);
  };

  return (
    <div className="min-h-screen bg-[#FFF9F5] text-[#171717] flex flex-col font-sans selection:bg-[#FCE2D3] selection:text-[#F36B21]">
      {/* Top Universal Navbar */}
      <Navbar
        key={isLoggedIn ? currentUser?.id || 'signed-in' : 'guest'}
        currentPage={currentPage}
        setCurrentPage={navigateToPage}
        isLoggedIn={isLoggedIn}
        setIsLoggedIn={handleSetIsLoggedIn}
        userRole={userRole}
        setUserRole={handleSetUserRole}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          {currentPage === 'home' && (
            <HomePage
              setCurrentPage={navigateToPage}
              setSelectedFreelancer={setSelectedFreelancer}
              setSelectedProject={setSelectedProject}
              isLoggedIn={isLoggedIn}
            />
          )}

          {currentPage === 'talent' && (
            <FindTalentPage
              setCurrentPage={navigateToPage}
              setSelectedFreelancer={setSelectedFreelancer}
              isLoggedIn={isLoggedIn}
            />
          )}

          {currentPage === 'work' && (
            <FindWorkPage
              setCurrentPage={navigateToPage}
              setSelectedProject={setSelectedProject}
              isLoggedIn={isLoggedIn}
            />
          )}

          {currentPage === 'projects' && isLoggedIn && getAuthToken() && (
            <ProjectsHubPage
              setCurrentPage={navigateToPage}
              initialTab={projectsInitialTab}
              initialTabNonce={projectsTabNonce}
              userRole={userRole}
              setUserRole={handleSetUserRole}
              currentUser={currentUser}
              setCurrentUser={setCurrentUser}
              setSelectedFreelancer={setSelectedFreelancer}
            />
          )}

          {currentPage === 'projects' && (!isLoggedIn || !getAuthToken()) && (
            <AuthPage
              setCurrentPage={navigateToPage}
              setIsLoggedIn={handleSetIsLoggedIn}
              userRole={userRole}
              setUserRole={handleSetUserRole}
              setCurrentUser={setCurrentUser}
              authNotice={authNotice || 'Sign in to access your Client Projects Hub or Freelancer Workspace.'}
              onAuthSuccess={handleAuthSuccess}
            />
          )}

          {currentPage === 'pricing' && (
            <PricingPage
              setCurrentPage={navigateToPage}
              isLoggedIn={isLoggedIn}
            />
          )}

          {currentPage === 'resources' && (
            <ResourcesPage
              setCurrentPage={navigateToPage}
              isLoggedIn={isLoggedIn}
            />
          )}

          {currentPage === 'auth' && (
            <AuthPage
              setCurrentPage={navigateToPage}
              setIsLoggedIn={handleSetIsLoggedIn}
              userRole={userRole}
              setUserRole={handleSetUserRole}
              setCurrentUser={setCurrentUser}
              authNotice={authNotice}
              onAuthSuccess={handleAuthSuccess}
            />
          )}

          {currentPage === 'profile' && (
            <FreelancerProfilePage
              key={selectedFreelancer?.id || 'empty-profile'}
              freelancer={selectedFreelancer}
              setCurrentPage={navigateToPage}
              isLoggedIn={isLoggedIn}
              currentUser={currentUser}
              setCurrentUser={setCurrentUser}
              setSelectedFreelancer={setSelectedFreelancer}
            />
          )}

          {currentPage === 'notfound' && <NotFoundPage setCurrentPage={navigateToPage} />}
        </Suspense>
      </main>

      {/* Global Command Palette / Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectResult={handleSearchResultSelect}
      />

      {/* Keyboard Shortcuts Cheat Sheet Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
        navigateTo={navigateToPage}
      />

      {/* Footer on content pages */}
      {currentPage !== 'auth' && (
        <Footer setCurrentPage={navigateToPage} />
      )}

      {/* Offline Connectivity Notification Pill */}
      {!isOnline && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#171717] text-white px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2.5 text-xs font-medium border border-white/10 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
          <span>Offline mode active. Cached assets available.</span>
        </div>
      )}
    </div>
  );
}
