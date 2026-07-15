export interface StaticGestureTemplate {
  name: string;
  vector: number[]; // 5-dimensional vector: [Index, Middle, Ring, Pinky, Thumb]
  threshold: number; // Euclidean distance threshold
}

export const GESTURE_TEMPLATES: StaticGestureTemplate[] = [
  {
    name: "OpenPalm",
    // 4 straight fingers (angles ~180 deg -> ~1.0 normalized)
    // 1 thumb extended (ratio ~0.7 - 0.9 -> ~0.8 normalized)
    vector: [1.0, 1.0, 1.0, 1.0, 0.8],
    threshold: 0.3
  },
  {
    name: "Fist",
    // 4 curled fingers (angles ~50-80 deg -> ~0.25 - 0.35 normalized)
    // 1 thumb tucked (ratio ~0.1 - 0.2 normalized)
    vector: [0.3, 0.3, 0.3, 0.3, 0.18],
    threshold: 0.3
  },

  {
    name: "Peace Sign",
    // 4 curled fingers (angles ~50-80 deg -> ~0.25 - 0.35 normalized)
    // 1 thumb tucked (ratio ~0.1 - 0.2 normalized)
    vector: [0.97, 0.97, 0.15, 0.22, 0.36],
    threshold: 0.20
  },
    {
    name: "Shoot",
    // Hand rotated sideways (MediaPipe occlusion - Ring/Pinky look extended)
    vector: [0.95, 0.32, 0.50, 0.86, 0.93],
    threshold: 0.3
  },
  {
    name: "Shoot",
    // Hand facing camera flat (Ring/Pinky clearly curled)
    vector: [0.95, 0.30, 0.30, 0.30, 0.85],
    threshold: 0.3
  },
  {
    name: "Shoot",
    // Double-finger gun shape (Index and Middle straight, Thumb extended)
    vector: [0.98, 0.98, 0.18, 0.22, 0.70],
    threshold: 0.3
  },
  {
    name: "Point",
    // Single extended index finger, other fingers curled, thumb curled
    vector: [0.98, 0.16, 0.15, 0.18, 0.20],
    threshold: 0.20
  },
  {
    name: "PincerGrip",
    // Thumb + Index pinched closed (both partially bent toward each other),
    // Middle/Ring/Pinky curled. Represents a syringe or scalpel hold.
    // Index partially bent (~90-100° → ~0.50), Thumb in pinch position (moderate ratio ~0.30)
    vector: [0.50, 0.20, 0.20, 0.20, 0.30],
    threshold: 0.25
  },
  {
    name: "ThreeFingerGrip",
    // Thumb + Index + Middle pinched (all three partially bent),
    // Ring/Pinky curled. Represents a forceps/tweezers hold.
    // Index & Middle partially bent (~90-100° → ~0.50), Thumb in pinch position (~0.35)
    vector: [0.50, 0.50, 0.20, 0.20, 0.35],
    threshold: 0.25
  }
];
