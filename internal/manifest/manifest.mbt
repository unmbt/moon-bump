///|
fn is_absolute(path : String) -> Bool {
  path.has_prefix("/") ||
  path.has_prefix("\\\\") ||
  (path.length() >= 3 && path[1] == ':' && (path[2] == '/' || path[2] == '\\'))
}

///|
fn resolve_path(cwd : String, path : String) -> String {
  if is_absolute(path) || cwd == "." || cwd == "" {
    path
  } else if cwd.has_suffix("/") || cwd.has_suffix("\\") {
    cwd + path
  } else {
    cwd + "/" + path
  }
}

///|
fn relative_path(cwd : String, path : String) -> String {
  let normalized_cwd = cwd.replace_all(old="\\", new="/")
  let normalized_path = path.replace_all(old="\\", new="/")
  if normalized_cwd == "." {
    if normalized_path.has_prefix("./") {
      normalized_path[2:].to_owned()
    } else {
      normalized_path
    }
  } else {
    let prefix = if normalized_cwd.has_suffix("/") {
      normalized_cwd
    } else {
      normalized_cwd + "/"
    }
    if normalized_path.has_prefix(prefix) {
      normalized_path[prefix.length():].to_owned()
    } else {
      normalized_path
    }
  }
}

///|
pub fn read_version(content : String) -> Result[String, @model.AppError] {
  let document = @moon_manifest.parse(Mod, content, path="moon.mod")
  if document.diagnostics.length() > 0 {
    return Err(Manifest(document.diagnostics[0].message))
  }
  match document.version() {
    Some(value) => Ok(value)
    None => Err(Manifest("top-level version field not found"))
  }
}

///|
pub fn update_version(
  content : String,
  version : String,
) -> Result[String, @model.AppError] {
  let document = @moon_manifest.parse(Mod, content, path="moon.mod")
  if document.diagnostics.length() > 0 {
    return Err(Manifest(document.diagnostics[0].message))
  }
  guard document.version() is Some(_) else {
    return Err(Manifest("top-level version field not found"))
  }
  Ok(document.replace_string("version", version))
}

///|
pub fn read_scripts(
  content : String,
) -> Result[@model.LifecycleScripts, @model.AppError] {
  let document = @moon_manifest.parse(Mod, content, path="moon.mod")
  if document.diagnostics.length() > 0 {
    return Err(Manifest(document.diagnostics[0].message))
  }
  let scripts = document.scripts()
  Ok({
    preversion: scripts.get("preversion"),
    version: scripts.get("version"),
    postversion: scripts.get("postversion"),
  })
}

///|
fn starts_at(
  haystack : Array[Char],
  needle : Array[Char],
  index : Int32,
) -> Bool {
  if index + needle.length() > haystack.length() {
    return false
  }
  for j in 0..<needle.length() {
    if haystack[index + j] != needle[j] {
      return false
    }
  }
  true
}

///|
fn is_version_neighbor(ch : Char) -> Bool {
  (ch >= '0' && ch <= '9') || ch == '.'
}

///|
pub fn update_text_version(
  content : String,
  current : String,
  next : String,
) -> String {
  let chars = content.to_array()
  let old = current.to_array()
  if old.length() == 0 {
    return content
  }
  let builder = StringBuilder()
  let mut index = 0
  while index < chars.length() {
    let matches = starts_at(chars, old, index)
    let before_ok = index == 0 || !is_version_neighbor(chars[index - 1])
    let end = index + old.length()
    let after_ok = end >= chars.length() || !is_version_neighbor(chars[end])
    if matches && before_ok && after_ok {
      builder.write_string(next)
      index = end
    } else {
      builder.write_char(chars[index])
      index += 1
    }
  }
  builder.to_string()
}

///|
fn is_excluded_directory(path : String) -> Bool {
  let normalized = path.replace_all(old="\\", new="/")
  let parts = normalized.split("/")
  guard parts.last() is Some(last) else { return false }
  match last {
    ".git" | "_build" | ".mooncakes" | "fixture" | "fixtures" => true
    _ => false
  }
}

