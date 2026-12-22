import { useState } from 'react';
import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import LiveTracker from './components/LiveTracker';

export default function App() {
  const [activeView, setActiveView] = useState<'home' | 'train'>('home');

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar activeView={activeView} setActiveView={setActiveView} />
      <main className="flex-1">
        {activeView === 'home' ? (
          <HeroSection onStart={() => setActiveView('train')} />
        ) : (
          <LiveTracker />
        )}
      </main>
      <footer className="border-t border-white/10 py-6 mt-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ringBone/50">
          <span className="font-display tracking-[0.2em] uppercase text-ringBone/80">
            IRON RING <span className="text-ringRed">AI</span>
          </span>
          <span>
            Built with React, TypeScript &amp; MediaPipe Pose • Made by{' '}
            <a
              href="https://www.instagram.com/unhidden_akash/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ringBone font-semibold hover:text-ringVolt underline underline-offset-4 transition-colors"
            >
              Akash Yadav
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}