import React, { useRef, useState } from 'react';
import { cn } from '../lib/utils';

interface GlowPillProps extends React.HTMLAttributes<HTMLDivElement> {
  active?: boolean;
  color?: 'blue' | 'green' | 'red' | 'purple' | 'orange';
  children?: React.ReactNode;
  className?: string;
  key?: React.Key | null;
  onClick?: any;
}

export function GlowPill({ children, className, active, color = 'blue', ...props }: GlowPillProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setMousePosition({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const getGlowColor = () => {
    switch(color) {
      case 'green': return 'rgba(52, 199, 89, ';
      case 'red': return 'rgba(255, 59, 48, ';
      case 'purple': return 'rgba(191, 90, 242, ';
      case 'orange': return 'rgba(255, 149, 0, ';
      default: return 'rgba(0, 122, 255, ';
    }
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "relative overflow-hidden rounded-full px-4 py-1.5 border cursor-pointer transition-all duration-300",
        active 
          ? "border-blue-500/50 text-white bg-white/5 ring-1 ring-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.15)]" 
          : "border-white/5 bg-white/[0.02] text-slate-400 hover:bg-white/10 hover:border-white/20 hover:text-white md:hover:scale-[1.02]",
        className
      )}
      {...props}
    >
      {/* Glow Spotlight Effect */}
      <div 
        className="pointer-events-none absolute -inset-px rounded-full opacity-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(80px circle at ${mousePosition.x}px ${mousePosition.y}px, ${getGlowColor()}${isHovered ? '0.2)' : '0)'}, transparent 100%)`,
          opacity: isHovered ? 1 : (active ? 0.5 : 0)
        }}
      />
      <div className="relative z-10 flex items-center justify-center gap-1.5 font-semibold text-xs sm:text-sm">
        {children}
      </div>
    </div>
  );
}
