# Security

Sprigtime is an offline app. It makes no network requests, has no accounts or servers, and keeps all data on the device it runs on.

## Reporting a problem

If you find a security problem, please report it privately rather than in a public issue:

1. Open the repository on GitHub and go to the Security tab.
2. Choose "Report a vulnerability".

Describe what you found, which platform and version it affects, and how to reproduce it. You'll get a reply as soon as possible, and the fix will be credited to you unless you'd rather stay anonymous.

## Supported versions

Only the latest release gets security fixes.

## Checking a download

Every release lists SHA-256 checksums in `SHA256SUMS.txt`. To check a file on Windows:

```powershell
Get-FileHash .\Sprigtime_1.0.1_x64-setup.exe -Algorithm SHA256
```

On Linux or macOS:

```sh
sha256sum Sprigtime_1.0.1_amd64.AppImage    # macOS: shasum -a 256 <file>
```

The result must match the line for that file in `SHA256SUMS.txt`.
