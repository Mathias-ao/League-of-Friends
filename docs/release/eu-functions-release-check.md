# EU staging Functions release check

Run this after every Functions deployment, including a deployment of one Function, and before reporting a release complete or uploads restored:

```sh
cd functions
npm run build
node scripts/verify-release-settings.mjs <prepared settings file>
```

Build from the released source. The check is read-only, pinned to `age-of-friends-staging-eu`, and never prints setting values. It fails unless:

- every Function in the build is live, and no other service is
- every Function carries every prepared setting, and no unprepared `AOF_` setting
- every declared secret is bound
- every latest change has taken effect, and its revision is ready and serves 100% of traffic
- the replay worker carries the same source revision
- the owner's list of approved processors names the release's processor and has no invalid entry

It does not prove the worker's processor revision. Read that from the built image before shifting traffic.

## Pausing recording uploads

`uploadReplayGzip` or `uploadReplay` receives the original and `processRecordingUpload` processes it. All three read `AOF_NATIVE_PLAYER_UPLOAD`, so pause and restore them together. While paused, run the check with the paused settings file. After restoring, it must pass with the normal file.

Functions that do not read the setting must match too. The check deliberately does not depend on a hand-kept list of consumers.
