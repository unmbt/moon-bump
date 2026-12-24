///|
fn test_commit(type_ : String, breaking : Bool) -> Commit {
  {
    hash: "abc",
    type_,
    scope: "",
    description: "change",
    is_breaking: breaking,
  }
}

///|
test "release parsing validates and normalizes exact versions" {
  assert_eq(parse_release("1.2.3"), Exact("1.2.3"))
  try parse_release("not-a-version") catch {
    InvalidArgument(_) => ()
    other => fail("expected InvalidArgument, got \{Repr(other)}")
  } noraise {
    _ => fail("expected parse_release to fail")
  }
}

///|
test "standard, next, prerelease and conventional versions" {
  assert_eq(resolve_version("1.2.3", Bump(Patch), "beta", []), "1.2.4")
  assert_eq(resolve_version("1.2.3", Bump(Next), "beta", []), "1.2.4")
  assert_eq(
    resolve_version("1.2.3-beta.1", Bump(Next), "beta", []),
    "1.2.3-beta.2",
  )
  assert_eq(resolve_version("1.2.3", Bump(Prepatch), "rc", []), "1.2.4-rc.1")
  assert_eq(resolve_version("1.2.3", Bump(Preminor), "rc", []), "1.3.0-rc.1")
  assert_eq(resolve_version("1.2.3", Bump(Premajor), "rc", []), "2.0.0-rc.1")
  assert_eq(
    resolve_version("1.2.3-rc.1", Bump(Prerelease), "rc", []),
    "1.2.3-rc.2",
  )
  assert_eq(
    resolve_version("1.2.3", Bump(Conventional), "beta", [
      test_commit("feat", false),
    ]),
    "1.3.0",
  )
  assert_eq(
    resolve_version("1.2.3", Bump(Conventional), "beta", [
      test_commit("feat", true),
    ]),
    "2.0.0",
  )
}

///|
test "version templates replace or append" {
  assert_eq(format_version_string("release: v%s", "2.0.0"), "release: v2.0.0")
  assert_eq(format_version_string("release-", "2.0.0"), "release-2.0.0")
}

///|
test "is_noop distinguishes as-is releases from true no-ops" {
  let as_is_release : ReleasePlan = {
    options: Options::default(),
    current_version: "0.1.0",
    new_version: "0.1.0",
    edits: [],
    skipped_files: ["moon.mod"],
    commit_message: Some("release: v0.1.0"),
    tag_name: Some("v0.1.0"),
    scripts: LifecycleScripts::empty(),
  }
  assert_true(!as_is_release.is_noop())

  let true_noop : ReleasePlan = {
    options: { ..Options::default(), commit: None, tag: None, push: false, },
    current_version: "0.1.0",
    new_version: "0.1.0",
    edits: [],
    skipped_files: ["moon.mod"],
    commit_message: None,
    tag_name: None,
    scripts: LifecycleScripts::empty(),
  }
  assert_true(true_noop.is_noop())

  let script_only : ReleasePlan = {
    ..true_noop,
    scripts: { ..LifecycleScripts::empty(), postversion: Some("echo done"), },
  }
  assert_true(!script_only.is_noop())
}

///|
test "shared path helpers resolve relative and manifest paths" {
  assert_true(is_absolute_path("/tmp/a"))
  assert_true(is_absolute_path("C:\\work\\a"))
  assert_true(!is_absolute_path("packages/a"))
  assert_eq(resolve_path(".", "moon.mod"), "moon.mod")
  assert_eq(resolve_path("repo", "moon.mod"), "repo/moon.mod")
  assert_eq(resolve_path("repo", "/abs/moon.mod"), "/abs/moon.mod")
  assert_true(is_manifest_path("moon.mod"))
  assert_true(is_manifest_path("packages\\a\\moon.mod"))
  assert_true(!is_manifest_path("README.md"))
}
