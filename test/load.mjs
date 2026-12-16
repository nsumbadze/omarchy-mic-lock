// Loads a lib/*.js file (a QML .pragma library) in Node.
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = new URL("..", import.meta.url).pathname

export function load(file, names) {
  const src = readFileSync(join(root, file), "utf8").replace(/^\.pragma library\s*$/m, "")
  return new Function(src + "\nreturn {" + names.join(",") + "}")()
}
