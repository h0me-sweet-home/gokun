# Facebook feed userscripts

The four userscripts work together to create a compact Facebook home feed.

## Install on a new machine

1. Install [Tampermonkey for Firefox](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/).
2. Download `facebook-feed-tampermonkey.zip` from this repository.
3. Open the Tampermonkey dashboard, select **Utilities**, and choose the ZIP file under **Import from file**. If Utilities is hidden, change **Config mode** in Settings to Beginner or Advanced.
4. Review the four scripts in the import screen and confirm the import. Reload Facebook.

The ZIP contains the scripts only, so it does not replace other Tampermonkey settings. Importing scripts still requires confirmation in Tampermonkey.

## Rebuild the ZIP after editing scripts

Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\build-import.ps1` from PowerShell in the repository directory. This uses a process-only execution policy so the builder can run on Windows installations that block local scripts. The command validates the userscript metadata and regenerates the ZIP from the four files. Commit the updated ZIP alongside script changes so new installations receive the latest versions. The scripts are snapshots and do not automatically update from this repository.