///|
fn contains(values : Array[String], expected : String) -> Bool {
  for value in values {
    if value == expected {
      return true
    }
  }
  false
}

///|
pub async fn discover_files(
  options : @model.Options,
) -> Result[Array[String], @model.AppError] {
  let files = []
  if options.workspace {
    match discover_workspace_files(options.cwd) {
      Ok((_, workspace_files)) =>
        if options.files_explicit {
          if options.workspace_bumps.length() == 0 &&
            options.files.length() != 1 {
            return Err(
              Manifest("workspace mode accepts one member path at a time"),
            )
          }
          for requested in options.files {
            let selected = match
              select_workspace_member(requested, workspace_files) {
              Ok(path) => path
              Err(error) => return Err(error)
            }
            if !contains(files, selected) {
              files.push(selected)
            }
          }
        } else {
          for path in workspace_files {
            files.push(path)
          }
        }
      Err(error) => return Err(error)
    }
  } else if options.recursive {
    @fs.walk(options.cwd, max_concurrency=1, exclude=is_excluded_directory, (
      directory,
      entries,
    ) => {
      if contains(entries, "moon.mod") {
        let path = if directory.has_suffix("/") {
          directory + "moon.mod"
        } else {
          directory + "/moon.mod"
        }
        files.push(relative_path(options.cwd, path))
      }
    }) catch {
      error => return Err(Io("failed to scan `\{options.cwd}`: \{Repr(error)}"))
    }
  } else {
    for path in options.files {
      if !contains(files, path) {
        files.push(path)
      }
    }
  }
  files.sort()
  if files.length() == 0 {
    return Err(Manifest("no files matched the release configuration"))
  }
  for path in files {
    if !@fs.exists(resolve_path(options.cwd, path)) {
      return Err(Io("file not found: `\{path}`"))
    }
  }
  Ok(files)
}

///|
async fn read_file(
  cwd : String,
  path : String,
) -> Result[String, @model.AppError] {
  let resolved = resolve_path(cwd, path)
  Ok(@fs.read_text(resolved)) catch {
    error => Err(Io("failed to read `\{path}`: \{Repr(error)}"))
  }
}

///|
pub async fn inspect_manifest(
  cwd : String,
  path : String,
) -> Result[(String, @model.LifecycleScripts), @model.AppError] {
  let content = match read_file(cwd, path) {
    Ok(value) => value
    Err(error) => return Err(error)
  }
  let version = match read_version(content) {
    Ok(value) => value
    Err(error) => return Err(Manifest("`\{path}`: \{error.message()}"))
  }
  let scripts = match read_scripts(content) {
    Ok(value) => value
    Err(error) => return Err(Manifest("`\{path}`: \{error.message()}"))
  }
  Ok((version, scripts))
}

///|
fn is_manifest(path : String) -> Bool {
  let normalized = path.replace_all(old="\\", new="/")
  normalized == "moon.mod" || normalized.has_suffix("/moon.mod")
}

///|
pub async fn build_edit(
  cwd : String,
  path : String,
  current_version : String,
  new_version : String,
) -> Result[@model.FileEdit?, @model.AppError] {
  let content = match read_file(cwd, path) {
    Ok(value) => value
    Err(error) => return Err(error)
  }
  let updated = if is_manifest(path) {
    match update_version(content, new_version) {
      Ok(value) => value
      Err(error) => return Err(Manifest("`\{path}`: \{error.message()}"))
    }
  } else {
    update_text_version(content, current_version, new_version)
  }
  if updated == content {
    Ok(None)
  } else {
    Ok(Some({ path, content: updated, }))
  }
}

///|
pub async fn write_edit(
  cwd : String,
  edit : @model.FileEdit,
) -> Result[Unit, @model.AppError] {
  try {
    @fs.write_text(
      resolve_path(cwd, edit.path),
      edit.content,
      create_mode=CreateOrTruncate,
    )
    Ok(())
  } catch {
    error => Err(Io("failed to write `\{edit.path}`: \{Repr(error)}"))
  }
}
