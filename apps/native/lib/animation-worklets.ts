import { cubicBezier, Easing } from "react-native-reanimated";

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
export const CSS_EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);

/**
 * Exponential-decay projection for where a flicked element would come to rest.
 */
export function project(velocity: number, decelerationRate = 0.998): number {
  "worklet";
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Rising resistance when dragging past a boundary.
 */
export function rubberband(
  overshoot: number,
  dimension: number,
  constant = 0.55
): number {
  "worklet";
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}
