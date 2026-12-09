# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | Yes |
| < 1.0 | No |

## Reporting a vulnerability

Please **do not** open a public issue. Report it privately through [GitHub's private vulnerability reporting](https://github.com/scoppy9201/mail/security/advisories/new).

Include what is affected (package, REST API, editor or an SDK), the version, steps to reproduce and the impact you expect.

You can expect a first reply within 3 working days. Once the problem is confirmed, a fix is released as a patch version and credited to you in the changelog and advisory, unless you prefer otherwise.

## Scope

Of particular interest:

- HTML or script injection through blocks, merge tags or imported HTML/MJML.
- Server-side request forgery through feed blocks.
- Bypassing the `OMMICOM_API_KEY` check on the REST API.
- Escaping the editor's sandboxed preview.
