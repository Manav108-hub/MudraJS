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
  }
];
