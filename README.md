# Irfan Dossani Studio Walkthrough

This repository contains the static walkthrough served at [irfandossani.com](https://irfandossani.com/). The `studio-walkthrough/` directory matches the production files.

## Run locally

From the repository root, start a static server.

```sh
php -S 127.0.0.1:8765
```

Open [the local studio walkthrough](http://127.0.0.1:8765/studio-walkthrough/). The JavaScript, textures, and fonts are included in the repository.

## Preview and production

Push updates to `main`. The GitHub push webhook tells Plesk to pull and publish that branch at [the studio preview](https://studio-preview.irfandossani.com/). Check the preview repository's deployed commit in Plesk before reviewing the site.

### Release the approved commit

Advance `production` to the exact commit reviewed on preview. Use the full approved commit SHA so a newer push to `main` cannot be included by accident.

```sh
git fetch origin main production
git merge-base --is-ancestor APPROVED_SHA origin/main &&
  git push origin APPROVED_SHA:refs/heads/production
```

In Plesk, open **irfandossani.com → Git → interactive-website-production.git**. Choose **Pull now**, confirm the commit shown on the `production` branch, then choose **Deploy now**. Production uses manual deployment. The existing Laravel repository is a separate entry.

The publication script copies the checked-out studio subtree into a release directory and switches the `studio-walkthrough` path after the copy completes. The production checkout is outside the public directory. The existing homepage rewrite and Laravel routes live in `httpdocs/public/.htaccess`.

After deployment, check the [live walkthrough](https://irfandossani.com/) and an existing [Laravel project page](https://irfandossani.com/projects/arabian-dreams-tours).
