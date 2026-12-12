import { AssetType, defineAssets } from '@iwsdk/core';
const base = import.meta.env.BASE_URL;

export default defineAssets({
  glove: { url: base + 'models/glove.glb', type: AssetType.GLTF },
  danger: { url: base + 'models/danger-mine.glb', type: AssetType.GLTF },
  board: { url: base + 'ui/board.uikitml', type: AssetType.UIKitML },
});
