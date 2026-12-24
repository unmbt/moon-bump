///|
#derive(Debug, Eq)
pub(all) enum ReleaseType {
  Major
  Minor
  Patch
  Premajor
  Preminor
  Prepatch
  Prerelease
  Next
  Conventional
}

///|
pub extend ReleaseType with Debug::{to_repr}

///|
pub extend ReleaseType with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) enum ReleaseSpec {
  Prompt
  Exact(String)
  Bump(ReleaseType)
}

///|
pub extend ReleaseSpec with Debug::{to_repr}

///|
pub extend ReleaseSpec with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) struct WorkspaceBump {
  path : String
  current_version : String
  release : ReleaseSpec
  new_version : String
}

///|
pub extend WorkspaceBump with Debug::{to_repr}

///|
pub extend WorkspaceBump with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) enum TemplateSetting {
  Disabled
  Enabled
  Template(String)
}

///|
pub extend TemplateSetting with Debug::{to_repr}

///|
pub extend TemplateSetting with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) struct CommitOptions {
  message : String
  all : Bool
  no_verify : Bool
}

///|
pub extend CommitOptions with Debug::{to_repr}

///|
pub extend CommitOptions with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) struct TagOptions {
  name : String
}

///|
pub extend TagOptions with Debug::{to_repr}

///|
pub extend TagOptions with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) struct Options {
  release : ReleaseSpec
  preid : String
  commit : CommitOptions?
  tag : TagOptions?
  sign : Bool
  push : Bool
  update : Bool
  all : Bool
  no_git_check : Bool
  confirm : Bool
  files : Array[String]
  files_explicit : Bool
  cwd : String
  ignore_scripts : Bool
  recursive : Bool
  workspace : Bool
  workspace_select : Bool
  workspace_bumps : Array[WorkspaceBump]
  print_commits : Bool
  quiet : Bool
  current_version : String?
  execute : String?
}

///|
pub extend Options with Debug::{to_repr}

///|
pub extend Options with Eq::{equal, not_equal}

///|
pub fn Options::default() -> Options {
  {
    release: Prompt,
    preid: "beta",
    commit: Some({ message: "release: v%s", all: false, no_verify: false, }),
    tag: Some({ name: "v%s", }),
    sign: false,
    push: true,
    update: false,
    all: false,
    no_git_check: false,
    confirm: true,
    files: ["moon.mod"],
    files_explicit: false,
    cwd: ".",
    ignore_scripts: false,
    recursive: false,
    workspace: false,
    workspace_select: false,
    workspace_bumps: [],
    print_commits: true,
    quiet: false,
    current_version: None,
    execute: None,
  }
}

///|
#derive(Debug, Eq)
pub(all) struct RawOptions {
  release : String?
  preid : String?
  commit : TemplateSetting?
  tag : TemplateSetting?
  sign : Bool?
  push : Bool?
  update : Bool?
  all : Bool?
  no_git_check : Bool?
  confirm : Bool?
  no_verify : Bool?
  files : Array[String]?
  cwd : String?
  ignore_scripts : Bool?
  recursive : Bool?
  workspace : Bool?
  workspace_select : Bool?
  print_commits : Bool?
  quiet : Bool?
  current_version : String?
  execute : String?
}

///|
pub extend RawOptions with Debug::{to_repr}

///|
pub extend RawOptions with Eq::{equal, not_equal}

///|
pub fn RawOptions::empty() -> RawOptions {
  {
    release: None,
    preid: None,
    commit: None,
    tag: None,
    sign: None,
    push: None,
    update: None,
    all: None,
    no_git_check: None,
    confirm: None,
    no_verify: None,
    files: None,
    cwd: None,
    ignore_scripts: None,
    recursive: None,
    workspace: None,
    workspace_select: None,
    print_commits: None,
    quiet: None,
    current_version: None,
    execute: None,
  }
}

///|
fn[T] prefer(base : T?, incoming : T?) -> T? {
  match incoming {
    Some(value) => Some(value)
    None => base
  }
}

