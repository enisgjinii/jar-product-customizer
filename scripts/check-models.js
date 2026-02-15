#!/usr/bin/env node
const data = require("../lib/models-data.json");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

let total = 0,
  missing = 0,
  broken = [];

console.log("Categories:", data.length);
data.forEach((cat) => {
  cat.models.forEach((m) => {
    total++;
    const diskPath = path.join("public", m.path);
    if (!fs.existsSync(diskPath)) {
      missing++;
      broken.push(m.path);
    }
  });
});

console.log("Total models in JSON:", total);
console.log("Missing on disk:", missing);
if (broken.length > 0) {
  console.log("Broken paths:");
  broken.forEach((p) => console.log("  ", p));
}

// Check for orphaned GLBs (on disk but not in JSON)
const jsonPaths = new Set(data.flatMap((c) => c.models.map((m) => m.path)));
const diskFiles = execSync('find public/models -name "*.glb" -type f')
  .toString()
  .trim()
  .split("\n");
let orphaned = 0;
let orphanedList = [];
diskFiles.forEach((f) => {
  const webPath = "/" + f.replace("public/", "");
  if (!jsonPaths.has(webPath)) {
    orphaned++;
    orphanedList.push(webPath);
  }
});
console.log("Orphaned GLBs (on disk but not in JSON):", orphaned);
if (orphanedList.length > 0 && orphanedList.length <= 10) {
  orphanedList.forEach((p) => console.log("  ", p));
}

// Check for duplicate display names
const displayNames = data.map((c) => c.displayName || c.name);
const dupes = displayNames.filter(
  (name, i) => displayNames.indexOf(name) !== i,
);
if (dupes.length > 0) {
  console.log("Duplicate category display names:", [...new Set(dupes)]);
}

// Check categories have at least 1 model
const empty = data.filter((c) => c.models.length === 0);
if (empty.length > 0) {
  console.log(
    "Empty categories:",
    empty.map((c) => c.name),
  );
}

// Summary
console.log("\n=== SUMMARY ===");
console.log("47 categories, 631 models expected");
console.log(`Found: ${data.length} categories, ${total} models`);
console.log(`Missing files: ${missing}`);
console.log(`Orphaned files: ${orphaned}`);
console.log(`Empty categories: ${empty.length}`);
console.log(
  missing === 0 && orphaned === 0 ? "✅ All models OK" : "❌ Issues found",
);
