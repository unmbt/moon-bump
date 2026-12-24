///|
async fn resolve_inspection_options(
  requested_options : @model.Options,
) -> @model.Options raise @model.AppError {
  if requested_options.workspace {
    match @manifest.find_workspace_root(requested_options.cwd) {
      Some(root) => { ..requested_options, cwd: root, }
      None =>
        raise Manifest("moon.work not found from `\{requested_options.cwd}`")
    }
  } else {
    requested_options
  }
}

///|
async fn check_working_tree(
  options : @model.Options,
) -> Unit raise @model.AppError {
  if !options.all && !options.no_git_check {
    if !@git.check_clean(options.cwd) {
      raise Git("working tree is not clean")
    }
  }
}

///|
async fn load_commits_if_needed(
  options : @model.Options,
) -> Array[@model.Commit] raise @model.AppError {
  if options.print_commits || @model.needs_commits(options.release) {
    @git.get_commits(options.cwd)
  } else {
    []
  }
}

///|
pub async fn inspect(
  requested_options : @model.Options,
) -> @model.ReleaseContext raise @model.AppError {
  let options = resolve_inspection_options(requested_options)
  check_working_tree(options)
  let files = @manifest.discover_files(options)
  let mut inspected : (String, @model.LifecycleScripts)? = None
  for path in files {
    if !@model.is_manifest_path(path) {
      continue
    }
    let value = @manifest.inspect_manifest(options.cwd, path)
    if inspected is None {
      inspected = Some(value)
    }
  }
  let current_version = match options.current_version {
    Some(value) => value
    None =>
      match inspected {
        Some((version, _)) => version
        None =>
          raise Manifest(
            "no moon.mod was selected and --current-version was not provided",
          )
      }
  }
  let scripts = if options.ignore_scripts {
    @model.LifecycleScripts::empty()
  } else {
    match inspected {
      Some((_, value)) => value
      None => @model.LifecycleScripts::empty()
    }
  }
  let commits = load_commits_if_needed(options)
  { options, files, current_version, commits, scripts, }
}

///|
/// Inspect a workspace once and build a `ReleaseContext` for every member
/// sharing the same workspace root, Git cleanliness check, and commit history.
pub async fn inspect_workspace_members(
  requested_options : @model.Options,
) -> (@model.ReleaseContext, Array[@model.ReleaseContext]) raise @model.AppError {
  let options = resolve_inspection_options(requested_options)
  check_working_tree(options)
  let files = @manifest.discover_files(options)
  let commits = load_commits_if_needed(options)
  let member_contexts : Array[@model.ReleaseContext] = []
  let mut first_inspected : (String, @model.LifecycleScripts)? = None
  for path in files {
    if !@model.is_manifest_path(path) {
      continue
    }
    let (version, raw_scripts) = @manifest.inspect_manifest(options.cwd, path)
    let scripts = if options.ignore_scripts {
      @model.LifecycleScripts::empty()
    } else {
      raw_scripts
    }
    if first_inspected is None {
      first_inspected = Some((version, scripts))
    }
    let member_options : @model.Options = {
      ..options,
      files: [path],
      files_explicit: true,
      workspace_bumps: [],
    }
    member_contexts.push({
      options: member_options,
      files: [path],
      current_version: options.current_version.unwrap_or(version),
      commits,
      scripts,
    })
  }
  let (current_version, scripts) = match first_inspected {
    Some((version, scripts)) =>
      (options.current_version.unwrap_or(version), scripts)
    None =>
      match options.current_version {
        Some(version) => (version, @model.LifecycleScripts::empty())
        None =>
          raise Manifest(
            "no moon.mod was selected and --current-version was not provided",
          )
      }
  }
  let overview : @model.ReleaseContext = {
    options,
    files,
    current_version,
    commits,
    scripts,
  }
  (overview, member_contexts)
}

