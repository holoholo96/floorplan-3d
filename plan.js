/*
 * plan.js — geometry transcribed from the A2 drawing (Russian industrial workshop).
 * Loaded as a classic <script>; defines window.PLAN.
 *
 * Coordinates: meters. Origin = top-left of the building bounding box on the sheet.
 *   x -> right, z -> down the sheet.
 *   Main block (18 x 30 m)  : x 18..36, z 0..30
 *   Left wing  (18 x 7.5 m) : x 0..18,  z 19.5..27
 *   Компрессорная (5.5x4 m) : x 30.5..36, z 30..34 (attached below the bottom-right corner)
 * Measured from the drawing at ~17.18 px/m; positions read off the sheet were snapped
 * to the written dimensions (7000, 3500, 5000, 5000, 3000, 4500, 9000, 5500x4000, ...).
 *
 * Angles: equipment.rotation and spawn.yaw are in DEGREES (as agreed with the viewer, board #7):
 *   yaw 0 = facing -z (up the sheet), positive = counter-clockwise on the sheet.
 *
 * Assumptions (not explicit on the drawing):
 *  - Wall thickness: 0.3 m exterior / load-bearing, 0.15 m partitions.
 *  - Windows: height 1.2 m (drawing note "Высота окон 1200"), sill 1.2 m; widths read off the sheet.
 *  - Doors 1050: height 2.4 m. Gates 2100: height 3.0 m. Unmarked 3600 openings
 *    (left wall of the corridor and of the left wing) treated as 3.6 x 3.6 m receiving gates.
 *    The 1400 opening in the left wall (next to ЭЩ) treated as an entrance door 1.4 x 2.4 m.
 *  - Small WC/shower doors are not dimensioned: 0.7–0.9 m x 2.1 m.
 *  - The big hall with the dissolvers/mixer has no name on the drawing: "Производственный участок".
 *  - The z 7..15 band (entrance, receiving gate, passage to the booths) is named "Приемка деталей";
 *    the dashed square on the drawing is shown as a floor-marked zone.
 *  - The dashed rectangle between the two ovens is shown as a floor-marked painting zone.
 *  - Ventilation units "Приточно-вытяжная вентиляция 25 кВт" are drawn on the outside of the top
 *    and bottom walls; placed outside at ground level.
 *  - Equipment heights are realistic guesses.
 */
