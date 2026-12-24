///|
test "conventional commit parser preserves scoped breaking markers" {
  let commit = parse_commit_record("abc", "feat(parser)!: replace grammar", "")
  assert_eq(commit.type_, "feat")
  assert_eq(commit.scope, "parser")
  assert_eq(commit.description, "replace grammar")
  assert_true(commit.is_breaking)
}

///|
test "conventional commit parser detects breaking footers" {
  let commit = parse_commit_record(
    "abc", "fix: handle edge case", "Details\n\nBREAKING CHANGE: output changed",
  )
  assert_true(commit.is_breaking)
}

///|
test "non-conventional subjects remain descriptions" {
  let commit = parse_commit_record("abc", "release 1.2.3", "")
  assert_eq(commit.type_, "")
  assert_eq(commit.description, "release 1.2.3")
}

///|
async fn must_run(command : String, args : Array[String], cwd : String) -> Unit {
  let (code, _, _) = @process.capture(command, args, cwd)
  if code != 0 {
    fail("command failed during test setup: \{command} \{args.join(" ")}")
  }
}

///|
async fn fresh_test_root(prefix : String) -> String {
  let base = "_build/moon-bump-tests/\{prefix}"
  for index = 0 {
    let candidate = if index == 0 { base } else { "\{base}-\{index}" }
    if !@fs.exists(candidate) {
      return candidate
    }
    continue index + 1
  }
}

///|
async test "push_tag uses the configured remote and pushes only one tag" {
  let root = fresh_test_root("git-push-tag")
  @fs.mkdir(root, recursive=true)
  defer @async.protect_from_cancel(() => {
    if (@fs.exists(root) catch { _ => false }) {
      @fs.remove(root, recursive=true) catch {
        _ => ()
      }
    }
  })
  must_run("git", ["init", "--bare", "remote.git"], root)
  must_run("git", ["init", "repo"], root)
  let repo = root + "/repo"
  must_run("git", ["config", "user.name", "Moon Bump Test"], repo)
  must_run("git", ["config", "user.email", "moon-bump@example.invalid"], repo)
  @fs.write_text(
    repo + "/README.md",
    "release test\n",
    create_mode=CreateOrTruncate,
  )
  must_run("git", ["add", "README.md"], repo)
  must_run("git", ["commit", "-m", "initial"], repo)
  assert_eq(resolve_push_remote(repo), "origin")
  must_run("git", ["remote", "add", "release", "../remote.git"], repo)
  must_run("git", ["push", "-u", "release", "HEAD"], repo)
  assert_eq(resolve_push_remote(repo), "release")
  must_run("git", ["remote", "add", "preferred", "../remote.git"], repo)
  must_run("git", ["config", "remote.pushDefault", "preferred"], repo)
  assert_eq(resolve_push_remote(repo), "preferred")
  must_run("git", ["config", "--unset", "remote.pushDefault"], repo)
  must_run("git", ["tag", "-a", "v1.0.0", "-m", "unrelated"], repo)
  must_run("git", ["tag", "-a", "v1.0.1", "-m", "release"], repo)
  push_tag("v1.0.1", repo)
  let (code, tags, _) = @process.capture(
    "git",
    ["ls-remote", "--tags", "../remote.git"],
    repo,
  )
  assert_eq(code, 0)
  assert_true(tags.find("refs/tags/v1.0.1") is Some(_))
  assert_true(tags.find("refs/tags/v1.0.0") is None)
}

///|
async test "commit supports empty release commits for as-is releases" {
  let root = fresh_test_root("git-empty-commit")
  @fs.mkdir(root, recursive=true)
  defer @async.protect_from_cancel(() => {
    if (@fs.exists(root) catch { _ => false }) {
      @fs.remove(root, recursive=true) catch {
        _ => ()
      }
    }
  })
  must_run("git", ["init", "repo"], root)
  let repo = root + "/repo"
  must_run("git", ["config", "user.name", "Moon Bump Test"], repo)
  must_run("git", ["config", "user.email", "moon-bump@example.invalid"], repo)
  @fs.write_text(
    repo + "/moon.mod",
    "name = \"test/repo\"\nversion = \"0.1.0\"\n",
    create_mode=CreateOrTruncate,
  )
  must_run("git", ["add", "moon.mod"], repo)
  must_run("git", ["commit", "-m", "initial"], repo)
  commit(
    { message: "release: v0.1.0", all: false, no_verify: false, },
    repo,
    false,
  )
  let (code, count, _) = @process.capture(
    "git",
    ["rev-list", "--count", "HEAD"],
    repo,
  )
  assert_eq(code, 0)
  assert_eq(count.trim(), "2")
}
