# C and C++ testing and quality tooling

C and C++ have no language plugin yet. A project researches commands and versions before it adopts a tool here, and follows the install policy in [concerns.md](concerns.md): detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers. Shared tools are in [shared-tools.md](shared-tools.md).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `GoogleTest` | `grep -rli gtest CMakeLists.txt conanfile.txt vcpkg.json` · `CMake FetchContent, conan gtest/1.18.0 or vcpkg install gtest` | every-pr |
| `assertions` | Built-in: GoogleTest `EXPECT_*` and `ASSERT_*` (Catch2: `REQUIRE`, `CHECK`) | Built-in | every-pr |
| `watch` | `watchexec` | `watchexec --version` · `mise use watchexec` | on-demand |
| `property` | `RapidCheck` | `grep -rl rapidcheck CMakeLists.txt conanfile.txt vcpkg.json` · `CMake FetchContent pinned to a commit, or vcpkg install rapidcheck` | every-pr |
| `fuzz` | `libFuzzer` | `clang --version` · `brew install llvm or apt install clang` | bounded-pr |
| `mutation` | `Mull` | `command -v mull-runner-19` · `apt-get install mull-19 (match the major version of your clang)` | diff-pr + scheduled |
| `snapshot` | `ApprovalTests.cpp` | `grep -rl ApprovalTests CMakeLists.txt conanfile.txt vcpkg.json` · `CMake FetchContent, or vcpkg install approvaltests-cpp` | every-pr |
| `concurrency` | Built-in: ThreadSanitizer (`-fsanitize=thread`) | Built-in | scheduled |
| `coverage` | `gcovr` | `gcovr --version` · `uv tool install gcovr` | every-pr |
| `benchmark` | `Google Benchmark` | `grep -rE "benchmark" CMakeLists.txt conanfile.txt vcpkg.json` · `CMake FetchContent, conan benchmark/1.10.0 or vcpkg install benchmark` | on-demand |
| `flaky-order` | Built-in: GoogleTest `--gtest_shuffle`, `--gtest_random_seed` and `--gtest_repeat`, and CTest `--schedule-random` | Built-in | scheduled |
| `integration` | No maintained tool: service containers in CI or a compose file started before the tests; `testcontainers-native` has no release that was verified | - | every-pr |
| `lint` | `clang-tidy` | `clang-tidy --version` · `brew install llvm or apt install clang-tidy` | every-pr |
| `format` | `clang-format` | `clang-format --version` · `brew install clang-format or apt install clang-format` | every-pr |
| `types` | Built-in: compiler warnings (`-Wall -Wextra -Wconversion -Werror`, `/W4 /WX` on MSVC) and `-Wthread-safety` on Clang | Built-in | every-pr |
| `memory-safety` | Built-in: AddressSanitizer and UndefinedBehaviorSanitizer (`-fsanitize=address,undefined`) | Built-in | every-pr |
| `dead-code` | No maintained tool: compiler `-Wunused` warnings and linker `--gc-sections` with `--print-gc-sections` to list unreferenced sections | - | on-demand |
| `unused-deps` | Built-in: CMake `LINK_WHAT_YOU_USE` (runs `ldd -u -r` on Linux) | Built-in | on-demand |
| `api-break` | `libabigail` | `abidiff --version` · `apt install abigail-tools` | every-pr |
| `docs` | `Doxygen` | `doxygen --version` · `brew install doxygen or apt install doxygen` | every-pr |
