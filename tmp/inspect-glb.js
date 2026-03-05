const fs = require("fs");
const buf = fs.readFileSync(
  "public/models/sprial bottles/120ML SPIRAL CR BOTTLE clear with black.glb",
);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString("utf8"));

console.log("=== NODES ===");
if (json.nodes) {
  json.nodes.forEach((n, i) => {
    const info = { idx: i, name: n.name };
    if (n.scale) info.scale = n.scale;
    if (n.translation) info.translation = n.translation;
    if (n.rotation) info.rotation = n.rotation;
    if (n.mesh !== undefined) info.meshIdx = n.mesh;
    console.log(JSON.stringify(info));
  });
}

console.log("\n=== MESHES (with bounding boxes) ===");
if (json.meshes) {
  json.meshes.forEach((m, i) => {
    const prim = m.primitives && m.primitives[0];
    const posAccessor = prim && prim.attributes && prim.attributes.POSITION;
    if (
      posAccessor !== undefined &&
      json.accessors &&
      json.accessors[posAccessor]
    ) {
      const acc = json.accessors[posAccessor];
      const min = acc.min;
      const max = acc.max;
      const sizeX = max[0] - min[0];
      const sizeY = max[1] - min[1];
      const sizeZ = max[2] - min[2];
      console.log("Mesh " + i + ": " + m.name);
      console.log("  min:", min);
      console.log("  max:", max);
      console.log(
        "  size: [" +
          sizeX.toFixed(4) +
          ", " +
          sizeY.toFixed(4) +
          ", " +
          sizeZ.toFixed(4) +
          "]",
      );
      console.log(
        "  height:width ratio:",
        (sizeY / Math.max(sizeX, sizeZ)).toFixed(2),
      );
    }
  });
}
