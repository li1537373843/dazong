# Surge Radar Complete · Scriptable

Independent Scriptable implementation for Surge 6.x, adapted from the publicly visible LoonRadar feature set. This is a new implementation, not a copy of Loon's private MCP client.

## Files

- Surge-Radar-Complete.js: one Scriptable script that runs as both an in-app control panel and a Home Screen widget.
- Raw: https://raw.githubusercontent.com/li1537373843/dazong/main/Surge-Radar-Complete.js

## Setup

1. Install Scriptable on the same iPhone as Surge.
2. Open the Raw URL above in Safari, copy the complete JavaScript, create a new Scriptable script named Surge Radar Complete, and paste it.
3. In Surge, enable HTTP API and TLS. The default API address is https://127.0.0.1:6171.
4. Ensure the Surge MITM CA certificate is installed and trusted by iOS. The script deliberately keeps TLS certificate validation enabled.
5. Run the script in Scriptable. Choose 设置 Surge API, enter the X-Key only when asked, and test the connection. The key is stored in iOS Keychain under surge_widget_x_key; the script reuses the existing key when present. The key is never written into this repository.
6. Add a Scriptable widget and select Surge Radar Complete. The script automatically detects the widget family; medium is the recommended first test.

## Included in v1.0.0

- Home Screen widget: outbound mode, traffic counters, current traffic speed, engine memory and uptime, active requests, DNS cache count, policy group selections, per-policy cumulative traffic ranking, recent request.
- In-app overview.
- Policy connectivity tests via POST /v1/policies/test (does not change the selected policy).
- Current-route Cloudflare download/upload test. Explicit confirmation is required; it does not force traffic through a chosen proxy node.
- Public homepage reachability checks for Netflix, Disney+, Spotify, YouTube, Prime Video, ChatGPT, Claude, Gemini, DeepSeek, Grok, Perplexity and Apple.
- Egress IP / region lookup with an explicit privacy confirmation.
- Read-only diagnostics for outbound, policies, requests, DNS cache, modules, scripts, rules, external resources and Prometheus metrics.

## Important boundaries

- Loon's MCP protocol and its 9270 endpoint are not used. This script calls Surge's documented HTTP API.
- Surge's /v1/metrics returns Prometheus text. It exposes engine uptime, memory, active requests, DNS cache and per-interface/per-policy byte counters. Counters reset when the Surge engine restarts.
- /v1/traffic/speed is documented for Surge iOS 6.1.0+; on earlier 6.x builds the widget may show unavailable speed while other metrics continue to work.
- Policy tests are connectivity tests, not a guaranteed millisecond latency API. The exact response is displayed for transparency.
- Speed tests use the currently active Surge routing rules and consume data. They are not per-node throughput tests.
- Service checks test public homepage reachability only; they do not validate account login, subscription entitlement, playback, or service-region availability.
- The IP lookup sends the current egress IP to ipify and ipapi.co only after confirmation.
- The original LoonRadar's advanced rolling traffic attribution, per-node historical accounting, multi-source IP reputation scoring, DNS protocol classification and internal refresh/cache scheduler are not yet feature-identical in this first Surge port. They require additional Surge API evidence and real-device testing; they are not represented as completed.
- The app menu uses native Scriptable Alerts rather than Loon's Scripting navigation UI.

## Security

Never share the X-Key. It grants control over Surge's HTTP API. Keep the API listener local or on a trusted network only. Do not upload credentials, profiles, proxy names or request logs to GitHub.