///|
pub fn RawOptions::merge(
  base : RawOptions,
  incoming : RawOptions,
) -> RawOptions {
  {
    release: prefer(base.release, incoming.release),
    preid: prefer(base.preid, incoming.preid),
    commit: prefer(base.commit, incoming.commit),
    tag: prefer(base.tag, incoming.tag),
    sign: prefer(base.sign, incoming.sign),
    push: prefer(base.push, incoming.push),
    update: prefer(base.update, incoming.update),
    all: prefer(base.all, incoming.all),
    no_git_check: prefer(base.no_git_check, incoming.no_git_check),
    confirm: prefer(base.confirm, incoming.confirm),
    no_verify: prefer(base.no_verify, incoming.no_verify),
    files: prefer(base.files, incoming.files),
    cwd: prefer(base.cwd, incoming.cwd),
    ignore_scripts: prefer(base.ignore_scripts, incoming.ignore_scripts),
    recursive: prefer(base.recursive, incoming.recursive),
    workspace: prefer(base.workspace, incoming.workspace),
    workspace_select: prefer(base.workspace_select, incoming.workspace_select),
    print_commits: prefer(base.print_commits, incoming.print_commits),
    quiet: prefer(base.quiet, incoming.quiet),
    current_version: prefer(base.current_version, incoming.current_version),
    execute: prefer(base.execute, incoming.execute),
  }
}

///|
#derive(Debug, Eq)
pub(all) struct Commit {
  hash : String
  type_ : String
  scope : String
  description : String
  is_breaking : Bool
}

///|
pub extend Commit with Debug::{to_repr}

///|
pub extend Commit with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) struct LifecycleScripts {
  preversion : String?
  version : String?
  postversion : String?
}

///|
pub extend LifecycleScripts with Debug::{to_repr}

///|
pub extend LifecycleScripts with Eq::{equal, not_equal}

///|
pub fn LifecycleScripts::empty() -> LifecycleScripts {
  { preversion: None, version: None, postversion: None, }
}

///|
pub fn LifecycleScripts::is_empty(self : LifecycleScripts) -> Bool {
  self.preversion is None && self.version is None && self.postversion is None
}

///|
pub fn find_workspace_bump(
  bumps : Array[WorkspaceBump],
  path : String,
) -> WorkspaceBump? {
  for bump in bumps {
    if bump.path == path {
      return Some(bump)
    }
  }
  None
}

///|
#derive(Debug, Eq)
pub(all) struct FileEdit {
  path : String
  content : String
}

///|
pub extend FileEdit with Debug::{to_repr}

///|
pub extend FileEdit with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) struct ReleaseContext {
  options : Options
  files : Array[String]
  current_version : String
  commits : Array[Commit]
  scripts : LifecycleScripts
}

///|
pub extend ReleaseContext with Debug::{to_repr}

///|
pub extend ReleaseContext with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) struct ReleasePlan {
  options : Options
  current_version : String
  new_version : String
  edits : Array[FileEdit]
  skipped_files : Array[String]
  commit_message : String?
  tag_name : String?
  scripts : LifecycleScripts
}

///|
pub extend ReleasePlan with Debug::{to_repr}

///|
pub extend ReleasePlan with Eq::{equal, not_equal}

///|
pub fn ReleasePlan::is_noop(self : ReleasePlan) -> Bool {
  if self.edits.length() > 0 {
    return false
  }
  if self.options.workspace_bumps.length() > 0 &&
    self.new_version == "workspace" {
    return true
  }
  self.commit_message is None &&
  self.tag_name is None &&
  !self.options.push &&
  !self.options.update &&
  self.options.execute is None &&
  self.scripts.is_empty()
}

///|
#derive(Debug, Eq)
pub(all) enum ProgressEvent {
  FileUpdated(String)
  FileSkipped(String)
  ScriptStarted(String, String)
  DependenciesUpdated
  HookExecuted(String)
  GitCommitted
  GitTagged
  GitPushed
}

///|
pub extend ProgressEvent with Debug::{to_repr}

///|
pub extend ProgressEvent with Eq::{equal, not_equal}
