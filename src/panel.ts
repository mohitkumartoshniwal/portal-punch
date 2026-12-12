import { UIKit, UIKitMLAsset, Vector3 } from '@iwsdk/core';
import type { Phase, Score } from './game/rules.ts';
import type { Arena } from './arena.ts';

const panelHeight: Record<Phase, number> = {
  READY: 0,
  CALIBRATING: 0.4,
  PRACTICE_ORB: 0.42,
  PRACTICE_MINE: 0.42,
  COUNTDOWN: -0.04,
  PLAYING: 0.42,
  PAUSED: 0.4,
  GAME_OVER: 0,
  RESULTS: -0.09,
};

export class Board {
  panel: UIKitMLAsset;
  private pos = new Vector3();
  private last?: Phase;
  private score = -1;
  private streak = -1;
  private tick = -1;
  private hint = '';
  private practiceOutcome = '';
  constructor(
    panel: UIKitMLAsset,
    onClick: (action: string) => void,
    cleanup: Array<() => void>,
  ) {
    this.panel = panel;
    panel.visible = false;
    for (const id of ['again', 'center', 'exit']) {
      const item = panel.requireElementById(id);
      item.name = id;
      const click = () => onClick(id);
      item.addEventListener('click', click);
      cleanup.push(() => item.removeEventListener('click', click));
    }
  }
  show(
    arena: Arena,
    phase: Phase,
    s: Score,
    best: number,
    tick: number,
    elapsed: number,
    hint: string,
    practiceOutcome: string,
  ) {
    const p = this.panel;
    p.visible = phase !== 'READY';
    if (!p.visible) {
      this.last = undefined;
      return;
    }
    const results = phase === 'RESULTS',
      play = phase === 'PLAYING',
      count = phase === 'COUNTDOWN';
    // Ease each beat down to its resting size without moving the player's view.
    const beat = elapsed % 1;
    p.scale.setScalar(count ? 1 + 0.22 * Math.exp(-8 * beat) : 1);
    this.pos.set(0, panelHeight[phase], results ? -1.13 : -1.43);
    p.position.copy(
      this.pos.applyQuaternion(arena.quaternion).add(arena.position),
    );
    p.quaternion.copy(arena.quaternion);
    if (
      this.last === phase &&
      this.score === s.score &&
      this.streak === s.streak &&
      this.tick === tick &&
      this.hint === hint &&
      this.practiceOutcome === practiceOutcome
    )
      return;
    this.last = phase;
    this.score = s.score;
    this.streak = s.streak;
    this.tick = tick;
    this.hint = hint;
    this.practiceOutcome = practiceOutcome;
    p.requireElementById('box').setProperties({
      display: count ? 'none' : 'flex',
      borderColor: results || phase === 'GAME_OVER' ? '#bf405a' : '#446294',
    });
    p.requireElementById<UIKit.Text>('countdown').setProperties({
      display: count ? 'flex' : 'none',
      text: String(tick),
    });
    if (count) return;
    let title = 'Punch the orb to begin.',
      line = 'First, practice one punch and one dodge.',
      detail = '',
      stats = 'Maintain clear space around you.',
      color = '#f5fbff';
    if (phase !== 'CALIBRATING') line = detail = stats = '';
    if (phase === 'PAUSED') {
      title = 'Paused';
      line = hint;
    }
    if (phase === 'PRACTICE_ORB') {
      title = 'Practice 1 of 2';
      line =
        practiceOutcome === 'hit'
          ? 'Good hit!'
          : practiceOutcome === 'miss'
            ? 'Missed. Try the dodge next.'
            : 'Punch the green orb.';
    }
    if (phase === 'PRACTICE_MINE') {
      title = 'Practice 2 of 2';
      line =
        practiceOutcome === 'dodge'
          ? 'Good dodge!'
          : practiceOutcome === 'contact'
            ? 'Mine hit. The run starts next.'
            : 'Lean sideways to dodge the mine.';
    }
    if (play) {
      line = hint;
      title = 'Score  ' + s.score + '     /     Misses  ' + s.streak + ' of 5';
      if (s.streak >= 3) color = s.streak >= 4 ? '#ff5f65' : '#ffca5f';
    }
    if (results || phase === 'GAME_OVER') {
      title = 'Game over';
      color = '#ff686e';
      line = s.reason;
      if (results) {
        detail = 'Score  ' + s.score + '     /     Personal best  ' + best;
        stats = 'Punches  ' + s.score + '     /     Valid misses  ' + s.misses;
      }
    }
    p.requireElementById<UIKit.Text>('title').setProperties({
      text: title,
      color,
      fontSize: play ? 5 : 6,
    });
    for (const [id, text] of Object.entries({ line, detail, stats }))
      p.requireElementById<UIKit.Text>(id).setProperties({
        text,
        display: text ? 'flex' : 'none',
      });
    p.requireElementById('actions').setProperties({
      display: results ? 'flex' : 'none',
    });
  }
}
