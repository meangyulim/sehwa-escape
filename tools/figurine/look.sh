#!/bin/bash
# look.sh out parts views... : each group of views renders in its own process
cd "$(dirname "$0")"; o=$1; p=$2; shift 2; i=0
for g in "$@"; do ( "${BLENDER:?set BLENDER to blender 5.3 or later}" -b --factory-startup --python-exit-code 1 --python view.py -- "$o$i.png" "$p" "$g" 2>&1 | grep -E "Error|line " ) & i=$((i+1)); [ $((i%2)) = 0 ] && wait; done; wait
python - "$o" "$@" <<'PY'
import sys; from PIL import Image
o, g = sys.argv[1], sys.argv[2:]; ims = [Image.open(f'{o}{i}-{j}.png').convert('RGB') for i, s in enumerate(g) for j in range(len(s.split(',')))]; w, h = ims[0].size
s = Image.new('RGB', (w*len(ims), h)); [s.paste(m, (i*w, 0)) for i, m in enumerate(ims)]; s.thumbnail((2000, 2000)); s.save(o+'.png')
PY
