///|
async fn must_run(command : String, args : Array[String], cwd : String) -> Unit {
  let (code, _, _) = @process.capture(command, args, cwd)
  if code != 0 {
    fail("command failed during test setup: \{command} \{args.join(" ")}")
  }
}

///|
async fn setup_repository(
  root : String,
  manifest_content~ : String = "name = \"test/repo\"\nversion = \"1.0.0\"\noptions(scripts: {\"postversion\": \"exit 9\"})\n",
) -> Unit {
  @fs.mkdir(root + "/repo", recursive=true)
  must_run("git", ["init"], root + "/repo")
  must_run("git", ["config", "user.name", "Moon Bump Test"], root + "/repo")
  must_run(
    "git",
    ["config", "user.email", "moon-bump@example.invalid"],
    root + "/repo",
  )
  @fs.write_text(
    root + "/repo/.gitignore",
    "_build/\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/repo/moon.mod",
    manifest_content,
    create_mode=CreateOrTruncate,
  )
  must_run("git", ["add", ".gitignore", "moon.mod"], root + "/repo")
  must_run("git", ["commit", "-m", "initial"], root + "/repo")
}

///|
async fn fresh_test_root(name : String) -> String {
  let base = "_build/moon-bump-tests/\{name}"
  for index = 0 {
    let candidate = if index == 0 { base } else { "\{base}-\{index}" }
    if !@fs.exists(candidate) {
      return candidate
    }
    continue index + 1
  }
}

///|
async test "postversion failure stops before remote push" {
  let root = fresh_test_root("workflow-postversion")
  setup_repository(root)
  defer @async.protect_from_cancel(() => {
    if (@fs.exists(root) catch { _ => false }) {
      @fs.remove(root, recursive=true) catch {
        _ => ()
      }
    }
  })
  let repo = root + "/repo"
  let options = {
    ..@model.Options::default(),
    release: Bump(Patch),
    cwd: repo,
    commit: None,
    tag: None,
    confirm: false,
    no_git_check: true,
    print_commits: false,
    push: true,
  }
  let context = inspect(options)
  let next = resolve_version(context, options.release)
  let plan = build_plan(context, next)
  let events = []
  try execute(plan, emit=event => events.push(event)) catch {
    Partial(message) => assert_true(message.find("postversion") is Some(_))
    other => fail("expected partial release error, got \{Repr(other)}")
  } noraise {
    _ => fail("expected execute to fail during postversion")
  }
  for event in events {
    assert_true(!(event is GitPushed))
  }
}

///|
async test "as-is release runs hooks, creates empty commit, tags, and pushes" {
  let root = fresh_test_root("workflow-as-is-release")
  setup_repository(
    root,
    manifest_content="name = \"test/repo\"\nversion = \"0.1.0\"\noptions(scripts: {\"preversion\": \"echo pre\", \"version\": \"echo ver\", \"postversion\": \"echo post\"})\n",
  )
  defer @async.protect_from_cancel(() => {
    if (@fs.exists(root) catch { _ => false }) {
      @fs.remove(root, recursive=true) catch {
        _ => ()
      }
    }
  })
  must_run("git", ["init", "--bare", "remote.git"], root)
  let repo = root + "/repo"
  must_run("git", ["remote", "add", "origin", "../remote.git"], repo)
  must_run("git", ["push", "-u", "origin", "HEAD"], repo)
  let options = {
    ..@model.Options::default(),
    release: Exact("0.1.0"),
    cwd: repo,
    confirm: false,
    print_commits: false,
    execute: Some("echo hook"),
    push: true,
  }
  let context = inspect(options)
  let next = resolve_version(context, options.release)
  let plan = build_plan(context, next)
  assert_true(!plan.is_noop())
  assert_eq(plan.edits, [])
  assert_eq(plan.commit_message, Some("release: v0.1.0"))
  assert_eq(plan.tag_name, Some("v0.1.0"))
  let events = []
  execute(plan, emit=event => events.push(event))
  assert_true(events.contains(ScriptStarted("preversion", "echo pre")))
  assert_true(events.contains(HookExecuted("echo hook")))
  assert_true(events.contains(ScriptStarted("version", "echo ver")))
  assert_true(events.contains(GitCommitted))
  assert_true(events.contains(GitTagged))
  assert_true(events.contains(ScriptStarted("postversion", "echo post")))
  assert_true(events.contains(GitPushed))
  let (count_code, commit_count, _) = @process.capture(
    "git",
    ["rev-list", "--count", "HEAD"],
    repo,
  )
  assert_eq(count_code, 0)
  assert_eq(commit_count.trim(), "2")
  let (tag_code, tags, _) = @process.capture(
    "git",
    ["ls-remote", "--tags", "../remote.git"],
    repo,
  )
  assert_eq(tag_code, 0)
  assert_true(tags.find("refs/tags/v0.1.0") is Some(_))
}

