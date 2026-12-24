///|
fn format_command(command : String, args : Array[String]) -> String {
  let builder = StringBuilder()
  builder.write_string(command)
  for arg in args {
    builder.write_string(" ")
    builder.write_string("\{Repr(arg)}")
  }
  builder.to_string()
}

///|
fn command_context(
  command : String,
  args : Array[String],
  cwd : String,
) -> String {
  "[cwd=\{cwd}] \{format_command(command, args)}"
}

///|
pub async fn run_checked(
  command : String,
  args : Array[String],
  cwd : String,
) -> Unit raise @model.AppError {
  let rendered = command_context(command, args, cwd)
  let result = @async_process.run(command, args, cwd~, accepted_exit_code=_ => {
    true
  }) catch {
    error => raise Io("failed to start \{rendered}: \{Repr(error)}")
  }
  if result.exit_code != 0 {
    raise CommandFailed(rendered, result.exit_code)
  }
}

///|
pub async fn capture(
  command : String,
  args : Array[String],
  cwd : String,
) -> (Int32, String, String) raise @model.AppError {
  let rendered = command_context(command, args, cwd)
  let result = @async_process.run(
    command,
    args,
    stdout=Collect,
    stderr=Collect,
    cwd~,
    accepted_exit_code=_ => true,
  ) catch {
    error => raise Io("failed to start \{rendered}: \{Repr(error)}")
  }
  let out_text = result.stdout_text() catch { _ => "" }
  let err_text = result.stderr_text() catch { _ => "" }
  (result.exit_code, out_text, err_text)
}

///|
pub async fn run_shell_checked(
  script : String,
  cwd : String,
) -> Unit raise @model.AppError {
  if @env.get_env_var("OS") == Some("Windows_NT") {
    run_checked("cmd", ["/d", "/s", "/c", script], cwd)
  } else {
    run_checked("sh", ["-c", script], cwd)
  }
}
