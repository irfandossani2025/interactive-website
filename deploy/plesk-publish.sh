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

exec 9>"$webroot/.studio-publish.lock"
flock -n 9
release=$(mktemp -d "$webroot/.studio-release.XXXXXXXX")
link="$release.link"
backup=
published=0
cleanup() {
  if [ "$published" -eq 0 ]; then
    if [ -n "$backup" ] && [ -d "$backup" ] && [ ! -e "$target" ]; then
      mv -T "$backup" "$target"
    fi
    rm -f -- "$link"
    rm -rf -- "$release"
  fi
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

cp -a "$source_dir/." "$release/"
chmod 755 "$release"
ln -s "${release##*/}" "$link"

if [ -e "$target" ] && [ ! -L "$target" ]; then
  backup="$release.previous"
  mv -T "$target" "$backup"
fi
mv -Tf "$link" "$target"
published=1
echo "Published studio $site"
