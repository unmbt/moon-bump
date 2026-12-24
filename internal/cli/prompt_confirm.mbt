///|
priv struct ConfirmPromptModel {
  styler : @clack_ansi.Styler
  mut answer : Bool
  mut phase : @clack_core.PromptPhase
}

///|
fn ConfirmPromptModel::view(self : ConfirmPromptModel) -> @clack_core.FrameSpec {
  let s = self.styler
  let prompt_prefix = s.bold(s.yellow("? ")) + s.bold("Continue? (Y/n) ")
  let line = match self.phase {
    Submitted | Cancelled =>
      prompt_prefix + (if self.answer { "Yes" } else { "No" })
    _ => prompt_prefix
  }
  {
    phase: self.phase,
    message: "",
    body: CustomLines(
      header=[],
      lines=[line],
      cursor_line=None,
      footer=[],
      clear_on_submit=false,
    ),
    submitted_summary: None,
    with_guide: false,
    max_rows: None,
  }
}

///|
fn ConfirmPromptModel::on_key(
  self : ConfirmPromptModel,
  ev : @clack_core.KeyEvent,
) -> @clack_core.PromptOutcome[Bool]? {
  if is_ctrl_c(ev) || ev.code == Escape {
    self.answer = false
    self.phase = Submitted
    return Some(Submitted(false))
  }
  if self.phase is Initial {
    self.phase = Active
  }
  match ev.code {
    Char('y') | Char('Y') if !ev.ctrl && !ev.alt => {
      self.answer = true
      self.phase = Submitted
      Some(Submitted(true))
    }
    Char('n') | Char('N') if !ev.ctrl && !ev.alt => {
      self.answer = false
      self.phase = Submitted
      Some(Submitted(false))
    }
    Enter => {
      self.answer = true
      self.phase = Submitted
      Some(Submitted(true))
    }
    _ => None
  }
}

///|
fn ConfirmPromptModel::as_adapter(
  self : ConfirmPromptModel,
) -> @clack_core.PromptAdapter[Bool] {
  PromptAdapter(on_key=fn(ev, _) { self.on_key(ev) }, view=fn() { self.view() })
}

///|
pub async fn confirm_plan(
  plan : @model.ReleasePlan,
  session? : @clack_prompts.Session,
) -> Bool raise @model.AppError {
  if plan.is_noop() {
    if !plan.options.quiet {
      write_line("Version unchanged at \{plan.current_version}; nothing to do")
    }
    return true
  }
  if !plan.options.quiet {
    if plan.options.workspace_bumps.length() > 0 {
      write_line("Workspace releases")
      for bump in plan.options.workspace_bumps {
        write_line(
          "  \{workspace_member_label(bump.path)}: \{bump.current_version} -> \{bump.new_version}",
        )
      }
    } else {
      write_line("Release \{plan.current_version} -> \{plan.new_version}")
      let files = if plan.options.all {
        "all changed files"
      } else if plan.edits.length() == 0 {
        "(none)"
      } else {
        plan.edits.map(fn(edit) { edit.path }).join(", ")
      }
      write_line("  files: \{files}")
    }
    match plan.commit_message {
      Some(message) => write_line("  commit: \{message}")
      None => ()
    }
    match plan.tag_name {
      Some(name) => write_line("  tag: \{name}")
      None => ()
    }
    if plan.options.push {
      write_line("  push: yes")
    }
  }
  if !plan.options.confirm {
    return true
  }
  let s = resolve_session(session)
  ensure_interactive(s)
  let model : ConfirmPromptModel = {
    styler: s.styler,
    answer: true,
    phase: Initial,
  }
  let outcome = @clack_prompts.run_prompt(model.as_adapter(), session=s) catch {
    EndOfInput => return false
    NotInteractive(msg) | IoFailure(msg) => raise Io(msg)
  }
  match outcome {
    Submitted(result) => result
    Cancelled | StepBack => false
  }
}
