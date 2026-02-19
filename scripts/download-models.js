#!/usr/bin/env node

/**
 * Download all model folders from Google Drive using rclone
 * Usage: node scripts/download-models.js
 */

const { execSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const CSV_FILE = "Model Folders Tracking.csv";
const OUTPUT_DIR = "./downloaded-models";
const RCLONE_REMOTE = "gdrive";

// Colors
const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  blue: "\x1b[34m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

// Check if rclone is installed
function checkRclone() {
  try {
    execSync("rclone version", { stdio: "pipe" });
    return true;
  } catch (error) {
    return false;
  }
}

// Check if remote is configured
function checkRemote() {
  try {
    const remotes = execSync("rclone listremotes", { encoding: "utf8" });
    return remotes.includes(`${RCLONE_REMOTE}:`);
  } catch (error) {
    return false;
  }
}

// Extract folder ID from Google Drive URL
function extractFolderId(url) {
  const match = url.match(/folders\/([^?]+)/);
  return match ? match[1] : null;
}

// Parse CSV file
function parseCSV() {
  const csvContent = fs.readFileSync(CSV_FILE, "utf8");
  const lines = csvContent.split("\n").slice(1); // Skip header

  const folders = [];
  for (const line of lines) {
    if (!line.trim()) continue;

    const [id, url] = line.split(",");
    const folderId = extractFolderId(url);

    if (folderId) {
      folders.push({ id: id.trim(), folderId: folderId.trim() });
    }
  }

  return folders;
}

// Download a folder with rclone
function downloadFolder(folderId, destPath) {
  return new Promise((resolve, reject) => {
    const args = [
      "copy",
      `${RCLONE_REMOTE}:${folderId}`,
      destPath,
      "-P",
      "--drive-shared-with-me",
      "--stats-one-line",
    ];

    const rclone = spawn("rclone", args);

    let lastLine = "";

    rclone.stdout.on("data", (data) => {
      lastLine = data.toString().trim();
      process.stdout.write(`\r${lastLine}`);
    });

    rclone.stderr.on("data", (data) => {
      process.stderr.write(data.toString());
    });

    rclone.on("close", (code) => {
      process.stdout.write("\n");
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`rclone exited with code ${code}`));
      }
    });
  });
}

// Main function
async function main() {
  log("\n=== Google Drive Model Downloader ===\n", colors.blue);

  // Check prerequisites
  if (!checkRclone()) {
    log("Error: rclone is not installed", colors.red);
    log("Install it with: brew install rclone");
    log("Then configure with: rclone config");
    process.exit(1);
  }

  if (!checkRemote()) {
    log(`Error: '${RCLONE_REMOTE}' remote not configured`, colors.red);
    log("Configure it with: rclone config");
    log(`Choose 'Google Drive' and name it '${RCLONE_REMOTE}'`);
    process.exit(1);
  }

  // Create output directory
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  log(`Output directory: ${OUTPUT_DIR}\n`, colors.green);

  // Parse CSV
  const folders = parseCSV();
  log(`Found ${folders.length} folders to download\n`, colors.yellow);

  // Download each folder
  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < folders.length; i++) {
    const { id, folderId } = folders[i];
    const destPath = path.join(OUTPUT_DIR, `folder-${id}`);

    log(
      `\n[${i + 1}/${folders.length}] Downloading folder ${id}...`,
      colors.blue,
    );
    log(`Source: ${folderId}`);
    log(`Destination: ${destPath}`);

    try {
      await downloadFolder(folderId, destPath);
      log(`✓ Successfully downloaded folder ${id}`, colors.green);
      successCount++;
    } catch (error) {
      log(`✗ Failed to download folder ${id}: ${error.message}`, colors.red);
      failCount++;
    }
  }

  // Summary
  log("\n=== Download Complete ===", colors.green);
  log(`Success: ${successCount}`, colors.green);
  if (failCount > 0) {
    log(`Failed: ${failCount}`, colors.red);
  }
  log(`All models saved to: ${OUTPUT_DIR}`);
}

// Run
main().catch((error) => {
  log(`\nFatal error: ${error.message}`, colors.red);
  process.exit(1);
});
