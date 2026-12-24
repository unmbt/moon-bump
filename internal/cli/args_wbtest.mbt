///|
test "CLI help and bare version outcomes work cleanly" {
  guard parse_argv(["--help"]) is Help(help_text) else {
    fail("expected help output")
  }
  assert_true(help_text.contains("moon-bump"))
  assert_true(help_text.contains("work"))

  guard parse_argv(["work", "--help"]) is Help(work_help) else {
    fail("expected work help output")
  }
  assert_true(work_help.contains("work"))
  assert_true(work_help.contains("--select"))

  assert_eq(parse_argv(["-V"]), Version(VERSION))
  assert_eq(parse_argv(["--version"]), Version(VERSION))
}

///|
test "CLI maps reliability flags and positional release" {
  guard parse_argv([
      "patch", "README.md", "--sign", "--no-push", "--update", "--all", "--no-git-check",
      "--yes", "--no-verify", "--ignore-scripts", "--recursive", "--quiet", "--no-print-commits",
      "--current-version", "1.2.3", "--cwd", "project", "--commit", "ship %s", "--no-tag",
    ])
    is Parsed(value) else {
    fail("expected parsed arguments")
  }
  let raw = value.raw
  assert_eq(raw.release, Some("patch"))
  assert_eq(raw.files, Some(["README.md"]))
  assert_eq(raw.commit, Some(Template("ship %s")))
  assert_eq(raw.tag, Some(Disabled))
  assert_eq(raw.push, Some(false))
  assert_eq(raw.print_commits, Some(false))
  assert_eq(raw.current_version, Some("1.2.3"))
  assert_eq(raw.cwd, Some("project"))
  assert_true(raw.sign == Some(true) && raw.ignore_scripts == Some(true))
  assert_eq(raw.recursive, Some(true))
  assert_true(raw.no_git_check == Some(true) && raw.no_verify == Some(true))
  assert_eq(raw.confirm, Some(false))
}

///|
test "CLI leaves unspecified flags as None for config merging" {
  guard parse_argv([]) is Parsed(parsed) else {
    fail("expected empty parsed args")
  }
  let raw = parsed.raw
  assert_eq(raw.push, None)
  assert_eq(raw.no_git_check, None)
  assert_eq(raw.no_verify, None)
  assert_eq(raw.print_commits, None)
  assert_eq(raw.commit, None)
  assert_eq(raw.tag, None)
  assert_eq(raw.confirm, None)
}

///|
test "CLI requires values for commit and tag" {
  for argv in [["patch", "--commit"], ["patch", "--tag"], ["--unknown-flag"]] {
    try parse_argv(argv) catch {
      InvalidArgument(_) => ()
      other => fail("expected InvalidArgument, got \{Repr(other)}")
    } noraise {
      _ => fail("expected parse_argv to fail")
    }
  }
}

///|
test "CLI maps work releases to workspace mode" {
  guard parse_argv(["work", "minor", "--yes"]) is Parsed(parsed) else {
    fail("expected workspace arguments")
  }
  assert_eq(parsed.raw.release, Some("minor"))
  assert_eq(parsed.raw.workspace, Some(true))
  assert_true(!parsed.workspace_init)
}

///|
test "CLI opens the workspace release prompt without a release argument" {
  guard parse_argv(["work"]) is Parsed(parsed) else {
    fail("expected workspace prompt arguments")
  }
  assert_eq(parsed.raw.release, None)
  assert_eq(parsed.raw.workspace, Some(true))
}

///|
test "CLI maps workspace member selection" {
  guard parse_argv(["work", "patch", "packages/a", "--select"])
    is Parsed(parsed) else {
    fail("expected workspace selection arguments")
  }
  assert_eq(parsed.raw.files, Some(["packages/a"]))
  assert_eq(parsed.raw.workspace_select, Some(true))
}

///|
test "CLI workspace selection without a member has no explicit files" {
  guard parse_argv(["work", "--select", "--cwd", "workspace", "--yes"])
    is Parsed(parsed) else {
    fail("expected workspace selector arguments")
  }
  assert_eq(parsed.raw.files, None)
}

///|
test "CLI preserves work init paths for Moon delegation" {
  guard parse_argv(["work", "init", "packages/a", "packages/b"])
    is Parsed(parsed) else {
    fail("expected workspace init arguments")
  }
  assert_true(parsed.workspace_init)
  assert_eq(parsed.workspace_paths, ["packages/a", "packages/b"])
}
