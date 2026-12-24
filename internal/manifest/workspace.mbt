///|
fn workspace_error(message : String) -> @model.AppError {
  Manifest("moon.work: \{message}")
}

///|
fn workspace_path(base : String, child : String) -> String {
  if base.has_suffix("/") {
    base + child
  } else {
    base + "/" + child
  }
}

///|
fn normalize_workspace_member(raw : String) -> String raise @model.AppError {
  let mut value = raw.replace_all(old="\\", new="/")
  while value.has_prefix("./") {
    value = value[2:].to_owned()
  }
  if value == "" {
    raise workspace_error("member paths must not be empty")
  }
  if @model.is_absolute_path(value) {
    raise workspace_error("member paths must be relative: `\{raw}`")
  }
  let parts = value.split("/")
  for part in parts {
    if part == ".." {
      raise workspace_error(
        "member paths must stay inside the workspace: `\{raw}`",
      )
    }
  }
  while value.has_suffix("/") {
    value = value[:value.length() - 1].to_owned()
  }
  if value == "" {
    "."
  } else {
    value
  }
}

///|
pub fn parse_workspace_members(
  content : String,
) -> Array[String] raise @model.AppError {
  let document = @moon_manifest.parse(Work, content, path="moon.work")
  if document.diagnostics.length() > 0 {
    raise workspace_error(document.diagnostics[0].message)
  }
  guard document.field_span("members") is Some(_) else {
    raise workspace_error("top-level `members` array not found")
  }
  let raw_members = document.members()
  if raw_members.length() == 0 {
    raise workspace_error("`members` must not be empty")
  }
  let members : Array[String] = []
  for raw in raw_members {
    let member_path = normalize_workspace_member(raw)
    if members.contains(member_path) {
      raise workspace_error("duplicate member `\{member_path}`")
    }
    members.push(member_path)
  }
  members
}

///|
fn parent_workspace_path(path : String) -> String? {
  match path.rev_find("/") {
    None => None
    Some(index) if index == 0 => Some("/")
    Some(index) if index == 2 && path.length() > 1 && path[1] == ':' =>
      Some(path[:3].to_owned())
    Some(index) => Some(path[:index].to_owned())
  }
}

///|
pub async fn find_workspace_root(cwd : String) -> String? raise @model.AppError {
  if !path_exists(cwd) {
    return None
  }
  let real = @fs.realpath(cwd) catch {
    error => raise Io("failed to resolve `\{cwd}`: \{Repr(error)}")
  }
  let mut current = real.replace_all(old="\\", new="/")
  while true {
    if path_exists(workspace_path(current, "moon.work")) {
      return Some(current)
    }
    match parent_workspace_path(current) {
      None => return None
      Some(parent) if parent == current => return None
      Some(parent) => current = parent
    }
  } nobreak {
    None
  }
}

///|
pub async fn discover_workspace_files(
  cwd : String,
) -> (String, Array[String]) raise @model.AppError {
  let root = match find_workspace_root(cwd) {
    Some(value) => value
    None => raise Manifest("moon.work not found from `\{cwd}`")
  }
  let work_path = workspace_path(root, "moon.work")
  let content = @fs.read_text(work_path) catch {
    error => raise Io("failed to read `\{work_path}`: \{Repr(error)}")
  }
  let members = parse_workspace_members(content)
  let files : Array[String] = []
  for member_path in members {
    let directory = if member_path == "." {
      root
    } else {
      workspace_path(root, member_path)
    }
    let manifest = workspace_path(directory, "moon.mod")
    if !path_exists(manifest) {
      raise Io("workspace member `\{member_path}` has no `moon.mod`")
    }
    let relative = relative_path(root, manifest)
    if !files.contains(relative) {
      files.push(relative)
    }
  }
  files.sort()
  if files.length() == 0 {
    raise workspace_error("`members` must contain at least one module")
  }
  (root, files)
}

///|
fn select_workspace_member(
  requested : String,
  workspace_files : Array[String],
) -> String raise @model.AppError {
  let member_path = normalize_workspace_member(requested)
  let manifest = if member_path == "." || member_path == "moon.mod" {
    "moon.mod"
  } else if member_path.has_suffix("/moon.mod") {
    member_path
  } else {
    member_path + "/moon.mod"
  }
  if workspace_files.contains(manifest) {
    manifest
  } else {
    raise Manifest("workspace member not found: `\{requested}`")
  }
}
