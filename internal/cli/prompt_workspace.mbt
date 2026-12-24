///|
fn upsert_workspace_bump(
  bumps : Array[@model.WorkspaceBump],
  replacement : @model.WorkspaceBump,
) -> Array[@model.WorkspaceBump] {
  let result = []
  let mut replaced = false
  for bump in bumps {
    if bump.path == replacement.path {
      result.push(replacement)
      replaced = true
    } else {
      result.push(bump)
    }
  }
  if !replaced {
    result.push(replacement)
  }
  result
}

///|
fn remove_workspace_bump(
  bumps : Array[@model.WorkspaceBump],
  path : String,
) -> Array[@model.WorkspaceBump] {
  bumps.filter(fn(bump) { bump.path != path })
}

///|
fn workspace_context_path(context : @model.ReleaseContext) -> String {
  match context.files {
    [path, ..] => path
    [] => "moon.mod"
  }
}

///|
fn workspace_change_text(bump : @model.WorkspaceBump) -> String {
  " " + bump.current_version + " -> " + bump.new_version
}

///|
priv enum WorkspaceSelectView {
  MemberList
  ReleasePicker(
    member_idx~ : Int32,
    choices~ : Array[(@model.ReleaseSpec?, String, String)],
    cursor~ : Int32,
  )
  CustomInput(member_idx~ : Int32, input~ : String, error_msg~ : String?)
}

///|
priv struct WorkspaceSelectModel {
  contexts : Array[@model.ReleaseContext]
  styler : @clack_ansi.Styler
  mut cursor : Int32
  mut bumps : Array[@model.WorkspaceBump]
  mut mode : WorkspaceSelectView
  mut notice : String?
  mut phase : @clack_core.PromptPhase
}

///|
fn WorkspaceSelectModel::apply_member_release(
  self : WorkspaceSelectModel,
  member_idx : Int32,
  release : @model.ReleaseSpec,
) -> Unit raise @model.AppError {
  let context = self.contexts[member_idx]
  let path = workspace_context_path(context)
  let current = context.current_version
  let next = @model.resolve_version(
    current,
    release,
    context.options.preid,
    context.commits,
  )
  self.bumps = upsert_workspace_bump(self.bumps, {
    path,
    current_version: current,
    release,
    new_version: next,
  })
}

///|
fn WorkspaceSelectModel::view(
  self : WorkspaceSelectModel,
) -> @clack_core.FrameSpec {
  let s = self.styler
  match self.mode {
    MemberList => {
      let header : Array[String] = [
        "",
        s.bold(s.cyan("Select workspace releases")),
        s.gray(
          "↑/↓ move  → choose release  ← back  Enter confirm  Delete clear",
        ),
        "",
      ]
      let lines : Array[String] = []
      for index, context in self.contexts {
        let path = workspace_context_path(context)
        let label = workspace_member_label(path)
        let change = match @model.find_workspace_bump(self.bumps, path) {
          Some(bump) => workspace_change_text(bump)
          None => ""
        }
        let text = label + change
        if index == self.cursor {
          lines.push(s.cyan("> ") + s.bold(s.cyan(text)))
        } else {
          lines.push(s.gray("  " + text))
        }
      }
      let footer : Array[String] = match self.notice {
        Some(msg) => ["", s.yellow("! ") + s.yellow(msg)]
        None => []
      }
      {
        phase: self.phase,
        message: "",
        body: CustomLines(
          header~,
          lines~,
          cursor_line=Some(self.cursor),
          footer~,
          clear_on_submit=true,
        ),
        submitted_summary: None,
        with_guide: false,
        max_rows: None,
      }
    }
    ReleasePicker(member_idx~, choices~, cursor~) => {
      let context = self.contexts[member_idx]
      let header : Array[String] = [
        "",
        s.bold(s.cyan("Bump version")),
        s.gray("↑/↓ move  Enter select  ← back  Ctrl+C cancel"),
        "",
      ]
      let lines = render_release_picker_lines(
        s,
        context.current_version,
        choices,
        cursor,
      )
      {
        phase: self.phase,
        message: "",
        body: CustomLines(
          header~,
          lines~,
          cursor_line=Some(cursor + 1),
          footer=[],
          clear_on_submit=true,
        ),
        submitted_summary: None,
        with_guide: false,
        max_rows: None,
      }
    }
    CustomInput(member_idx=_, input~, error_msg~) => {
      let header : Array[String] = [
        "",
        s.bold(s.cyan("Bump version")),
        s.gray("Enter submit  Esc back  Ctrl+C cancel"),
        "",
      ]
      {
        phase: self.phase,
        message: "",
        body: CustomLines(
          header~,
          lines=render_custom_input_lines(s, input, error_msg),
          cursor_line=Some(0),
          footer=[],
          clear_on_submit=true,
        ),
        submitted_summary: None,
        with_guide: false,
        max_rows: None,
      }
    }
  }
}

