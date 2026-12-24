///|
test "manifest version editing ignores comments and preserves unrelated bytes" {
  let content = "// version = \"9.9.9\"\nname = \"demo\"\nversion = \"1.2.3\"\noptions(private: false)\n"
  assert_eq(read_version(content), "1.2.3")
  let updated = update_version(content, "2.0.0")
  assert_true(updated.find("// version = \"9.9.9\"") is Some(_))
  assert_true(updated.find("version = \"2.0.0\"") is Some(_))
  assert_true(updated.find("options(private: false)") is Some(_))
}

///|
test "manifest accepts whitespace and double-quoted versions" {
  assert_eq(read_version("name = \"demo\"\nversion\t =  \"1.2.3\"\n"), "1.2.3")
}

///|
test "manifest version must be present and unique" {
  for
    invalid in [
      "name = \"demo\"\n", "version = \"1.0.0\"\nversion = \"2.0.0\"\n",
    ] {
    try read_version(invalid) catch {
      Manifest(_) => ()
      other => fail("expected Manifest error, got \{Repr(other)}")
    } noraise {
      _ => fail("expected read_version to fail")
    }
  }
}

///|
test "lifecycle scripts handle escaped strings" {
  let content = "version = \"1.0.0\"\noptions(scripts: {\"preversion\": \"echo \\\"pre\\\"\", \"version\": \"moon test\", \"postversion\": \"echo done\"})\n"
  let scripts = read_scripts(content)
  assert_eq(scripts.preversion, Some("echo \"pre\""))
  assert_eq(scripts.version, Some("moon test"))
  assert_eq(scripts.postversion, Some("echo done"))
}

///|
test "text updates only replace version-number boundaries and preserve prerelease suffixes" {
  let content = "v1.2.3 11.2.3 1.2.30 1.2.3-beta.1 1.2.3+build.4 1.2.3"
  assert_eq(
    update_text_version(content, "1.2.3", "2.0.0"),
    "v2.0.0 11.2.3 1.2.30 1.2.3-beta.1 1.2.3+build.4 2.0.0",
  )
}

///|
async test "recursive discovery includes untracked manifests and excludes generated trees" {
  let root = "_build/moon-bump-tests/manifest-discovery"
  if @fs.exists(root) {
    @fs.remove(root, recursive=true)
  }
  defer @async.protect_from_cancel(() => {
    if (@fs.exists(root) catch { _ => false }) {
      @fs.remove(root, recursive=true) catch {
        _ => ()
      }
    }
  })
  @fs.mkdir(root + "/packages/a", recursive=true)
  @fs.mkdir(root + "/.git/hidden", recursive=true)
  @fs.mkdir(root + "/_build/hidden", recursive=true)
  @fs.mkdir(root + "/.mooncakes/hidden", recursive=true)
  @fs.mkdir(root + "/fixtures/hidden", recursive=true)
  @fs.write_text(
    root + "/moon.mod",
    "version = \"1.0.0\"",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/packages/a/moon.mod",
    "version = \"1.0.0\"",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/.git/hidden/moon.mod",
    "version = \"1.0.0\"",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/_build/hidden/moon.mod",
    "version = \"1.0.0\"",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/.mooncakes/hidden/moon.mod",
    "version = \"1.0.0\"",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/fixtures/hidden/moon.mod",
    "version = \"1.0.0\"",
    create_mode=CreateOrTruncate,
  )
  let options = {
    ..@model.Options::default(),
    cwd: root,
    recursive: true,
    files_explicit: false,
  }
  assert_eq(discover_files(options), ["moon.mod", "packages/a/moon.mod"])
}
