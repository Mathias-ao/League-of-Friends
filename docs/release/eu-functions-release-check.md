# EU staging Functions release check

Run this with the normal settings file after every Functions deployment, including a deployment of one Function, and before reporting a release complete. During a release that pauses uploads, the final check comes after uploads are restored:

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
- every Function started by an event or a schedule lets its trigger start it: its Cloud Run service grants `roles/run.invoker` to `aof-functions-eu`, without a condition
- the replay worker carries the same source revision
- the owner's list of approved processors names the release's processor and has no invalid entry

A permission it cannot read counts as a problem. Run it again before concluding that the permission is missing.

To check saved files instead of the live project, add all three after the settings file: `services.json` (the output of `gcloud run services list`), `processors.json` (the approved list as plain JSON) and `policies.json` (an object with the `gcloud run services get-iam-policy` output of each event or scheduled Function under its lowercase service name).

It does not prove the worker's processor revision. Read that from the built image before shifting traffic.

## A trigger may not start its Function

Firebase does not give `aof-functions-eu` this permission when it creates a new event Function. Every call is then refused with 403, while the Function looks healthy. This happened to 11 Functions in release `a7857e41`. Granting the permission is an IAM change: ask the owner each time, naming the Functions the check lists. After the approval, grant it for each of them and run the check again:

```sh
gcloud run services add-iam-policy-binding <lowercase service name> --project age-of-friends-staging-eu --region europe-west1 --member serviceAccount:aof-functions-eu@age-of-friends-staging-eu.iam.gserviceaccount.com --role roles/run.invoker
```

## Pausing recording uploads

`uploadReplayGzip` or `uploadReplay` receives the original and `processRecordingUpload` processes it. All three read `AOF_NATIVE_PLAYER_UPLOAD`, so pause and restore them together. Only these three carry the pause. All other Functions are deployed once, with the normal settings file.

While uploads are paused, the release check cannot pass with either settings file. Confirm the pause on the three upload Functions directly instead:

```sh
gcloud run services list --project age-of-friends-staging-eu --region europe-west1 --flatten="spec.template.spec.containers[0].env[]" --filter="metadata.name=(uploadreplay uploadreplaygzip processrecordingupload) AND spec.template.spec.containers.env.name=AOF_NATIVE_PLAYER_UPLOAD" --format="table(metadata.name,spec.template.spec.containers[0].env.value,status.latestCreatedRevisionName,status.latestReadyRevisionName)"
```

All three must show `paused`, and for each the latest created revision must also be the latest ready one. Then make sure that no recording is queued or being processed.

After restoring, run the check with the normal settings file. It must say `VERIFIED`. Functions that do not read the setting must match too: the check deliberately does not depend on a hand-kept list of consumers.
