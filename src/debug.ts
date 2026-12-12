import {
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from '@iwsdk/core';
import { samplePath, tune } from './game/rules.ts';
import type { Flight } from './game/flight.ts';
import type { Effector } from './input.ts';
export class Diagnostics extends Group {
  volumes = new Group();
  paths = new Group();
  private point = new Vector3();
  constructor() {
    super();
    const wire = new MeshBasicMaterial({ wireframe: true, color: 0xffff88 });
    for (const r of [
      tune.head,
      tune.torso,
      tune.torso,
      tune.torso,
      tune.torso,
      tune.glove,
      tune.glove,
      1,
      1,
      1,
    ]) {
      this.volumes.add(new Mesh(new SphereGeometry(r, 10, 8), wire));
    }
    for (let i = 0; i < 3; i++)
      this.paths.add(
        new Line(
          new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]),
          new LineBasicMaterial({ color: 0xffdd38 }),
        ),
      );
    this.add(this.volumes, this.paths);
    this.visible = false;
  }
  draw(
    h: Vector3,
    hands: Effector[],
    flights: Flight[],
    vol: boolean,
    path: boolean,
  ) {
    this.visible = vol || path;
    if (!this.visible) return;
    this.volumes.visible = vol;
    this.paths.visible = path;
    const v = this.volumes.children;
    v[0].position.copy(h);
    for (let i = 0; i < 4; i++) {
      v[i + 1].position.copy(h);
      v[i + 1].position.y -= tune.neck + (i * (tune.chest - tune.neck)) / 3;
    }
    for (let i = 0; i < 2; i++) {
      v[i + 5].position.copy(hands[i].position);
      v[i + 5].visible = hands[i].valid;
    }
    flights.forEach((f, i) => {
      const l = this.paths.children[i] as Line;
      l.visible = v[i + 7].visible = !!f.plan;
      if (!f.plan) return;
      v[i + 7].position.copy(f.position);
      v[i + 7].scale.setScalar(f.plan.mine ? tune.mine : tune.orb);
      const positions = l.geometry.getAttribute('position');
      for (let j = 0; j < positions.count; j++) {
        samplePath(this.point, f.plan, j);
        positions.setXYZ(j, this.point.x, this.point.y, this.point.z);
      }
      positions.needsUpdate = true;
      l.frustumCulled = false;
    });
  }
}
