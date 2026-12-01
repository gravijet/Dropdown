#!/bin/bash
# Keeps dropdown.benjaminberger.at current (dropdown-sync.timer runs it every five minutes, as benj with its gh login):
# - pulls the repo and publishes site/ plus the app's own effects.js to public/
# - mirrors the newest GitHub release to data/: latest.yml, installer and blockmap are what the app's updater
#   reads from /download/, Dropdown-Setup.exe is the website's download button. The installer is only
#   published after its SHA-512 matched latest.yml.
set -euo pipefail
REPO=drhochunendlich/Dropdown
BASE=${DROPDOWN_HOME:-/var/www/dropdown}
cd "$BASE"

git -C repo pull -q --ff-only
mkdir -p public data
rsync -a --delete --exclude effects.js repo/site/ public/
cp repo/src/effects.js public/.effects.js.tmp && mv public/.effects.js.tmp public/effects.js

tag=$(gh release view -R "$REPO" --json tagName -q .tagName)
v=${tag#v}
[[ $v =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "odd release tag: $tag" >&2; exit 1; }
[[ -f data/version && $(cat data/version) == "$v" ]] && exit 0

tmp=$(mktemp -d -p "$BASE" .rel.XXXX)
trap 'rm -rf "$tmp"' EXIT
gh release download "$tag" -R "$REPO" -D "$tmp" -p "Dropdown-Setup-$v.exe" -p "Dropdown-Setup-$v.exe.blockmap" -p latest.yml
want=$(grep -m1 '^sha512:' "$tmp/latest.yml" | awk '{print $2}')
have=$(openssl dgst -sha512 -binary "$tmp/Dropdown-Setup-$v.exe" | base64 -w0)
[[ -n $want && $want == "$have" ]] || { echo "checksum mismatch for $v, keeping the old release" >&2; exit 1; }

# installer first, latest.yml last: the updater never sees a version whose file is not there yet
mv "$tmp/Dropdown-Setup-$v.exe" "$tmp/Dropdown-Setup-$v.exe.blockmap" data/
ln -sfn "Dropdown-Setup-$v.exe" data/Dropdown-Setup.exe
mv "$tmp/latest.yml" data/latest.yml
echo "$v" > data/version
find data -maxdepth 1 -name 'Dropdown-Setup-*' ! -name "Dropdown-Setup-$v.exe*" -delete
echo "release $v published"
