# Macro AI — activation and operation

The sidebar is included in every dashboard section. It answers by executing a validated query over the same merged dataset displayed by the dashboard. It does not delegate arithmetic or observations to the language model. Missing observations stay missing, and sources are shown per observation. “Since when” returns the first matching **observed** period inside the requested interval, not a claim about earlier or uninterrupted periods. Employment and unemployment are different indicators.

The assistant supports historical series, comparisons (up to five named countries), latest data, first threshold matches, extrema, changes and same-period rankings (up to ten displayed). It includes charts, data previews and CSV exports. The permitted external indicators are World Bank WDI: employment-to-population (15+, national estimate), national-estimate unemployment, population, nominal GDP and life expectancy. External queries are made live. This is not a general Internet search; conceptual explanations from the model are labelled and not treated as verified data. Market data use the dashboard's existing providers, including Yahoo Finance.

## Enable the language model (Cloudflare Free)
1. In Cloudflare, select the Free Workers plan, then visit **Workers & Pages** and register a workers.dev subdomain if prompted. Do not enable a paid Workers plan.
2. Create a scoped [Cloudflare API token](https://dash.cloudflare.com/profile/api-tokens) using the **Edit Cloudflare Workers** template, limited to your account. Copy the account ID from Cloudflare. See [Cloudflare GitHub Actions documentation](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).
3. In the GitHub repository's [Actions secrets](https://github.com/lozpastor/Macroeconomic-Dashboard/settings/secrets/actions), create `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Never add these to frontend code or repository files.
4. After the PR is merged, the **Deploy Macro AI (Cloudflare Free)** workflow deploys on relevant changes to main. It can also be run manually from Actions. Inspect the deploy output for the public Worker URL, normally `https://macroeconomic-assistant.<your-subdomain>.workers.dev`. Verify its `/health` endpoint returns `{"ok":true}`.
5. Add the public Worker URL (without /query) as a repository [Actions variable](https://github.com/lozpastor/Macroeconomic-Dashboard/settings/variables/actions) named `MACRO_AI_URL`. Run **Deploy GitHub Pages** manually. The existing daily refresh also consumes this variable.

Alternatively use Cloudflare's own Git integration with the same Worker name, root directory `apps/assistant-worker`, and deployment command `npx wrangler@4 deploy`; choose one deployment method, not both.

Without an endpoint, or if the AI provider becomes unavailable, the sidebar uses a limited direct parser in the browser. No external API or generative model is invoked in this mode. If an external series cannot be returned, it reports unavailability instead of substituting a different metric.

## Quotas, privacy and limitations
- Cloudflare Workers AI on Free currently provides a daily allocation of 10,000 neurons; [see current pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/). The free quota is shared with other Workers AI workloads in the account. The assistant does not upgrade the subscription or use a paid API key.
- Per-IP 4 requests/minute and aggregate 25 requests/minute per Cloudflare location; the latter is not a strict account-wide counter. CORS limits browser origins to the deployed dashboard, not arbitrary non-browser abuse. Cloudflare's Free allocation is the last limit; monitor usage. On exhaustion, direct mode remains available for dashboard data.
- The model sees the question, selected data context and last validated query plan, not the underlying dataset. It generates an allowlisted JSON plan. Do not send sensitive information. No chat history is persisted by the dashboard.
- The Worker only calls the approved World Bank API for external observations. No arbitrary URL or general live web search is allowed.
- Test locally with `npm run test:web`, `npm run build:web`. Tests exercise exact threshold results, source provenance, missing periods, common-period rankings, request limits, origin restriction, invalid plans, and the World Bank adapter using mocked responses. Real model inference requires the account configuration.
