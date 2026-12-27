#!/bin/bash
# make.sh "part:script ..." N : sculpt and lighten parts side by side, then bake in four processes
cd "$(dirname "$0")"; B=${BLENDER:?set BLENDER to blender 5.3 or later}; run(){ $B -b --factory-startup --python-exit-code 1 --python "$@" 2>&1 | grep -E "PART|TOTAL|colour|shade|packed|Error|line "; }
export FIG=${FIG:-geo}; one(){ IFS=: read n s <<< "$1"; { [ "$s" = "-" ] || run $FIG/$s.py -- $n; } && run light.py -- $n; }
i=0; for k in $1; do one $k & i=$((i+1)); [ $((i%5)) = 0 ] && wait; done; wait
[ -n "$2" ] && run bake.py -- pack 64 && { for w in 0 1 2; do run bake.py -- hi $2 $w 3 & done; run bake.py -- ao 768 & wait; python comp.py 3; }