window.PLAN = {
  units: "m",
  wallHeight: 4.5,
  wallThickness: 0.2,

  walls: [
    // ---------- exterior ----------
    { id: "e_top",        a: [18, 0],    b: [36, 0],    thickness: 0.3,  kind: "exterior" }, // 18000
    { id: "e_right",      a: [36, 0],    b: [36, 34],   thickness: 0.3,  kind: "exterior" }, // 30000 + компрессорная 4000
    { id: "e_comp_bot",   a: [36, 34],   b: [30.5, 34], thickness: 0.3,  kind: "exterior" }, // 5500
    { id: "e_comp_left",  a: [30.5, 34], b: [30.5, 30], thickness: 0.3,  kind: "exterior" }, // 4000
    { id: "e_bottom",     a: [30.5, 30], b: [18, 30],   thickness: 0.3,  kind: "exterior" },
    { id: "e_left_low",   a: [18, 30],   b: [18, 27],   thickness: 0.3,  kind: "exterior" },
    { id: "e_wing_bot",   a: [18, 27],   b: [0, 27],    thickness: 0.3,  kind: "exterior" }, // 18000
    { id: "e_wing_left",  a: [0, 27],    b: [0, 19.5],  thickness: 0.3,  kind: "exterior" }, // 7500
    { id: "e_wing_top",   a: [0, 19.5],  b: [18, 19.5], thickness: 0.3,  kind: "exterior" },
    { id: "e_left_up",    a: [18, 19.5], b: [18, 0],    thickness: 0.3,  kind: "exterior" },

    // ---------- interior ----------
    { id: "i_wing_main",  a: [18, 27],   b: [18, 19.5], thickness: 0.3,  kind: "interior" }, // фасовочный | производственный
    { id: "i_wing_part",  a: [9, 19.5],  b: [9, 27],    thickness: 0.15, kind: "interior" }, // зона приемки | фасовочный (9000)
    { id: "i_paint_bot",  a: [18, 7],    b: [36, 7],    thickness: 0.15, kind: "interior" }, // низ малярного участка (7000)
    { id: "i_office",     a: [32.5, 0],  b: [32.5, 7],  thickness: 0.15, kind: "interior" }, // кабинет 3500
    { id: "i_blast_left", a: [26, 7],    b: [26, 12],   thickness: 0.15, kind: "interior" },
    { id: "i_blast_phos", a: [31, 7],    b: [31, 12],   thickness: 0.15, kind: "interior" },
    { id: "i_booths_bot", a: [26, 12],   b: [36, 12],   thickness: 0.15, kind: "interior" }, // 5000 + 5000
    { id: "i_z15",        a: [18, 15],   b: [36, 15],   thickness: 0.15, kind: "interior" }, // верх склада/раздевалки
    { id: "i_wc_right",   a: [20, 15],   b: [20, 19.5], thickness: 0.15, kind: "interior" },
    { id: "i_shower_bot", a: [18, 17],   b: [20, 17],   thickness: 0.1,  kind: "interior" },
    { id: "i_wc_top",     a: [18, 18.1], b: [20, 18.1], thickness: 0.1,  kind: "interior" },
    { id: "i_locker_r",   a: [23, 15],   b: [23, 19.5], thickness: 0.15, kind: "interior" }, // 5000 от левой стены
    { id: "i_x31_upper",  a: [31, 15],   b: [31, 22],   thickness: 0.15, kind: "interior" }, // склад | съемка видео | хранение
    { id: "i_z195",       a: [18, 19.5], b: [36, 19.5], thickness: 0.15, kind: "interior" }, // низ склада
    { id: "i_store_bot",  a: [31, 22],   b: [36, 22],   thickness: 0.15, kind: "interior" }, // низ хранения расх. материалов
    { id: "i_qc_top",     a: [31, 27],   b: [36, 27],   thickness: 0.15, kind: "interior" }, // ОТК 5000 x 3000
    { id: "i_qc_left",    a: [31, 27],   b: [31, 30],   thickness: 0.15, kind: "interior" },
    { id: "i_qc_comp",    a: [30.5, 30], b: [36, 30],   thickness: 0.3,  kind: "interior" }  // ОТК | компрессорная
  ],

  openings: [
    // e_top
    { wall: "e_top", type: "door",   offset: 13.45, width: 1.05, height: 2.4, sill: 0 },   // 1050, малярный участок
    { wall: "e_top", type: "window", offset: 16.25, width: 2.0,  height: 1.2, sill: 1.2 }, // окно кабинета
    // e_right (from z=0 downward)
    { wall: "e_right", type: "window", offset: 3.5,  width: 2.0, height: 1.2, sill: 1.2 }, // кабинет
    { wall: "e_right", type: "window", offset: 9.75, width: 1.4, height: 1.2, sill: 1.2 }, // линия фосфатирования
    { wall: "e_right", type: "window", offset: 17.2, width: 2.0, height: 1.2, sill: 1.2 }, // съемка видео
    { wall: "e_right", type: "window", offset: 24.5, width: 3.0, height: 1.2, sill: 1.2 }, // производственный участок
    { wall: "e_right", type: "window", offset: 28.5, width: 2.0, height: 1.2, sill: 1.2 }, // оперативный ОТК
    // компрессорная
    { wall: "e_comp_left", type: "gate", offset: 2.0, width: 2.1, height: 3.0, sill: 0 },  // 2100
    // e_bottom (from x=30.5 leftward)
    { wall: "e_bottom", type: "door",   offset: 1.25, width: 1.05, height: 2.4, sill: 0 },  // 1050
    { wall: "e_bottom", type: "window", offset: 4.95, width: 4.0,  height: 1.2, sill: 1.2 }, // "Окно", 4-pane strip x 23.55..27.55
    // left wing
    { wall: "e_wing_bot",  type: "window", offset: 4.5,  width: 5.0, height: 1.2, sill: 1.2 }, // фасовочный, "Окно"
    { wall: "e_wing_top",  type: "window", offset: 13.5, width: 5.0, height: 1.2, sill: 1.2 }, // фасовочный, "Окно"
    { wall: "e_wing_left", type: "gate",   offset: 3.7,  width: 3.6, height: 3.6, sill: 0 },   // 3600 ворота зоны приемки
    { wall: "i_wing_part", type: "gate",   offset: 3.8,  width: 2.1, height: 3.0, sill: 0 },   // 2100
    { wall: "i_wing_main", type: "gate",   offset: 3.7,  width: 2.1, height: 3.0, sill: 0 },   // 2100 фасовочный -> цех
    // e_left_up (from z=19.5 upward)
    { wall: "e_left_up", type: "door",   offset: 5.9,  width: 1.4, height: 2.4, sill: 0 },   // 1400 вход у ЭЩ
    { wall: "e_left_up", type: "gate",   offset: 9.45, width: 3.6, height: 3.6, sill: 0 },   // 3600 ворота приемки деталей
    { wall: "e_left_up", type: "window", offset: 16.05, width: 4.9, height: 1.2, sill: 1.2 }, // ленточное окно малярного участка
    // interior
    { wall: "i_paint_bot",  type: "gate", offset: 5.6,  width: 2.1,  height: 3.0, sill: 0 }, // 2100 из малярного
    { wall: "i_office",     type: "door", offset: 4.5,  width: 1.05, height: 2.4, sill: 0 }, // 1050 кабинет
    { wall: "i_booths_bot", type: "gate", offset: 2.45, width: 2.1,  height: 3.0, sill: 0 }, // 2100 пескоструйная
    { wall: "i_booths_bot", type: "gate", offset: 7.45, width: 2.1,  height: 3.0, sill: 0 }, // 2100 фосфатирование
    { wall: "i_z15", type: "door", offset: 2.5,  width: 1.05, height: 2.4, sill: 0 },        // раздевалка
    { wall: "i_z15", type: "gate", offset: 6.55, width: 2.1,  height: 3.0, sill: 0 },        // 2100 склад
    { wall: "i_z15", type: "door", offset: 14.0, width: 1.05, height: 2.4, sill: 0 },        // 1050 съемка видео
    { wall: "i_wc_right",   type: "door", offset: 2.55, width: 0.9, height: 2.1, sill: 0 },  // тамбур душ/туалет
    { wall: "i_shower_bot", type: "door", offset: 0.5,  width: 0.7, height: 2.1, sill: 0 },  // душ
    { wall: "i_wc_top",     type: "door", offset: 1.0,  width: 0.7, height: 2.1, sill: 0 },  // туалет
    { wall: "i_z195",       type: "door", offset: 2.5,  width: 1.05, height: 2.4, sill: 0 }, // 1050 раздевалка -> цех
    { wall: "i_store_bot",  type: "door", offset: 1.45, width: 1.05, height: 2.4, sill: 0 }, // 1050 хранение расх. мат.
    { wall: "i_qc_top",     type: "door", offset: 1.5,  width: 1.05, height: 2.4, sill: 0 }  // 1050 ОТК
  ],

  rooms: [
    { id: "paint",   name: "Малярный участок",        polygon: [[18,0],[32.5,0],[32.5,7],[18,7]],        label: [25.2, 4.5],  floorColor: "#e8dcc8" },
    { id: "office",  name: "Кабинет",                 polygon: [[32.5,0],[36,0],[36,7],[32.5,7]],        label: [34.25, 3.5], floorColor: "#d9e4ef" },
    { id: "blast",   name: "Пескоструйная камера",    polygon: [[26,7],[31,7],[31,12],[26,12]],          label: [28.5, 9.5],  floorColor: "#d8d2c4" },
    { id: "phos",    name: "Линия фосфатирования",    polygon: [[31,7],[36,7],[36,12],[31,12]],          label: [33.5, 10.3], floorColor: "#d4e3dc" },
    { id: "receive", name: "Приемка деталей",         polygon: [[18,7],[26,7],[26,12],[36,12],[36,15],[18,15]], label: [20.8, 9.9], floorColor: "#e6e6e0" },
    { id: "shower",  name: "Душ",                     polygon: [[18,15],[20,15],[20,17],[18,17]],        label: [19, 16],     floorColor: "#cfe3ee" },
    { id: "wc",      name: "Туалет",                  polygon: [[18,18.1],[20,18.1],[20,19.5],[18,19.5]], label: [19, 18.8],  floorColor: "#cfe3ee" },
    { id: "locker",  name: "Раздевалка",              polygon: [[20,15],[23,15],[23,19.5],[20,19.5]],    label: [21.5, 17.3], floorColor: "#e3dbe9" },
    { id: "store",   name: "Склад",                   polygon: [[23,15],[31,15],[31,19.5],[23,19.5]],    label: [27, 17.3],   floorColor: "#ede3cf" },
    { id: "video",   name: "Съемка видео",            polygon: [[31,15],[36,15],[36,19.5],[31,19.5]],    label: [33.5, 17.3], floorColor: "#e9d9d9" },
    { id: "consum",  name: "Хранение расходных материалов", polygon: [[31,19.5],[36,19.5],[36,22],[31,22]], label: [33.5, 20.9], floorColor: "#ede3cf" },
    { id: "hall",    name: "Производственный участок", polygon: [[18,19.5],[31,19.5],[31,22],[36,22],[36,27],[31,27],[31,30],[18,30]], label: [24.5, 24.5], floorColor: "#dfe6d6" },
    { id: "qc",      name: "Оперативный ОТК",         polygon: [[31,27],[36,27],[36,30],[31,30]],        label: [33.5, 28.5], floorColor: "#d9e4ef" },
    { id: "comp",    name: "Компрессорная",           polygon: [[30.5,30],[36,30],[36,34],[30.5,34]],    label: [32.6, 32],   floorColor: "#d6d6d6" },
    { id: "rackzone",name: "Зона приемки / стеллажное хранение", polygon: [[0,19.5],[9,19.5],[9,27],[0,27]], label: [4.5, 23.3], floorColor: "#ede3cf" },
    { id: "pack",    name: "Фасовочный участок",      polygon: [[9,19.5],[18,19.5],[18,27],[9,27]],      label: [13.5, 24.8], floorColor: "#e2ecd9" }
  ],

  equipment: [
    // Малярный участок
    { name: "Печь 24 кВт", kind: "oven", x: 21.2, z: 1.7, w: 2.95, d: 1.5, h: 2.5, rotation: 0 },
    { name: "Печь 24 кВт", kind: "oven", x: 29.1, z: 1.6, w: 2.95, d: 1.5, h: 2.5, rotation: 0 },
    { name: "Зона окраски", kind: "generic", x: 25.3, z: 1.6, w: 3.8, d: 2.0, h: 0.03, rotation: 0 }, // пунктир на чертеже
    { name: "Приточно-вытяжная вентиляция 25 кВт", kind: "generic", x: 25.35, z: -0.6, w: 2.5, d: 0.8, h: 1.8, rotation: 0 }, // снаружи
    // Пескоструйная / фосфатирование
    { name: "Пескоструйный аппарат 2,2 кВт", kind: "cabinet", x: 27.0, z: 8.0, w: 1.0, d: 0.8, h: 1.6, rotation: 0 },
    { name: "Линия фосфатирования 5 кВт", kind: "tank", x: 33.6, z: 8.4, w: 4.0, d: 1.2, h: 1.2, rotation: 0 },
    // Приемка деталей
    { name: "Зона приемки деталей", kind: "generic", x: 20.85, z: 9.9, w: 4.3, d: 4.1, h: 0.03, rotation: 0 }, // пунктир
    { name: "ЭЩ (электрощиток)", kind: "cabinet", x: 18.45, z: 14.6, w: 0.4, d: 0.6, h: 1.8, rotation: 0 },
    // Хранение расходных материалов
    { name: "Стеллаж расходных материалов", kind: "rack", x: 33.5, z: 20.0, w: 4.4, d: 0.6, h: 2.2, rotation: 0 },
    // Производственный участок
    { name: "Раковина", kind: "sink", x: 18.85, z: 20.3, w: 1.2, d: 1.2, h: 0.9, rotation: 0 },
    { name: "Планетарный миксер 20 кВт", kind: "mixer", x: 28.5, z: 21.25, w: 3.0, d: 1.45, h: 2.2, rotation: 0 },
    { name: "Диссольвер с рубашкой 15 кВт", kind: "tank", x: 19.5, z: 27.7, w: 1.0, d: 2.5, h: 2.2, rotation: 0 },
    { name: "Диссольвер 80л 7,5 кВт", kind: "tank", x: 22.7, z: 28.2, w: 1.5, d: 1.5, h: 2.0, rotation: 0 },
    { name: "Диссольвер 40л 3 кВт", kind: "tank", x: 26.0, z: 28.2, w: 1.05, d: 1.45, h: 1.8, rotation: 0 },
    { name: "Приточно-вытяжная вентиляция 25 кВт", kind: "generic", x: 21.1, z: 30.65, w: 2.6, d: 1.0, h: 1.8, rotation: 0 }, // снаружи
    // Компрессорная
    { name: "Осушитель 1 кВт", kind: "generic", x: 34.8, z: 30.7, w: 1.0, d: 0.5, h: 1.5, rotation: 0 },
    { name: "Ресивер", kind: "tank", x: 34.9, z: 32.1, w: 0.8, d: 0.8, h: 2.0, rotation: 0 },
    { name: "Компрессор 30 кВт", kind: "compressor", x: 34.9, z: 33.4, w: 1.2, d: 0.75, h: 1.6, rotation: 0 },
    // Левое крыло: зона приемки / стеллажное хранение
    { name: "Стеллажное хранение", kind: "rack", x: 5.9, z: 20.2, w: 6.0, d: 1.0, h: 2.5, rotation: 0 },
    { name: "Стеллажное хранение", kind: "rack", x: 4.55, z: 26.3, w: 8.5, d: 0.9, h: 2.5, rotation: 0 },
    // floor-marked zones labelled on the drawing (flat, walkable)
    { name: "Хранение готовой продукции", kind: "generic", x: 4.8, z: 21.7, w: 6.0, d: 1.6, h: 0.03, rotation: 0 },
    { name: "Хранение сырья и комплектующих", kind: "generic", x: 4.8, z: 24.9, w: 6.0, d: 1.6, h: 0.03, rotation: 0 },
    // Снаружи
    { name: "Септик", kind: "septic", x: 14.3, z: 17.0, w: 2.5, d: 2.5, h: 0.6, rotation: 0 }
  ],

  // Inside the left-wing storage (зона приемки), looking east through both 2100 gates into the main hall.
  spawn: { x: 3.0, z: 23.3, yaw: -90 }
};