///|
/// Build the selected workspace `ReleaseContext` from previously inspected
/// member contexts without re-running Git or manifest discovery.
pub fn apply_workspace_selection(
  overview : @model.ReleaseContext,
  member_contexts : Array[@model.ReleaseContext],
  selected : Array[@model.WorkspaceBump],
) -> @model.ReleaseContext raise @model.AppError {
  if selected.length() == 0 {
    raise Manifest("workspace has no selectable manifests")
  }
  let selected_paths = selected.map(fn(bump) { bump.path })
  let first_path = selected[0].path
  let mut first_context : @model.ReleaseContext? = None
  for ctx in member_contexts {
    if ctx.files is [path, ..] && path == first_path {
      first_context = Some(ctx)
      break
    }
  }
  let (current_version, scripts) = match first_context {
    Some(ctx) => (ctx.current_version, ctx.scripts)
    None => (selected[0].current_version, overview.scripts)
  }
  let options : @model.Options = {
    ..overview.options,
    release: Exact(selected[0].new_version),
    files: selected_paths,
    files_explicit: true,
    workspace_select: false,
    workspace_bumps: selected,
  }
  {
    options,
    files: selected_paths,
    current_version,
    commits: overview.commits,
    scripts,
  }
}

///|
pub fn resolve_version(
  context : @model.ReleaseContext,
  release : @model.ReleaseSpec,
) -> String raise @model.AppError {
  @model.resolve_version(
    context.current_version,
    release,
    context.options.preid,
    context.commits,
  )
}

///|
pub async fn resolve_workspace_bumps(
  context : @model.ReleaseContext,
  release : @model.ReleaseSpec,
) -> Array[@model.WorkspaceBump] raise @model.AppError {
  let bumps : Array[@model.WorkspaceBump] = []
  for path in context.files {
    if !@model.is_manifest_path(path) {
      continue
    }
    let (current, _) = @manifest.inspect_manifest(context.options.cwd, path)
    let next = @model.resolve_version(
      current,
      release,
      context.options.preid,
      context.commits,
    )
    bumps.push({ path, current_version: current, release, new_version: next, })
  }
  if bumps.length() == 0 {
    raise Manifest("workspace has no selectable manifests")
  }
  bumps
}

///|
fn workspace_plan_version(
  fallback : String,
  bumps : Array[@model.WorkspaceBump],
) -> String {
  if bumps.length() == 0 {
    return fallback
  }
  let first = bumps[0].new_version
  for bump in bumps {
    if bump.new_version != first {
      return "workspace"
    }
  }
  first
}

///|
fn workspace_commit_message(template : String) -> String {
  @model.format_version_string(template, "workspace").replace_all(
    old="vworkspace",
    new="workspace",
  )
}

///|
pub async fn build_plan(
  context : @model.ReleaseContext,
  new_version : String,
) -> @model.ReleasePlan raise @model.AppError {
  let edits = []
  let skipped_files = []
  for path in context.files {
    let (current_version_for_path, new_version_for_path) = match
      @model.find_workspace_bump(context.options.workspace_bumps, path) {
      Some(bump) => (bump.current_version, bump.new_version)
      None => (context.current_version, new_version)
    }
    match
      @manifest.build_edit(
        context.options.cwd,
        path,
        current_version_for_path,
        new_version_for_path,
      ) {
      Some(edit) => edits.push(edit)
      None => skipped_files.push(path)
    }
  }
  let plan_version = workspace_plan_version(
    new_version,
    context.options.workspace_bumps,
  )
  let independent_versions = plan_version == "workspace"
  let commit_message = context.options.commit.map(fn(options) {
    if independent_versions {
      workspace_commit_message(options.message)
    } else {
      @model.format_version_string(options.message, plan_version)
    }
  })
  let tag_name = if independent_versions {
    None
  } else {
    context.options.tag.map(fn(options) {
      @model.format_version_string(options.name, plan_version)
    })
  }
  {
    options: context.options,
    current_version: context.current_version,
    new_version: plan_version,
    edits,
    skipped_files,
    commit_message,
    tag_name,
    scripts: context.scripts,
  }
}

///|
fn completed_text(completed : Array[String]) -> String {
  if completed.length() == 0 {
    "none"
  } else {
    completed.join(", ")
  }
}

