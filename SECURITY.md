# Security

## Private files

The following files can contain credentials or private content and must never be committed:

- `.env`
- `.auth/`
- `output/`
- Playwright browser profiles
- Rendered audio and video

The default `.gitignore` excludes these paths and file types.

## Authenticated websites

The login helper stores browser session state locally. Treat that file like a password. Use a test account when possible and revoke the session if the file is exposed.

Do not place passwords, access tokens, cookies, customer data, or confidential URLs inside a demo scene file.

## Reporting a vulnerability

Open a GitHub security advisory for the repository. Do not post credentials or active session data in a public issue.
