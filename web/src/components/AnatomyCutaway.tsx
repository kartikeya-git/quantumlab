import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Maximize2 } from 'lucide-react';
import { useStudio } from '../store';
import type { ComponentItem } from '../types';

type Family = 'isolator' | 'laser' | 'mirror' | 'splitter' | 'waveplate' | 'lens' | 'crystal' | 'detector';

function familyOf(type?: string): Family {
  if (!type) return 'isolator';
  if (type === 'isolator' || type === 'faraday') return 'isolator';
  if (['laser', 'emitter', 'sld', 'fock', 'entangled'].includes(type)) return 'laser';
  if (['mirror', 'coupler', 'retro', 'grating', 'slm'].includes(type)) return 'mirror';
  if (['bs', 'pbs', 'dichroic', 'fbs'].includes(type)) return 'splitter';
  if (['spdc', 'shg'].includes(type)) return 'crystal';
  if (['spad', 'powermeter', 'camera', 'spectrometer', 'polarimeter', 'bhd'].includes(type)) return 'detector';
  if (['lens', 'iris', 'slit', 'nd', 'bandpass', 'plate', 'block', 'spiral', 'cylens', 'modeconv', 'modefilter', 'collimator', 'fatt', 'fcirc'].includes(type)) {
    return 'lens';
  }
  return 'waveplate';
}

export function cutawayTitleFor(comp?: ComponentItem | null): string {
  const fam = familyOf(comp?.type);
  const name = comp?.name ? `${comp.name} · ` : '';
  if (fam === 'isolator') return `${name}ISO-810 Faraday Isolator`;
  if (fam === 'laser') return `${name}LASER-810 Resonator Cavity`;
  if (fam === 'mirror') return `${name}HR-MIRROR Kinematic Stack`;
  if (fam === 'splitter') return `${name}${comp?.type === 'pbs' ? 'PBS-810 Polarising Cube' : 'PBS-810 Beam Splitter'}`;
  if (fam === 'crystal') return `${name}BBO-SPDC Nonlinear Oven`;
  if (fam === 'detector') return `${name}SPAD-GEIGER Avalanche Diode`;
  if (fam === 'lens') return `${name}ACHR-LENS Optical Tube`;
  return `${name}PZT-QWP Phase / Waveplate`;
}

function plateSlug(fam: Family): string {
  if (fam === 'isolator') return 'anatomy-isolator';
  if (fam === 'laser') return 'anatomy-laser';
  if (fam === 'mirror') return 'anatomy-mirror';
  if (fam === 'splitter') return 'anatomy-splitter';
  if (fam === 'crystal') return 'anatomy-spdc';
  if (fam === 'detector') return 'anatomy-spad';
  if (fam === 'lens') return 'anatomy-lens';
  return 'anatomy-waveplate';
}

// Unified component-matched host for ALL 8 real, lines.mjs-audited, WebGL-animated Anatomy kit cutaways
export const AnatomyCutaway: React.FC<{
  comp?: ComponentItem | null;
  size?: 'dock' | 'bench' | 'full';
}> = ({ comp, size = 'dock' }) => {
  const theme = useStudio((s) => s.theme);
  const mode = useStudio((s) => s.mode);
  const sim = useStudio((s) => s.sim);
  const scene = useStudio((s) => s.scene);
  const setCutawayFullScreen = useStudio((s) => s.setCutawayFullScreen);

  const [exploded, setExploded] = useState(true);
  const [isoDir, setIsoDir] = useState(1);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const isLight = theme === 'light';
  const fam = familyOf(comp?.type);
  const slug = plateSlug(fam);
  const fullHref = `/mockups/${slug}${isLight ? '-light' : ''}.html`;
  const iframeSrc = size === 'full' ? fullHref : `${fullHref}?embed=1`;
  const heightCls = size === 'full' ? 'h-[72vh] min-h-[520px]' : size === 'bench' ? 'h-[392px]' : 'h-[388px]';

  const reading = comp ? sim?.detectors?.[comp.id] : undefined;
  const benchNm = Number(comp?.params?.wavelength_nm ?? scene.components.find((c) => c.type === 'laser')?.params?.wavelength_nm ?? 810);
  const livePowerMw = Number(comp?.params?.power_mw ?? 1.0);
  const livePiezoNm = Number(comp?.params?.piezo_nm ?? 0);
  const liveFocalMm = Number(comp?.params?.focal_mm ?? 100);
  const liveAngle = Number(comp?.params?.phase_deg ?? comp?.params?.angle_deg ?? 45);
  const liveR = Number(comp?.params?.R ?? 0.5);
  const liveRate = Number(reading?.rate ?? reading?.photon_flux ?? 2.3e6);
  const liveEff = Number(comp?.params?.eff ?? 0.65);
  const liveLen = Number(comp?.params?.length_mm ?? 10);

  const pushState = (nextExp = exploded, nextDir = isoDir) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    if (fam === 'isolator') {
      win.postMessage({ type: 'isolator', explode: nextExp ? 1 : 0, dir: nextDir, ideal: mode !== 'real', lam: benchNm }, '*');
    } else {
      win.postMessage(
        {
          type: 'optic',
          explode: nextExp ? 1 : 0,
          lam: benchNm,
          powerMw: livePowerMw,
          piezoNm: livePiezoNm,
          focalMm: liveFocalMm,
          R: liveR,
          isPbs: comp?.type === 'pbs',
          angleDeg: liveAngle,
          rate: liveRate,
          eff: liveEff,
          lenMm: liveLen,
        },
        '*',
      );
    }
  };

  useEffect(() => {
    pushState();
  }, [fam, exploded, isoDir, mode, benchNm, livePowerMw, livePiezoNm, liveFocalMm, liveAngle, liveR, liveRate, liveEff, liveLen, comp?.type]);

  return (
    <div className="flex flex-col gap-2">
      <iframe
        ref={iframeRef}
        key={`${slug}-${theme}-${size === 'full' ? 'full' : 'emb'}`}
        src={iframeSrc}
        onLoad={() => pushState()}
        title={cutawayTitleFor(comp)}
        className={`w-full ${heightCls} rounded-xl border block`}
        style={{ borderColor: 'var(--border)', background: isLight ? '#fbfbfa' : '#131313' }}
      />
      <div className="flex items-center gap-1.5 flex-wrap px-0.5">
        <button
          onClick={() => {
            const next = !exploded;
            setExploded(next);
            pushState(next, isoDir);
          }}
          className="pro-primary h-[26px] px-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer"
        >
          {exploded ? 'Assemble' : 'Explode'}
        </button>
        {fam === 'isolator' && (
          <button
            onClick={() => {
              const next = isoDir * -1;
              setIsoDir(next);
              pushState(exploded, next);
            }}
            className="pro-key h-[26px] px-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer"
            style={{ color: 'var(--ink)' }}
          >
            Flip Forward / Back
          </button>
        )}
        {size !== 'full' && (
          <button
            onClick={() => setCutawayFullScreen(true)}
            className="pro-key flex items-center gap-1 h-[26px] px-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer"
            style={{ color: 'var(--ink)' }}
            title="Expand Anatomy Cutaway to Full-Screen Theater"
          >
            <Maximize2 size={10.5} /> Full Screen
          </button>
        )}
        <a
          href={fullHref}
          target="_blank"
          rel="noreferrer"
          className="pro-key ml-auto flex items-center gap-1 h-[26px] px-2 rounded-[6px] text-[10.5px] font-medium no-underline"
          style={{ color: 'var(--ink2)' }}
        >
          New Tab <ExternalLink size={10} />
        </a>
      </div>
    </div>
  );
};
