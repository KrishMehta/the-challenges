# Deployment and Rollback

[The Challenges](https://krishvmehta.com/the-challenges) runs in its own Vercel project. The domain project forwards the game and its asset directory. Both repositories use `main`. The public page requires no account. The GitHub game repository is private.

| Owner | Repository | Vercel project |
| --- | --- | --- |
| Game | [KrishMehta/the-challenges](https://github.com/KrishMehta/the-challenges) | [krishvmehta-the-challenges](https://vercel.com/krishs-projects-cacf4ecf/krishvmehta-the-challenges/deployments) |
| Domain | [KrishMehta/krishvmehta.com](https://github.com/KrishMehta/krishvmehta.com) | [krishvmehta-com](https://vercel.com/krishs-projects-cacf4ecf/krishvmehta-com/deployments) |

## Game Release

Check the Git remote, branch and Vercel team `krishs-projects-cacf4ecf`. The game project ID is `prj_PJzeNc0Zc2VmDbl9t6nG8HHT9Ct5`. Keep the apex and `www` on the domain project.

Use Node.js 24. Run the checks from the game directory. [vercel.json](../vercel.json) selects the `dist/` output.

```sh
npm ci --no-fund --no-audit
npm run build:production
node scripts/release-check.mjs
node scripts/check-startup.mjs
node scripts/check-graphics.mjs --all
node scripts/check-resources.mjs
node scripts/play-campaign.mjs --review
node scripts/play-campaign.mjs --risk
```

Commit the tested files and push to `origin main`. Check that the production deployment for that Git SHA reaches `READY` and owns the stable alias. For an initial deployment, select the verified private repository, `main` and the exact tested SHA as the production source.

Test the stable alias before adding any routing. The release check compares actual response bodies against the local production build.

```sh
node scripts/release-check.mjs https://krishvmehta-the-challenges.vercel.app/the-challenges
node scripts/play-sparring.mjs https://krishvmehta-the-challenges.vercel.app/the-challenges
```

Existing routes follow the stable alias automatically. Check the public URL after each update.

```sh
node scripts/release-check.mjs https://krishvmehta.com/the-challenges
node scripts/play-campaign.mjs https://krishvmehta.com/the-challenges --review --sound
node scripts/play-inputs.mjs https://krishvmehta.com/the-challenges
```

## Routing Changes

Keep the game unlisted. These internal rewrites precede the portfolio fallback in the domain repository.

| Request | Destination on `https://krishvmehta-the-challenges.vercel.app` |
| --- | --- |
| `/the-challenges` | `/the-challenges` |
| `/the-challenges/` | `/the-challenges` |
| `/assets/the-challenges/:path*` | `/assets/the-challenges/:path*` |

Apply `X-Robots-Tag: noindex, nofollow, noarchive` to both paths and all game files. Keep the matching `robots` and `googlebot` meta tags in the page. Only fingerprinted files under `build/` receive the one-year immutable cache policy. Leave the homepage, navigation, sitemap and public listings unchanged.

Capture a baseline in the domain checkout before changing routing. Its local integration build uses the current `personal-portfolio/dist` and `the-gauntlet/dist` in sibling directories. Use a separate working copy if a release is in progress.

```sh
npm ci
npm test
npm run build:local
node scripts/site-check.mjs baseline dist
node scripts/check-appearance.mjs before
```

After editing the routes, update the routing tests. Run `npm run build` in a separate copy because the production build replaces `dist/` with only `robots.txt` and `sitemap.xml`. Preserve the matching combined build and baseline files in `.work/` for the comparison. If a concurrent release changes the baseline, repeat the checks against its new head. Commit only the routing changes and tests in the domain repository.

When the domain release is ready, compare with the saved baseline.

```sh
npm test
node scripts/site-check.mjs post dist
node scripts/check-appearance.mjs verify dist
```

Repeat the game release check for the public URL. Confirm the homepage link set. Start and pause The Parapet, War Games, The Gauntlet and Squad Battle. Refresh The Challenges on its exact public path and confirm it restores the last checkpoint.

## Rollback

For a game regression, restore the last verified production deployment in the game project or redeploy its Git SHA. The last verified version before the graphics update was `c148186` (deployment `dpl_BM2XY5sB9vttykwS9QDff15YNHZ4`). The first verified release was `432b0d2` (deployment `dpl_GaGprjcwYxRe63GmVY8i29Jqu7Wb`). Follow with a focused revert or fix on `main`. Rebuild the restored version locally and compare the stable alias and public URL with it.

To remove the public route, revert the routing commit in the domain repository. Review any conflicts against newer changes. Preserve the other games, headers and portfolio fallback.

```sh
git revert 7b46c0a
npm test
git show --stat HEAD
git push origin main
```

After rollback, repeat the homepage comparison and verify the three forwards are absent. Check that the portfolio and existing games still load. Removing the rewrites leaves the standalone origin online. Keep domain assignments in place.
