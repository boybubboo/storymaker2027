import React, { Suspense, lazy, useEffect } from 'react';
import {
  CloudSyncErrorBoundary,
  CloudSyncProvider,
} from './CloudSyncProvider';
import { ProjectBrowser } from './ProjectBrowser';
import { useMakerStore } from '../../store/useMakerStore';
import { hydrateCustomFonts } from '../../utils/vaults/customFontVault';
import { HudSvgFilters } from '../../utils/hud/hudMaterials';

const EditorShell = lazy(() =>
  import('./EditorShell').then((m) => ({ default: m.EditorShell }))
);

const StudioLoadingFallback: React.FC<{ label?: string }> = ({ label = 'Loading Studio…' }) => (
  <div className="h-dvh w-full flex items-center justify-center bg-[#DCE3DA] dark:bg-[#0E110F] text-slate-800 dark:text-[#DEC37E]">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 rounded-full border-2 border-current border-t-transparent animate-spin" />
      <span className="text-xs font-bold uppercase tracking-widest opacity-80">{label}</span>
    </div>
  </div>
);

export const MakerAppShell: React.FC = () => {
  const store = useMakerStore();

  useEffect(() => {
    void hydrateCustomFonts();
  }, []);

  return (
    <CloudSyncErrorBoundary>
      <CloudSyncProvider store={store}>
        <HudSvgFilters />
        {store.currentProject ? (
          <Suspense fallback={<StudioLoadingFallback label="Opening Story Studio…" />}>
            <EditorShell store={store} />
          </Suspense>
        ) : (
          <ProjectBrowser store={store} />
        )}
      </CloudSyncProvider>
    </CloudSyncErrorBoundary>
  );
};

export default MakerAppShell;
