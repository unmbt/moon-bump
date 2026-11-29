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
  let term = @clack_term.default_terminal()
  let level = @clack_ansi.detect_color_level(is_tty=term.is_tty(), env_lookup=fn(
    key,
  ) {
    term.env_get(key)
  })
  Styler(level~)
}

///|
fn ensure_interactive(
  session : @clack_prompts.Session,
) -> Result[Unit, @model.AppError] {
  if !session.is_interactive() {
    Err(
      Io(
        "interactive terminal required (pass an explicit release and --yes for non-interactive runs)",
      ),
    )
  } else {
    Ok(())
  }
}

///|
fn remove_last_char(value : String) -> String {
  let chars = value.to_array()
  let _ = chars.pop()
  String::from_array(chars)
}

///|
fn release_candidate(
  context : @model.ReleaseContext,
  release : @model.ReleaseType,
) -> String {
  match
    @model.resolve_version(
      context.current_version,
      Bump(release),
      context.options.preid,
      context.commits,
    ) {
    Ok(value) => value
    Err(_) => "unavailable"
  }
}

///|
fn release_choices(
  context : @model.ReleaseContext,
  show_candidates : Bool,
) -> Array[(@model.ReleaseSpec?, String, String)] {
  [
    (
      Some(Bump(Patch)),
      "patch",
      if show_candidates {
        release_candidate(context, Patch)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Minor)),
      "minor",
      if show_candidates {
        release_candidate(context, Minor)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Major)),
      "major",
      if show_candidates {
        release_candidate(context, Major)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Next)),
      "next",
      if show_candidates {
        release_candidate(context, Next)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Conventional)),
      "conventional",
      if show_candidates {
        release_candidate(context, Conventional)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Prerelease)),
      "prerelease",
      if show_candidates {
        release_candidate(context, Prerelease)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Prepatch)),
      "pre-patch",
      if show_candidates {
        release_candidate(context, Prepatch)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Preminor)),
      "pre-minor",
      if show_candidates {
        release_candidate(context, Preminor)
      } else {
        ""
      },
    ),
    (
      Some(Bump(Premajor)),
      "pre-major",
      if show_candidates {
        release_candidate(context, Premajor)
      } else {
        ""
      },
    ),
    (
      Some(Exact(context.current_version)),
      "as-is",
      if show_candidates {
        context.current_version
      } else {
        ""
      },
    ),
    (None, "custom ...", ""),
  ]
}

///|
fn previous_cursor(cursor : Int32, length : Int32) -> Int32 {
  if cursor > 0 {
    cursor - 1
  } else {
    length - 1
  }
}

///|
fn next_cursor(cursor : Int32, length : Int32) -> Int32 {
  if cursor < length - 1 {
    cursor + 1
  } else {
    0
  }
}

///|
fn workspace_member_label(path : String) -> String {
  if path == "moon.mod" {
    "."
  } else if path.has_suffix("/moon.mod") {
    path[:path.length() - 9].to_owned()
  } else {
    path
  }
}

///|
fn workspace_bump_for_path(
  path : String,
  bumps : Array[@model.WorkspaceBump],
) -> @model.WorkspaceBump? {
  for bump in bumps {
    if bump.path == path {
      return Some(bump)
    }
  }
  None
}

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
fn commit_type_style(type_ : String) -> (String, Bool) {
  match type_ {
    "feat" | "feature" => ("green", true)
    "refactor" | "style" => ("cyan", true)
    "docs" | "doc" | "types" | "type" => ("blue", true)
    "chore" | "ci" | "build" | "deps" | "dev" => ("gray", false)
    "fix" | "test" => ("yellow", true)
    "perf" => ("magenta", true)
    "revert" | "breaking" => ("red", true)
    _ => ("white", true)
  }
}

///|
fn style_text(
  styler : @clack_ansi.Styler,
  text : String,
  color : String,
  bold : Bool,
) -> String {
  let colored = match color {
    "green" => styler.green(text)
    "cyan" => styler.cyan(text)
    "blue" => styler.blue(text)
    "gray" => styler.gray(text)
    "yellow" => styler.yellow(text)
    "magenta" => styler.magenta(text)
    "red" => styler.red(text)
    _ => styler.white(text)
  }
  if bold {
    styler.bold(colored)
  } else {
    colored
  }
}

///|
fn padded_commit_type(type_label : String, max_type_len : Int32) -> String {
  " ".repeat(max_type_len - type_label.length() + 1) + type_label
}

///|
async fn write_line(text : String) -> Unit noraise {
  @stdio.stdout.text.write("\{text}\n") catch {
    _ => ()
  }
}

