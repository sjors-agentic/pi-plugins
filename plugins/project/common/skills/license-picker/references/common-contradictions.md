# Common Contradictions in License Selection

When stated goals conflict, surface it: "you want X and Y, but they pull in opposite
directions. Which matters more?"

## 1. "I want reciprocity" + "I want zero adoption friction"

Copyleft is friction. Even MPL's mild friction (one `deny.toml` line) is nonzero.
Ask: "Are there drop-in alternatives to your project?" No: MPL friction is effectively
zero. Yes: friction costs adoption, so choose which you value more.

## 2. "Not too strong copyleft" + "forks should stay open"

File-level copyleft (MPL) has a new-file loophole: forks can add closed features in new
files. Only GPL/AGPL prevent that. Ask: "Would it bother you if someone forked your app and
kept their added files closed, or is it enough that your original code stays open?" First
answer: GPL. Second: MPL.

## 3. "I want contributions back" + "no CLA friction"

Dual-licensing needs relicensing rights to every contribution. A CLA or copyright
assignment secures them up front; otherwise you need each contributor's later consent or a
rewrite. Ask: "Is dual commercial licensing a real possibility or hypothetical?"
Hypothetical: drop the CLA and accept consent or rewrites later. Real: CLA friction is the
price.

## 4. "I want AGPL protection" + "corporate devs should use this"

Many corporations ban AGPL even for tools they only run. Ask: "Would corporate devs use it
at work?" Yes: GPL is the better tradeoff (running a GPL binary carries no obligations).
At home only: AGPL is free.

## 5. "Match ecosystem norms" + "I want copyleft"

Most ecosystems (Rust, npm, Go) are mostly MIT/Apache; copyleft is tolerated, not
standard. Ask: "Is blending in more important than your reciprocity principle?"

## 6. "Apache should be sufficient" + earlier reciprocity values

Apache gives no reciprocity. Push back: "You said X bothers you, and Apache permits
exactly X. Either the principle is softer than stated, or the license doesn't match your
values. Which is it?"
