import type { PhysMode, SceneData, SimResult } from './types';

export interface LabMission {
  id: string;
  title: string;
  desc: string;
  pct: number;
  stat: string;
  done: boolean;
}

export interface MissionContext {
  presetId: string;
  scene: SceneData;
  sim: SimResult | null;
  mode: PhysMode;
  inWorldCutawayId: string | null;
  sweepOpen: boolean;
}

export function evaluateMissions(ctx: MissionContext): LabMission[] {
  const { presetId, scene, sim, mode, inWorldCutawayId, sweepOpen } = ctx;
  const detEntries = Object.entries(sim?.detectors || {});
  const rates = detEntries.map(([, d]) => d.rate ?? d.photon_flux ?? 0).filter((r) => r >= 0);
  const totRate = rates.reduce((a, b) => a + b, 0);
  const d1Share = totRate > 0 && rates.length >= 2 ? rates[0] / totRate : 0;
  const d2Share = totRate > 0 && rates.length >= 2 ? rates[1] / totRate : 0;
  const coinc = sim?.coincidences?.[0];
  const g2 = coinc?.g2;
  const bhdReadings = detEntries.map(([, d]) => d.noise_db).filter((v): v is number => v !== undefined);
  const minDb = bhdReadings.length ? Math.min(...bhdReadings) : null;
  const maxDb = bhdReadings.length ? Math.max(...bhdReadings) : null;

  const id = (presetId || '').toLowerCase();

  // 1. Mach-Zehnder Interferometer
  if (id === 'mz' || id.includes('mach')) {
    return [
      {
        id: 'mz-null',
        title: 'Dark Port Nulling',
        desc: 'Drag the Micrometer Phase Drum (or snap to 180°) to route > 95% of photons into Detector 2.',
        pct: Math.min(100, (d2Share / 0.95) * 100),
        stat: `D2 share: ${(d2Share * 100).toFixed(1)}% / 95%`,
        done: d2Share >= 0.95,
      },
      {
        id: 'mz-5050',
        title: '50/50 Quantum Balance',
        desc: 'Tune phase near 90° or 270° so both detectors split photon counts evenly (46–54%).',
        pct: rates.length >= 2 ? Math.max(0, Math.min(100, (1 - Math.abs(d1Share - 0.5) / 0.5) * 100)) : 0,
        stat: `Split: ${(d1Share * 100).toFixed(0)}% / ${(d2Share * 100).toFixed(0)}%`,
        done: rates.length >= 2 && Math.abs(d1Share - 0.5) <= 0.04,
      },
      {
        id: 'mz-cutaway',
        title: 'In-World Anatomy Cutaway',
        desc: 'Double-click any optic on the 3D table (or click Bench in the Inspector) to inspect its cutaway live.',
        pct: inWorldCutawayId ? 100 : 15,
        stat: inWorldCutawayId ? 'Cutaway active on bench!' : 'Double-click any 3D optic',
        done: inWorldCutawayId !== null,
      },
    ];
  }

  // 2. Hong-Ou-Mandel Dip
  if (id.includes('hom')) {
    const retro = scene.components.find((c) => c.type === 'retro');
    const shiftUm = Math.abs(Number(retro?.params?.shift_um ?? 0));
    const inDip = g2 !== undefined ? g2 < 0.3 : shiftUm < 10;
    const outDip = g2 !== undefined ? g2 > 0.7 : shiftUm >= 40;
    return [
      {
        id: 'hom-dip',
        title: 'Find the HOM Dip',
        desc: 'Align the delay stage near 0 μm so indistinguishable photon pairs bunch together (g²(0) < 0.30).',
        pct: g2 !== undefined ? Math.max(0, Math.min(100, ((1 - g2) / 0.7) * 100)) : inDip ? 100 : 25,
        stat: g2 !== undefined ? `g²(0) = ${g2.toFixed(3)} (target < 0.30)` : `Delay: ${shiftUm.toFixed(1)} μm`,
        done: inDip,
      },
      {
        id: 'hom-dist',
        title: 'Break Indistinguishability',
        desc: 'Shift the delay stage away from zero (> 40 μm) so photons become distinguishable and coincidences rise.',
        pct: Math.min(100, (shiftUm / 40) * 100),
        stat: `Delay offset: ${shiftUm.toFixed(1)} μm / 40 μm`,
        done: outDip,
      },
      {
        id: 'hom-sweep',
        title: 'Plot the HOM Dip Curve',
        desc: 'Open the Live Lab Oscilloscope (left Instruments bar) to sweep delay and plot the dip.',
        pct: sweepOpen ? 100 : 15,
        stat: sweepOpen ? 'Oscilloscope active!' : 'Open Oscilloscope on left bar',
        done: sweepOpen,
      },
    ];
  }

  // 3. Squeezed Light / Balanced Homodyne
  if (id.includes('squeez') || id.includes('homodyne') || minDb !== null) {
    const squeezed = minDb !== null && minDb <= -1.0;
    const antiSqueezed = maxDb !== null && maxDb >= 1.0;
    return [
      {
        id: 'sq-below',
        title: 'Beat the Shot-Noise Limit',
        desc: 'Tune the local-oscillator phase until the Balanced Homodyne Detector reads below −1.0 dB.',
        pct: minDb !== null ? Math.max(0, Math.min(100, (-minDb / 1.0) * 100)) : 0,
        stat: minDb !== null ? `BHD: ${minDb.toFixed(2)} dB (target < −1 dB)` : 'Check BHD reading',
        done: squeezed,
      },
      {
        id: 'sq-anti',
        title: 'Observe Anti-Squeezing',
        desc: 'Rotate LO phase by 90° to measure the orthogonal quadrature above shot noise (> +1.0 dB).',
        pct: maxDb !== null ? Math.max(0, Math.min(100, (maxDb / 1.0) * 100)) : 0,
        stat: maxDb !== null ? `BHD: +${Math.max(0, maxDb).toFixed(2)} dB` : 'Rotate LO phase 90°',
        done: antiSqueezed,
      },
      {
        id: 'sq-cutaway',
        title: 'Inspect Optical Hardware',
        desc: 'Open an In-World Anatomy Cutaway on any optic to inspect the internal beam geometry.',
        pct: inWorldCutawayId ? 100 : 15,
        stat: inWorldCutawayId ? 'Cutaway active!' : 'Click Bench in Inspector',
        done: inWorldCutawayId !== null,
      },
    ];
  }

  // 4. Antibunching / HBT / Single-Photon Source
  if (id.includes('hbt') || id.includes('anti') || id.includes('herald') || id.includes('single')) {
    const subPoisson = g2 !== undefined && g2 < 0.5;
    return [
      {
        id: 'hbt-g2',
        title: 'Verify Sub-Poissonian Light',
        desc: 'Confirm non-classical single-photon antibunching with g²(0) < 0.50 at the HBT correlator.',
        pct: g2 !== undefined ? Math.max(0, Math.min(100, ((1 - g2) / 0.5) * 100)) : 10,
        stat: g2 !== undefined ? `g²(0) = ${g2.toFixed(3)} (target < 0.50)` : 'Check Patch-Bay correlator',
        done: subPoisson,
      },
      {
        id: 'hbt-ideal',
        title: 'Compare Real vs Ideal',
        desc: 'Switch to Ideal mode in the Top Command Deck to see how detector dark counts affect g²(0).',
        pct: mode !== 'real' ? 100 : 20,
        stat: mode !== 'real' ? `Viewing ${mode} physics!` : 'Switch to Ideal or Theory',
        done: mode !== 'real',
      },
      {
        id: 'hbt-cutaway',
        title: 'Inspect SPAD Avalanche Die',
        desc: 'Select a SPAD detector and pop its live Anatomy Cutaway on the bench.',
        pct: inWorldCutawayId ? 100 : 15,
        stat: inWorldCutawayId ? 'Cutaway active!' : 'Double-click any detector',
        done: inWorldCutawayId !== null,
      },
    ];
  }

  // 5. Bell / CHSH / Entanglement / Quantum Eraser / BB84
  if (id.includes('bell') || id.includes('chsh') || id.includes('eras') || id.includes('bb84') || id.includes('qkd')) {
    const hasCoinc = (coinc?.rate ?? 0) > 0 || totRate > 0;
    const polOptic = scene.components.find((c) => ['hwp', 'qwp', 'polarizer'].includes(c.type));
    const angle = Number(polOptic?.params?.angle_deg ?? 0);
    return [
      {
        id: 'ent-signal',
        title: 'Verify Quantum Signal',
        desc: 'Confirm active photon counts or coincidences across the measurement arms.',
        pct: hasCoinc ? 100 : 15,
        stat: coinc ? `Coinc: ${coinc.rate.toFixed(1)} /s` : `${detEntries.length} active detectors`,
        done: hasCoinc,
      },
      {
        id: 'ent-basis',
        title: 'Rotate Measurement Basis',
        desc: 'Select a waveplate or polariser and rotate its axis angle away from 0° to test basis correlations.',
        pct: Math.min(100, (Math.abs(angle) / 22.5) * 100),
        stat: polOptic ? `${polOptic.name || polOptic.type}: ${angle.toFixed(1)}°` : 'Select a polariser/waveplate',
        done: Math.abs(angle) >= 15,
      },
      {
        id: 'ent-theory',
        title: 'Inspect Symbolic Derivation',
        desc: 'Switch to Theory mode in the Top Command Deck to inspect the closed-form quantum state.',
        pct: mode === 'theory' ? 100 : 20,
        stat: mode === 'theory' ? 'Theory mode active!' : 'Click Theory in Top Bar',
        done: mode === 'theory',
      },
    ];
  }

  // 6. Universal Lab Challenge Set (for Faraday Isolator, Cavity, Polarization, Custom benches)
  return [
    {
      id: 'gen-detect',
      title: 'Align Beam to Detector',
      desc: 'Ensure optical power reaches at least one detector on the breadboard.',
      pct: totRate > 0 ? 100 : 15,
      stat: totRate > 0 ? `${detEntries.length} detector(s) receiving light` : 'Route beam into a detector',
      done: totRate > 0,
    },
    {
      id: 'gen-cutaway',
      title: 'Inspect Hardware Cutaway',
      desc: 'Double-click any 3D optic to open its live Anatomy cutaway right on the table.',
      pct: inWorldCutawayId ? 100 : 15,
      stat: inWorldCutawayId ? 'Cutaway active!' : 'Double-click any 3D optic',
      done: inWorldCutawayId !== null,
    },
    {
      id: 'gen-theory',
      title: 'Compare Real vs Theory',
      desc: 'Switch to Theory or Ideal mode in the Top Command Deck to compare against ideal closed-form math.',
      pct: mode !== 'real' ? 100 : 20,
      stat: mode !== 'real' ? `Viewing ${mode} mode!` : 'Switch to Ideal / Theory',
      done: mode !== 'real',
    },
  ];
}
