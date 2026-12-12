// One controller is enough. Bare-hand play still requires both tracked wrists.
export function canPlay(left?: XRInputSource, right?: XRInputSource) {
  return (
    !!(left && right) || !!(left && !left.hand) || !!(right && !right.hand)
  );
}

// Only use poses for the current frame and the selected side. A browser can
// expose both a tracked hand and a controller during an input-mode change.
export class LiveInput {
  source?: XRInputSource;
  pose?: XRPose;
  mode: 'hand' | 'controller' | 'unknown' = 'unknown';

  read(
    frame: XRFrame,
    space: XRReferenceSpace,
    side: XRHandedness,
    preferred?: XRInputSource,
  ) {
    this.source = this.pose = undefined;
    for (const source of frame.session.inputSources) {
      if (source.handedness !== side || (!source.hand && !source.gripSpace))
        continue;
      if (!this.source) this.mode = source.hand ? 'hand' : 'controller';
      const joint = source.hand?.get('wrist');
      const pose = joint
        ? frame.getJointPose?.(joint, space)
        : !source.hand && source.gripSpace
          ? frame.getPose(source.gripSpace, space)
          : null;
      if (!pose) continue;
      // A live grip can be flagged emulatedPosition while the runtime estimates
      // its location. A null pose or removed source still invalidates it immediately.
      if (this.source && source !== preferred) continue;
      this.source = source;
      this.pose = pose;
      this.mode = source.hand ? 'hand' : 'controller';
      if (source === preferred) break;
    }
  }
}
