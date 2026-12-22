/**
 * Room dimensions and layout constants, in metres.
 * Stage 1: the shell is modestly narrowed (6.0x4.0 -> 5.6x3.7, -13.7% floor
 * area) and the core furniture enlarged, so the room reads lived-in rather
 * than empty. Layout zones are unchanged: shelf+door left, window/desk/chair
 * centre, bed+nightstand right, front cutaway.
 */

export const ROOM = {
  width: 5.6, // x: -2.8 .. 2.8
  depth: 3.7, // z: -1.85 .. 1.85
  height: 2.9,
  wallThickness: 0.16,
  floorThickness: 0.18,
};

export const HALF_W = ROOM.width / 2;
export const HALF_D = ROOM.depth / 2;

/** Back wall plane (inner face). The front wall is removed for the cutaway. */
export const BACK_Z = -HALF_D;
export const LEFT_X = -HALF_W;
export const RIGHT_X = HALF_W;

/** Window opening, measured on the back wall. */
export const WINDOW = {
  x: 0,
  width: 1.7,
  sill: 0.98,
  top: 2.3,
};

/** Door opening, left part of the back wall. */
export const DOOR = {
  x: -2.08,
  width: 0.92,
  height: 2.06,
};

/** Procedural furniture dimensions (stage 1, unified natural oak). */
export const BED = { length: 2.12, width: 1.68, headH: 1.3, footH: 0.8, mattressTop: 0.66 };
export const DESK = { width: 1.4, depth: 0.68, height: 0.76 };
export const NIGHTSTAND = { width: 0.58, depth: 0.42, height: 0.62 };
export const SHELF = { width: 1.35, depth: 0.34, height: 2.0 };

export const LAYOUT = {
  // Headboard against the right wall, long side facing the camera.
  bed: { x: 1.7, z: -0.96, rotY: 0 },
  nightstand: { x: 2.42, z: 0.2, rotY: 0 },
  desk: { x: 0, z: -1.48, rotY: 0 },
  // Pulled out and turned a little, as if someone just stood up.
  chair: { x: -0.58, z: -0.76, rotY: 0.34 },
  // Against the left wall; local +z (shelf front) faces into the room (+x).
  bookshelf: { x: LEFT_X + SHELF.depth / 2 + 0.02, z: -0.62, rotY: Math.PI / 2 },
  plant: { x: -2.3, z: 0.94, rotY: 0 },
};

/**
 * Yellow character poster slot. The bed head is against the right wall; the
 * pillow pair centres at x = LAYOUT.bed.x + 0.67 = 2.38, so the poster is
 * centred on that axis on the back wall, lower edge clear above the
 * headboard (1.16 m). Stage 4 sizes the frame to the artwork's near-square
 * ratio (1259x1212): with a 0.035 m mat inset the visible art is
 * 0.66 x 0.635 m, ratio 1.039 — undistorted, hands/feet uncropped.
 */
export const POSTER = {
  x: 2.38,
  y: 1.99,
  width: 0.73,
  height: 0.705,
  z: BACK_Z + 0.02,
};

/** Wool rug linking desk, chair and bed; leaves only a narrow foreground strip. */
export const RUG = {
  x: 0.22,
  z: 0.52,
  width: 3.3,
  depth: 1.92,
  thickness: 0.024,
};
