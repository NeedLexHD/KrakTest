import sys

file_path = r'c:\Users\NeedL\Downloads\kraken\KrakenPro\src\components\tabs\LiveTradingTab.tsx'
layout_path = r'c:\Users\NeedL\Downloads\kraken\KrakenPro\src\components\tabs\layout_top.tsx'

with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

with open(layout_path, 'r', encoding='utf-8') as f:
    layout = f.read()

start_marker = '  return ('
end_marker = '<div className="flex gap-6 text-right">'

start_idx = content.find(start_marker)
end_idx = content.find(end_marker)

if start_idx == -1 or end_idx == -1:
    print('Failed to find markers')
    print('Start:', start_idx, 'End:', end_idx)
    sys.exit(1)

content = content[:start_idx] + layout + '\n          ' + content[end_idx:]

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(content)

print('Success')