///|
fn partial_failure(
  step : String,
  error : @model.AppError,
  completed : Array[String],
) -> @model.AppError {
  Partial(
    "failed during \{step}; completed local steps: \{completed_text(completed)}; cause: \{error.message()}",
  )
}

///|
async fn run_script(
  name : String,
  script : String?,
  cwd : String,
  emit : async (@model.ProgressEvent) -> Unit noraise,
  completed : Array[String],
) -> Unit raise @model.AppError {
  match script {
    None => ()
    Some(command) => {
      emit(ScriptStarted(name, command))
      @process.run_shell_checked(command, cwd) catch {
        error => raise partial_failure(name, error, completed)
      }
      completed.push(name)
    }
  }
}

///|
pub async fn execute(
  plan : @model.ReleasePlan,
  emit~ : async (@model.ProgressEvent) -> Unit noraise = _ => (),
) -> Unit raise @model.AppError {
  if plan.is_noop() {
    return
  }
  let completed = []
  run_script(
    "preversion",
    plan.scripts.preversion,
    plan.options.cwd,
    emit,
    completed,
  )
  for edit in plan.edits {
    @manifest.write_edit(plan.options.cwd, edit) catch {
      error => raise partial_failure("file update", error, completed)
    }
    completed.push("updated \{edit.path}")
    emit(FileUpdated(edit.path))
  }
  for path in plan.skipped_files {
    emit(FileSkipped(path))
  }
  if plan.options.workspace || plan.options.update {
    let command_args = if plan.options.workspace {
      ["work", "sync"]
    } else {
      ["update"]
    }
    let command_name = if plan.options.workspace {
      "moon work sync"
    } else {
      "moon update"
    }
    @process.run_checked("moon", command_args, plan.options.cwd) catch {
      error => raise partial_failure(command_name, error, completed)
    }
    completed.push(command_name)
    emit(DependenciesUpdated)
  }
  match plan.options.execute {
    Some(command) => {
      @process.run_shell_checked(command, plan.options.cwd) catch {
        error => raise partial_failure("execute hook", error, completed)
      }
      completed.push("execute hook")
      emit(HookExecuted(command))
    }
    None => ()
  }
  run_script("version", plan.scripts.version, plan.options.cwd, emit, completed)
  match (plan.options.commit, plan.commit_message) {
    (Some(commit_options), Some(message)) => {
      let files = if commit_options.all || plan.options.workspace {
        ["."]
      } else {
        plan.edits.map(fn(edit) { edit.path })
      }
      if files.length() > 0 {
        @git.add(files, plan.options.cwd) catch {
          error => raise partial_failure("git add", error, completed)
        }
        completed.push("git add")
      }
      let resolved_options = { ..commit_options, message, }
      @git.commit(resolved_options, plan.options.cwd, plan.options.sign) catch {
        error => raise partial_failure("git commit", error, completed)
      }
      completed.push("git commit")
      emit(GitCommitted)
    }
    _ => ()
  }
  match (plan.options.tag, plan.tag_name) {
    (Some(_), Some(name)) => {
      let resolved_options : @model.TagOptions = { name, }
      @git.tag(resolved_options, plan.options.cwd, plan.options.sign) catch {
        error => raise partial_failure("git tag", error, completed)
      }
      completed.push("git tag")
      emit(GitTagged)
    }
    _ => ()
  }
  run_script(
    "postversion",
    plan.scripts.postversion,
    plan.options.cwd,
    emit,
    completed,
  )
  if plan.options.push &&
    (plan.commit_message is Some(_) || plan.tag_name is Some(_)) {
    if plan.commit_message is Some(_) {
      @git.push_commit(plan.options.cwd) catch {
        error => raise partial_failure("git push", error, completed)
      }
      completed.push("git push")
    }
    match plan.tag_name {
      Some(name) => {
        @git.push_tag(name, plan.options.cwd) catch {
          error => raise partial_failure("git push tag", error, completed)
        }
        completed.push("git push tag")
      }
      None => ()
    }
    emit(GitPushed)
  }
}
