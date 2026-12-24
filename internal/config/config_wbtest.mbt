///|
test "configuration JSON maps all supported fields" {
  let content =
    #|{
    #|  "$schema": "./bump.schema.json",
    #|  "release": "minor",
    #|  "preid": "rc",
    #|  "commit": "ship %s",
    #|  "tag": false,
    #|  "sign": true,
    #|  "push": false,
    #|  "update": true,
    #|  "all": true,
    #|  "noGitCheck": true,
    #|  "confirm": false,
    #|  "noVerify": true,
    #|  "files": ["moon.mod", "README.md"],
    #|  "cwd": "project",
    #|  "ignoreScripts": true,
    #|  "recursive": true,
    #|  "workspace": true,
    #|  "printCommits": false,
    #|  "quiet": true,
    #|  "currentVersion": "1.2.3",
    #|  "execute": "moon test"
    #|}
  let raw = parse_config(content, "config.json")
  let options = normalize(raw)
  assert_eq(options.release, Bump(Minor))
  assert_eq(options.preid, "rc")
  assert_eq(options.commit.map(fn(value) { value.message }), Some("ship %s"))
  assert_eq(options.tag, None)
  assert_true(options.sign && !options.push && options.update && options.all)
  assert_true(
    options.no_git_check && !options.confirm && options.ignore_scripts,
  )
  assert_true(options.files_explicit && !options.recursive)
  assert_true(options.workspace)
  assert_eq(options.current_version, Some("1.2.3"))
}

///|
test "configuration enables interactive workspace selection" {
  let content = "{\"workspace\": true, \"workspaceSelect\": true}"
  let raw = parse_config(content, "config.json")
  let options = normalize(raw)
  assert_true(options.workspace && options.workspace_select)
}

///|
test "configuration rejects invalid field types and unknown keys" {
  for
    invalid in [
      "{\"push\": \"yes\"}", "{\"files\": [1]}", "{\"noGitChek\": true}",
    ] {
    try parse_config(invalid, "config.json") catch {
      Config(_) => ()
      other => fail("expected Config error, got \{Repr(other)}")
    } noraise {
      _ => fail("expected parse_config to fail")
    }
  }
}

///|
test "CLI values override configured values and file lists" {
  let configured = {
    ..@model.RawOptions::empty(),
    push: Some(false),
    files: Some(["a"]),
  }
  let cli = {
    ..@model.RawOptions::empty(),
    push: Some(true),
    files: Some(["b"]),
  }
  let options = normalize(configured.merge(cli))
  assert_true(options.push)
  assert_eq(options.files, ["b"])
}

///|
test "disabled commit also disables tag and push after config merge" {
  let content =
    #|{
    #|  "commit": "release %s",
    #|  "tag": "release-%s",
    #|  "push": true
    #|}
  let configured = parse_config(content, "bump.config.json")
  let cli = {
    ..@model.RawOptions::empty(),
    commit: Some(Disabled),
    tag: Some(Enabled),
    push: Some(true),
  }
  let options = normalize(configured.merge(cli))
  assert_eq(options.commit, None)
  assert_eq(options.tag, None)
  assert_true(!options.push)
}

///|
async test "explicit missing configuration is an error" {
  try
    load(
      @model.RawOptions::empty(),
      Some("_build/moon-bump-tests/missing-config.json"),
    )
  catch {
    Config(_) => ()
    other => fail("expected Config error, got \{Repr(other)}")
  } noraise {
    _ => fail("expected load to fail")
  }
}

///|
async test "workspace mode falls back to root bump.config.json from nested member" {
  let root = "_build/moon-bump-tests/config-workspace-root"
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
  @fs.write_text(
    root + "/moon.work",
    "members = [\"packages/a\"]\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/bump.config.json",
    "{\"push\": false, \"execute\": \"moon check\"}\n",
    create_mode=CreateOrTruncate,
  )
  let cli = {
    ..@model.RawOptions::empty(),
    workspace: Some(true),
    cwd: Some(root + "/packages/a"),
  }
  let options = load(cli, None)
  assert_true(!options.push)
  assert_eq(options.execute, Some("moon check"))
}
