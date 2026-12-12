import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';

import { Game, audio } from './game/system.ts';
const status = document.getElementById('status')!;
const button = document.querySelector('button')!;

async function start() {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) {
    status.textContent =
      'WebGL 2 is required to preview this game. Play in a compatible VR headset.';
    return;
  }
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  const world = await World.create(
    document.getElementById('scene-container') as HTMLDivElement,
    projectOptions,
  );
  world.registerSystem(Game);
  const vr = await navigator.xr
    ?.isSessionSupported('immersive-vr')
    .catch(() => false);
  button.hidden = !vr;
  status.textContent = vr
    ? 'Clear space around you before playing.'
    : 'Full gameplay requires a compatible immersive VR headset.';
  button.onclick = () => {
    audio.unlock();
    world.launchXR();
  };
}
start().catch((error) => {
  console.error(error);
  status.textContent =
    'The arena could not load. Check your connection and reload.';
});