///|
fn WorkspaceSelectModel::on_key(
  self : WorkspaceSelectModel,
  ev : @clack_core.KeyEvent,
) -> @clack_core.PromptOutcome[Array[@model.WorkspaceBump]]? {
  if is_ctrl_c(ev) {
    self.phase = Cancelled
    return Some(Cancelled)
  }
  if self.phase is Initial {
    self.phase = Active
  }
  match self.mode {
    MemberList =>
      match ev.code {
        Escape => {
          self.phase = Cancelled
          return Some(Cancelled)
        }
        Up => {
          self.notice = None
          self.cursor = previous_cursor(self.cursor, self.contexts.length())
        }
        Down => {
          self.notice = None
          self.cursor = next_cursor(self.cursor, self.contexts.length())
        }
        Char('k') if !ev.ctrl && !ev.alt => {
          self.notice = None
          self.cursor = previous_cursor(self.cursor, self.contexts.length())
        }
        Char('j') if !ev.ctrl && !ev.alt => {
          self.notice = None
          self.cursor = next_cursor(self.cursor, self.contexts.length())
        }
        Right | Char('l') if !ev.ctrl && !ev.alt => {
          self.notice = None
          let choices = release_choices(self.contexts[self.cursor], true)
          self.mode = ReleasePicker(member_idx=self.cursor, choices~, cursor=0)
        }
        Delete | Backspace => {
          self.notice = None
          let path = workspace_context_path(self.contexts[self.cursor])
          self.bumps = remove_workspace_bump(self.bumps, path)
        }
        Enter =>
          if self.bumps.length() == 0 {
            self.notice = Some(
              "No packages selected yet — press → to choose a release, or Esc / Ctrl+C to cancel.",
            )
          } else {
            self.phase = Submitted
            return Some(Submitted(self.bumps))
          }
        _ => ()
      }
    ReleasePicker(member_idx~, choices~, cursor~) =>
      match ev.code {
        Left | Escape => self.mode = MemberList
        Up =>
          self.mode = ReleasePicker(
            member_idx~,
            choices~,
            cursor=previous_cursor(cursor, choices.length()),
          )
        Down =>
          self.mode = ReleasePicker(
            member_idx~,
            choices~,
            cursor=next_cursor(cursor, choices.length()),
          )
        Char('k') if !ev.ctrl && !ev.alt =>
          self.mode = ReleasePicker(
            member_idx~,
            choices~,
            cursor=previous_cursor(cursor, choices.length()),
          )
        Char('j') if !ev.ctrl && !ev.alt =>
          self.mode = ReleasePicker(
            member_idx~,
            choices~,
            cursor=next_cursor(cursor, choices.length()),
          )
        Enter =>
          if cursor == choices.length() - 1 {
            self.mode = CustomInput(member_idx~, input="", error_msg=None)
          } else {
            match choices[cursor].0 {
              Some(release) => {
                try self.apply_member_release(member_idx, release) catch {
                  err => self.notice = Some(err.message())
                } noraise {
                  _ => self.notice = None
                }
                self.mode = MemberList
              }
              None =>
                self.mode = CustomInput(member_idx~, input="", error_msg=None)
            }
          }
        _ => ()
      }
    CustomInput(member_idx~, input~, error_msg=_) =>
      match handle_custom_input_key(input, ev) {
        NoChange => ()
        Back => {
          let choices = release_choices(self.contexts[member_idx], true)
          self.mode = ReleasePicker(
            member_idx~,
            choices~,
            cursor=choices.length() - 1,
          )
        }
        Update(next) =>
          self.mode = CustomInput(member_idx~, input=next, error_msg=None)
        EmptySubmit => self.mode = MemberList
        Submit(release) =>
          try self.apply_member_release(member_idx, release) catch {
            err =>
              self.mode = CustomInput(
                member_idx~,
                input~,
                error_msg=Some(err.message()),
              )
          } noraise {
            _ => {
              self.notice = None
              self.mode = MemberList
            }
          }
        Invalid(msg) =>
          self.mode = CustomInput(member_idx~, input~, error_msg=Some(msg))
      }
  }
  None
}

///|
fn WorkspaceSelectModel::as_adapter(
  self : WorkspaceSelectModel,
) -> @clack_core.PromptAdapter[Array[@model.WorkspaceBump]] {
  PromptAdapter(on_key=fn(ev, _) { self.on_key(ev) }, view=fn() { self.view() })
}

///|
pub async fn prompt_workspace_selection(
  contexts : Array[@model.ReleaseContext],
  session? : @clack_prompts.Session,
) -> Array[@model.WorkspaceBump] raise @model.AppError {
  if contexts.length() == 0 {
    raise Manifest("workspace has no selectable members")
  }
  let s = resolve_session(session)
  ensure_interactive(s)
  let model : WorkspaceSelectModel = {
    contexts,
    styler: s.styler,
    cursor: 0,
    bumps: [],
    mode: MemberList,
    notice: None,
    phase: Initial,
  }
  let outcome = @clack_prompts.run_prompt(model.as_adapter(), session=s) catch {
    EndOfInput => raise Aborted
    NotInteractive(msg) | IoFailure(msg) => raise Io(msg)
  }
  match outcome {
    Submitted(bumps) if bumps.length() > 0 => bumps
    _ => raise Aborted
  }
}
