///|
fn release_plan(
  new_version : String,
  edits : Array[@model.FileEdit],
  commit_message~ : String? = Some("release: v\{new_version}"),
  tag_name~ : String? = Some("v\{new_version}"),
  push~ : Bool = true,
) -> @model.ReleasePlan {
  {
    options: {
      ..@model.Options::default(),
      commit: commit_message.map(fn(message) {
        { message, all: false, no_verify: false, }
      }),
      tag: tag_name.map(fn(name) { { name, } }),
      push,
    },
    current_version: "1.0.0",
    new_version,
    edits,
    skipped_files: [],
    commit_message,
    tag_name,
    scripts: @model.LifecycleScripts::empty(),
  }
}

///|
test "release_message handles true no-ops, as-is releases, and version bumps" {
  assert_eq(
    release_message(
      release_plan("1.0.0", [], commit_message=None, tag_name=None, push=false),
    ),
    None,
  )
  assert_eq(release_message(release_plan("1.0.0", [])), Some("Released 1.0.0"))
  assert_eq(
    release_message(
      release_plan("1.0.1", [{ path: "moon.mod", content: "version = 1.0.1", }]),
    ),
    Some("Released 1.0.1"),
  )
}
