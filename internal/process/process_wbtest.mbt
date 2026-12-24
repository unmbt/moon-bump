///|
async test "checked shell commands propagate nonzero exit codes" {
  try run_shell_checked("exit 7", ".") catch {
    CommandFailed(_, 7) => ()
    other => fail("expected CommandFailed(7), got \{Repr(other)}")
  } noraise {
    _ => fail("expected run_shell_checked to fail")
  }
}

///|
async test "checked shell commands support the host platform" {
  run_shell_checked("exit 0", ".")
}
