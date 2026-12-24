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
pub async fn print_commits(
  commits : Array[@model.Commit],
  styler? : @clack_ansi.Styler,
) -> Unit noraise {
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
