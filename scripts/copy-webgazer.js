const fs = require("fs");
const path = require("path");

const root = process.cwd();
const dist = path.join(root, "node_modules", "webgazer", "dist");
const publicDir = path.join(root, "public");

if (!fs.existsSync(dist)) {
  console.log("Skip copy-webgazer: webgazer not installed");
  process.exit(0);
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const name of fs.readdirSync(srcDir)) {
    const srcPath = path.join(srcDir, name);
    const destPath = path.join(destDir, name);
    if (fs.statSync(srcPath).isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      copyFile(srcPath, destPath);
    }
  }
}

copyFile(path.join(dist, "webgazer.js"), path.join(publicDir, "webgazer.js"));
console.log("Copied webgazer.js to public/");

const mediapipeSrc = path.join(dist, "mediapipe");
const mediapipeDest = path.join(publicDir, "mediapipe");
if (fs.existsSync(mediapipeSrc)) {
  copyDirRecursive(mediapipeSrc, mediapipeDest);
  console.log("Copied mediapipe assets to public/mediapipe/");
}
