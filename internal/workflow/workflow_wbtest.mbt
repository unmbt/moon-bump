///|
async fn must_run(command : String, args : Array[String], cwd : String) -> Unit {
  guard @process.capture(command, args, cwd) is Ok((0, _, _)) else {
    fail("command failed during test setup: \{command} \{args.join(" ")}")
  }
}

///|
async fn setup_repository(root : String) -> Unit {
  @fs.mkdir(root + "/repo", recursive=true)
  must_run("git", ["init"], root + "/repo")
  must_run("git", ["config", "user.name", "Moon Bump Test"], root + "/repo")
  must_run(
    "git",
    ["config", "user.email", "moon-bump@example.invalid"],
    root + "/repo",
  )
  @fs.write_text(
    root + "/repo/moon.mod",
    "name = \"test/repo\"\nversion = \"1.0.0\"\noptions(scripts: {\"postversion\": \"exit 9\"})\n",
    create_mode=CreateOrTruncate,
  )
  must_run("git", ["add", "moon.mod"], root + "/repo")
  must_run("git", ["commit", "-m", "initial"], root + "/repo")
}

///|
async fn fresh_test_root() -> String {
  let base = "_build/moon-bump-tests/workflow-postversion"
  for index = 0 {
    let candidate = if index == 0 { base } else { "\{base}-\{index}" }
    if !@fs.exists(candidate) {
      return candidate
    }
    continue index + 1
  }
}

///|
async fn fresh_noop_test_root() -> String {
  let base = "_build/moon-bump-tests/workflow-noop"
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
  let root = fresh_test_root()
  setup_repository(root)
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
  let context = match inspect(options) {
    Ok(value) => value
    Err(error) => fail("expected release context: \{error.message()}")
  }
  let next = match resolve_version(context, options.release) {
    Ok(value) => value
    Err(error) => fail("expected next version: \{error.message()}")
  }
  let plan = match build_plan(context, next) {
    Ok(value) => value
    Err(error) => fail("expected release plan: \{error.message()}")
  }
  let events = []
  let result = execute(plan, emit=event => events.push(event))
  guard result is Err(Partial(message)) else {
    fail("expected partial release error")
  }
  assert_true(message.find("postversion") is Some(_))
  for event in events {
    assert_true(!(event is GitPushed))
  }
}

///|
async test "as-is plan skips scripts and all Git side effects" {
  let root = fresh_noop_test_root()
  setup_repository(root)
  let repo = root + "/repo"
  let options = {
    ..@model.Options::default(),
    release: Exact("1.0.0"),
    cwd: repo,
    confirm: false,
    no_git_check: true,
    print_commits: false,
    push: true,
  }
  let context = match inspect(options) {
    Ok(value) => value
    Err(error) => fail("expected release context: \{error.message()}")
  }
  let next = match resolve_version(context, options.release) {
    Ok(value) => value
    Err(error) => fail("expected unchanged version: \{error.message()}")
  }
  let plan = match build_plan(context, next) {
    Ok(value) => value
    Err(error) => fail("expected release plan: \{error.message()}")
  }
  assert_true(plan.is_noop())
  let events = []
  assert_true(execute(plan, emit=event => events.push(event)) is Ok(_))
  assert_eq(events, [])
  guard @process.capture("git", ["rev-list", "--count", "HEAD"], repo)
    is Ok((0, commit_count, _)) else {
    fail("expected commit count")
  }
  assert_eq(commit_count.trim(), "1")
  guard @process.capture("git", ["tag", "--list"], repo) is Ok((0, tags, _)) else {
    fail("expected tag list")
  }
  assert_eq(tags.trim(), "")
}

///|
async test "workspace inspection accepts independent member versions" {
  let root = "_build/moon-bump-tests/workflow-workspace-mismatch"
  if @fs.exists(root) {
    @fs.remove(root, recursive=true)
  }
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
  guard inspect(options) is Ok(context) else {
    fail("expected independent workspace context")
  }
  assert_eq(context.files, [
    "moon.mod", "packages/a/moon.mod", "packages/b/moon.mod",
  ])
  guard resolve_workspace_bumps(context, Bump(Patch)) is Ok(bumps) else {
    fail("expected per-member workspace bumps")
  }
  assert_eq(bumps.map(fn(bump) { bump.current_version }), [
    "1.0.0", "1.0.0", "2.0.0",
  ])
  assert_eq(bumps.map(fn(bump) { bump.new_version }), [
    "1.0.1", "1.0.1", "2.0.1",
  ])
  @fs.remove(root, recursive=true)
}

///|
async test "workspace selection plans one member bump" {
  let root = "_build/moon-bump-tests/workflow-workspace-selection"
  if @fs.exists(root) {
    @fs.remove(root, recursive=true)
  }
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
  guard inspect(options) is Ok(context) else {
    fail("expected selected workspace member")
  }
  assert_eq(context.files, ["packages/a/moon.mod"])
  guard build_plan(context, "1.0.1") is Ok(plan) else {
    fail("expected selected workspace plan")
  }
  assert_eq(plan.edits.map(fn(edit) { edit.path }), ["packages/a/moon.mod"])
  @fs.remove(root, recursive=true)
}

///|
async test "workspace selection plans independent member versions" {
  let root = "_build/moon-bump-tests/workflow-workspace-independent"
  if @fs.exists(root) {
    @fs.remove(root, recursive=true)
  }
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
  guard inspect(options) is Ok(context) else {
    fail("expected independent workspace context")
  }
  guard build_plan(context, "1.0.1") is Ok(plan) else {
    fail("expected independent workspace plan")
  }
  assert_eq(plan.edits.map(fn(edit) { edit.path }), [
    "packages/a/moon.mod", "packages/b/moon.mod",
  ])
  assert_true(plan.edits[0].content.find("version = \"1.0.1\"") is Some(_))
  assert_true(plan.edits[1].content.find("version = \"3.0.0\"") is Some(_))
  assert_eq(plan.tag_name, None)
  @fs.remove(root, recursive=true)
}
