import {
  createSystem,
  Entity,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  UIKitMLAsset,
  Vector3,
  DoubleSide,
} from '@iwsdk/core';
import { Arena } from '../arena.ts';
import { AudioCues } from '../audio.ts';
import { Run, Target, Debug } from '../components.ts';
import { Effector } from '../input.ts';
import { Board } from '../panel.ts';
import { Diagnostics } from '../debug.ts';
import { Flight, touchesBody } from './flight.ts';
import { PointEffect } from './point-effect.ts';
import { canPlay } from './tracking.ts';
import {
  order,
  best,
  isPractice,
  plan,
  planPractice,
  resolve,
  tier,
  tune,
  strikes,
  seeded,
  nextPhase,
  type Phase,
  type Reason,
  type Plan,
  type Outcome,
} from './rules.ts';

export const audio = new AudioCues();
const landing = document.getElementById('landing')!;
const byArrival = (a: Flight, b: Flight) => order(a.plan!, b.plan!);
export class Game extends createSystem({
  runs: { required: [Run] },
  pool: { required: [Target] },
}) {
  root!: Entity;
  arena!: Arena;
  board!: Board;
  hands!: Effector[];
  private debug?: Diagnostics;
  private head = new Vector3();
  private oldHead = new Vector3();
  private eye = new Vector3();
  private orientation = new Quaternion();
  private forward = new Vector3();
  private inverse = new Quaternion();
  private pulse = new Mesh(
    new RingGeometry(0.85, 1, 36),
    new MeshBasicMaterial({
      color: 0xd1ff90,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  private pulseTime = 0;
  private pointEffect!: PointEffect;
  private touching = false;
  private cooldown = 0;
  private clock = 0;
  private elapsed = 0;
  private countdown = 0;
  private next = 0;
  private lastLane = -1;
  private resume: Phase = 'CALIBRATING';
  private rng = Math.random;
  private pending: Plan[] = [];
  private active: Flight[] = [];
  private pool: Flight[] = [];
  private force?: boolean;
  private interruption = 0;
  private recenter = false;
  private trackingHint = '';
  private session?: XRSession;
  get phase() {
    return this.root.getValue(Run, 'phase') as Phase;
  }
  get score() {
    return this.root.getValue(Run, 'score')!;
  }
  set score(n: number) {
    this.root.setValue(Run, 'score', n);
  }
  get streak() {
    return this.root.getValue(Run, 'streak')!;
  }
  set streak(n: number) {
    this.root.setValue(Run, 'streak', n);
  }
  get misses() {
    return this.root.getValue(Run, 'misses')!;
  }
  set misses(n: number) {
    this.root.setValue(Run, 'misses', n);
  }
  get reason() {
    return this.root.getValue(Run, 'reason') as Reason;
  }
  set reason(s: Reason) {
    this.root.setValue(Run, 'reason', s);
  }
  get record() {
    return this.root.getValue(Run, 'best')!;
  }
  init() {
    const w = this.world;
    this.arena = new Arena(w);
    this.root = w.createTransformEntity(this.arena);
    this.root.addComponent(Run, { best: best(0) });
    if (import.meta.env.DEV && Debug) {
      this.root.addComponent(Debug);
      this.debug = new Diagnostics();
      this.arena.add(this.debug);
    }
    for (let i = 0; i < 3; i++) {
      const slot = new Flight(this.arena.mine);
      slot.name = 'Flight ' + i;
      slot.entity = w.createTransformEntity(slot, this.root);
      slot.entity.addComponent(Target, { slot: i });
      slot.retire();
    }
    this.arena.add(this.pulse);
    this.pulse.visible = false;
    this.pointEffect = new PointEffect();
    this.arena.add(this.pointEffect);
    this.cleanupFuncs.push(() => this.pointEffect.dispose());
    this.board = new Board(
      w.requireSceneObject<UIKitMLAsset>('board'),
      (id) => this.menu(id),
      this.cleanupFuncs,
    );
    this.hands = [
      new Effector('left', this.arena.hands[0]),
      new Effector('right', this.arena.hands[1]),
    ];
    for (const side of ['left', 'right'] as const) {
      this.input.xr.visualAdapters.controller[side].toggleVisual(false);
      this.input.xr.visualAdapters.hand[side].toggleVisual(false);
    }
    const blur = () => {
      if (document.hidden || this.session?.visibilityState !== 'visible')
        this.suspendRun();
    };
    document.addEventListener('visibilitychange', blur);
    const start = () => {
      this.session = w.renderer.xr.getSession() ?? undefined;
      this.session?.addEventListener('visibilitychange', blur);
      landing.hidden = true;
      this.reset();
      this.recenter = true;
      this.arena.visible = false;
      this.arena.mine.visible = this.arena.demo.visible = false;
      audio.unlock();
    };
    const end = () => {
      this.session?.removeEventListener('visibilitychange', blur);
      this.session = undefined;
      this.transition('exit');
      this.reset();
      this.board.panel.visible = false;
      landing.hidden = false;
      this.arena.visible = true;
      if (this.debug) this.debug.visible = false;
    };
    w.renderer.xr.addEventListener('sessionstart', start);
    w.renderer.xr.addEventListener('sessionend', end);
    if (w.renderer.xr.isPresenting) start();
    this.cleanupFuncs.push(() => {
      document.removeEventListener('visibilitychange', blur);
      this.session?.removeEventListener('visibilitychange', blur);
      w.renderer.xr.removeEventListener('sessionstart', start);
      w.renderer.xr.removeEventListener('sessionend', end);
      void audio.ctx?.close();
    });
  }
  private transition(signal: Parameters<typeof nextPhase>[1]) {
    const phase = nextPhase(this.phase, signal, this.resume);
    if (phase === this.phase) return;
    this.root.setValue(Run, 'phase', phase);
    this.elapsed = 0;
    if (isPractice(phase) && signal !== 'recover')
      this.root.setValue(Run, 'practiceOutcome', '');
    if (phase === 'COUNTDOWN') {
      this.countdown = 3;
      audio.play('count');
    }
    if (phase === 'PLAYING') this.next = this.clock + 0.18;
  }
  private cancel() {
    for (const e of this.queries.pool.entities) (e.object3D as Flight).retire();
    this.pending.length = this.active.length = 0;
    this.root.setValue(Run, 'active', 0);
    this.arena.calibration.visible = this.pulse.visible = false;
    this.pulseTime = 0;
    this.pointEffect.hide();
    this.touching = false;
    this.force = undefined;
  }
  private reset() {
    this.cancel();
    this.reason = '';
    this.root.setValue(Run, 'practiceOutcome', '');
    this.score = this.streak = this.misses = 0;
    this.lastLane = -1;
    this.countdown = this.cooldown = this.interruption = this.elapsed = 0;
    for (const h of this.hands) h.reset();
    if (import.meta.env.DEV && Debug) {
      const seed = this.root.getValue(Debug, 'seed');
      this.rng = seed ? seeded(seed) : Math.random;
    }
  }
  private menu(id: string) {
    if (this.phase !== 'RESULTS') return;
    audio.play('ui');
    if (id === 'exit') {
      this.world.exitXR();
      return;
    }
    if (id === 'center') {
      this.recenter = true;
      return;
    }
    this.reset();
    this.recenter = true;
    this.transition('again');
  }
  private suspendRun() {
    if (this.phase === 'PAUSED') {
      this.elapsed = 0;
      for (const h of this.hands) h.reset();
      return;
    }
    if (
      this.phase === 'PLAYING' ||
      this.phase === 'COUNTDOWN' ||
      this.phase === 'CALIBRATING' ||
      isPractice(this.phase)
    ) {
      this.resume = this.phase;
      this.cancel();
      this.transition('loss');
    }
    for (const h of this.hands) h.reset();
  }
  private over() {
    if (this.phase !== 'PLAYING' || !this.reason) return;
    this.root.setValue(Run, 'best', best(Math.max(this.record, this.score)));
    this.cancel();
    this.transition('end');
    audio.play('end');
    const mine = this.reason === 'Danger mine contact';
    for (const h of this.hands)
      if (mine) h.feedback(tune.mineVibration, tune.mineVibrationMs);
      else h.feedback(0.22);
  }
  private impact(pos: Vector3, tap = false) {
    this.pulse.position.copy(pos);
    this.pulse.material.color.set(tap ? 0x9cefff : 0xadff49);
    this.pulseTime = tune.pulseTime;
    this.pulse.visible = true;
  }
  private effects(dt: number) {
    const [a, b] = this.hands;
    this.cooldown -= dt;
    const touch =
      a.valid &&
      b.valid &&
      a.position.distanceToSquared(b.position) < (2 * tune.glove) ** 2;
    if (touch && !this.touching && this.cooldown <= 0) {
      a.feedback(0.17);
      b.feedback(0.17);
      audio.play('tap');
      this.impact(
        this.pulse.position.lerpVectors(a.position, b.position, 0.5),
        true,
      );
      this.cooldown = tune.cooldown;
    }
    this.touching = touch;
    if (this.pulseTime > 0) {
      this.pulseTime = Math.max(0, this.pulseTime - dt);
      const f = this.pulseTime / tune.pulseTime;
      this.pulse.material.opacity = f * 0.83;
      this.pulse.scale.setScalar(0.05 + 0.16 * (1 - f));
      this.pulse.visible = f > 0;
    }
  }
  private calibrate() {
    const ball = this.arena.calibration;
    ball.visible = true;
    ball.position.set(0, -0.2, -tune.calibration);
    ball.rotation.y = this.clock;
    for (const h of this.hands)
      if (
        h.valid &&
        strikes(
          ball.position,
          ball.position,
          h.previous,
          h.position,
          h.velocity,
        )
      ) {
        this.root.setValue(
          Run,
          'reach',
          Math.min(
            tune.reachMax,
            Math.max(tune.reachMin, -h.position.z + 0.044),
          ),
        );
        h.feedback();
        this.impact(ball.position);
        ball.visible = false;
        audio.play('ui');
        this.transition('strike');
        break;
      }
  }

  private resolveTarget(flight: Flight, outcome: Outcome, practice: boolean) {
    if (!practice) return resolve(this, flight, outcome);
    if (flight.done) return false;
    // Practice uses the same collision checks and effects without changing score.
    flight.done = true;
    this.root.setValue(Run, 'practiceOutcome', outcome);
    this.elapsed = 0;
    if (outcome === 'contact')
      for (const hand of this.hands)
        hand.feedback(tune.mineVibration, tune.mineVibrationMs);
    return true;
  }

  private punchOrb(flight: Flight, practice: boolean) {
    for (const hand of this.hands) {
      if (
        !hand.valid ||
        !strikes(
          flight.previous,
          flight.position,
          hand.previous,
          hand.position,
          hand.velocity,
        )
      )
        continue;
      if (this.resolveTarget(flight, 'hit', practice)) {
        hand.feedback(tune.orbVibration, tune.orbVibrationMs);
        this.impact(flight.position);
        if (!practice) this.pointEffect.show(flight.position);
        flight.bounce(hand.velocity);
        audio.play('strike', flight.position.x);
      }
      return;
    }
  }

  private simulate(dt: number, practice = false) {
    const practiceResult =
      practice && this.root.getValue(Run, 'practiceOutcome');
    if (practiceResult && this.elapsed >= 0.6) {
      this.transition('practice-complete');
      return;
    }
    const now = this.clock;
    this.active.length = this.pool.length = this.pending.length = 0;
    let free: Flight | undefined;
    for (const entity of this.queries.pool.entities) {
      const flight = entity.object3D as Flight;
      this.pool.push(flight);
      if (flight.remaining > 0) flight.fade(dt);
      if (flight.plan) {
        this.active.push(flight);
        this.pending.push(flight.plan);
      } else if (!flight.remaining) free = flight;
    }
    if (practice) {
      if (free && !practiceResult && this.active.length === 0) {
        const mine = this.phase === 'PRACTICE_MINE';
        const launch = planPractice(
          now,
          mine,
          this.root.getValue(Run, 'reach')!,
          this.arena.portals[2].position,
        );
        free.assign(launch);
        this.active.push(free);
        audio.play(mine ? 'danger' : 'charge');
      }
    } else if (free && now >= this.next) {
      const p = plan(
        now,
        this.score,
        this.pending,
        this.lastLane,
        this.root.getValue(Run, 'reach')!,
        this.rng,
        this.force,
        this.arena.portals,
        !this.hands[0].valid
          ? 'right'
          : !this.hands[1].valid
            ? 'left'
            : undefined,
      );
      this.next = now + 0.13;
      if (p) {
        free.assign(p);
        this.active.push(free);
        this.lastLane = p.lane;
        this.force = undefined;
        this.next = now + tier(this.score).interval;
        audio.play(p.mine ? 'danger' : 'charge', p.lane - 2);
      }
    }
    this.active.sort(byArrival);
    let count = this.active.length;
    for (const flight of this.active) {
      const launch = flight.plan!;
      if (now < launch.start) continue;
      if (!flight.flying) {
        audio.play(launch.mine ? 'danger' : 'launch', launch.lane - 2);
        flight.entity.setValue(Target, 'stage', 'flying');
      }
      flight.move(now);
      if (launch.mine) {
        if (touchesBody(flight, this.oldHead, this.head))
          this.resolveTarget(flight, 'contact', practice);
      } else {
        this.punchOrb(flight, practice);
      }
      if (!flight.done && now >= launch.end) {
        this.resolveTarget(flight, launch.mine ? 'dodge' : 'miss', practice);
        if (!launch.mine) audio.play('miss');
      }
      if (flight.done) {
        count--;
        if (!flight.remaining) flight.retire();
      }
      if (this.reason) {
        this.over();
        return;
      }
    }
    this.root.setValue(Run, 'active', count);
  }
  private command() {
    if (!Debug) return;
    const cmd = this.root.getValue(Debug, 'command');
    if (!cmd) return;
    this.root.setValue(Debug, 'command', '');
    if (cmd === 'interrupt') {
      this.interruption = 1;
      this.suspendRun();
    }
    if (cmd === 'restart') {
      this.reset();
      this.root.setValue(Run, 'phase', 'PLAYING');
      this.next = this.clock + 0.3;
    }
    if (cmd === 'end' && this.phase === 'PLAYING') {
      this.reason = 'Danger mine contact';
      this.over();
    }
    if (cmd === 'green' || cmd === 'mine') {
      this.force = cmd === 'mine';
      this.next = this.clock;
    }
  }
  update(dt: number) {
    if (!this.session) {
      this.arena.showcase(this.world.camera, dt);
      return;
    }
    const xr = this.world.renderer.xr,
      frame = xr.getFrame(),
      space = xr.getReferenceSpace();
    const view = space && frame?.getViewerPose(space);
    this.interruption -= dt;
    if (
      !view ||
      !space ||
      !frame ||
      view.emulatedPosition ||
      document.hidden ||
      this.session.visibilityState !== 'visible' ||
      dt > tune.frameGap ||
      this.interruption > 0
    ) {
      this.suspendRun();
      return;
    }
    const { position: p, orientation: q } = view.transform;
    this.eye.set(p.x, p.y, p.z);
    if (this.recenter) {
      this.recenter = false;
      this.arena.visible = true;
      this.orientation.set(q.x, q.y, q.z, q.w);
      this.forward.set(0, 0, -1).applyQuaternion(this.orientation);
      this.arena.center(this.eye, Math.atan2(-this.forward.x, -this.forward.z));
      this.inverse.copy(this.arena.quaternion).invert();
      // Discard head movement measured from the previous arena center.
      this.head.set(0, 0, 0);
      if (this.phase === 'READY') this.transition('enter');
    }
    this.oldHead.copy(this.head);
    this.head
      .copy(this.eye)
      .sub(this.arena.position)
      .applyQuaternion(this.inverse);
    let lost = this.head.distanceToSquared(this.oldHead) > 0.25;
    for (const h of this.hands) {
      const prev = h.source;
      h.sample(
        frame,
        space,
        this.inverse,
        this.arena.position,
        dt,
        this.input.xr.getPrimaryInputSource(h.side),
      );
      // IWSDK 1.2 writes model.visible from tracking every frame, after toggleVisual.
      const adapters = this.input.xr.visualAdapters;
      const controller = adapters.controller[h.side].visual,
        hand = adapters.hand[h.side].visual;
      if (controller) controller.model.visible = false;
      if (hand) hand.model.visible = false;
      if (prev && h.source && !!prev.hand !== !!h.source.hand) lost = true;
      // Retire the wave once on disconnection so it cannot cost a miss.
      if (prev && !h.source && this.phase === 'PLAYING') this.cancel();
    }
    if (import.meta.env.DEV && Debug) {
      this.root.setValue(
        Debug,
        'tracking',
        this.hands[0].diagnostic +
          '/' +
          this.hands[1].diagnostic +
          (lost ? ' changed' : ''),
      );
      this.command();
    }
    const [left, right] = this.hands;
    const ready = canPlay(left.source, right.source);
    if (lost || !ready) {
      this.trackingHint = ready
        ? 'Tracking changed. Hold steady.'
        : left.valid
          ? 'Bring your right hand into view.'
          : right.valid
            ? 'Bring your left hand into view.'
            : 'Wake either controller or show both hands.';
      this.suspendRun();
    } else if (this.phase === 'PAUSED')
      this.trackingHint = 'Tracking restored. Hold steady.';
    this.clock += dt;
    this.elapsed += dt;
    if (this.phase === 'PAUSED') {
      if (this.elapsed >= tune.recovery && ready && !lost)
        this.transition('recover');
    } else if (this.phase === 'CALIBRATING') this.calibrate();
    else if (isPractice(this.phase)) this.simulate(dt, true);
    else if (this.phase === 'COUNTDOWN') {
      const n = 3 - Math.floor(this.elapsed);
      if (n !== this.countdown) {
        this.countdown = n;
        audio.play(n ? 'count' : 'ui');
      }
      if (n <= 0) this.transition('go');
    } else if (this.phase === 'PLAYING') this.simulate(dt);
    else if (this.phase === 'GAME_OVER' && this.elapsed > 0.56)
      this.transition('finish');
    if (this.phase !== 'PAUSED') this.effects(dt);
    this.pointEffect.advance(dt);
    this.updateArenaPresentation(dt);
  }

  private updateArenaPresentation(dt: number) {
    let warning = '';
    for (let i = 0; i < 5; i++) {
      let charge = 0,
        danger = false;
      for (const f of this.active)
        if (f.plan?.lane === i) {
          const k = this.clock - f.plan.start;
          charge =
            k < 0
              ? 0.24 + 0.76 * (1 + k / tune.warn) ** 2
              : Math.max(0, 1 - k / 0.36);
          danger = f.plan.mine;
          if ((i === 0 || i === 4) && k < 0.28) {
            warning =
              i === 0
                ? danger
                  ? '<<  MINE FROM LEFT'
                  : '<<  LEFT'
                : danger
                  ? 'MINE FROM RIGHT  >>'
                  : 'RIGHT  >>';
          }
        }
      this.arena.portals[i].animate(
        this.clock,
        charge,
        danger,
        this.phase === 'RESULTS' ||
          this.phase === 'GAME_OVER' ||
          (this.phase === 'COUNTDOWN' && i === 2),
      );
      this.arena.portals[i].drift(dt, this.phase === 'PLAYING' && charge === 0);
    }
    this.board.show(
      this.arena,
      this.phase,
      this,
      this.record,
      this.countdown,
      this.elapsed,
      this.phase === 'PAUSED' ? this.trackingHint : warning,
      this.root.getValue(Run, 'practiceOutcome')!,
    );
    if (import.meta.env.DEV && Debug)
      this.debug?.draw(
        this.head,
        this.hands,
        this.pool,
        !!this.root.getValue(Debug, 'colliders'),
        !!this.root.getValue(Debug, 'paths'),
      );
  }
}
