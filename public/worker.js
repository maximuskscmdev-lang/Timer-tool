let intervalId = null;
let remainingTime = 0;
let initialTime = 0;

self.onmessage = function(e) {
  const { command, time } = e.data;

  if (command === 'start') {
    initialTime = time;
    remainingTime = initialTime;
    
    if (intervalId) clearInterval(intervalId);
    
    intervalId = setInterval(() => {
      remainingTime -= 1;
      self.postMessage({ type: 'tick', remainingTime });
      
      if (remainingTime <= 0) {
        self.postMessage({ type: 'alert' });
        remainingTime = initialTime; // Automatically restart
      }
    }, 1000);
  } else if (command === 'stop') {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }
};
