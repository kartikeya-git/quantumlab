import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

/** Optical Bench: precision dispersive prism with incident & refracted beam */
export const BenchPrismIcon: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 4.2L20.2 18.8H3.8L12 4.2Z"
      fill="currentColor"
      fillOpacity="0.12"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <line x1="2.2" y1="13.2" x2="8.8" y2="13.2" stroke="var(--beam)" strokeWidth="1.75" strokeLinecap="round" />
    <line x1="14.9" y1="12.2" x2="21.8" y2="9.8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    <line x1="15.4" y1="13.8" x2="21.8" y2="14.6" stroke="currentColor" strokeWidth="1.35" strokeOpacity="0.55" strokeLinecap="round" />
  </svg>
);

/** Circuits Studio: clean 2-qubit quantum gate & CNOT bridge */
export const CircuitsGateIcon: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <line x1="2.5" y1="8" x2="21.5" y2="8" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="2.5" y1="16" x2="21.5" y2="16" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
    <rect x="4.5" y="4.8" width="6.4" height="6.4" rx="1.6" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.6" />
    <line x1="16" y1="8" x2="16" y2="19.5" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="16" cy="8" r="2.2" fill="currentColor" />
    <circle cx="16" cy="16" r="3.4" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.6" />
    <line x1="13.5" y1="16" x2="18.5" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Optics Library: sidebar catalog with miniature beam-splitter cube */
export const OpticsShelfIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.2" y="4" width="17.6" height="16" rx="3" stroke="currentColor" strokeWidth="1.65" />
    <line x1="9.2" y1="4.4" x2="9.2" y2="19.6" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.65" />
    <rect x="12.2" y="8.2" width="5.8" height="5.8" rx="1.2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.4" />
    <line x1="12.6" y1="13.6" x2="17.6" y2="8.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
  </svg>
);

/** 3D Orbit Gimbal: precision optical mount orbit rings */
export const OrbitGimbalIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <ellipse cx="12" cy="12" rx="8.5" ry="4.4" transform="rotate(-24 12 12)" stroke="currentColor" strokeWidth="1.6" />
    <ellipse cx="12" cy="12" rx="8.5" ry="4.4" transform="rotate(36 12 12)" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" />
    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
  </svg>
);

/** Live Oscilloscope: interference fringe trace inside calibrated graticule */
export const ScopeWaveIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="15" rx="3" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeWidth="1.6" />
    <line x1="3.5" y1="12" x2="20.5" y2="12" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" strokeDasharray="2 2" />
    <path
      d="M5.5 14.5C7 14.5 7.6 8.2 9.4 8.2C11.2 8.2 12 15.8 13.8 15.8C15.6 15.8 16.4 8.6 18.5 9.6"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Anatomy Cutaway: isometric exploded optical cube with section plane */
export const CutawayCubeIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 3.4L19.4 7.6V16.4L12 20.6L4.6 16.4V7.6L12 3.4Z" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M4.8 7.7L12 11.8L19.2 7.7" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <line x1="12" y1="11.8" x2="12" y2="20.2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8.5 5.6L15.5 14.2" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2 2" strokeLinecap="round" />
  </svg>
);

/** Guided Lab Challenges: calibrated optical alignment reticle */
export const ReticleChallengeIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.5" />
    <line x1="12" y1="2.4" x2="12" y2="6.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="12" y1="17.8" x2="12" y2="21.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="2.4" y1="12" x2="6.2" y2="12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="17.8" y1="12" x2="21.6" y2="12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** Fire Quantum Pulse: genuine Gaussian wavepacket envelope */
export const WavepacketPulseIcon: React.FC<IconProps> = ({ size = 19, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M2.5 12H5.5C6.8 12 7.2 9.4 8.2 9.4C9.2 9.4 9.5 15.6 10.6 15.6C11.7 15.6 12 5.4 13.1 5.4C14.2 5.4 14.6 17.8 15.7 17.8C16.8 17.8 17.2 10.4 18.2 10.4C19.2 10.4 19.6 12 21.5 12"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M5 12C7.8 6.4 16.2 6.4 19 12"
      stroke="currentColor"
      strokeOpacity="0.32"
      strokeWidth="1.2"
      strokeDasharray="2 2"
      strokeLinecap="round"
    />
  </svg>
);

/** Lab Report: scientific plate document with calibration bars */
export const LabReportIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M6.5 3.5H14.5L18.5 7.5V20.5H6.5V3.5Z" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M14.2 3.8V7.8H18.2" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <line x1="9.2" y1="11.5" x2="15.8" y2="11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="9.2" y1="14.8" x2="13.8" y2="14.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="9.2" y1="17.8" x2="15.2" y2="17.8" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