///|
async test "as-is with all side effects disabled is a no-op" {
  let root = fresh_test_root("workflow-noop")
  setup_repository(
    root,
    manifest_content="name = \"test/repo\"\nversion = \"1.0.0\"\n",
  )
  defer @async.protect_from_cancel(() => {
    if (@fs.exists(root) catch { _ => false }) {
      @fs.remove(root, recursive=true) catch {
        _ => ()
      }
    }
  })
  let repo = root + "/repo"
  let options = {
    ..@model.Options::default(),
    release: Exact("1.0.0"),
    cwd: repo,
    commit: None,
    tag: None,
    push: false,
    confirm: false,
    no_git_check: true,
    print_commits: false,
  }
  let context = inspect(options)
  let next = resolve_version(context, options.release)
  let plan = build_plan(context, next)
  assert_true(plan.is_noop())
  let events = []
  execute(plan, emit=event => events.push(event))
  assert_eq(events, [])
  let (count_code, commit_count, _) = @process.capture(
    "git",
    ["rev-list", "--count", "HEAD"],
    repo,
  )
  assert_eq(count_code, 0)
  assert_eq(commit_count.trim(), "1")
  let (tag_code, tags, _) = @process.capture("git", ["tag", "--list"], repo)
  assert_eq(tag_code, 0)
  assert_eq(tags.trim(), "")
}

///|
async test "workspace inspection accepts independent member versions" {
  let root = "_build/moon-bump-tests/workflow-workspace-mismatch"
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
    "members = [\".\", \"packages/a\", \"packages/b\"]\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/moon.mod",
    "name = \"workspace/root\"\nversion = \"1.0.0\"\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/packages/a/moon.mod",
    "name = \"workspace/a\"\nversion = \"1.0.0\"\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/packages/b/moon.mod",
    "name = \"workspace/b\"\nversion = \"2.0.0\"\n",
    create_mode=CreateOrTruncate,
  )
  let options = {
    ..@model.Options::default(),
    workspace: true,
    cwd: root + "/packages/a",
    no_git_check: true,
    print_commits: false,
  }
  let context = inspect(options)
  assert_eq(context.files, [
    "moon.mod", "packages/a/moon.mod", "packages/b/moon.mod",
  ])
  let bumps = resolve_workspace_bumps(context, Bump(Patch))
  assert_eq(bumps.map(fn(bump) { bump.current_version }), [
    "1.0.0", "1.0.0", "2.0.0",
  ])
  assert_eq(bumps.map(fn(bump) { bump.new_version }), [
    "1.0.1", "1.0.1", "2.0.1",
  ])
}

