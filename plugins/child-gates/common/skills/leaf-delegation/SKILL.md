---
name: leaf-delegation
description: "Use when a subagent needs helpers of its own, or when a subagent works in a worktree: brokered delegation and leaf worktree rules."
---

# Leaf delegation

A child agent is a leaf. It does its task and reports; it does not launch helpers itself, because child-gates refuses a delegating child.

## Brokered delegation

When a leaf needs a helper (a scout for a lookup, a reviewer for a second opinion), it asks its caller with `contact_supervisor`, `reason: "need_decision"`, and one `DELEGATE <agent>: <task>` line per helper. The caller, or the orchestrator above it, launches the helper and sends the result back in one reply. The leaf then continues with that answer.

## Leaf worktree

- A leaf that writes creates its own worktree for the task (`git worktree add <path> -b <branch>`) and works only there. It never edits the caller's checkout.
- The leaf commits and pushes its branch, and reports the branch and head SHA. It never merges and never lands.
- The caller lands the branch from the home checkout, after review, through the project's landing path.
- One leaf writes per branch. Two leaves on one branch overwrite each other.
