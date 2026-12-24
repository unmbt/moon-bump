///|
async fn write_line(text : String) -> Unit noraise {
  @stdio.stdout.text.write("\{text}\n") catch {
    _ => ()
  }
}

///|
fn release_message(plan : @model.ReleasePlan) -> String? {
  if plan.is_noop() {
    None
  } else {
    Some("Released \{plan.new_version}")
  }
}

///|
async fn run_app() -> Unit raise @model.AppError {
  let parsed = match @cli.parse_args() {
    Help(text) => {
      write_line(text)
      return
    }
    Version(text) => {
      write_line(text)
      return
    }
    Parsed(value) => value
  }
  if parsed.workspace_init {
    let args = ["work", "init"]
    for path in parsed.workspace_paths {
      args.push(path)
    }
    let cwd = parsed.raw.cwd.unwrap_or(".")
    @process.run_checked("moon", args, cwd)
    return
  }
  let options = @config.load(parsed.raw, parsed.config_path)
  let context = if options.workspace && options.workspace_select {
    let (overview, member_contexts) = @workflow.inspect_workspace_members(
      options,
    )
    let selected = @cli.prompt_workspace_selection(member_contexts)
    @workflow.apply_workspace_selection(overview, member_contexts, selected)
  } else {
    @workflow.inspect(options)
  }
  if context.options.print_commits && !context.options.quiet {
    @cli.print_commits(context.commits)
  }
  let release = match context.options.release {
    Prompt =>
      if context.options.workspace {
        @cli.prompt_workspace_release(context)
      } else {
        @cli.prompt_release(context)
      }
    value => value
  }
  let context = if context.options.workspace &&
    context.options.workspace_bumps.length() == 0 {
    let bumps = @workflow.resolve_workspace_bumps(context, release)
    { ..context, options: { ..context.options, workspace_bumps: bumps, }, }
  } else {
    context
  }
  let new_version = @workflow.resolve_version(context, release)
  let plan = @workflow.build_plan(context, new_version)
  if !@cli.confirm_plan(plan) {
    raise Aborted
  }
  @workflow.execute(plan, emit=event => {
    @cli.report_progress(event, context.options.quiet)
  })
  if !context.options.quiet {
    match release_message(plan) {
      Some(message) => write_line(message)
      None => ()
    }
  }
}

///|
async fn main {
  let outcome : Result[Unit, @model.AppError] = try {
    run_app()
    Ok(())
  } catch {
    error => Err(error)
  }
  let result : Result[Unit, @model.AppError] = if @async.is_being_cancelled() {
    Err(Aborted)
  } else {
    outcome
  }
  match result {
    Ok(_) => ()
    Err(Aborted) => {
      write_line("Error: Aborted.")
      @env.exit(1)
    }
    Err(error) => {
      write_line("Error: \{error.message()}")
      @env.exit(1)
    }
  }
}
