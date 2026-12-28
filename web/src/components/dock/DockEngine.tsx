import {
  motion,
  MotionValue,
  useMotionValue,
  useSpring,
  useTransform,
  type SpringOptions,
  AnimatePresence,
} from 'framer-motion';
import React, {
  Children,
  cloneElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import './Dock.css';

export type DockItemData = {
  id: string;
  icon: React.ReactNode;
  label: React.ReactNode;
  onClick: () => void;
  className?: string;
  ariaLabel?: string;
  badge?: string;
};

export type DockTrayProps = {
  items: DockItemData[];
  distance?: number;
  baseItemSize?: number;
  magnification?: number;
  gap?: number;
  spring?: SpringOptions;
  layoutKey?: string;
};

type DockItemProps = {
  className?: string;
  ariaLabel?: string;
  badge?: string;
  children: React.ReactNode;
  onClick?: () => void;
  mouseX: MotionValue<number>;
  spring: SpringOptions;
  distance: number;
  baseItemSize: number;
  magnification: number;
  index: number;
  restCenter: (index: number) => number;
};

function DockItem({
  children,
  className = '',
  ariaLabel,
  badge,
  onClick,
  mouseX,
  spring,
  distance,
  magnification,
  baseItemSize,
  index,
  restCenter,
}: DockItemProps) {
  const isHovered = useMotionValue(0);

  const mouseDistance = useTransform(mouseX, (val) => val - restCenter(index));
  const targetSize = useTransform(
    mouseDistance,
    [-distance, 0, distance],
    [baseItemSize, magnification, baseItemSize],
  );
  const size = useSpring(targetSize, spring);

  return (
    <motion.div
      style={{ width: size, height: size }}
      whileTap={{ scale: 0.92 }}
      onHoverStart={() => isHovered.set(1)}
      onHoverEnd={() => isHovered.set(0)}
      onFocus={() => isHovered.set(1)}
      onBlur={() => isHovered.set(0)}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`dock-item ${className}`}
      tabIndex={0}
      role="button"
      aria-label={ariaLabel}
    >
      {Children.map(children, (child) =>
        cloneElement(child as React.ReactElement<{ isHovered?: MotionValue<number> }>, { isHovered }),
      )}
      {badge && (
        <span
          className="absolute -top-1 -right-1 px-1 min-w-[16px] h-[14px] rounded-full text-[8.5px] font-mono font-bold grid place-items-center leading-none pointer-events-none"
          style={{
            background: 'var(--accent)',
            color: '#FFFFFF',
            boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
          }}
        >
          {badge}
        </span>
      )}
    </motion.div>
  );
}

function DockLabel({
  children,
  isHovered,
}: {
  children: React.ReactNode;
  isHovered?: MotionValue<number>;
}) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (!isHovered) return;
    const unsub = isHovered.on('change', (latest) => setIsVisible(latest === 1));
    return () => unsub();
  }, [isHovered]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 2, scale: 0.94 }}
          animate={{ opacity: 1, y: -8, scale: 1 }}
          exit={{ opacity: 0, y: 2, scale: 0.94 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="dock-label"
          role="tooltip"
          style={{ x: '-50%' }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function DockTray({
  items,
  spring = { mass: 0.08, stiffness: 230, damping: 16 },
  magnification = 50,
  distance = 115,
  baseItemSize = 34,
  gap = 5,
  layoutKey = '',
}: DockTrayProps) {
  const mouseX = useMotionValue(Infinity);
  const trayRef = useRef<HTMLDivElement>(null);
  const trayLeft = useRef(0);

  // Measure the tray's resting left edge once on mount, resize, or workspace change (never during hover!)
  useEffect(() => {
    const read = () => {
      if (trayRef.current) {
        trayLeft.current = trayRef.current.getBoundingClientRect().left;
      }
    };
    const raf = requestAnimationFrame(read);
    window.addEventListener('resize', read, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', read);
    };
  }, [items.length, layoutKey]);

  const restCenter = useMemo(
    () => (i: number) => trayLeft.current + i * (baseItemSize + gap) + baseItemSize / 2,
    [baseItemSize, gap],
  );

  return (
    <div
      ref={trayRef}
      onMouseEnter={() => {
        if (trayRef.current) trayLeft.current = trayRef.current.getBoundingClientRect().left;
      }}
      onMouseMove={(e) => mouseX.set(e.clientX)}
      onMouseLeave={() => mouseX.set(Infinity)}
      className="dock-tray"
      style={{ gap }}
    >
      {items.map((item, index) => (
        <DockItem
          key={item.id}
          index={index}
          restCenter={restCenter}
          onClick={item.onClick}
          className={item.className}
          ariaLabel={item.ariaLabel}
          badge={item.badge}
          mouseX={mouseX}
          spring={spring}
          distance={distance}
          magnification={magnification}
          baseItemSize={baseItemSize}
        >
          <div className="dock-icon">{item.icon}</div>
          <DockLabel>{item.label}</DockLabel>
        </DockItem>
      ))}
    </div>
  );
}
