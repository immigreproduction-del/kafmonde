const { execFileSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
module.exports = async function compile() {
  const options = { cwd: __dirname, windowsHide: true, stdio: "inherit" };
  fs.mkdirSync(path.join(__dirname, "build/edge"), { recursive: true });
  if (process.platform === "win32") {
    const compiler = path.join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe");
    execFileSync(compiler, ["/nologo", "/optimize+", "/out:build/edge/edge.exe", "edge.cs"], options);
  } else if (process.platform === "darwin") {
    execFileSync("xcrun", ["clang", "-O2", "-arch", "x86_64", "-arch", "arm64", "edge.c", "-framework", "CoreGraphics", "-framework", "CoreFoundation", "-o", "build/edge/edge"], options);
    execFileSync("codesign", ["--force", "--sign", "-", "build/edge/edge"], options);
  }
};
if (require.main === module) module.exports();
