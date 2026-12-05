import { defineApp, DISPLAY, type DrawCommand } from "../../core/types.js";

/** Example: draws shapes directly on the 52x16 grid and animates a dot. */
export default defineApp({
  id: "hello-pixels",
  name: "Hello Pixels",
  description: "Drawing example: border, bar and a moving dot.",
  intervalSeconds: 2,

  render() {
    const frame = Math.floor(Date.now() / 2000) % (DISPLAY.width - 4);
    const draw: DrawCommand[] = [
      { dr: [0, 0, DISPLAY.width, DISPLAY.height, "#3355FF"] }, // border
      { df: [2, 11, frame + 1, 3, "#00FF88"] }, // growing bar
      { dfc: [frame + 2, 6, 2, "#FFAA00"] }, // moving dot
    ];
    return { draw, duration: 8 };
  },
});
