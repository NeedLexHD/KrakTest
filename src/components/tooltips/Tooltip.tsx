import React, { useState } from 'react';
import { cn } from '../../lib/utils'; // Assuming this exists

interface TooltipProps {
  text: string;
  children?: React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  maxWidth?: number;
}

export const Tooltip: React.FC<TooltipProps> = ({ 
  text, 
  children,
  position = 'top',
}) => {
  const [isVisible, setIsVisible] = useState(false);

  // Position logic via tailwind classes and slight style offsets
  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2'
  };

  return (
    <div
      className="relative inline-block cursor-help group/tt"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
    >
      {children || (
        <div className="w-4 h-4 rounded-full border border-slate-400 dark:border-slate-500 flex items-center justify-center text-[10px] text-slate-500 dark:text-slate-400 font-bold hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-apple-blue transition-colors">
          ?
        </div>
      )}
      
      {isVisible && (
        <div 
          className={cn(
            "absolute z-50 w-48 bg-slate-800 dark:bg-slate-900 text-white text-[10px] sm:text-xs text-left p-2.5 rounded-lg shadow-xl border border-slate-700 pointer-events-none break-words",
            positionClasses[position]
          )}
        >
          {text}
        </div>
      )}
    </div>
  );
};

// Variante compacte pour headers de module
export const TooltipIcon: React.FC<{ text: string }> = ({ text }) => {
  return (
    <Tooltip text={text} position="top">
      <div className="w-4 h-4 rounded-full border border-slate-400/50 flex items-center justify-center text-[10px] text-slate-400 font-bold hover:border-apple-blue hover:text-apple-blue transition-all cursor-help bg-transparent hover:bg-apple-blue/10">
        ?
      </div>
    </Tooltip>
  );
};
