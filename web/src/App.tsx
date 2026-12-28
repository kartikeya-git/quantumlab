import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bench3D } from './components/Bench3D';
import { TopBar } from './components/TopBar';
import { Inspector } from './components/Inspector';
import { Overlays } from './components/Overlays';
import { CircuitsStudio } from './components/CircuitsStudio';
import { ProDock } from './components/ProDock';
import { useStudio } from './store';

export const App: React.FC = () => {
  const init = useStudio((s) => s.init);
  const workspace = useStudio((s) => s.workspace);

  useEffect(() => {
    void init();
  }, [init]);

  // Global Studio Keyboard Shortcuts (for Bench workspace)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useStudio.getState().workspace !== 'bench') return;
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useStudio.getState().setCmdOpen(!useStudio.getState().cmdOpen);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) useStudio.getState().redo();
        else useStudio.getState().undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useStudio.getState().redo();
        return;
      }
      if (e.key === 'Escape') {
        const s = useStudio.getState();
        s.setCmdOpen(false);
        s.setGalleryOpen(false);
        s.setRadialPos(null);
        s.setPlacingPart(null);
        s.setAimingFromId(null);
        s.setWiringFrom(null);
        s.setCutawayFullScreen(false);
        s.openInWorldCutaway(null);
        if (!inInput) s.selectPart(null);
        return;
      }
      if (inInput) return;

      const s = useStudio.getState();
      if (e.key === 'Tab') { e.preventDefault(); s.setZen(!s.zen); }
      else if (e.key === ' ') {
        e.preventDefault();
        s.setRadialPos(s.radialPos ? null : { x: window.innerWidth * 0.42, y: window.innerHeight * 0.5 });
      } else if (e.key === 'ArrowRight') s.setStepIdx(s.stepIdx + 1);
      else if (e.key === 'ArrowLeft') s.setStepIdx(s.stepIdx - 1);
      else if (e.key.toLowerCase() === 'a' && s.selectedId) s.setAimingFromId(s.aimingFromId ? null : s.selectedId);
      else if (e.key.toLowerCase() === 'h') s.setNavTool(s.navTool === 'pan' ? 'orbit' : 'pan');
      else if (e.key.toLowerCase() === 'r' && s.placingPartType) s.rotatePlacingYaw(e.shiftKey ? -45 : 45);
      else if (e.key.toLowerCase() === 'r' && s.selectedId) s.rotatePart(s.selectedId, e.shiftKey ? -45 : 45);
      else if (e.key.toLowerCase() === 'd' && s.selectedId) { e.preventDefault(); s.duplicatePart(s.selectedId); }
      else if (e.key === 'Delete' && s.selectedId) s.deletePart(s.selectedId);
      else if (e.key.toLowerCase() === 'p') s.triggerWavePulse();
      else if (e.key.toLowerCase() === 'f') s.triggerCameraReset();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <TopBar />
      <motion.div
        animate={{ opacity: workspace === 'bench' ? 1 : 0, scale: workspace === 'bench' ? 1 : 0.99 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className={workspace === 'bench' ? 'block' : 'hidden'}
      >
        <Bench3D />
        <Inspector />
        <Overlays />
      </motion.div>
      <AnimatePresence mode="wait">
        {workspace === 'circuits' && (
          <motion.div
            key="circuits-workspace"
            initial={{ opacity: 0, scale: 0.988 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.988 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0"
          >
            <CircuitsStudio />
          </motion.div>
        )}
      </AnimatePresence>
      <ProDock />
    </div>
  );
};
