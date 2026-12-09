'use strict';
// Taktklocka för uppspelningen. Timers i en worker påverkas inte av att skärmen ritar om,
// så schemaläggningen av noter blir jämnare.
let id = null;
onmessage = (e) => {
  if (e.data === 'start') {
    clearInterval(id);
    id = setInterval(() => postMessage('tick'), 15);
  } else if (e.data === 'stop') {
    clearInterval(id);
    id = null;
  }
};
