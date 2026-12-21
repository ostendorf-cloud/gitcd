// Copyright 2026 Simon Ostendorf
// SPDX-License-Identifier: Apache-2.0

// check:docs-report: the report of duxt with no error and no warning. `duxt report` exits with 1 on an
// error only and prints a warning (a broken link, a page without a title or description) with
// exit code 0, so this script reads the JSON form and fails on both. Run it from apps/docs after
// the build of `task build:docs`: node scripts/check-report.mjs
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// The command of the layer, which the package manager links into the app as a direct dependency.
const bin = fileURLToPath(new URL('../node_modules/@kirchdev/duxt/bin/duxt.mjs', import.meta.url))

let output
try {
  output = execFileSync(process.execPath, [bin, 'report', '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 << 20,
  })
} catch (error) {
  // The report exits with 1 when the documentation has errors, and still prints them.
  output = error.stdout ?? ''
  if (!output) throw error
}

const report = JSON.parse(output)
const problems = [...report.findings.errors, ...report.findings.warnings]

if (!report.pages || report.pages.length === 0) {
  console.error('check:docs-report: the report has no pages. Build the site first: task build:docs')
  process.exit(1)
}
for (const problem of problems) console.error(`check:docs-report: ${problem}`)
if (problems.length > 0) process.exit(1)
console.log(`check:docs-report: ${report.pages.length} pages, no error, no warning`)
