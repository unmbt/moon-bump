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
  @model.resolve_version(
    context.current_version,
    Bump(release),
    context.options.preid,
    context.commits,
  ) catch {
    _ => "unavailable"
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
fn render_release_picker_lines(
  styler : @clack_ansi.Styler,
  current_version : String,
  choices : Array[(@model.ReleaseSpec?, String, String)],
  cursor : Int32,
) -> Array[String] {
  let lines : Array[String] = [
    styler.yellow("? ") + styler.bold("Current version \{current_version} »"),
  ]
  for index, choice in choices {
    let (_, label, candidate) = choice
    lines.push(format_choice_line(styler, label, candidate, index == cursor))
  }
  lines
}

///|
fn render_custom_input_lines(
  styler : @clack_ansi.Styler,
  input : String,
  error_msg : String?,
) -> Array[String] {
  let lines : Array[String] = [
    styler.yellow("? ") +
    styler.bold("Enter the new version number: ") +
    input +
    styler.gray("█"),
  ]
  match error_msg {
    Some(msg) => lines.push(styler.red(msg))
    None => ()
  }
  lines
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
  @model.resolve_version(
    context.current_version,
    release,
    context.options.preid,
    context.commits,
  ) catch {
    _ =>
      match release {
        Exact(value) => value
        _ => "unavailable"
      }
  }
}

///|
priv enum CustomInputAction {
  NoChange
  Update(String)
  Back
  EmptySubmit
  Submit(@model.ReleaseSpec)
  Invalid(String)
}

///|
fn handle_custom_input_key(
  input : String,
  ev : @clack_core.KeyEvent,
) -> CustomInputAction {
  match ev.code {
    Escape => Back
    Backspace =>
      if input.length() > 0 {
        Update(remove_last_char(input))
      } else {
        NoChange
      }
    Enter => {
      let trimmed = input.trim().to_owned()
      if trimmed.length() == 0 {
        EmptySubmit
      } else {
        let release = @model.parse_release(trimmed) catch {
          err => return Invalid(err.message())
        }
        Submit(release)
      }
    }
    Char(c) if !ev.ctrl && !ev.alt => Update(input + c.to_string())
    Paste(text) =>
      Update(
        input + text.replace_all(old="\r", new="").replace_all(old="\n", new=""),
      )
    _ => NoChange
  }
}
