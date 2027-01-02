import datetime as dt, json, re, subprocess as sp
from pathlib import Path
def call(*a): return sp.check_output(a,text=True).strip()
def get():
 dev=call('/usr/sbin/system_profiler','SPHardwareDataType','SPDisplaysDataType')
 info=[s.strip()for s in dev.splitlines()if re.match(r"^\s*(Model Name|Chip|Total Number of Cores|Memory|Chipset Model|Metal Support|Resolution|UI Looks like):",s)]
 return dict(time=dt.datetime.now(dt.timezone.utc).isoformat(),hardware=info,os=call('sw_vers').splitlines(),node=call('node','-v'),npm=call('npm','-v'),chrome=call('/usr/libexec/PlistBuddy','-c','Print :CFBundleShortVersionString','/Applications/Google Chrome.app/Contents/Info.plist'),thermal=call('/usr/bin/pmset','-g','therm').splitlines(),locked=bool(re.search(r'"CGSSessionScreenIsLocked"=(Yes|true)',call('/usr/sbin/ioreg','-n','Root','-d1'))))
data=get()
print(data)
assert any('Mac mini' in l for l in data['hardware']) and any('Apple M4' in l for l in data['hardware'])
Path('proof/machine.json').write_text(json.dumps(data,indent=2)+'\n')