///|
async test "inspect_workspace_members and apply_workspace_selection share inspection" {
  let root = "_build/moon-bump-tests/workflow-workspace-members"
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
    "members = [\"packages/a\", \"packages/b\"]\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/packages/a/moon.mod",
    "name = \"workspace/a\"\nversion = \"1.0.0\"\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/packages/b/moon.mod",
    "name = \"workspace/b\"\nversion = \"2.0.0\"\noptions(scripts: {\"version\": \"echo b\"})\n",
    create_mode=CreateOrTruncate,
  )
  let options = {
    ..@model.Options::default(),
    workspace: true,
    workspace_select: true,
    cwd: root + "/packages/a",
    no_git_check: true,
    print_commits: false,
  }
  let (overview, members) = inspect_workspace_members(options)
  assert_eq(members.length(), 2)
  assert_eq(members[0].current_version, "1.0.0")
  assert_eq(members[1].current_version, "2.0.0")
  let selected : Array[@model.WorkspaceBump] = [
    {
      path: "packages/b/moon.mod",
      current_version: "2.0.0",
      release: Bump(Minor),
      new_version: "2.1.0",
    },
  ]
  let applied = apply_workspace_selection(overview, members, selected)
  assert_eq(applied.files, ["packages/b/moon.mod"])
  assert_eq(applied.current_version, "2.0.0")
  assert_eq(applied.scripts.version, Some("echo b"))
  assert_eq(applied.options.release, Exact("2.1.0"))
}

///|
async test "workspace selection plans one member bump" {
  let root = "_build/moon-bump-tests/workflow-workspace-selection"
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
    "members = [\".\", \"packages/a\", \"packages/b\"]\n",
    create_mode=CreateOrTruncate,
  )
  for
    path in [
      root + "/moon.mod",
      root + "/packages/a/moon.mod",
      root + "/packages/b/moon.mod",
    ] {
    @fs.write_text(
      path,
      "name = \"workspace/member\"\nversion = \"1.0.0\"\n",
      create_mode=CreateOrTruncate,
    )
  }
  let options = {
    ..@model.Options::default(),
    workspace: true,
    files: ["packages/a"],
    files_explicit: true,
    cwd: root,
    no_git_check: true,
    print_commits: false,
  }
  let context = inspect(options)
  assert_eq(context.files, ["packages/a/moon.mod"])
  let plan = build_plan(context, "1.0.1")
  assert_eq(plan.edits.map(fn(edit) { edit.path }), ["packages/a/moon.mod"])
}

///|
async test "workspace selection plans independent member versions" {
  let root = "_build/moon-bump-tests/workflow-workspace-independent"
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
    "members = [\".\", \"packages/a\", \"packages/b\"]\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/moon.mod",
    "name = \"workspace/root\"\nversion = \"1.0.0\"\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/packages/a/moon.mod",
    "name = \"workspace/a\"\nversion = \"1.0.0\"\n",
    create_mode=CreateOrTruncate,
  )
  @fs.write_text(
    root + "/packages/b/moon.mod",
    "name = \"workspace/b\"\nversion = \"2.0.0\"\n",
    create_mode=CreateOrTruncate,
  )
  let bumps : Array[@model.WorkspaceBump] = [
    {
      path: "packages/a/moon.mod",
      current_version: "1.0.0",
      release: Bump(Patch),
      new_version: "1.0.1",
    },
    {
      path: "packages/b/moon.mod",
      current_version: "2.0.0",
      release: Bump(Major),
      new_version: "3.0.0",
    },
  ]
  let options = {
    ..@model.Options::default(),
    workspace: true,
    files: ["packages/a", "packages/b"],
    files_explicit: true,
    workspace_bumps: bumps,
    cwd: root,
    no_git_check: true,
    print_commits: false,
    commit: None,
    tag: None,
    update: false,
  }
  let context = inspect(options)
  let plan = build_plan(context, "1.0.1")
  assert_eq(plan.edits.map(fn(edit) { edit.path }), [
    "packages/a/moon.mod", "packages/b/moon.mod",
  ])
  assert_true(plan.edits[0].content.find("version = \"1.0.1\"") is Some(_))
  assert_true(plan.edits[1].content.find("version = \"3.0.0\"") is Some(_))
  assert_eq(plan.tag_name, None)
}
