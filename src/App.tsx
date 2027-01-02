import { Suspense, lazy } from 'react';
import { AppPasswordGate } from './components/project/AppPasswordGate';

const MakerAppShell = lazy(() => import('./components/project/MakerAppShell'));

function BootFallback() {
  return (
    <div className="h-dvh w-full flex items-center justify-center bg-[#DCE3DA] dark:bg-[#0E110F] text-slate-800 dark:text-[#DEC37E]">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-current border-t-transparent animate-spin" />
        <span className="text-xs font-bold uppercase tracking-widest opacity-80">
          Loading StoryMaker…
        </span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppPasswordGate>
      <Suspense fallback={<BootFallback />}>
        <MakerAppShell />
      </Suspense>
    </AppPasswordGate>
  );
}
