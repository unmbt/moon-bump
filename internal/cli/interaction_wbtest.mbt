///|
fn virtual_session(
  chunks : Array[Bytes],
) -> (@clack_term.VirtualTerminal, @clack_prompts.Session) {
  let term = @clack_term.VirtualTerminal(chunks, cols=80, rows=24, tty=true)
  let session = @clack_prompts.Session(
    term~,
    color_level=None,
    non_interactive=Fail,
  )
  (term, session)
}

///|
fn sample_context(path : String, version : String) -> @model.ReleaseContext {
  {
    options: @model.Options::default(),
    files: [path],
    current_version: version,
    commits: [],
    scripts: @model.LifecycleScripts::empty(),
  }
}

///|
test "release selection cursor wraps in both directions" {
  assert_eq(previous_cursor(0, 4), 3)
  assert_eq(previous_cursor(2, 4), 1)
  assert_eq(next_cursor(3, 4), 0)
  assert_eq(next_cursor(1, 4), 2)
}

///|
test "commit types keep their semantic colors" {
  assert_eq(commit_type_style("feat"), ("green", true))
  assert_eq(commit_type_style("fix"), ("yellow", true))
  assert_eq(commit_type_style("refactor"), ("cyan", true))
  assert_eq(commit_type_style("chore"), ("gray", false))
}

///|
test "commit type columns align before the scope and colon" {
  let feat = padded_commit_type("feat", 8)
  let refactor = padded_commit_type("refactor", 8)
  assert_eq(feat, "     feat")
  assert_eq(refactor, " refactor")
  assert_eq(feat.length(), refactor.length())
}

///|
test "backspace removes one Unicode character" {
  assert_eq(remove_last_char("release \u{1F600}"), "release ")
  assert_eq(remove_last_char(""), "")
}

///|
test "workspace release choices can hide candidate versions" {
  let context = sample_context("moon.mod", "1.0.0")
  let hidden = release_choices(context, false)
  assert_eq(hidden[0].1, "patch")
  assert_eq(hidden[0].2, "")
  assert_eq(hidden[9].1, "as-is")
  assert_eq(hidden[9].2, "")
  let visible = release_choices(context, true)
  assert_eq(visible[0].2, "1.0.1")
  assert_eq(visible[9].2, "1.0.0")
}

///|
test "workspace bump selection replaces and removes a package" {
  let first : @model.WorkspaceBump = {
    path: "packages/a/moon.mod",
    current_version: "1.0.0",
    release: Bump(Patch),
    new_version: "1.0.1",
  }
  let replacement : @model.WorkspaceBump = {
    ..first,
    release: Bump(Minor),
    new_version: "1.1.0",
  }
  let bumps = upsert_workspace_bump([], first)
  let replaced = upsert_workspace_bump(bumps, replacement)
  assert_eq(replaced.length(), 1)
  assert_eq(replaced[0].new_version, "1.1.0")
  assert_eq(remove_workspace_bump(replaced, first.path), [])
}

///|
async test "true no-op plans skip confirmation" {
  let plan : @model.ReleasePlan = {
    options: {
      ..@model.Options::default(),
      quiet: true,
      confirm: true,
      commit: None,
      tag: None,
      push: false,
    },
    current_version: "1.0.0",
    new_version: "1.0.0",
    edits: [],
    skipped_files: ["moon.mod"],
    commit_message: None,
    tag_name: None,
    scripts: @model.LifecycleScripts::empty(),
  }
  assert_true(plan.is_noop())
  assert_eq(confirm_plan(plan), true)
}

///|
async test "as-is release plans with commit and tag still prompt for confirmation" {
  let plan : @model.ReleasePlan = {
    options: { ..@model.Options::default(), quiet: true, confirm: true, },
    current_version: "0.1.0",
    new_version: "0.1.0",
    edits: [],
    skipped_files: ["moon.mod"],
    commit_message: Some("release: v0.1.0"),
    tag_name: Some("v0.1.0"),
    scripts: @model.LifecycleScripts::empty(),
  }
  assert_true(!plan.is_noop())
  let (_, s_no) = virtual_session([b"n"])
  assert_eq(confirm_plan(plan, session=s_no), false)
  let (_, s_yes) = virtual_session([b"y"])
  assert_eq(confirm_plan(plan, session=s_yes), true)
}

///|
async test "mixed workspace as-is selections are no-op without edits" {
  let bumps : Array[@model.WorkspaceBump] = [
    {
      path: "packages/a/moon.mod",
      current_version: "1.0.0",
      release: Exact("1.0.0"),
      new_version: "1.0.0",
    },
    {
      path: "packages/b/moon.mod",
      current_version: "2.0.0",
      release: Exact("2.0.0"),
      new_version: "2.0.0",
    },
  ]
  let plan : @model.ReleasePlan = {
    options: {
      ..@model.Options::default(),
      workspace: true,
      workspace_bumps: bumps,
      quiet: true,
    },
    current_version: "1.0.0",
    new_version: "workspace",
    edits: [],
    skipped_files: ["packages/a/moon.mod", "packages/b/moon.mod"],
    commit_message: None,
    tag_name: None,
    scripts: @model.LifecycleScripts::empty(),
  }
  assert_true(plan.is_noop())
  assert_eq(confirm_plan(plan), true)
}

