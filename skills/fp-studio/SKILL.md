---
name: fp-studio
description: >-
  Estimate IFPUG unadjusted function points from specifications or source code
  and use the FP Studio CLI to inspect, create or update local estimates and
  export Excel workbooks.
---

# FP Studio

Use the FP Studio CLI for local project and function operations. See the repository README's CLI section for the launcher on the current platform. Start with `fp-studio --help`, then run `fp-studio <group> <command> --help` before a new operation. On Windows invoke the bundled console executable `fp-studio.exe`. On macOS and Linux invoke the bundled `fp-studio-cli` executable directly. On Linux use the deb or extracted AppImage distribution.

1. Run `project list` and identify the intended project by ID. Use `project get --project-id PROJECT_ID` to review its existing functions and totals. Create a project when the task calls for one. Reuse IDs returned by the CLI.
2. Identify the application boundary and count distinct business functions. EI handles data entering the boundary, EO produces derived output, and EQ retrieves data without derivation. ILF is a logical data group maintained by the application, and EIF is a logical data group referenced by it and maintained elsewhere. Count distinct user-recognizable data elements (DET) and referenced logical files (FTR for EI/EO/EQ) or logical record subgroups (RET for ILF/EIF). DET is an integer of at least 1. FTR/RET is an integer of at least 0. Flag counts that the source does not establish and state the assumptions behind estimates.
3. Use `function preview` to check difficulty and FP, then use `function add` or `function edit` as requested. Edits replace all function inputs. Carry forward existing values and notes when the request changes only one field. Before retrying a creation with an uncertain result, list the stored records to avoid duplicates.
4. Run `project get` again and report total UFP, estimated effort and material counting assumptions. Use `project export` when asked for Excel, with an unused `.xlsx` path. The GUI reflects changes to the same local database automatically.

Successful operations return JSON on stdout. Use the exit code and the JSON error on stderr when an operation fails. The CLI uses the stored read-only IFPUG rules and weights. FP Studio counts UFP and estimates effort using project productivity.
