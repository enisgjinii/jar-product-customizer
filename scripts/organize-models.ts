import fs from "fs";
import path from "path";

const MODELS_DATA_PATH = path.join(
  import.meta.dirname,
  "../lib/models-data.json",
);
const PUBLIC_DIR = path.join(import.meta.dirname, "../public");
const MODELS_BASE_DIR = path.join(PUBLIC_DIR, "models");

// We will map old names to new paths specifically to find the file
// The script will forcefully search `public/models` for any matching .glb filename if the hardcoded path is wrong.
function findFileGlobal(filename: string, dir: string): string | null {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    try {
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        const found = findFileGlobal(filename, fullPath);
        if (found) return found;
      } else if (file === filename) {
        return fullPath;
      }
    } catch (err) {
      // Ignore EPERM or access issues on bad files like .zip archives
      continue;
    }
  }
  return null;
}

function sanitizeName(name: string) {
  return name.replace(/[^a-zA-Z0-9.\-_ ()]/g, "").trim();
}

async function run() {
  console.log("Reading models data...");
  const data = JSON.parse(fs.readFileSync(MODELS_DATA_PATH, "utf-8"));

  let movedCount = 0;
  let missingCount = 0;

  for (const category of data) {
    const categorySafeName = sanitizeName(category.name);
    const categoryDir = path.join(MODELS_BASE_DIR, categorySafeName);

    if (!fs.existsSync(categoryDir)) {
      fs.mkdirSync(categoryDir, { recursive: true });
    }

    for (const model of category.models) {
      // Some paths end with " .glb", strip those extra spaces
      const expectedFilename = path.basename(model.path).trim();

      const newRelativePath = `/models/${categorySafeName}/${expectedFilename}`;
      const newAbsolutePath = path.join(PUBLIC_DIR, newRelativePath);

      // Check if it's already there
      if (fs.existsSync(newAbsolutePath)) {
        model.path = newRelativePath;
        continue;
      }

      // Try reading exactly where it said it was
      const oldAbsolutePath = path.join(
        PUBLIC_DIR,
        model.path.replace(/^\/public/, ""),
      );

      let sourceFile = null;

      if (fs.existsSync(oldAbsolutePath)) {
        sourceFile = oldAbsolutePath;
      } else {
        // Fallback: search the entire public/models tree for the filename
        sourceFile = findFileGlobal(expectedFilename, MODELS_BASE_DIR);
      }

      if (sourceFile) {
        console.log(`Copying: ${expectedFilename} -> ${categorySafeName}/`);
        fs.copyFileSync(sourceFile, newAbsolutePath);
        model.path = newRelativePath;
        movedCount++;
      } else {
        console.warn(
          `[WARNING] Could not find source file for: ${model.name} (${expectedFilename})`,
        );
        missingCount++;
      }
    }
  }

  console.log(
    `\nMoved/Copied ${movedCount} files into clean directory structure.`,
  );
  if (missingCount > 0) {
    console.log(`Failed to find ${missingCount} files.`);
  }

  console.log("Writing updated JSON data to lib/models-data.json...");
  fs.writeFileSync(MODELS_DATA_PATH, JSON.stringify(data, null, 2));

  console.log(
    "Done organizing! You can now safely delete the messy WEBSITE 3D MODELS* folders after verifying the site works.",
  );
}

run().catch(console.error);
