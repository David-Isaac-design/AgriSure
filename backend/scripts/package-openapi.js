const fs = require("node:fs");
const path = require("node:path");
const YAML = require("yamljs");

const docsDir = path.resolve(__dirname, "../src/docs");
const sourcePath = path.join(docsDir, "openapi.yaml");
const outputPath = path.resolve(__dirname, "../dist/openapi.json");
const spec = YAML.load(sourcePath);

for (const [route, methods] of Object.entries(spec.paths ?? {})) {
  for (const [method, operation] of Object.entries(methods ?? {})) {
    if (!operation || typeof operation !== "object" || operation.operationId) continue;
    const safePath = route
      .replace(/[{}]/g, "")
      .replace(/[^a-zA-Z0-9_/]/g, "_")
      .replace(/\/+/g, ".")
      .replace(/^\.|\.$/g, "")
      .replace(/\.+/g, ".");
    operation.operationId = `${method}${safePath ? `.${safePath}` : ""}`;
  }
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(spec, null, 2)}\n`);
