import {
  Quaternion,
  Matrix4,
  Vector3,
  type Mesh,
  type MeshStandardMaterial,
  type BufferGeometry,
  Euler,
} from '@iwsdk/core';
import { tune } from './game/rules.ts';
import { LiveInput } from './game/tracking.ts';
import { setGloveScale } from './scene-assets/pieces.scene-asset.ts';
export type Fist = Mesh<BufferGeometry, MeshStandardMaterial>;
const offset = new Euler(-0.25, 0, 0);
const grip = new Quaternion().setFromEuler(offset);
export class Effector {
  side: 'left' | 'right';
  mesh: Fist;
  previous = new Vector3();
  velocity = new Vector3();
  rotation = new Quaternion();
  position = new Vector3();
  radius = tune.glove;
  valid = false;
  diagnostic = '';
  source?: XRInputSource;
  readonly live = new LiveInput();
  private basis = new Matrix4();
  private across = new Vector3();
  private back = new Vector3();
  private palm = new Vector3();
  private handRoll: Quaternion;
  private delta = new Vector3();
  private wrist = new Vector3();
  private flash = 0;
  constructor(side: 'left' | 'right', mesh: Fist) {
    this.side = side;
    this.mesh = mesh;
    // The aligned fist has a +Y thumb and -Z knuckles. The wrist's thumb
    // direction is +X on the left and -X on the right.
    this.handRoll = new Quaternion().setFromAxisAngle(
      new Vector3(0, 0, 1),
      side === 'left' ? -Math.PI / 2 : Math.PI / 2,
    );
  }
  private alignPalm(
    frame: XRFrame,
    space: XRReferenceSpace,
    hand: XRHand,
    wrist: DOMPointReadOnly,
  ) {
    // The bases of the fingers are fixed to the palm, independent of curl.
    const index = hand.get('index-finger-phalanx-proximal');
    const little = hand.get('pinky-finger-phalanx-proximal');
    const a = index && frame.getJointPose?.(index, space)?.transform.position;
    const b = little && frame.getJointPose?.(little, space)?.transform.position;
    if (a && b) {
      this.back.set(
        wrist.x - (a.x + b.x) * 0.5,
        wrist.y - (a.y + b.y) * 0.5,
        wrist.z - (a.z + b.z) * 0.5,
      );
      this.across.set(a.x - b.x, a.y - b.y, a.z - b.z);
      this.palm.crossVectors(this.across, this.back);
      if (this.palm.lengthSq() > 1e-7) {
        this.back.normalize();
        this.palm.normalize();
        this.across.crossVectors(this.back, this.palm);
        this.rotation.setFromRotationMatrix(
          this.basis.makeBasis(this.palm, this.across, this.back),
        );
        return;
      }
    }
    this.rotation.multiply(this.handRoll);
  }
  reset() {
    this.source = undefined;
    this.valid = this.mesh.visible = false;
    this.velocity.setScalar(0);
    this.mesh.material.emissive.set(0);
    this.flash = 0;
  }
  sample(
    frame: XRFrame,
    space: XRReferenceSpace,
    inverse: Quaternion,
    origin: Vector3,
    dt: number,
    preferred: XRInputSource | undefined,
  ) {
    this.live.read(frame, space, this.side, preferred);
    const { source, pose } = this.live;
    this.diagnostic = !source
      ? 'no live pose'
      : source.hand
        ? 'hand'
        : pose?.emulatedPosition
          ? 'estimated grip'
          : 'grip';
    if (!pose || !source) {
      this.reset();
      return;
    }
    const first = !this.valid || this.source !== source;
    this.source = source;
    this.valid = this.mesh.visible = true;
    this.previous.copy(this.position);
    const { position: p, orientation: q } = pose.transform;
    this.position.set(p.x, p.y, p.z).sub(origin).applyQuaternion(inverse);
    this.rotation.set(q.x, q.y, q.z, q.w);
    if (source.hand) this.alignPalm(frame, space, source.hand, p);
    else this.rotation.multiply(grip);
    this.rotation.premultiply(inverse);
    this.position.add(
      this.wrist
        .set(0, 0, source.hand ? -0.083 : -0.042)
        .applyQuaternion(this.rotation),
    );
    this.mesh.position.copy(this.position);
    this.mesh.quaternion.copy(this.rotation);
    setGloveScale(this.mesh, this.side === 'left');
    this.delta.subVectors(this.position, this.previous);
    if (
      first ||
      dt <= 0 ||
      dt > tune.frameGap ||
      this.delta.lengthSq() > 0.16
    ) {
      this.velocity.setScalar(0);
      this.previous.copy(this.position);
    } else
      this.velocity.lerp(
        this.delta.divideScalar(dt),
        1 - Math.exp(-dt / tune.smooth),
      );
    this.flash = Math.max(0, this.flash - dt);
    this.mesh.material.emissive.setScalar(this.flash * 2.6);
  }
  feedback(intensity = tune.vibration, durationMs = 58) {
    this.flash = 0.16;
    if (!this.source || this.source.hand) return;
    const actuator = this.source.gamepad?.hapticActuators?.[0] as
      | (GamepadHapticActuator & {
          pulse?: (v: number, d: number) => Promise<boolean>;
        })
      | undefined;
    try {
      void actuator?.pulse?.(intensity, durationMs).catch(() => {});
    } catch {
      /* unsupported runtime */
    }
  }
}
