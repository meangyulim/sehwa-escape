#!/bin/bash
# FIG=chem sculpt.sh part:script ... : sculpt only, side by side (at most five)
cd "$(dirname "$0")"; B=${BLENDER:?set BLENDER to blender 5.3 or later}; i=0
for k in "$@"; do IFS=: read n s <<< "$k"; ( $B -b --factory-startup --python-exit-code 1 --python $FIG/$s.py -- $n 2>&1 | grep -E "PART|Error|line " ) & i=$((i+1)); [ $((i%5)) = 0 ] && wait; done; wait
