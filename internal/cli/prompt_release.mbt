///|
priv struct ReleasePromptModel {
  context : @model.ReleaseContext
  choices : Array[(@model.ReleaseSpec?, String, String)]
  styler : @clack_ansi.Styler
  mut cursor : Int32
  mut step : Int32
  mut custom_input : String
  mut error_msg : String?
  mut phase : @clack_core.PromptPhase
  mut resolved_summary : String?
}

///|
fn ReleasePromptModel::view(self : ReleasePromptModel) -> @clack_core.FrameSpec {
  let s = self.styler
  if self.phase is Cancelled {
    return {
      phase: Cancelled,
      message: "",
      body: CustomLines(
        header=[],
        lines=[],
        cursor_line=None,
        footer=[],
        clear_on_submit=true,
      ),
      submitted_summary: None,
      with_guide: false,
      max_rows: None,
    }
  }
  if self.phase is Submitted {
    let answer = self.resolved_summary.unwrap_or("")
    let summary_line = s.green("* ") + s.bold("Bump version ") + s.cyan(answer)
    return {
      phase: Submitted,
      message: "",
      body: CustomLines(
        header=[],
        lines=[summary_line],
        cursor_line=None,
        footer=[],
        clear_on_submit=false,
      ),
      submitted_summary: None,
      with_guide: false,
      max_rows: None,
    }
  }
  let header : Array[String] = [
    "",
    s.bold(s.cyan("Bump version")),
    s.gray("↑/↓ move  Enter select  Ctrl+C cancel"),
    "",
  ]
  let (lines, cursor_line) = if self.step == 0 {
    (
      render_release_picker_lines(
        s,
        self.context.current_version,
        self.choices,
        self.cursor,
      ),
      self.cursor + 1,
    )
  } else {
    (render_custom_input_lines(s, self.custom_input, self.error_msg), 0)
  }
  {
    phase: self.phase,
    message: "",
    body: CustomLines(
      header~,
      lines~,
      cursor_line=Some(cursor_line),
      footer=[],
      clear_on_submit=false,
    ),
    submitted_summary: None,
    with_guide: false,
    max_rows: None,
  }
}

///|
fn ReleasePromptModel::on_key(
  self : ReleasePromptModel,
  ev : @clack_core.KeyEvent,
) -> @clack_core.PromptOutcome[@model.ReleaseSpec]? {
  if is_ctrl_c(ev) {
    self.phase = Cancelled
    return Some(Cancelled)
  }
  if self.phase is Initial {
    self.phase = Active
  }
  if self.step == 0 {
    match ev.code {
      Escape | Left => {
        self.phase = Cancelled
        return Some(Cancelled)
      }
      Up => self.cursor = previous_cursor(self.cursor, self.choices.length())
      Down => self.cursor = next_cursor(self.cursor, self.choices.length())
      Char('k') if !ev.ctrl && !ev.alt =>
        self.cursor = previous_cursor(self.cursor, self.choices.length())
      Char('j') if !ev.ctrl && !ev.alt =>
        self.cursor = next_cursor(self.cursor, self.choices.length())
      Enter =>
        if self.cursor == self.choices.length() - 1 {
          self.step = 1
          self.error_msg = None
        } else {
          match self.choices[self.cursor].0 {
            Some(release) => {
              self.resolved_summary = Some(
                resolved_summary_label(self.context, release),
              )
              self.phase = Submitted
              return Some(Submitted(release))
            }
            None => {
              self.step = 1
              self.error_msg = None
            }
          }
        }
      _ => ()
    }
  } else {
    match handle_custom_input_key(self.custom_input, ev) {
      NoChange => ()
      Back => {
        self.step = 0
        self.error_msg = None
      }
      Update(next) => {
        self.custom_input = next
        self.error_msg = None
      }
      EmptySubmit => {
        self.phase = Cancelled
        return Some(Cancelled)
      }
      Submit(release) => {
        self.resolved_summary = Some(
          resolved_summary_label(self.context, release),
        )
        self.phase = Submitted
        return Some(Submitted(release))
      }
      Invalid(msg) => self.error_msg = Some(msg)
    }
  }
  None
}

///|
fn ReleasePromptModel::as_adapter(
  self : ReleasePromptModel,
) -> @clack_core.PromptAdapter[@model.ReleaseSpec] {
  PromptAdapter(on_key=fn(ev, _) { self.on_key(ev) }, view=fn() { self.view() })
}

///|
async fn prompt_release_mode(
  context : @model.ReleaseContext,
  show_candidates : Bool,
  session : @clack_prompts.Session?,
) -> @model.ReleaseSpec raise @model.AppError {
  let s = resolve_session(session)
  ensure_interactive(s)
  let model : ReleasePromptModel = {
    context,
    choices: release_choices(context, show_candidates),
    styler: s.styler,
    cursor: 0,
    step: 0,
    custom_input: "",
    error_msg: None,
    phase: Initial,
    resolved_summary: None,
  }
  let outcome = @clack_prompts.run_prompt(model.as_adapter(), session=s) catch {
    EndOfInput => raise Aborted
    NotInteractive(msg) | IoFailure(msg) => raise Io(msg)
  }
  match outcome {
    Submitted(release) => release
    Cancelled | StepBack => raise Aborted
  }
}

///|
pub async fn prompt_release(
  context : @model.ReleaseContext,
  session? : @clack_prompts.Session,
) -> @model.ReleaseSpec raise @model.AppError {
  prompt_release_mode(context, true, session)
}

///|
pub async fn prompt_workspace_release(
  context : @model.ReleaseContext,
  session? : @clack_prompts.Session,
) -> @model.ReleaseSpec raise @model.AppError {
  prompt_release_mode(context, false, session)
}
