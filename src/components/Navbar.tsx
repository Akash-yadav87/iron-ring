interface NavbarProps {
  activeView: 'home' | 'train';
  setActiveView: (view: 'home' | 'train') => void;
}

export default function Navbar({ activeView, setActiveView }: NavbarProps) {
  return (
    <header className="w-full border-b border-white/10 bg-ringBlack/80 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
        {/* Clean Editorial Wordmark (No Icon Box) */}
        <button
          onClick={() => setActiveView('home')}
          className="flex flex-col items-start leading-none group"
        >
          <span className="font-display text-3xl font-bold tracking-[0.06em] text-ringBone uppercase">
            IRON<span className="text-ringRed">RING</span>
            <span className="inline-block w-1.5 h-1.5 bg-ringRed ml-1 mb-0.5 align-baseline group-hover:scale-125 transition-transform" />
          </span>
          <span className="text-[9px] tracking-[0.38em] text-ringBone/40 uppercase mt-1">
            Fight Lab
          </span>
        </button>

        {/* Navigation */}
        <nav className="flex items-center gap-8">
          <button
            onClick={() => setActiveView('home')}
            className={`text-xs font-bold tracking-[0.2em] uppercase transition-colors ${
              activeView === 'home' ? 'text-ringBone' : 'text-ringBone/50 hover:text-ringBone'
            }`}
          >
            Overview
          </button>

          <button
            onClick={() => setActiveView('train')}
            className={`px-6 py-2.5 text-xs font-bold tracking-[0.18em] uppercase transition-all ${
              activeView === 'train'
                ? 'bg-ringVolt text-ringBlack'
                : 'bg-ringRed text-ringBone hover:bg-ringBone hover:text-ringBlack'
            }`}
          >
            Enter Ring
          </button>
        </nav>
      </div>
    </header>
  );
}