///|
pub async fn print_commits(
  commits : Array[@model.Commit],
  styler? : @clack_ansi.Styler,
) -> Unit {
  let s = match styler {
    Some(value) => value
    None => default_styler()
  }
  if commits.length() == 0 {
    write_line("")
    write_line(s.blue("i") + s.gray(" No commits since the latest tag"))
    write_line("")
    return
  }
  write_line("")
  write_line(
    s.bold(s.green(commits.length().to_string())) +
    s.bold(" commits since the latest tag:"),
  )
  write_line("")
  let mut max_type_len = 0
  let mut max_scope_len = 0
  for commit in commits {
    let breaking = if commit.is_breaking { "!" } else { "" }
    let type_len = commit.type_.length() + breaking.length()
    if type_len > max_type_len {
      max_type_len = type_len
    }
    if commit.scope.length() > max_scope_len {
      max_scope_len = commit.scope.length()
    }
  }
  for commit in commits {
    let short_hash = if commit.hash.length() > 7 {
      commit.hash[:7].to_owned()
    } else {
      commit.hash
    }
    let breaking = if commit.is_breaking { "!" } else { "" }
    let type_label = commit.type_ + breaking
    let padded_type = padded_commit_type(type_label, max_type_len)
    let (type_color, type_bold) = commit_type_style(commit.type_)
    let scope = if commit.scope == "" {
      if max_scope_len > 0 {
        " ".repeat(max_scope_len + 2)
      } else {
        ""
      }
    } else {
      s.gray("(") +
      commit.scope +
      s.gray(")") +
      " ".repeat(max_scope_len - commit.scope.length())
    }
    let message = if type_bold {
      commit.description
    } else {
      s.gray(commit.description)
    }
    write_line(
      s.gray(short_hash) +
      " " +
      style_text(s, padded_type, type_color, type_bold) +
      " " +
      scope +
      s.gray(":") +
      " " +
      message,
    )
  }
  write_line("")
}

///|
fn format_choice_line(
  styler : @clack_ansi.Styler,
  label : String,
  candidate : String,
  focused : Bool,
) -> String {
  let suffix = if candidate == "" { "" } else { " " + candidate }
  let pad = if label.length() < 13 { 13 - label.length() } else { 0 }
  let text = " ".repeat(pad) + label + suffix
  if focused {
    styler.cyan("> ") + styler.bold(styler.cyan(text))
  } else {
    styler.gray("  " + text)
  }
}

///|
fn is_ctrl_c(ev : @clack_core.KeyEvent) -> Bool {
  ev.ctrl && (ev.code == Char('c') || ev.code == Char('C'))
}

///|
fn resolved_summary_label(
  context : @model.ReleaseContext,
  release : @model.ReleaseSpec,
) -> String {
  match
    @model.resolve_version(
      context.current_version,
      release,
      context.options.preid,
      context.commits,
    ) {
    Ok(value) => value
    Err(_) =>
      match release {
        Exact(value) => value
        _ => "unavailable"
      }
  }
}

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
  let lines : Array[String] = []
  let cursor_line : Int32 = if self.step == 0 {
    lines.push(
      s.yellow("? ") +
      s.bold("Current version \{self.context.current_version} »"),
    )
    for index, choice in self.choices {
      let (_, label, candidate) = choice
      lines.push(format_choice_line(s, label, candidate, index == self.cursor))
    }
    self.cursor + 1
  } else {
    lines.push(
      s.yellow("? ") +
      s.bold("Enter the new version number: ") +
      self.custom_input +
      s.gray("█"),
    )
    match self.error_msg {
      Some(msg) => lines.push(s.red(msg))
      None => ()
    }
    0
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
    match ev.code {
      Escape => {
        self.step = 0
        self.error_msg = None
      }
      Backspace =>
        if self.custom_input.length() > 0 {
          self.custom_input = remove_last_char(self.custom_input)
          self.error_msg = None
        }
      Enter => {
        let trimmed = self.custom_input.trim().to_owned()
        if trimmed.length() == 0 {
          self.phase = Cancelled
          return Some(Cancelled)
        }
        match @model.parse_release(trimmed) {
          Ok(release) => {
            self.resolved_summary = Some(
              resolved_summary_label(self.context, release),
            )
            self.phase = Submitted
            return Some(Submitted(release))
          }
          Err(err) => self.error_msg = Some(err.message())
        }
      }
      Char(c) if !ev.ctrl && !ev.alt => {
        self.custom_input = self.custom_input + c.to_string()
        self.error_msg = None
      }
      Paste(text) => {
        self.custom_input = self.custom_input +
          text.replace_all(old="\r", new="").replace_all(old="\n", new="")
        self.error_msg = None
      }
      _ => ()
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
) -> Result[@model.ReleaseSpec, @model.AppError] {
  let s = resolve_session(session)
  match ensure_interactive(s) {
    Ok(_) => ()
    Err(err) => return Err(err)
  }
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
    EndOfInput => return Err(Aborted)
    NotInteractive(msg) | IoFailure(msg) => return Err(Io(msg))
  }
  match outcome {
    Submitted(release) => Ok(release)
    Cancelled | StepBack => Err(Aborted)
  }
}

