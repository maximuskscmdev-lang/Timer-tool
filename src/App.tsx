import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Square, BellRing, Settings } from 'lucide-react';

export default function App() {
  const [minutesStr, setMinutesStr] = useState<string>('5');
  const [secondsStr, setSecondsStr] = useState<string>('0');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  
  const workerRef = useRef<Worker | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Initialize Web Worker
  useEffect(() => {
    workerRef.current = new Worker('/worker.js');
    
    workerRef.current.onmessage = (e) => {
      if (e.data.type === 'tick') {
        setTimeLeft(e.data.remainingTime);
      } else if (e.data.type === 'alert') {
        playBeep();
        showNotification();
        // Since the worker resets automatically, we don't need to do anything else here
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

  const showNotification = useCallback(() => {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification("Timer specific target hit!", {
          body: "Starting the next interval...",
        });
      } catch (err) {
        // Some browsers (like mobile Safari) require Service Workers for notifications. We can gracefully swallow this error.
        console.error("Notification creation error:", err);
      }
    }
  }, []);

  const handleStart = async () => {
    await initAudioAndNotifications();

    const m = parseInt(minutesStr, 10) || 0;
    const s = parseInt(secondsStr, 10) || 0;
    const totalSeconds = m * 60 + s;

    if (totalSeconds <= 0) return;

    setTimeLeft(totalSeconds);
    setIsRunning(true);
    
    workerRef.current?.postMessage({
      command: 'start',
      time: totalSeconds
    });
  };

  const handleStop = () => {
    setIsRunning(false);
    setTimeLeft(null);
    workerRef.current?.postMessage({ command: 'stop' });
  };

  const displayMinutes = timeLeft !== null 
    ? Math.floor(timeLeft / 60) 
    : (parseInt(minutesStr, 10) || 0);
  const displaySeconds = timeLeft !== null 
    ? timeLeft % 60 
    : (parseInt(secondsStr, 10) || 0);

  const pad = (num: number) => num.toString().padStart(2, '0');

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-stone-950 p-6 font-sans">
      <div className="w-full max-w-md bg-stone-900 border border-stone-800 rounded-3xl p-8 shadow-2xl flex flex-col items-center">
        
        <div className="flex items-center gap-2 mb-10 text-stone-400">
          <BellRing size={20} />
          <h1 className="text-sm font-semibold tracking-widest uppercase">Loop Timer</h1>
        </div>

        {/* Display */}
        <div className="flex items-baseline justify-center mb-10 tabular-nums">
          <span className="text-7xl font-light text-stone-50 tracking-tight font-mono">
            {pad(displayMinutes)}
          </span>
          <span className="text-5xl font-light text-stone-500 mx-2 mb-2">:</span>
          <span className="text-7xl font-light text-stone-50 tracking-tight font-mono">
            {pad(displaySeconds)}
          </span>
        </div>

        {/* Inputs */}
        {!isRunning && (
          <div className="flex items-center justify-center gap-4 mb-10 w-full">
            <div className="flex flex-col items-center gap-2 w-1/2">
              <label className="text-xs text-stone-500 font-medium uppercase tracking-wider">Minutes</label>
              <input
                type="number"
                min="0"
                value={minutesStr}
                onChange={(e) => setMinutesStr(e.target.value)}
                className="w-full bg-stone-800 border border-stone-700 rounded-xl px-4 py-3 text-center text-xl font-mono text-stone-50 focus:outline-none focus:ring-2 focus:ring-stone-600 transition-shadow transition-colors"
                placeholder="0"
              />
            </div>
            <div className="flex flex-col items-center gap-2 w-1/2">
              <label className="text-xs text-stone-500 font-medium uppercase tracking-wider">Seconds</label>
              <input
                type="number"
                min="0"
                max="59"
                value={secondsStr}
                onChange={(e) => setSecondsStr(e.target.value)}
                className="w-full bg-stone-800 border border-stone-700 rounded-xl px-4 py-3 text-center text-xl font-mono text-stone-50 focus:outline-none focus:ring-2 focus:ring-stone-600 transition-shadow transition-colors"
                placeholder="0"
              />
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="flex justify-center w-full mt-auto">
          {!isRunning ? (
            <button
              onClick={handleStart}
              className="w-full flex items-center justify-center gap-2 bg-stone-50 text-stone-950 font-semibold py-4 px-6 rounded-2xl hover:bg-stone-200 transition-colors active:scale-[0.98]"
            >
              <Play size={20} fill="currentColor" />
              Start Loop
            </button>
          ) : (
            <button
              onClick={handleStop}
              className="w-full flex items-center justify-center gap-2 bg-stone-800 text-stone-50 border border-stone-700 font-semibold py-4 px-6 rounded-2xl hover:bg-stone-700 transition-colors active:scale-[0.98]"
            >
              <Square size={20} fill="currentColor" className="text-red-400" />
              Stop Timer
            </button>
          )}
        </div>
      </div>
      
      <p className="mt-8 text-stone-600 text-sm max-w-sm text-center">
        Runs reliably in the background using Web Workers. You will be alerted continuously per cycle.
      </p>
    </div>
  );
}
