///|
fn default_session() -> @clack_prompts.Session {
  Session(non_interactive=Fail)
}

///|
fn resolve_session(session : @clack_prompts.Session?) -> @clack_prompts.Session {
  match session {
    Some(s) => s
    None => default_session()
  }
}

///|
fn default_styler() -> @clack_ansi.Styler {
  let is_tty = @clack_term.enable_ansi_output()
  let level = @clack_ansi.detect_color_level(is_tty~, env_lookup=fn(key) {
    @env.get_env_var(key)
  })
  Styler(level~)
}

///|
fn ensure_interactive(
  session : @clack_prompts.Session,
) -> Unit raise @model.AppError {
  if !session.is_interactive() {
    raise Io(
      "interactive terminal required (pass an explicit release and --yes for non-interactive runs)",
    )
  }
}

///|
async fn write_line(text : String) -> Unit noraise {
  @stdio.stdout.text.write("\{text}\n") catch {
    _ => ()
  }
}

///|
pub async fn report_progress(
  event : @model.ProgressEvent,
  quiet : Bool,
) -> Unit noraise {
  if quiet {
    return
  }
  match event {
    FileUpdated(path) => write_line("updated \{path}")
    FileSkipped(path) => write_line("skipped \{path}: version not found")
    ScriptStarted(name, command) => write_line("\{name}: \{command}")
    DependenciesUpdated => write_line("dependencies updated")
    HookExecuted(command) => write_line("executed: \{command}")
    GitCommitted => write_line("commit created")
    GitTagged => write_line("annotated tag created")
    GitPushed => write_line("commit and release tag pushed")
  }
}
