# Local AoF design review

Run `.\scripts\review-aof.cmd` from the checkout being assessed on Windows. The launcher prints the exact revision and any local changes, builds the isolated fictional previews, finds a free loopback port and opens the correct scenario selector in the default browser. Leave its terminal open during review.

The review page includes Stage A, the new, developing and mature Chronicles, and the First Inscription welcome through the sealed passage. The established Silver March controls remain available inside their preview. The Phone option sets the embedded viewport to 390 px where the browser has room. Reload or switch scenarios to reset in-memory fixture state.

For a first launch from source, install Node.js 22+ and Git. The launcher installs pinned web dependencies in that checkout when missing. A distributor can create a prebuilt local package with `node scripts/review-aof.mjs --package <new directory>`. Extract the whole package and open `review-aof.cmd` for interactive review on Windows with Node.js. The package needs no Git, registry access or project dependencies at launch. `Screenshots.html`, when included with an assessment, opens without Node or a server.

The preview server binds only to localhost. It serves only the separately built review inputs, skips environment files and denies browser network connections with Content Security Policy. The previews use fictional, memory-only repositories and the existing application components. They do not authenticate with or use hosted AoF, Firebase, or Steam. A screenshot is a visual reference. Interaction, accessibility and owner experience assessment still use the interactive preview.
