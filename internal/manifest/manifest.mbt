///|
async fn path_exists(path : String) -> Bool raise @model.AppError {
  @fs.exists(path) catch {
    error => raise Io("failed to inspect `\{path}`: \{Repr(error)}")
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
fn parse_mod_document(
  content : String,
) -> @moon_manifest.Document raise @model.AppError {
  let document = @moon_manifest.parse(Mod, content, path="moon.mod")
  if document.diagnostics.length() > 0 {
    raise Manifest(document.diagnostics[0].message)
  }
  document
}

///|
fn extract_scripts(
  document : @moon_manifest.Document,
) -> @model.LifecycleScripts {
  let scripts = document.scripts()
  {
    preversion: scripts.get("preversion"),
    version: scripts.get("version"),
    postversion: scripts.get("postversion"),
  }
}

///|
pub fn read_version(content : String) -> String raise @model.AppError {
  let document = parse_mod_document(content)
  match document.version() {
    Some(value) => value
    None => raise Manifest("top-level version field not found")
  }
}

///|
pub fn update_version(
  content : String,
  version : String,
) -> String raise @model.AppError {
  let document = parse_mod_document(content)
  guard document.version() is Some(_) else {
    raise Manifest("top-level version field not found")
  }
  document.replace_string("version", version)
}

///|
pub fn read_scripts(
  content : String,
) -> @model.LifecycleScripts raise @model.AppError {
  extract_scripts(parse_mod_document(content))
}

///|
fn parse_manifest_info(
  content : String,
) -> (String, @model.LifecycleScripts) raise @model.AppError {
  let document = parse_mod_document(content)
  let version = match document.version() {
    Some(value) => value
    None => raise Manifest("top-level version field not found")
  }
  (version, extract_scripts(document))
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
fn is_semver_suffix_start(chars : Array[Char], end : Int32) -> Bool {
  if end + 1 >= chars.length() {
    return false
  }
  let sep = chars[end]
  let next = chars[end + 1]
  let is_alnum = (next >= '0' && next <= '9') ||
    (next >= 'a' && next <= 'z') ||
    (next >= 'A' && next <= 'Z')
  (sep == '-' || sep == '+') && is_alnum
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
    let after_ok = end >= chars.length() ||
      (!is_version_neighbor(chars[end]) && !is_semver_suffix_start(chars, end))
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
pub async fn discover_files(
  options : @model.Options,
) -> Array[String] raise @model.AppError {
  let files : Array[String] = []
  if options.workspace {
    let (_, workspace_files) = discover_workspace_files(options.cwd)
    if options.files_explicit {
      if options.workspace_bumps.length() == 0 && options.files.length() != 1 {
        raise Manifest("workspace mode accepts one member path at a time")
      }
      for requested in options.files {
        let selected = select_workspace_member(requested, workspace_files)
        if !files.contains(selected) {
          files.push(selected)
        }
      }
    } else {
      for path in workspace_files {
        files.push(path)
      }
    }
  } else if options.recursive {
    @fs.walk(options.cwd, max_concurrency=1, exclude=is_excluded_directory, (
      directory,
      entries,
    ) => {
      if entries.contains("moon.mod") {
        let path = if directory.has_suffix("/") {
          directory + "moon.mod"
        } else {
          directory + "/moon.mod"
        }
        files.push(relative_path(options.cwd, path))
      }
    }) catch {
      error => raise Io("failed to scan `\{options.cwd}`: \{Repr(error)}")
    }
  } else {
    for path in options.files {
      if !files.contains(path) {
        files.push(path)
      }
    }
  }
  files.sort()
  if files.length() == 0 {
    raise Manifest("no files matched the release configuration")
  }
  for path in files {
    if !path_exists(@model.resolve_path(options.cwd, path)) {
      raise Io("file not found: `\{path}`")
    }
  }
  files
}

///|
async fn read_file(cwd : String, path : String) -> String raise @model.AppError {
  let resolved = @model.resolve_path(cwd, path)
  @fs.read_text(resolved) catch {
    error => raise Io("failed to read `\{path}`: \{Repr(error)}")
  }
}

///|
pub async fn inspect_manifest(
  cwd : String,
  path : String,
) -> (String, @model.LifecycleScripts) raise @model.AppError {
  let content = read_file(cwd, path)
  parse_manifest_info(content) catch {
    error => raise Manifest("`\{path}`: \{error.message()}")
  }
}

///|
pub async fn build_edit(
  cwd : String,
  path : String,
  current_version : String,
  new_version : String,
) -> @model.FileEdit? raise @model.AppError {
  let content = read_file(cwd, path)
  let updated = if @model.is_manifest_path(path) {
    update_version(content, new_version) catch {
      error => raise Manifest("`\{path}`: \{error.message()}")
    }
  } else {
    update_text_version(content, current_version, new_version)
  }
  if updated == content {
    None
  } else {
    Some({ path, content: updated, })
  }
}

///|
pub async fn write_edit(
  cwd : String,
  edit : @model.FileEdit,
) -> Unit raise @model.AppError {
  @fs.write_text(
    @model.resolve_path(cwd, edit.path),
    edit.content,
    create_mode=CreateOrTruncate,
  ) catch {
    error => raise Io("failed to write `\{edit.path}`: \{Repr(error)}")
  }
}
