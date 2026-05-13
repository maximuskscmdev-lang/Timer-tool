let intervalId = null;
let sequence = [];
let currentIndex = 0;
let remainingTime = 0;

self.onmessage = function(e) {
  const { command, sequence: newSeq } = e.data;

  if (command === 'start') {
    sequence = newSeq;
    currentIndex = 0;
    
    if (!sequence || sequence.length === 0) return;

    remainingTime = sequence[currentIndex];
    
    if (intervalId) clearInterval(intervalId);
    
    intervalId = setInterval(() => {
      remainingTime -= 1;
      self.postMessage({ type: 'tick', remainingTime, currentIndex });
      
      if (remainingTime <= 0) {
        self.postMessage({ type: 'alert', currentIndex });
        // Automatically move to the next timer, looping back to 0 if at the end
        currentIndex = (currentIndex + 1) % sequence.length;
        remainingTime = sequence[currentIndex];
        // Instantly tick the new timer so the UI reflects the transition immediately
        self.postMessage({ type: 'tick', remainingTime, currentIndex });
      }
    }, 1000);
  } else if (command === 'stop') {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }
};
