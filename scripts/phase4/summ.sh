#!/bin/zsh
# summ.sh <evidence dir> <platform> [exports dir]   checks every export of one platform; one line each
# (exports dir defaults to <evidence dir>/exports/<platform>)
D=$1; P=$2; SRC=${3:-$1/exports/$2}; HERE=${0:A:h}
for f in $SRC/*.mp4; do
  b=$(basename $f .mp4); c=${b%-*-*}
  python3 -I $HERE/check.py export $D $c $f --json $D/logs/$P-$b.json 2>&1 | python3 -I -c "
import sys,json
lines=sys.stdin.read().splitlines()
try:
  h=json.loads(lines[0]); v=json.loads(lines[1][6:]); a=json.loads(lines[2][6:])
except Exception as e:
  print('$b', 'CHECK FAILED', lines[:3]); sys.exit()
bad=[k for k,x in h['verdict'].items() if not x]
st={k:(a[k]['mean_ms'],a[k]['max_ms'],a[k].get('drift_ms')) for k in ('beep','music','sfx') if k in a}
print(h['file'].ljust(26), str(h['frames'])+'/'+str(h['expected_frames']), 'exact',str(v['exact'])+'/'+str(v['checked']),'grace',v['exact_with_2ms_grace'],'unread',v['unreadable'],'off',v['off_by'], 'uneven',h.get('uneven_frames'),'| snd',str(a['found'])+'/'+str(a['wanted']),'miss',a['missing_count'],'extra',a['extra_count'], st, '|', 'PASS' if not bad else 'FAIL '+','.join(bad))
"
done
