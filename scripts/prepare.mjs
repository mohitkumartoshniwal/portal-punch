import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const sourceDir = new URL('../source-assets/', import.meta.url);
const outputDir = new URL('../public/models/', import.meta.url);
const models = ['glove', 'danger-mine'];
const floatVectorBytes = 3 * Float32Array.BYTES_PER_ELEMENT;

function transformVector(model, vector, isPosition) {
  let [x, y, z] = vector;
  if (model === 'glove') {
    // Align the supplied wrist with +Z and point the knuckles down -Z.
    const roll = 0.59;
    const pitch = -0.075;
    const across = Math.cos(roll) * x - Math.sin(roll) * y;
    const along = Math.sin(roll) * x + Math.cos(roll) * y;
    x = across;
    y = Math.cos(pitch) * z - Math.sin(pitch) * along;
    z = -Math.cos(pitch) * along - Math.sin(pitch) * z;
  }
  if (!isPosition) return [x, y, z];
  return model === 'glove'
    ? [(x + 0.01) * 0.119, y * 0.119, (z + 0.36) * 0.119]
    : [x * 0.118, y * 0.118, z * 0.118];
}

function prepareModel(model, glb) {
  const jsonLength = glb.readUInt32LE(12);
  const jsonEnd = 20 + jsonLength;
  const manifest = JSON.parse(glb.toString('utf8', 20, jsonEnd));
  const data = glb.subarray(jsonEnd + 8);
  const [indices, positions, normals] = manifest.accessors;
  const [indexView, ...vertexViews] = manifest.bufferViews;
  if (
    indices.componentType !== 5125 ||
    indices.bufferView !== 0 ||
    (indexView.byteOffset ?? 0) !== 0 ||
    indexView.byteLength !== indices.count * 4 ||
    positions.count > 65536 ||
    [positions, normals].some((accessor) => {
      const view = manifest.bufferViews[accessor.bufferView];
      return (
        accessor.componentType !== 5126 ||
        accessor.type !== 'VEC3' ||
        (accessor.byteOffset ?? 0) !== 0 ||
        view.byteStride !== undefined
      );
    })
  ) {
    throw new Error(
      `${model}.glb does not match the supported source export layout.`,
    );
  }

  for (const accessor of [positions, normals]) {
    const isPosition = accessor === positions;
    const view = manifest.bufferViews[accessor.bufferView];
    const minimum = [Infinity, Infinity, Infinity];
    const maximum = [-Infinity, -Infinity, -Infinity];
    for (let vertex = 0; vertex < accessor.count; vertex++) {
      const offset = view.byteOffset + vertex * floatVectorBytes;
      const vector = [0, 4, 8].map((axis) => data.readFloatLE(offset + axis));
      const transformed = transformVector(model, vector, isPosition);
      transformed.forEach((value, axis) => {
        minimum[axis] = Math.min(minimum[axis], value);
        maximum[axis] = Math.max(maximum[axis], value);
        data.writeFloatLE(value, offset + axis * 4);
      });
    }
    accessor.min = minimum;
    accessor.max = maximum;
  }

  const compressedIndices = Buffer.alloc(indices.count * 2);
  for (let i = 0; i < indices.count; i++) {
    compressedIndices.writeUInt16LE(data.readUInt32LE(i * 4), i * 2);
  }
  const originalIndexBytes = indexView.byteLength;
  const bytesSaved = originalIndexBytes - compressedIndices.length;
  indices.componentType = 5123;
  indexView.byteLength = compressedIndices.length;
  for (const view of vertexViews) view.byteOffset -= bytesSaved;
  manifest.buffers[0].byteLength -= bytesSaved;

  const json = Buffer.from(JSON.stringify(manifest), 'utf8');
  const paddedJson = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20);
  json.copy(paddedJson);
  const result = Buffer.concat([
    glb.subarray(0, 20),
    paddedJson,
    glb.subarray(jsonEnd, jsonEnd + 8),
    compressedIndices,
    data.subarray(originalIndexBytes),
  ]);
  result.writeUInt32LE(result.length, 8);
  result.writeUInt32LE(paddedJson.length, 12);
  result.writeUInt32LE(manifest.buffers[0].byteLength, 20 + paddedJson.length);
  return result;
}

// Contributors can build and play from the optimized files in public/models.
// Run this script only when regenerating them from the original exports.
let sources;
try {
  sources = models.map((model) =>
    readFileSync(new URL(`${model}.glb`, sourceDir)),
  );
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  console.error(
    'Place the original glove.glb and danger-mine.glb in source-assets/ first.',
  );
  process.exit(1);
}
const prepared = sources.map((source, i) => prepareModel(models[i], source));
mkdirSync(outputDir, { recursive: true });
for (const [i, model] of models.entries()) {
  writeFileSync(new URL(`${model}.glb`, outputDir), prepared[i]);
  console.log(`Prepared public/models/${model}.glb`);
}
