#!/usr/bin/env node
/**
 * Compress all GLB models using gltf-transform.
 *
 * Uses Draco geometry compression only — preserves:
 * - UV maps (unchanged)
 * - Textures (unchanged — --texture-compress false)
 * - Mesh names (unchanged — --flatten false)
 * - Materials (unchanged)
 * - Scene hierarchy (unchanged — --flatten false)
 *
 * Only compresses geometry data with Draco encoding.
 */

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const MODELS_DIR = path.join(process.cwd(), "public/models");

function getAllGlbFiles(dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...getAllGlbFiles(fullPath));
    } else if (entry.name.toLowerCase().endsWith(".glb")) {
      results.push(fullPath);
    }
  }
  return results;
}

async function main() {
  console.log("============================================");
  console.log("  GLB Model Compression (Draco + Optimize)");
  console.log("============================================\n");

  const files = getAllGlbFiles(MODELS_DIR);
  console.log(`Found ${files.length} .glb files to process\n`);

  let successCount = 0;
  let skipCount = 0;
  let failCount = 0;
  let totalOriginal = 0;
  let totalCompressed = 0;
  const failures = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const basename = path.basename(file);
    const origSize = fs.statSync(file).size;
    totalOriginal += origSize;
    const origMB = (origSize / 1048576).toFixed(2);
    const tempFile = file + ".tmp.glb";

    process.stdout.write(
      `[${i + 1}/${files.length}] ${basename.substring(0, 55).padEnd(55)} ${origMB.padStart(7)} MB -> `,
    );

    try {
      // Run gltf-transform optimize with safe settings:
      // --compress draco: Draco geometry compression (lossless encoding)
      // --texture-compress false: Do NOT touch textures
      // --flatten false: Do NOT flatten scene graph (preserves mesh names/hierarchy)
      // --simplify-ratio 0: Do NOT simplify/decimate meshes
      // --instance false: Do NOT create GPU instances (can cause issues with some viewers)
      execSync(
        `npx @gltf-transform/cli optimize "${file}" "${tempFile}" ` +
          `--compress draco ` +
          `--texture-compress false ` +
          `--flatten false ` +
          `--simplify-ratio 0 ` +
          `--instance false`,
        { stdio: "pipe", timeout: 120000 },
      );

      const newSize = fs.statSync(tempFile).size;

      // Only replace if we saved space and file is valid (> 1KB)
      if (newSize < origSize && newSize > 1024) {
        const newMB = (newSize / 1048576).toFixed(2);
        const saved = (((origSize - newSize) / origSize) * 100).toFixed(0);
        fs.renameSync(tempFile, file);
        totalCompressed += newSize;
        successCount++;
        console.log(`${newMB.padStart(7)} MB (-${saved}%)`);
      } else {
        // No savings — keep original
        try {
          fs.unlinkSync(tempFile);
        } catch {}
        totalCompressed += origSize;
        skipCount++;
        console.log(`${origMB.padStart(7)} MB (skip)`);
      }
    } catch (err) {
      // Failed — keep original
      try {
        fs.unlinkSync(tempFile);
      } catch {}
      totalCompressed += origSize;
      failCount++;
      failures.push(file);
      console.log("FAILED (kept original)");
    }
  }

  console.log("\n============================================");
  console.log("  Compression Complete");
  console.log("============================================\n");
  console.log(`Compressed: ${successCount}`);
  console.log(`Skipped:    ${skipCount}`);
  console.log(`Failed:     ${failCount}`);
  console.log(`Original:   ${(totalOriginal / 1073741824).toFixed(2)} GB`);
  console.log(`Final:      ${(totalCompressed / 1073741824).toFixed(2)} GB`);
  console.log(
    `Saved:      ${(((totalOriginal - totalCompressed) / totalOriginal) * 100).toFixed(1)}%`,
  );

  if (failures.length > 0) {
    console.log(`\nFailed files:`);
    failures.forEach((f) => console.log(`  - ${f}`));
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
