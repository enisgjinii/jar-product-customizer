const fs = require("fs");
const path = require("path");

const filePath = process.argv[2];

if (!filePath) {
  console.error("Usage: node tmp/analyze-glb-orientation.js <path-to-glb>");
  process.exit(1);
}

const resolvedPath = path.resolve(filePath);
const buffer = fs.readFileSync(resolvedPath);

function readGlbChunks(glb) {
  const magic = glb.toString("utf8", 0, 4);
  if (magic !== "glTF") {
    throw new Error("Not a GLB file");
  }

  const jsonLength = glb.readUInt32LE(12);
  const jsonType = glb.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) {
    throw new Error("Missing JSON chunk");
  }

  const jsonStart = 20;
  const jsonEnd = jsonStart + jsonLength;
  const json = JSON.parse(glb.slice(jsonStart, jsonEnd).toString("utf8"));

  const binHeaderOffset = jsonEnd;
  const binLength = glb.readUInt32LE(binHeaderOffset);
  const binType = glb.readUInt32LE(binHeaderOffset + 4);
  if (binType !== 0x004e4942) {
    throw new Error("Missing BIN chunk");
  }

  const bin = glb.slice(binHeaderOffset + 8, binHeaderOffset + 8 + binLength);
  return { json, bin };
}

const COMPONENT_BYTE_SIZE = {
  5121: 1,
  5123: 2,
  5125: 4,
  5126: 4,
};

const NUM_COMPONENTS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
};

function readAccessor(json, bin, accessorIndex) {
  const accessor = json.accessors?.[accessorIndex];
  if (!accessor) {
    throw new Error(`Missing accessor ${accessorIndex}`);
  }

  const bufferView = json.bufferViews?.[accessor.bufferView];
  if (!bufferView) {
    throw new Error(`Missing bufferView ${accessor.bufferView}`);
  }

  const componentSize = COMPONENT_BYTE_SIZE[accessor.componentType];
  const componentCount = NUM_COMPONENTS[accessor.type];
  if (!componentSize || !componentCount) {
    throw new Error(
      `Unsupported accessor format: componentType=${accessor.componentType} type=${accessor.type}`,
    );
  }

  const stride = bufferView.byteStride ?? componentSize * componentCount;
  const baseOffset = (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const result = [];

  for (let index = 0; index < accessor.count; index++) {
    const itemOffset = baseOffset + index * stride;
    const values = [];
    for (let component = 0; component < componentCount; component++) {
      const offset = itemOffset + component * componentSize;
      switch (accessor.componentType) {
        case 5121:
          values.push(bin.readUInt8(offset));
          break;
        case 5123:
          values.push(bin.readUInt16LE(offset));
          break;
        case 5125:
          values.push(bin.readUInt32LE(offset));
          break;
        case 5126:
          values.push(bin.readFloatLE(offset));
          break;
        default:
          throw new Error(
            `Unsupported componentType ${accessor.componentType}`,
          );
      }
    }
    result.push(componentCount === 1 ? values[0] : values);
  }

  return result;
}

function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function length(v) {
  return Math.sqrt(dot(v, v));
}

function normalize(v) {
  const len = length(v);
  if (len <= 1e-8) return [0, 0, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function analyzePrimitive(json, bin, meshName, primitive, primitiveIndex) {
  const positionAccessor = primitive.attributes?.POSITION;
  const normalAccessor = primitive.attributes?.NORMAL;
  const indexAccessor = primitive.indices;

  if (
    positionAccessor === undefined ||
    normalAccessor === undefined ||
    indexAccessor === undefined
  ) {
    return null;
  }

  const positions = readAccessor(json, bin, positionAccessor);
  const normals = readAccessor(json, bin, normalAccessor);
  const indices = readAccessor(json, bin, indexAccessor);

  let oppositeFaces = 0;
  let sameFaces = 0;
  let degenerateFaces = 0;
  let stronglyOppositeFaces = 0;
  let totalFaces = 0;

  for (let index = 0; index < indices.length; index += 3) {
    const ia = indices[index];
    const ib = indices[index + 1];
    const ic = indices[index + 2];
    if (ia == null || ib == null || ic == null) continue;

    const pa = positions[ia];
    const pb = positions[ib];
    const pc = positions[ic];
    const na = normals[ia];
    const nb = normals[ib];
    const nc = normals[ic];

    const edge1 = subtract(pb, pa);
    const edge2 = subtract(pc, pa);
    const faceNormal = normalize(cross(edge1, edge2));
    const avgVertexNormal = normalize([
      (na[0] + nb[0] + nc[0]) / 3,
      (na[1] + nb[1] + nc[1]) / 3,
      (na[2] + nb[2] + nc[2]) / 3,
    ]);

    if (length(faceNormal) <= 1e-8 || length(avgVertexNormal) <= 1e-8) {
      degenerateFaces++;
      continue;
    }

    totalFaces++;
    const alignment = dot(faceNormal, avgVertexNormal);
    if (alignment < 0) oppositeFaces++;
    else sameFaces++;
    if (alignment < -0.5) stronglyOppositeFaces++;
  }

  return {
    meshName,
    primitiveIndex,
    totalFaces,
    degenerateFaces,
    oppositeFaces,
    sameFaces,
    stronglyOppositeFaces,
    oppositeRatio:
      totalFaces > 0 ? (oppositeFaces / totalFaces).toFixed(4) : "0.0000",
    strongOppositeRatio:
      totalFaces > 0
        ? (stronglyOppositeFaces / totalFaces).toFixed(4)
        : "0.0000",
  };
}

const { json, bin } = readGlbChunks(buffer);

console.log(`File: ${resolvedPath}`);
for (const [meshIndex, mesh] of (json.meshes ?? []).entries()) {
  console.log(`Mesh ${meshIndex}: ${mesh.name ?? "(unnamed)"}`);
  for (const [primitiveIndex, primitive] of (mesh.primitives ?? []).entries()) {
    const report = analyzePrimitive(
      json,
      bin,
      mesh.name ?? `(mesh-${meshIndex})`,
      primitive,
      primitiveIndex,
    );
    if (!report) {
      console.log(`  Primitive ${primitiveIndex}: skipped (missing data)`);
      continue;
    }
    console.log(
      `  Primitive ${primitiveIndex}: faces=${report.totalFaces}, degenerate=${report.degenerateFaces}, opposite=${report.oppositeFaces} (${report.oppositeRatio}), stronglyOpposite=${report.stronglyOppositeFaces} (${report.strongOppositeRatio})`,
    );
  }
}
