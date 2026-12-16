# Irfan Dossani Studio Walkthrough

This repository contains the static walkthrough served at [irfandossani.com](https://irfandossani.com/). The `studio-walkthrough/` directory matches the production files.

## Run locally

From the repository root, start a static server.

```sh
php -S 127.0.0.1:8765
```

Open [the local studio walkthrough](http://127.0.0.1:8765/studio-walkthrough/). The JavaScript, textures, and fonts are included in the repository.

## Update Plesk

Deploy `studio-walkthrough/` to `httpdocs/public/studio-walkthrough/` in the `irfandossani.com` subscription. GitHub pushes and Plesk uploads are separate steps.

Plesk serves the studio at the domain root through this rule in the existing `httpdocs/public/.htaccess` file, after `RewriteEngine On` and before the Laravel front controller rules.

```apache
RewriteCond %{REQUEST_METHOD} ^(?:GET|HEAD)$
RewriteRule ^$ studio-walkthrough/index.html [L]
```

Keep the Laravel routing rules in that file. After uploading an update, check the domain root and the existing project pages.
