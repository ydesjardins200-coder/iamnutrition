# I AM NUTRITION · Working together

Read CLAUDE.md for the project conventions and DESIGN_SYSTEM.md for UI guidance. Keep CLAUDE.md intact. Check active PRs and the current base before editing shared files.

- Use a focused feature branch and a PR. Coordinate overlapping work through the PR. Keep production deploys and merges for Yan's approval.
- For every completed project request, give Yan a short message he can paste into Claude. Include the branch or PR, scope, checks, outstanding risks and the next review task. Never assume the other assistant has read the chat.
- For each change, include screenshots for inspection. For user-facing changes show the affected states before and after at 390 and 1440 CSS pixels. For code or docs with no screen change, show the relevant diff or test output. Use synthetic inputs, exclude secrets and real personal data, and describe any mocks. Share captures with Yan outside the production bundle.
- Include reproducible test steps and say which checks actually ran. Distinguish local previews from production. Run the checks relevant to the change. See .github/workflows/ci.yml for the full suite.
- Keep profile answers and health details out of URLs, logs and marketing events. Preserve the API nutrition engine, its browser mirror and Excel parity tests.
