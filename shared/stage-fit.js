// The HTML text drawn over the canvas (#overlay: formula readouts, the live table) is laid out
// for the full-size stage, 1140px wide, then scaled with the stage. On a narrow screen it
// shrinks together with the canvas instead of spilling past its edge.
const FULL_WIDTH = 1140;
const stage = document.getElementById('stage');

new ResizeObserver(() => {
  stage.style.setProperty('--fit', stage.clientWidth / FULL_WIDTH);
}).observe(stage);
