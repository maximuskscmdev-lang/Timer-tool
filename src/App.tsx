import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Square, BellRing, Plus, Trash2 } from 'lucide-react';

type TimerConfig = {
  id: string;
  minutesStr: string;
  secondsStr: string;
};

// Fallback random ID generator for HTTP/preview environments where crypto.randomUUID isn't available
const generateId = () => Math.random().toString(36).substring(2, 9);

export default function App() {
  const [timers, setTimers] = useState<TimerConfig[]>([
    { id: generateId(), minutesStr: '5', secondsStr: '0' }
  ]);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [currentTimerIndex, setCurrentTimerIndex] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  
  const workerRef = useRef<Worker | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Initialize Web Worker
  useEffect(() => {
    workerRef.current = new Worker('/worker.js');
    
    workerRef.current.onmessage = (e) => {
      if (e.data.type === 'tick') {
        setTimeLeft(e.data.remainingTime);
        setCurrentTimerIndex(e.data.currentIndex);
      } else if (e.data.type === 'alert') {
        playBeep();
        
        // Use functional state update to access latest state reliably without triggering massive re-renders
        setTimers(currentTimers => {
          showNotification(e.data.currentIndex, currentTimers.length);
          return currentTimers;
        });
      }
    };

    return () => {
      workerRef.current?.terminate();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const initAudioAndNotifications = async () => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }
    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume();
    }

    if ('Notification' in window) {
      if (Notification.permission !== 'granted' && Notification.permission !== 'denied') {
        await Notification.requestPermission();
      }
    }
  };

  const playBeep = useCallback(() => {
    try {
      if (!audioCtxRef.current) return;
      
      const audioCtx = audioCtxRef.current;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      // Play 3 short beeps to ensure it catches attention
      for (let i = 0; i < 3; i++) {
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(880, audioCtx.currentTime + i * 0.25);
        
        gainNode.gain.setValueAtTime(1, audioCtx.currentTime + i * 0.25);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + i * 0.25 + 0.15);
        
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        oscillator.start(audioCtx.currentTime + i * 0.25);
        oscillator.stop(audioCtx.currentTime + i * 0.25 + 0.2);
      }
    } catch (err) {
      console.error("Audio playback error:", err);
    }
  }, []);

  const showNotification = useCallback((finishedIndex: number, totalTimers: number) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const nextIndex = (finishedIndex + 1) % totalTimers;
        new Notification(`Phase ${finishedIndex + 1} Complete!`, {
          body: `Starting Phase ${nextIndex + 1}...`,
        });
      } catch (err) {
        console.error("Notification creation error:", err);
      }
    }
  }, []);

  const addTimer = () => {
    setTimers([...timers, { id: generateId(), minutesStr: '5', secondsStr: '0' }]);
  };

  const removeTimer = (id: string) => {
    if (timers.length <= 1) return;
    setTimers(timers.filter(t => t.id !== id));
  };

  const updateTimer = (id: string, field: 'minutesStr' | 'secondsStr', value: string) => {
    setTimers(timers.map(t => t.id === id ? { ...t, [field]: value } : t));
  };

  const handleStart = async () => {
    await initAudioAndNotifications();

    const sequence = timers.map(t => {
      const m = parseInt(t.minutesStr, 10) || 0;
      const s = parseInt(t.secondsStr, 10) || 0;
      return m * 60 + s;
    });

    if (sequence.some(time => time <= 0)) {
       alert("All timers must have a duration greater than 0 seconds.");
       return;
    }
    if (sequence.length === 0) return;

    setTimeLeft(sequence[0]);
    setCurrentTimerIndex(0);
    setIsRunning(true);
    
    workerRef.current?.postMessage({
      command: 'start',
      sequence
    });
  };

  const handleStop = () => {
    setIsRunning(false);
    setTimeLeft(null);
    setCurrentTimerIndex(0);
    workerRef.current?.postMessage({ command: 'stop' });
  };

  const pad = (num: number) => num.toString().padStart(2, '0');

  return (
    <div className="flex flex-col min-h-screen bg-stone-950 font-sans pb-32">
      <div className="p-8 pb-0 shrink-0">
        <div className="flex flex-col items-center gap-2 mb-4 text-stone-400">
          <BellRing size={24} />
          <h1 className="text-sm font-semibold tracking-widest uppercase">Sequence Loop Timer</h1>
        </div>
        <p className="text-stone-600 text-sm max-w-sm mx-auto text-center">
          Add multiple phases. It will cycle through them and loop back to the first.
        </p>
      </div>

      {/* Main Timer Area */}
      <div className="flex-1 flex flex-col justify-center w-full">
        <div className="flex w-full overflow-x-auto py-12 px-8 gap-6 items-center [&::-webkit-scrollbar]:hidden snap-x snap-mandatory">
          
          {/* Horizontal spacer ensuring items stack cleanly */}
          <div className="w-4 shrink-0 lg:w-[calc(50vw-180px)] snap-center sm:hidden lg:block"></div>

          {timers.map((timer, index) => {
            const isActive = isRunning && currentTimerIndex === index;
            const notActiveBlur = isRunning && !isActive;

            return (
              <div 
                key={timer.id} 
                className={`snap-center shrink-0 w-[300px] sm:w-[320px] bg-stone-900 border rounded-3xl p-8 shadow-2xl flex flex-col items-center transition-all duration-300
                  ${isActive ? 'border-amber-500 ring-2 ring-amber-500/20 scale-[1.02]' : 'border-stone-800 scale-100'} 
                  ${notActiveBlur ? 'opacity-30' : 'opacity-100'}
                `}
              >
                <div className="flex items-center justify-between w-full mb-8">
                  <span className={`text-xs font-bold tracking-widest uppercase ${isActive ? 'text-amber-500' : 'text-stone-500'}`}>
                    Phase {index + 1}
                  </span>
                  {!isRunning && timers.length > 1 && (
                    <button 
                      onClick={() => removeTimer(timer.id)} 
                      className="text-stone-600 hover:text-red-400 transition"
                      title="Remove Timer"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                {/* Status Display or Inputs */}
                { isActive ? (
                  <div className="flex items-baseline justify-center mb-4 tabular-nums fade-in">
                    <span className="text-6xl font-light text-stone-50 tracking-tight font-mono">
                      {pad(Math.floor((timeLeft || 0) / 60))}
                    </span>
                    <span className="text-4xl font-light text-stone-500 mx-2 mb-2">:</span>
                    <span className="text-6xl font-light text-stone-50 tracking-tight font-mono">
                      {pad((timeLeft || 0) % 60)}
                    </span>
                  </div>
                ) : (
                  isRunning ? (
                    <div className="flex items-baseline justify-center mb-4 tabular-nums">
                      <span className="text-6xl font-light text-stone-500 tracking-tight font-mono">
                        {pad(parseInt(timer.minutesStr, 10) || 0)}
                      </span>
                      <span className="text-4xl font-light text-stone-700 mx-2 mb-2">:</span>
                      <span className="text-6xl font-light text-stone-500 tracking-tight font-mono">
                        {pad(parseInt(timer.secondsStr, 10) || 0)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-4 mb-4 w-full">
                      <div className="flex flex-col items-center gap-2 w-1/2">
                        <label className="text-[10px] text-stone-500 font-medium uppercase tracking-wider">Minutes</label>
                        <input
                          type="number"
                          min="0"
                          value={timer.minutesStr}
                          onChange={(e) => updateTimer(timer.id, 'minutesStr', e.target.value)}
                          className="w-full bg-stone-950/50 border border-stone-800 rounded-xl px-2 py-3 text-center text-xl font-mono text-stone-50 focus:outline-none focus:ring-2 focus:ring-stone-600 focus:border-stone-600 transition-shadow"
                          placeholder="0"
                        />
                      </div>
                      <div className="flex flex-col items-center gap-2 w-1/2">
                        <label className="text-[10px] text-stone-500 font-medium uppercase tracking-wider">Seconds</label>
                        <input
                          type="number"
                          min="0"
                          max="59"
                          value={timer.secondsStr}
                          onChange={(e) => updateTimer(timer.id, 'secondsStr', e.target.value)}
                          className="w-full bg-stone-950/50 border border-stone-800 rounded-xl px-2 py-3 text-center text-xl font-mono text-stone-50 focus:outline-none focus:ring-2 focus:ring-stone-600 focus:border-stone-600 transition-shadow"
                          placeholder="0"
                        />
                      </div>
                    </div>
                  )
                )}
              </div>
            );
          })}

          {!isRunning && (
            <button 
              onClick={addTimer} 
              className="snap-center shrink-0 w-[200px] h-[256px] border border-dashed border-stone-800 text-stone-500 rounded-3xl flex flex-col items-center justify-center hover:bg-stone-900 transition hover:text-stone-300 active:scale-95"
            >
                <Plus size={32} />
                <span className="mt-4 text-sm font-semibold tracking-wide uppercase">Add Phase</span>
            </button>
          )}

          {/* Symmetrical padding for horizontal scroll center alignment */}
          <div className="w-4 shrink-0 lg:w-[calc(50vw-180px)] snap-center sm:hidden lg:block"></div>
        </div>
      </div>

      {/* Global Controls */}
      <div className="fixed bottom-0 left-0 w-full p-8 flex justify-center bg-gradient-to-t from-stone-950 via-stone-950 pointer-events-none">
        <div className="w-full max-w-sm pointer-events-auto">
          {!isRunning ? (
            <button
              onClick={handleStart}
              className="w-full flex items-center justify-center gap-2 bg-stone-50 text-stone-950 font-semibold py-4 px-6 rounded-2xl hover:bg-stone-200 transition-colors active:scale-[0.98] shadow-lg shadow-white/5"
            >
              <Play size={20} fill="currentColor" />
              Start Loop
            </button>
          ) : (
            <button
              onClick={handleStop}
              className="w-full flex items-center justify-center gap-2 bg-stone-800 text-stone-50 border border-stone-700 font-semibold py-4 px-6 rounded-2xl hover:bg-stone-700 transition-colors active:scale-[0.98] shadow-lg"
            >
              <Square size={20} fill="currentColor" className="text-red-400" />
              Stop Sequence
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
