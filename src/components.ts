import { createComponent, defineComponents, Types } from '@iwsdk/core';
const count = { type: Types.Int32, default: 0 } as const;
export const Run = createComponent('Run', {
  phase: { type: Types.String, default: 'READY' },
  score: count,
  streak: count,
  misses: count,
  best: count,
  reason: { type: Types.String, default: '' },
  active: count,
  practiceOutcome: { type: Types.String, default: '' },
  reach: { type: Types.Float32, default: 0.42 },
});
export const Target = createComponent('Target', {
  slot: count,
  stage: { type: Types.String, default: 'idle' },
  lane: count,
  mine: { type: Types.Boolean, default: false },
});
export const Debug = import.meta.env.DEV
  ? createComponent('PunchDebug', {
      tracking: { type: Types.String, default: '' },
      command: { type: Types.String, default: '' },
      seed: count,
      colliders: { type: Types.Boolean, default: false },
      paths: { type: Types.Boolean, default: false },
    })
  : undefined;
export default defineComponents(Debug ? [Run, Target, Debug] : [Run, Target]);
