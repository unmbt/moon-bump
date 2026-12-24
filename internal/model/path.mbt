///|
pub fn is_absolute_path(path : String) -> Bool {
  path.has_prefix("/") ||
  path.has_prefix("\\\\") ||
  (path.length() >= 3 && path[1] == ':' && (path[2] == '/' || path[2] == '\\'))
}

///|
pub fn resolve_path(cwd : String, path : String) -> String {
  if is_absolute_path(path) || cwd == "." || cwd == "" {
    path
  } else if cwd.has_suffix("/") || cwd.has_suffix("\\") {
    cwd + path
  } else {
    cwd + "/" + path
  }
}

///|
pub fn is_manifest_path(path : String) -> Bool {
  let normalized = path.replace_all(old="\\", new="/")
  normalized == "moon.mod" || normalized.has_suffix("/moon.mod")
}
