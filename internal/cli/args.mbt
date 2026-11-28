///|
#derive(Debug, Eq)
pub(all) struct ParsedArgs {
  raw : @model.RawOptions
  config_path : String?
  workspace_init : Bool
  workspace_paths : Array[String]
}

///|
pub extend ParsedArgs with Debug::{to_repr}

///|
pub extend ParsedArgs with Eq::{equal, not_equal}

///|
#derive(Debug, Eq)
pub(all) enum CliParseOutcome {
  Help(String)
  Version(String)
  Parsed(ParsedArgs)
}

///|
pub extend CliParseOutcome with Debug::{to_repr}

///|
pub extend CliParseOutcome with Eq::{equal, not_equal}

///|
fn opt_bool(ctx : @cac.Context, key : String) -> Bool? {
  match ctx.get(key) {
    Some(True) => Some(true)
    Some(False) => Some(false)
    _ => None
  }
}

///|
fn opt_inverted_bool(ctx : @cac.Context, key : String) -> Bool? {
  opt_bool(ctx, key).map(fn(value) { !value })
}

///|
fn build_cli() -> @cac.CAC {
  let cli = @cac.new(name="moon-bump")
  cli
  .option("-a, --all", "Include all changed files")
  .option(
    "--git-check", "Require a clean Git working tree (use --no-git-check to skip)",
  )
  .option("--sign", "Sign the commit and tag")
  .option(
    "--update", "Run moon update after changing files (use --no-update to skip)",
  )
  .option(
    "-p, --push", "Push the commit and release tag (use --no-push to skip)",
  )
  .option("-y, --yes", "Skip confirmation")
  .option("-r, --recursive", "Find moon.mod files recursively")
  .option(
    "--select", "Interactively select workspace members and release types",
  )
  .option("--verify", "Run Git verification hooks (use --no-verify to skip)")
  .option("--ignore-scripts", "Ignore lifecycle scripts")
  .option("-q, --quiet", "Suppress progress output")
  .option(
    "--print-commits", "Print commits since the latest tag (use --no-print-commits to skip)",
  )
  .option(
    "-c, --commit <template>",
    "Commit message template",
    option_type=String,
  )
  .option("--no-commit", "Do not create a commit", negate=false)
  .option("-t, --tag <template>", "Tag name template", option_type=String)
  .option("--no-tag", "Do not create a tag", negate=false)
  .option("--preid <id>", "Prerelease identifier", option_type=String)
  .option(
    "--current-version <version>",
    "Override current version",
    option_type=String,
  )
  .option("--cwd <dir>", "Working directory", option_type=String)
  .option(
    "-x, --execute <cmd>",
    "Command to run after file updates",
    option_type=String,
  )
  .option(
    "--release <spec>",
    "Release type or exact version",
    option_type=String,
  )
  .option(
    "--configFilePath <path>",
    "Explicit JSON configuration path",
    option_type=String,
  )
  .option(
    "--config <path>",
    "Explicit JSON configuration path",
    option_type=String,
  )
  |> ignore

  cli
  .command(
    "[...files]",
    description="Reliable version releases for MoonBit projects",
  )
  .example(
    "  $ moon-bump\n  $ moon-bump patch\n  $ moon-bump minor --no-push\n  $ moon-bump patch moon.mod README.md",
  )
  |> ignore

  cli
  .command(
    "work [...files]",
    description="Bump MoonBit workspace members defined in moon.work",
  )
  .example(
    "  $ moon-bump work\n  $ moon-bump work patch\n  $ moon-bump work patch packages/a\n  $ moon-bump work --select\n  $ moon-bump work init [paths...]",
  )
  |> ignore

  cli.help().version(VERSION, custom_flags="-V, --version") |> ignore
  cli
}

///|
pub fn parse_argv(
  values : Array[String],
) -> Result[CliParseOutcome, @model.AppError] {
  if values is ["work", "init", .. rest] {
    return Ok(
      Parsed({
        raw: @model.RawOptions::empty(),
        config_path: None,
        workspace_init: true,
        workspace_paths: rest.to_owned(),
      }),
    )
  }
  let cli = build_cli()
  let outcome = cli.parse(argv=values, run=false) catch {
    error => return Err(InvalidArgument("failed to parse arguments: \{error}"))
  }
  match outcome {
    Help(text) => Ok(Help(text))
    Version(_) => Ok(Version(VERSION))
    Matched(ctx) => {
      let workspace = ctx.command_name == "work"
      let positional = ctx.args.copy()
      let positional_release = match positional {
        [first, ..] if @model.is_release_input(first) => {
          ignore(positional.remove(0))
          Some(first)
        }
        _ => None
      }
      let release = match ctx.string("release") {
        Some(value) => Some(value)
        None => positional_release
      }
      let commit : @model.TemplateSetting? = if opt_bool(ctx, "noCommit") ==
        Some(true) {
        Some(Disabled)
      } else {
        ctx.string("commit").map(fn(value) { Template(value) })
      }
      let tag : @model.TemplateSetting? = if opt_bool(ctx, "noTag") ==
        Some(true) {
        Some(Disabled)
      } else {
        ctx.string("tag").map(fn(value) { Template(value) })
      }
      let raw : @model.RawOptions = {
        release,
        preid: ctx.string("preid"),
        commit,
        tag,
        sign: opt_bool(ctx, "sign"),
        push: opt_bool(ctx, "push"),
        update: opt_bool(ctx, "update"),
        all: opt_bool(ctx, "all"),
        no_git_check: opt_inverted_bool(ctx, "gitCheck"),
        confirm: opt_inverted_bool(ctx, "yes"),
        no_verify: opt_inverted_bool(ctx, "verify"),
        files: if positional.length() > 0 {
          Some(positional)
        } else {
          None
        },
        cwd: ctx.string("cwd"),
        ignore_scripts: opt_bool(ctx, "ignoreScripts"),
        recursive: opt_bool(ctx, "recursive"),
        workspace: if workspace {
          Some(true)
        } else {
          None
        },
        workspace_select: opt_bool(ctx, "select"),
        print_commits: opt_bool(ctx, "printCommits"),
        quiet: opt_bool(ctx, "quiet"),
        current_version: ctx.string("currentVersion"),
        execute: ctx.string("execute"),
      }
      let config_path = match ctx.string("config") {
        Some(value) => Some(value)
        None => ctx.string("configFilePath")
      }
      Ok(
        Parsed({ raw, config_path, workspace_init: false, workspace_paths: [], }),
      )
    }
  }
}

///|
pub fn parse_args() -> Result[CliParseOutcome, @model.AppError] {
  let argv = @env.args()
  parse_argv(if argv.length() > 1 { argv[1:].to_owned() } else { [] })
}
