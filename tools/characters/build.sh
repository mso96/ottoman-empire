#!/bin/zsh
# build.sh <who> [stages...]   stages: body drape dress move (default: all four). Writes public/models/<who>.glb, made light for the page
export WHO=$1 SARAY_WORK=${SARAY_WORK:-$HOME/Library/Caches/saray-people}; shift
export BLENDER_USER_RESOURCES=$SARAY_WORK/bl
HERE=${0:A:h}; cd $SARAY_WORK
[ $# -eq 0 ] && set -- body drape dress move
for s in "$@"; do
  a=($s); [ $s = move ] && a=($HERE/../../public/models/$WHO.glb move)
  /Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 --python $HERE/courtier.py -- $a > log_${WHO}_$s.txt 2>&1 || { echo "FAIL $WHO $s"; grep -E "^>>|Error|File \".*characters" log_${WHO}_$s.txt | tail -6; exit 1; }
done
[[ " $* " != *" move "* ]] || node $HERE/../lighten.mjs $HERE/../../public/models/$WHO.glb || exit 1
echo "ok $WHO $(grep -h '^>> glb' log_${WHO}_move.txt 2>/dev/null)"
