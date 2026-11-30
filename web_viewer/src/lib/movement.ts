export type Vector3Tuple = [number, number, number];

/** Walk stays level and moves relative to the camera yaw. */
export function walkStep(yaw: number, forward: number, strafe: number, distance: number): Vector3Tuple {
  const magnitude = Math.hypot(forward, strafe);
  if (!magnitude || !distance) return [0, 0, 0];
  const scale = distance / Math.max(1, magnitude);
  return [
    (Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * scale,
    0,
    (-Math.cos(yaw) * forward + Math.sin(yaw) * strafe) * scale,
  ];
}

/** Free-fly combines camera-relative forward/strafe with world-vertical controls. */
export function freeFlyStep(
  forward: Vector3Tuple,
  right: Vector3Tuple,
  forwardInput: number,
  strafeInput: number,
  verticalInput: number,
  distance: number,
): Vector3Tuple {
  if (!distance) return [0, 0, 0];
  const x = forward[0] * forwardInput + right[0] * strafeInput;
  const y = forward[1] * forwardInput + right[1] * strafeInput + verticalInput;
  const z = forward[2] * forwardInput + right[2] * strafeInput;
  const magnitude = Math.hypot(x, y, z);
  if (!magnitude) return [0, 0, 0];
  const scale = distance / magnitude;
  return [x * scale, y * scale, z * scale];
}