///|
pub async fn prompt_release(
  context : @model.ReleaseContext,
  session? : @clack_prompts.Session,
) -> Result[@model.ReleaseSpec, @model.AppError] {
  prompt_release_mode(context, true, session)
}

///|
pub async fn prompt_workspace_release(
  context : @model.ReleaseContext,
  session? : @clack_prompts.Session,
) -> Result[@model.ReleaseSpec, @model.AppError] {
  prompt_release_mode(context, false, session)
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
) -> Result[Unit, @model.AppError] {
  let context = self.contexts[member_idx]
  let path = workspace_context_path(context)
  let current = context.current_version
  let next = match
    @model.resolve_version(
      current,
      release,
      context.options.preid,
      context.commits,
    ) {
    Ok(value) => value
    Err(error) => return Err(error)
  }
  self.bumps = upsert_workspace_bump(self.bumps, {
    path,
    current_version: current,
    release,
    new_version: next,
  })
  Ok(())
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
        let change = match workspace_bump_for_path(path, self.bumps) {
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
      let lines : Array[String] = [
        s.yellow("? ") + s.bold("Current version \{context.current_version} »"),
      ]
      for index, choice in choices {
        let (_, label, candidate) = choice
        lines.push(format_choice_line(s, label, candidate, index == cursor))
      }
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
      let lines : Array[String] = [
        s.yellow("? ") +
        s.bold("Enter the new version number: ") +
        input +
        s.gray("█"),
      ]
      match error_msg {
        Some(msg) => lines.push(s.red(msg))
        None => ()
      }
      {
        phase: self.phase,
        message: "",
        body: CustomLines(
          header~,
          lines~,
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
                ignore(self.apply_member_release(member_idx, release))
                self.mode = MemberList
              }
              None =>
                self.mode = CustomInput(member_idx~, input="", error_msg=None)
            }
          }
        _ => ()
      }
    CustomInput(member_idx~, input~, error_msg=_) =>
      match ev.code {
        Escape => {
          let choices = release_choices(self.contexts[member_idx], true)
          self.mode = ReleasePicker(
            member_idx~,
            choices~,
            cursor=choices.length() - 1,
          )
        }
        Backspace =>
          if input.length() > 0 {
            self.mode = CustomInput(
              member_idx~,
              input=remove_last_char(input),
              error_msg=None,
            )
          }
        Enter => {
          let trimmed = input.trim().to_owned()
          if trimmed.length() == 0 {
            self.mode = MemberList
          } else {
            match @model.parse_release(trimmed) {
              Ok(release) =>
                match self.apply_member_release(member_idx, release) {
                  Ok(_) => self.mode = MemberList
                  Err(err) =>
                    self.mode = CustomInput(
                      member_idx~,
                      input~,
                      error_msg=Some(err.message()),
                    )
                }
              Err(err) =>
                self.mode = CustomInput(
                  member_idx~,
                  input~,
                  error_msg=Some(err.message()),
                )
            }
          }
        }
        Char(c) if !ev.ctrl && !ev.alt =>
          self.mode = CustomInput(
            member_idx~,
            input=input + c.to_string(),
            error_msg=None,
          )
        Paste(text) =>
          self.mode = CustomInput(
            member_idx~,
            input=input +
              text.replace_all(old="\r", new="").replace_all(old="\n", new=""),
            error_msg=None,
          )
        _ => ()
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
) -> Result[Array[@model.WorkspaceBump], @model.AppError] {
  if contexts.length() == 0 {
    return Err(Manifest("workspace has no selectable members"))
  }
  let s = resolve_session(session)
  match ensure_interactive(s) {
    Ok(_) => ()
    Err(err) => return Err(err)
  }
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
    EndOfInput => return Err(Aborted)
    NotInteractive(msg) | IoFailure(msg) => return Err(Io(msg))
  }
  match outcome {
    Submitted(bumps) if bumps.length() > 0 => Ok(bumps)
    _ => Err(Aborted)
  }
}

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
) -> Result[Bool, @model.AppError] {
  if plan.is_noop() {
    if !plan.options.quiet {
      write_line("Version unchanged at \{plan.current_version}; nothing to do")
    }
    return Ok(true)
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
    return Ok(true)
  }
  let s = resolve_session(session)
  match ensure_interactive(s) {
    Ok(_) => ()
    Err(err) => return Err(err)
  }
  let model : ConfirmPromptModel = {
    styler: s.styler,
    answer: true,
    phase: Initial,
  }
  let outcome = @clack_prompts.run_prompt(model.as_adapter(), session=s) catch {
    EndOfInput => return Ok(false)
    NotInteractive(msg) | IoFailure(msg) => return Err(Io(msg))
  }
  match outcome {
    Submitted(result) => Ok(result)
    Cancelled | StepBack => Ok(false)
  }
}

///|
pub async fn report_progress(
  event : @model.ProgressEvent,
  quiet : Bool,
) -> Unit {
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
