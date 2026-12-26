#!/bin/bash
# Packs plugin/*.luau into Roshift.rbxm. Set PACK to the packer program first
set -e
cd "$(dirname "$0")"
python3 - <<'P'
import os, xml.sax.saxutils as x
kids=''
for f in sorted(os.listdir('plugin')):
    n=f.split('.')[0]; c='Script' if '.server.' in f else 'ModuleScript'
    s=open('plugin/'+f).read().replace(']]>',']]]]><![CDATA[>')
    kids+=f'<Item class="{c}" referent="R{n}"><Properties><string name="Name">{n}</string><ProtectedString name="Source"><![CDATA[{s}]]></ProtectedString></Properties></Item>'
open('/tmp/roshift.rbxmx','w').write(f'<roblox version="4"><Item class="Folder" referent="R0"><Properties><string name="Name">Roshift</string></Properties>{kids}</Item></roblox>')
P
"${PACK:?Set PACK to the packer program}" /tmp/roshift.rbxmx Roshift.rbxm
rm /tmp/roshift.rbxmx
