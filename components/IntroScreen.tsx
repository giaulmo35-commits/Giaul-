
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect } from 'react';
import { Play, Sparkles, Zap, Globe } from 'lucide-react';

interface IntroScreenProps {
  onComplete: () => void;
}

const IntroScreen: React.FC<IntroScreenProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState(0); 

  useEffect(() => {
    const timer1 = setTimeout(() => setPhase(1), 800);
    const timer2 = setTimeout(() => setPhase(2), 2500);
    const timer3 = setTimeout(() => setPhase(3), 3500);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950 flex flex-col items-center justify-center overflow-hidden font-display">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-indigo-900/40 via-slate-950 to-black"></div>
      
      <div className="relative flex flex-col items-center">
        {/* Animated Icon */}
        <div className={`relative w-32 h-32 flex items-center justify-center transition-all duration-1000 ${phase >= 1 ? 'scale-110 opacity-100' : 'scale-75 opacity-0'}`}>
           <div className="absolute inset-0 bg-indigo-500 blur-3xl opacity-20 animate-pulse"></div>
           <div className="relative bg-gradient-to-br from-indigo-500 to-purple-600 p-8 rounded-3xl shadow-2xl animate-in zoom-in duration-700">
              <Sparkles className="w-16 h-16 text-white animate-[pulse_3s_infinite]" />
           </div>
        </div>

        {/* Text Reveal */}
        <div className={`mt-8 text-center transition-all duration-1000 ${phase >= 2 ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`}>
           <h1 className="text-5xl md:text-7xl font-bold text-white tracking-tighter">
              Quick<span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400">AI</span>
           </h1>
           <div className="flex items-center justify-center gap-3 mt-4">
              <span className="text-slate-400 text-xs md:text-sm uppercase tracking-[0.4em] font-medium">Fast • Smart • Voice</span>
           </div>
        </div>

        {/* Action Button */}
        <div className={`mt-12 transition-all duration-1000 ${phase >= 3 ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`}>
          <button 
              onClick={onComplete}
              className="group relative px-10 py-4 bg-transparent overflow-hidden rounded-full transition-transform active:scale-95"
           >
              <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-indigo-600 to-blue-600 opacity-20 group-hover:opacity-100 transition-opacity duration-300"></div>
              <div className="absolute inset-0 border border-indigo-500/50 rounded-full group-hover:border-indigo-400 transition-colors"></div>
              
              <div className="relative flex items-center gap-3">
                  <span className="text-indigo-300 group-hover:text-white font-bold tracking-widest text-sm transition-colors">START ASSISTANT</span>
                  <Zap className="w-4 h-4 text-indigo-300 group-hover:text-white fill-current transition-colors" />
              </div>
           </button>
        </div>
      </div>

      <button onClick={onComplete} className="absolute bottom-10 text-[10px] text-slate-600 hover:text-slate-400 uppercase tracking-[0.2em] transition-colors">
        Skip Intro
      </button>
    </div>
  );
};

export default IntroScreen;