///|
async test "prompt_release selects minor and renders bumpp summary" {
  // Down (patch -> minor), then Enter
  let (term, session) = virtual_session([b"\x1b[B", b"\r"])
  let result = prompt_release(sample_context("moon.mod", "1.2.3"), session~)
  assert_eq(result, Bump(Minor))
  let output = term.all_output()
  assert_true(output.contains("Bump version"))
  assert_true(output.contains("Current version 1.2.3"))
  assert_true(output.contains("* Bump version 1.3.0"))
}

///|
async test "prompt_release supports custom version entry and Ctrl+C cancel" {
  // Up wraps from patch (0) to custom ... (10), Enter, type "2.5.0", Enter
  let (_, custom_session) = virtual_session([b"\x1b[A", b"\r", b"2.5.0", b"\r"])
  let custom = prompt_release(
    sample_context("moon.mod", "1.2.3"),
    session=custom_session,
  )
  assert_eq(custom, Exact("2.5.0"))

  // Ctrl+C cancels cleanly
  let (_, cancel_session) = virtual_session([b"\x03"])
  try
    prompt_release(sample_context("moon.mod", "1.2.3"), session=cancel_session)
  catch {
    Aborted => ()
    other => fail("expected Aborted, got \{Repr(other)}")
  } noraise {
    _ => fail("expected prompt_release to cancel")
  }
}

///|
async test "prompt_workspace_selection picks, deletes, and confirms member bumps" {
  let contexts = [
    sample_context("packages/a/moon.mod", "1.0.0"),
    sample_context("packages/b/moon.mod", "2.0.0"),
  ]
  // Right (enter a), Enter (patch -> 1.0.1), Delete (clear a),
  // Down (move to b), Right (enter b), Down (minor), Enter (2.1.0), Enter (confirm)
  let (_, session) = virtual_session([
    b"\x1b[C", b"\r", b"\x1b[3~", b"\x1b[B", b"\x1b[C", b"\x1b[B", b"\r", b"\r",
  ])
  let selected = prompt_workspace_selection(contexts, session~)
  assert_eq(selected, [
    {
      path: "packages/b/moon.mod",
      current_version: "2.0.0",
      release: Bump(Minor),
      new_version: "2.1.0",
    },
  ])
}

///|
async test "prompt_workspace_selection warns instead of aborting on empty Enter" {
  let contexts = [sample_context("packages/a/moon.mod", "1.0.0")]
  // Enter (empty -> shows inline notice), Right (enter a), Enter (patch), Enter (confirm)
  let (term, session) = virtual_session([b"\r", b"\x1b[C", b"\r", b"\r"])
  let selected = prompt_workspace_selection(contexts, session~)
  assert_eq(selected, [
    {
      path: "packages/a/moon.mod",
      current_version: "1.0.0",
      release: Bump(Patch),
      new_version: "1.0.1",
    },
  ])
  assert_true(term.all_output().contains("No packages selected yet"))
}

///|
async test "prompt_workspace_selection surfaces resolution errors in notice" {
  let contexts = [sample_context("packages/a/moon.mod", "not-semver")]
  // Right (enter a), Enter (patch fails -> returns to list with notice), Esc (cancel)
  let (term, session) = virtual_session([b"\x1b[C", b"\r", b"\x1b"])
  try prompt_workspace_selection(contexts, session~) catch {
    Aborted => ()
    other => fail("expected Aborted, got \{Repr(other)}")
  } noraise {
    _ => fail("expected cancellation")
  }
  assert_true(term.all_output().contains("invalid current version"))
}

///|
async test "confirm_plan handles y, n, Enter, and Ctrl+C" {
  let plan : @model.ReleasePlan = {
    options: { ..@model.Options::default(), quiet: true, confirm: true, },
    current_version: "1.0.0",
    new_version: "1.0.1",
    edits: [{ path: "moon.mod", content: "version = \"1.0.1\"\n", }],
    skipped_files: [],
    commit_message: Some("release: v1.0.1"),
    tag_name: Some("v1.0.1"),
    scripts: @model.LifecycleScripts::empty(),
  }
  let (term_yes, s_yes) = virtual_session([b"y"])
  assert_eq(confirm_plan(plan, session=s_yes), true)
  assert_true(term_yes.all_output().contains("Continue? (Y/n) Yes"))

  let (term_no, s_no) = virtual_session([b"n"])
  assert_eq(confirm_plan(plan, session=s_no), false)
  assert_true(term_no.all_output().contains("Continue? (Y/n) No"))

  let (_, s_enter) = virtual_session([b"\r"])
  assert_eq(confirm_plan(plan, session=s_enter), true)

  let (_, s_ctrl_c) = virtual_session([b"\x03"])
  assert_eq(confirm_plan(plan, session=s_ctrl_c), false)
}
