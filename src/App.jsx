import React, { useRef, useState, useEffect, Suspense, lazy, useCallback } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import Projects from './components/Projects';
import Games from './components/Games';
import AIProjects from './components/AIprojects/AIProjects';
import MobileApps from './components/MobileApps';
import Products from './components/Products/Products';
import Hackathons from './components/Hackathons/Hackathons';
import Certificates from './components/Certificates';
import Courses from './components/Courses';
import ToolsCodes from './components/ToolsCodes';
import Skills from './components/Skills';
import Socials from './components/Socials';
import Contact from './components/Contact/Contact';
import Background from './components/Background';
import EmberBackground from './components/EmberBackground';
import Footer from './components/Footer';
import Sidebar from './components/Sidebar/Sidebar';
import Journey from './components/Journey/Journey';
import GameMode from './components/Game/GameMode';
import Terminal from './components/Terminal/Terminal';
import SpotifyPopup from './components/Header/SpotifyPopup';
import useGsapAnimations from "./Hooks/useGsapAnimations";
import './App.css';

const KaliOS = lazy(() => import('./components/KaliOS/KaliOS'));

function PortfolioView({ onOpenKali }) {
  const appRef = useRef(null);
  const progressBarRef = useRef(null);
  const [isJourneyOpen, setIsJourneyOpen] = useState(false);
  const [isGameOpen, setIsGameOpen] = useState(false);
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isSpotifyOpen, setIsSpotifyOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useGsapAnimations(appRef);

  useEffect(() => {
    const handleKeyDown = (e) => {
      // Toggle terminal with 'T' or '`'
      if ((e.key === 't' || e.key === 'T' || e.key === '`') && !isGameOpen && !isJourneyOpen) {
        setIsTerminalOpen(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGameOpen, isJourneyOpen]);

  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (progressBarRef.current) {
            const totalScroll = document.documentElement.scrollHeight - window.innerHeight;
            if (totalScroll > 0) {
              const currentScroll = window.pageYOffset || document.documentElement.scrollTop;
              const progress = Math.min(100, Math.max(0, (currentScroll / totalScroll) * 100));
              progressBarRef.current.style.width = `${progress}%`;
            }
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="App" ref={appRef}>
      <EmberBackground />
      <div className="scroll-progress-bar" ref={progressBarRef} style={{ width: '0%' }}></div>

      <Sidebar
        onOpenJourney={() => setIsJourneyOpen(true)}
        onOpenGame={() => setIsGameOpen(true)}
        onOpenTerminal={() => setIsTerminalOpen(true)}
        onOpenKali={onOpenKali}
      />

      <Terminal isOpen={isTerminalOpen} onClose={() => setIsTerminalOpen(false)} />
      <Journey isOpen={isJourneyOpen} onClose={() => setIsJourneyOpen(false)} />
      <GameMode isOpen={isGameOpen} onClose={() => setIsGameOpen(false)} />
      <SpotifyPopup isOpen={isSpotifyOpen} onClose={() => setIsSpotifyOpen(false)} />

      <Header
        onOpenJourney={() => setIsJourneyOpen(true)}
        onOpenGame={() => setIsGameOpen(true)}
        onOpenTerminal={() => setIsTerminalOpen(true)}
        onOpenKali={onOpenKali}
        onOpenSpotify={() => setIsSpotifyOpen(true)}
        isSpotifyOpen={isSpotifyOpen}
        setIsSpotifyOpen={setIsSpotifyOpen}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
      />
      <main>
        <Hero searchQuery={searchQuery} />
        <Projects searchQuery={searchQuery} setSearchQuery={setSearchQuery} />
        <Hackathons searchQuery={searchQuery} />
        <Products searchQuery={searchQuery} />
        <Games searchQuery={searchQuery} />
        <AIProjects searchQuery={searchQuery} />
        <MobileApps searchQuery={searchQuery} />
        <Certificates searchQuery={searchQuery} />
        <Courses searchQuery={searchQuery} />
        <ToolsCodes searchQuery={searchQuery} />
        <Skills searchQuery={searchQuery} />
        <Socials searchQuery={searchQuery} />
        <Contact searchQuery={searchQuery} />
        <Background searchQuery={searchQuery} />
      </main>
      <Footer />
    </div>
  );
}

function App() {
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname || '/');

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(path);
    window.scrollTo(0, 0);
  }, []);

  const isKaliRoute = currentPath.replace(/\/+$/, '') === '/kali';

  if (isKaliRoute) {
    return (
      <Suspense
        fallback={
          <div style={{ position: 'fixed', inset: 0, background: '#07090d', color: '#93c5fd', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'monospace' }}>
            Initializing Kali Linux Desktop Simulator...
          </div>
        }
      >
        <KaliOS onExit={() => navigate('/')} />
      </Suspense>
    );
  }

  return <PortfolioView onOpenKali={() => navigate('/kali')} />;
}

export default App;