///|
test "workspace parser accepts the MoonBit members array" {
  let content = "// workspace\nmembers = [\n  \".\",\n  \"./examples\",\n]\n"
  assert_eq(parse_workspace_members(content), [".", "examples"])
}

///|
test "workspace parser rejects missing, empty, duplicate, and non-string members" {
  for
    invalid in [
      "name = \"demo\"\n", "members = []\n", "members = [\".\", \".\"]\n", "members = [true]\n",
    ] {
    try parse_workspace_members(invalid) catch {
      Manifest(_) => ()
      other => fail("expected Manifest error, got \{Repr(other)}")
    } noraise {
      _ => fail("expected parse_workspace_members to fail")
    }
  }
}

///|
test "workspace member selection resolves a single manifest" {
  let files = ["moon.mod", "packages/a/moon.mod", "packages/b/moon.mod"]
  assert_eq(select_workspace_member("packages/a", files), "packages/a/moon.mod")
  assert_eq(
    select_workspace_member("packages/b/moon.mod", files),
    "packages/b/moon.mod",
  )
  assert_eq(select_workspace_member(".", files), "moon.mod")
  assert_eq(select_workspace_member("moon.mod", files), "moon.mod")
  try select_workspace_member("packages/missing", files) catch {
    Manifest(_) => ()
    other => fail("expected Manifest error, got \{Repr(other)}")
  } noraise {
    _ => fail("expected select_workspace_member to fail")
  }
}

///|
async test "workspace discovery walks upward and resolves member moon.mod files" {
  let root = "_build/moon-bump-tests/workspace-discovery"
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
  @fs.mkdir(root + "/packages/b", recursive=true)
  @fs.write_text(
    root + "/moon.work",
    "members = [\".\", \"./packages/a\", \"packages/b\"]\n",
    create_mode=CreateOrTruncate,
  )
  for
    path in [
      root + "/moon.mod",
      root + "/packages/a/moon.mod",
      root + "/packages/b/moon.mod",
    ] {
    @fs.write_text(path, "version = \"1.0.0\"\n", create_mode=CreateOrTruncate)
  }
  let (workspace, files) = discover_workspace_files(root + "/packages/a")
  assert_true(workspace.has_suffix("workspace-discovery"))
  assert_eq(files, ["moon.mod", "packages/a/moon.mod", "packages/b/moon.mod"])
}
