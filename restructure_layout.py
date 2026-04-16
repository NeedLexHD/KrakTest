import sys

file_path = r'c:\Users\NeedL\Downloads\kraken\KrakenPro\src\components\tabs\LiveTradingTab.tsx'
with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

# I will find the exact return block
start_idx = content.find('  return (')

if start_idx == -1:
    print('Could not find start of return')
    sys.exit(1)

glow_pill_block_start = content.find('<div className=\"flex items-center gap-3\">')
glow_pill_block_end = content.find('<div className=\"flex items-center gap-4\">', glow_pill_block_start) 

if glow_pill_block_start == -1 or glow_pill_block_end == -1:
    print('Could not find glow pill blocks')
    sys.exit(1)

glow_pill_block = content[glow_pill_block_start:glow_pill_block_end]

top_bar_html = f'''      {{/* Top Bar: Asset Selection */}}
      <motion.div 
        initial={{{{ opacity: 0, y: -20 }}}}
        animate={{{{ opacity: 1, y: 0 }}}}
        className="glass-card p-4 flex items-center justify-between z-50 relative shrink-0"
      >
        {glow_pill_block.strip()}
      </motion.div>
'''
top_bar_html = top_bar_html.replace('absolute top-24 left-8 z-50', 'absolute top-full mt-4 left-4 z-50')

center_panel_replacement = '''<div className="flex flex-col gap-1">
                <span className="text-sm font-bold tracking-widest text-slate-400 uppercase">{selectedPair}</span>
                <div className="flex items-center gap-4">'''

content = content[:glow_pill_block_start] + center_panel_replacement + content[glow_pill_block_end + len('<div className="flex items-center gap-4">'):]

top_level_orig = '<div className="flex gap-6 h-full min-h-[600px]">'
top_level_new = f'''<div className="flex flex-col gap-6 h-full min-h-[600px]">
{top_bar_html}
      <div className="flex gap-6 flex-1 h-full min-h-0">'''
content = content.replace(top_level_orig, top_level_new)

end_idx = content.rfind('  );\n}')
content = content[:end_idx] + '      </div>\n' + content[end_idx:]

# Save
with open(file_path, 'w', encoding='utf-8') as f:
    f.write(content)

print('Success')
