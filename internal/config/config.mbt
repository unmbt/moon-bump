///|
fn config_error(field : String, expected : String) -> @model.AppError {
  Config("field `\{field}` must be \{expected}")
}

///|
fn is_known_config_key(key : String) -> Bool {
  match key {
    "$schema"
    | "release"
    | "preid"
    | "commit"
    | "tag"
    | "sign"
    | "push"
    | "update"
    | "all"
    | "noGitCheck"
    | "confirm"
    | "noVerify"
    | "files"
    | "cwd"
    | "ignoreScripts"
    | "recursive"
    | "workspace"
    | "workspaceSelect"
    | "printCommits"
    | "quiet"
    | "currentVersion"
    | "execute" => true
    _ => false
  }
}

///|
fn bool_field(
  object : Map[String, Json],
  field : String,
) -> Bool? raise @model.AppError {
  match object.get(field) {
    None => None
    Some(True) => Some(true)
    Some(False) => Some(false)
    Some(_) => raise config_error(field, "a boolean")
  }
}

///|
fn string_field(
  object : Map[String, Json],
  field : String,
) -> String? raise @model.AppError {
  match object.get(field) {
    None => None
    Some(String(value)) => Some(value)
    Some(_) => raise config_error(field, "a string")
  }
}

///|
fn template_field(
  object : Map[String, Json],
  field : String,
) -> @model.TemplateSetting? raise @model.AppError {
  match object.get(field) {
    None => None
    Some(True) => Some(Enabled)
    Some(False) => Some(Disabled)
    Some(String(value)) => Some(Template(value))
    Some(_) => raise config_error(field, "a boolean or string")
  }
}

///|
fn files_field(
  object : Map[String, Json],
) -> Array[String]? raise @model.AppError {
  match object.get("files") {
    None => None
    Some(Array(values)) => {
      let files = []
      for value in values {
        match value {
          String(path) => files.push(path)
          _ => raise config_error("files", "an array of strings")
        }
      }
      Some(files)
    }
    Some(_) => raise config_error("files", "an array of strings")
  }
}

///|
fn parse_config(
  content : String,
  path : String,
) -> @model.RawOptions raise @model.AppError {
  let parsed = @json.parse(content) catch {
    error => raise Config("failed to parse `\{path}`: \{Repr(error)}")
  }
  guard parsed is Object(object) else {
    raise Config("`\{path}` must contain a JSON object")
  }
  for key, _ in object {
    if !is_known_config_key(key) {
      raise Config("unknown configuration field `\{key}` in `\{path}`")
    }
  }
  {
    release: string_field(object, "release"),
    preid: string_field(object, "preid"),
    commit: template_field(object, "commit"),
    tag: template_field(object, "tag"),
    sign: bool_field(object, "sign"),
    push: bool_field(object, "push"),
    update: bool_field(object, "update"),
    all: bool_field(object, "all"),
    no_git_check: bool_field(object, "noGitCheck"),
    confirm: bool_field(object, "confirm"),
    no_verify: bool_field(object, "noVerify"),
    files: files_field(object),
    cwd: string_field(object, "cwd"),
    ignore_scripts: bool_field(object, "ignoreScripts"),
    recursive: bool_field(object, "recursive"),
    workspace: bool_field(object, "workspace"),
    workspace_select: bool_field(object, "workspaceSelect"),
    print_commits: bool_field(object, "printCommits"),
    quiet: bool_field(object, "quiet"),
    current_version: string_field(object, "currentVersion"),
    execute: string_field(object, "execute"),
  }
}

///|
async fn config_file_exists(path : String) -> Bool raise @model.AppError {
  @fs.exists(path) catch {
    error => raise Config("failed to inspect `\{path}`: \{Repr(error)}")
  }
}

///|
async fn load_config_file(
  config_path : String?,
  cwd : String,
  workspace : Bool,
) -> @model.RawOptions raise @model.AppError {
  let explicit = config_path is Some(_)
  let path = config_path.unwrap_or("bump.config.json")
  let resolved = @model.resolve_path(cwd, path)
  let target = if config_file_exists(resolved) {
    Some(resolved)
  } else if explicit {
    raise Config("configuration file not found: `\{resolved}`")
  } else if workspace {
    match @manifest.find_workspace_root(cwd) {
      Some(root) => {
        let root_config = @model.resolve_path(root, path)
        if config_file_exists(root_config) {
          Some(root_config)
        } else {
          None
        }
      }
      None => None
    }
  } else {
    None
  }
  match target {
    None => @model.RawOptions::empty()
    Some(file_path) => {
      let content = @fs.read_text(file_path) catch {
        error => raise Config("failed to read `\{file_path}`: \{Repr(error)}")
      }
      parse_config(content, file_path)
    }
  }
}

///|
fn normalize_template(
  setting : @model.TemplateSetting?,
  default_value : String,
) -> String? {
  match setting {
    None | Some(Enabled) => Some(default_value)
    Some(Disabled) => None
    Some(Template(value)) => Some(value)
  }
}

///|
pub fn normalize(
  raw : @model.RawOptions,
) -> @model.Options raise @model.AppError {
  let defaults = @model.Options::default()
  let release = match raw.release {
    Some(value) => @model.parse_release(value)
    None => defaults.release
  }
  let current_version = match raw.current_version {
    Some(value) =>
      match @semver.try_parse(value) {
        Ok(version) => Some(version.to_string())
        Err(_) => raise InvalidArgument("invalid current version: \{value}")
      }
    None => None
  }
  let commit_template = normalize_template(raw.commit, "release: v%s")
  let tag_template = normalize_template(raw.tag, "v%s")
  let all = raw.all.unwrap_or(false)
  let no_verify = raw.no_verify.unwrap_or(false)
  let commit : @model.CommitOptions? = commit_template.map(fn(message) {
    { message, all, no_verify, }
  })
  let tag : @model.TagOptions? = if commit is None {
    None
  } else {
    tag_template.map(fn(name) { { name, } })
  }
  let files_explicit = raw.files is Some(_)
  let files = raw.files.unwrap_or(["moon.mod"])
  let recursive = raw.recursive.unwrap_or(false) && !files_explicit
  let workspace = raw.workspace.unwrap_or(false)
  let workspace_select = raw.workspace_select.unwrap_or(false)
  if workspace_select && !workspace {
    raise InvalidArgument("--select requires workspace mode")
  }
  if workspace_select && files_explicit {
    raise InvalidArgument(
      "--select cannot be combined with a workspace member path",
    )
  }
  {
    release,
    preid: raw.preid.unwrap_or("beta"),
    commit,
    tag,
    sign: raw.sign.unwrap_or(false),
    push: commit is Some(_) && raw.push.unwrap_or(true),
    update: raw.update.unwrap_or(false),
    all,
    no_git_check: raw.no_git_check.unwrap_or(false),
    confirm: raw.confirm.unwrap_or(true),
    files,
    files_explicit,
    cwd: raw.cwd.unwrap_or("."),
    ignore_scripts: raw.ignore_scripts.unwrap_or(false),
    recursive,
    workspace,
    workspace_select,
    workspace_bumps: [],
    print_commits: raw.print_commits.unwrap_or(true),
    quiet: raw.quiet.unwrap_or(false),
    current_version,
    execute: raw.execute,
  }
}

///|
pub async fn load(
  cli : @model.RawOptions,
  config_path : String?,
) -> @model.Options raise @model.AppError {
  let lookup_cwd = cli.cwd.unwrap_or(".")
  let configured = load_config_file(
    config_path,
    lookup_cwd,
    cli.workspace == Some(true),
  )
  normalize(configured.merge(cli))
}
