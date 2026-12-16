#!/bin/sh
# Publish the checked-out studio subtree from the selected Plesk Git repository.
set -eu

site=${1:?Pass preview or production}
case "$site" in
  preview) checkout='studio-preview.irfandossani.com/github-preview'; webroot='studio-preview.irfandossani.com' ;;
  production) checkout='studio-production-checkout'; webroot='httpdocs/public' ;;
  *) echo 'Unknown studio deployment target' >&2; exit 1 ;;
esac

# Plesk may execute the action inside the subscription's chroot.
if [ -d "/$webroot" ]; then
  subscription=
else
  subscription='/var/www/vhosts/irfandossani.com'
fi
source_dir="$subscription/$checkout/studio-walkthrough"
webroot="$subscription/$webroot"
target="$webroot/studio-walkthrough"
[ -s "$source_dir/index.html" ]
[ -s "$source_dir/walkthrough.js" ]
[ -s "$source_dir/studio-camera.js" ]
[ -s "$source_dir/assets/vendor/three.module.min.js" ]

lock="$webroot/.studio-publish"
mkdir "$lock" || { echo 'Another studio publication is in progress' >&2; exit 1; }
release=
link=
backup=
preview_index=
published=0
cleanup() {
  if [ "$published" -eq 0 ]; then
    if [ -n "$backup" ] && [ -d "$backup" ] && [ ! -e "$target" ]; then
      mv -T "$backup" "$target"
    fi
    if [ -n "$link" ]; then rm -f -- "$link"; fi
    if [ -n "$release" ]; then rm -rf -- "$release"; fi
  fi
  if [ -n "$preview_index" ]; then rm -f -- "$preview_index"; fi
  rmdir "$lock"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

release=$(mktemp -d "$webroot/.studio-release.XXXXXXXX")
link="$release.link"
cp -a "$source_dir/." "$release/"
chmod 755 "$release"
ln -s "${release##*/}" "$link"

if [ "$site" = preview ]; then
  preview_index="$release.preview.html"
  sed 's|<link rel="canonical" href="https://irfandossani.com/">|<meta name="robots" content="noindex, nofollow">|' "$release/index.html" > "$preview_index"
  chmod 644 "$preview_index"
fi

if [ -e "$target" ] && [ ! -L "$target" ]; then
  backup="$release.previous"
  mv -T "$target" "$backup"
fi
mv -Tf "$link" "$target"
published=1
if [ -n "$preview_index" ]; then mv -Tf "$preview_index" "$webroot/index.html"; fi
echo "Published studio $site"
