// Fallback demo plan, used only when plan.js is missing.
window.PLAN = {
  units: "m", wallHeight: 4.5, wallThickness: 0.2,
  walls: [
    { id: "N", a: [0, 0], b: [16, 0], thickness: 0.3, kind: "exterior" },
    { id: "E", a: [16, 0], b: [16, 7], thickness: 0.3, kind: "exterior" },
    { id: "S", a: [16, 7], b: [0, 7], thickness: 0.3, kind: "exterior" },
    { id: "W", a: [0, 7], b: [0, 0], thickness: 0.3, kind: "exterior" },
    { id: "I1", a: [10, 0], b: [10, 7], thickness: 0.15, kind: "interior" }
  ],
  openings: [
    { wall: "N", type: "window", offset: 4, width: 2, height: 1.2, sill: 0.9 },
    { wall: "N", type: "window", offset: 13, width: 1.5, height: 1.2, sill: 0.9 },
    { wall: "I1", type: "door", offset: 5, width: 1.0, height: 2.1, sill: 0 },
    { wall: "S", type: "gate", offset: 11, width: 3, height: 3.5, sill: 0 }
  ],
  rooms: [
    { id: "r1", name: "Малярный участок", polygon: [[0, 0], [10, 0], [10, 7], [0, 7]], label: [5, 3.5] },
    { id: "r2", name: "Склад", polygon: [[10, 0], [16, 0], [16, 7], [10, 7]], label: [13, 3.5] }
  ],
  equipment: [
    { name: "Печь 24 кВт", kind: "oven", x: 3, z: 2, w: 2.5, d: 1.5, h: 2.2, rotation: 0 },
    { name: "Диссольвер 80 л", kind: "mixer", x: 7, z: 5, w: 1.2, d: 1.2, h: 2.0, rotation: 0 },
    { name: "Стеллаж", kind: "rack", x: 14.5, z: 3, w: 0.8, d: 3, h: 2.4, rotation: 0 }
  ],
  spawn: { x: 3, z: 5.5, yaw: -60 }
};
