// Learn more about moon.mod configuration:
// https://docs.moonbitlang.com/en/latest/toolchain/moon/module.html
//
// To add a dependency, run this command in your terminal:
//   moon add moonbitlang/x
//
// Or manually declare it in `import`, for example:
// import {
//   "moonbitlang/x@0.4.6",
// }

name = "unmbt/moon-bump"

version = "0.2.0"

readme = "README.md"

repository = "https://github.com/unmbt/moon-bump"

license = "MIT"

keywords = [ "cli", "versioning", "release", "semver", "moonbit" ]

preferred_target = "native"

description = "An elegant, interactive version bumping and release tool for MoonBit packages."

import {
  "unmbt/moon-manifest@0.4.0",
  "unmbt/cac@0.1.1",
  "unmbt/clack@0.1.2",
  "mizchi/semver@0.1.2",
}

options(
  scripts: {
    "preversion": "echo 'preversion script!'",
    "version": "echo 'version script!'",
    "postversion": "echo 'postversion script!'",
  },
)
