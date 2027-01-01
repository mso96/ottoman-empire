#!/bin/zsh
# Fetch everything the characters are made from into the work folder (about 1.3 GB, all CC0 / public domain).
set -e
W=${SARAY_WORK:-$HOME/Library/Caches/saray-people}; HERE=${0:A:h}; UA=generic-asset-client/1.0
mkdir -p $W/{dl,fab,tex,bl}; cd $W
F=https://files.makehumancommunity.org
MPFB=c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad
get() { [ -s $1 ] || { curl -sL --fail -A $UA -o $1.part "$2" && mv $1.part $1; } }
get dl/mpfb.zip "https://extensions.blender.org/download/sha256:$MPFB/add-on-mpfb-v2.0.18.zip" &
get dl/system.zip $F/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip &
get dl/beards.zip $F/asset_packs/bodyparts05/bodyparts05_cc0.zip &
get dl/faceunits.zip $F/functional/faceunits01.zip &
wait
echo "$MPFB  dl/mpfb.zip" | shasum -a 256 -c
export BLENDER_USER_RESOURCES=$W/bl
[ -d bl/extensions/user_default/mpfb ] || /Applications/Blender.app/Contents/MacOS/Blender -b --command extension install-file -r user_default --enable dl/mpfb.zip > log_setup.txt 2>&1
DATA=bl/extensions/.user/user_default/mpfb/data; mkdir -p $DATA
for z in system beards faceunits; do unzip -qo dl/$z.zip -d $DATA; done
[ -d venv ] || { uv venv -q venv && uv pip install -q --python venv/bin/python numpy pillow; }
# the Met's Ottoman textiles
for id in 454043 446873 451102 450971 445255 452092 446871; do
  [ -s fab/${id}_hi.jpg ] || get fab/${id}_hi.jpg "$(curl -s -A $UA https://collectionapi.metmuseum.org/public/collection/v1/objects/$id | python3 -c 'import json,sys,urllib.parse; print(urllib.parse.quote(json.load(sys.stdin)["primaryImage"], safe=":/%"))')"
done
venv/bin/python $HERE/fabrics.py fab tex
echo ready: $W
