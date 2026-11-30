# Security policy

## Supported versions

Only the latest release receives security fixes.

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub private vulnerability reporting](https://github.com/anijackich/ctun/security/advisories/new),
not as a public issue.

Include the ctun version, the OS, the steps to reproduce and the impact you see. Leave real
subscription links, tokens and UUIDs out of the report.

ctun is maintained by volunteers, so reports are handled on a best-effort basis. You will get a
reply once the report has been reviewed, and credit in the advisory if you want it.

## Scope

In scope, for example:

- privilege escalation through the TUN helper (`ctun-helper`, the root LaunchDaemon on macOS);
- access to the local controller API or the mixed port by other local users or apps;
- leaks of subscription links, tokens or credentials into logs, files or network requests;
- traffic or DNS bypassing the tunnel when ctun reports it as covered.

Out of scope:

- vulnerabilities in the mihomo core itself: report them to
  [MetaCubeX/mihomo](https://github.com/MetaCubeX/mihomo/security);
- the app being ad-hoc signed and not notarized: this is a known distribution choice.
