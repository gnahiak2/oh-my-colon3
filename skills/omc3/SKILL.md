---
name: omc3
description: Shared references for the omc3 skills. Not a workflow; do not load it. To pick a workflow, use omc3-setup.
disable-model-invocation: true
user-invocable: false
metadata:
  internal: true
---

# oh-my-colon3 shared references

This folder holds the files that the omc3 skills and the omc3 CLI share. It is not a workflow. The workflows are `omc3-ulw`, `omc3-plan`, `omc3-design`, `omc3-code-review`, and `omc3-setup`; `omc3-setup` says which one to use.

- [delegation.md](references/delegation.md): the :3 Code rules for every skill.
- [roles.md](references/roles.md) and [roles/](references/roles/_generic.md): the roles and their personas.
- [results.md](references/results.md) and [results/](references/results/work.md): the result blocks.
