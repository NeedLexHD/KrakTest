import sys

file_path = r'c:\Users\NeedL\Downloads\kraken\KrakenPro\src\components\tabs\LiveTradingTab.tsx'
with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Verify the splitting flags exist uniquely
token_a_start = '      {/* Left Panel: Order Form */}'
token_b_start = '        {/* Center: Chart */}'
token_c_start = '      {/* Right Panel: Positions & Strategies */}'

idx_a = content.find(token_a_start)
idx_b = content.find(token_b_start)
idx_c = content.find(token_c_start)

if idx_a == -1 or idx_b == -1 or idx_c == -1:
    print('Failed to find one of the split tokens.')
    print('idx_a', idx_a, 'idx_b', idx_b, 'idx_c', idx_c)
    sys.exit(1)

part_top = content[:idx_a]
panel_order_form = content[idx_a:idx_b].strip()
panel_chart = content[idx_b:idx_c].strip()

token_c_end = '      </motion.div>\n    </div>\n    </div>\n  );\n}'
idx_c_end = content.find(token_c_end)
if idx_c_end == -1:
    token_c_end = '      </motion.div>\n    </div>'
    idx_c_end = content.rfind(token_c_end)
    if idx_c_end == -1:
        print('Failed to find end of panel c')
        sys.exit(1)

panel_positions = content[idx_c:idx_c_end].strip()
part_bottom = content[idx_c_end:]

panel_positions = panel_positions.replace(
    'className="w-[420px] shrink-0 flex flex-col gap-6"',
    'className="flex gap-6 h-[320px] shrink-0 w-full"'
)
panel_positions = panel_positions.replace(
    '<div className="glass-card p-8 h-[240px] flex flex-col gap-6">',
    '<div className="w-[340px] shrink-0 glass-card p-6 flex flex-col gap-6 h-full">'
)

new_content = f'''{part_top}
        <div className="flex-1 flex flex-col gap-6 min-w-0">
{panel_chart}

{panel_positions}
        </div>

{panel_order_form}
{part_bottom}
'''

new_file_path = r'c:\Users\NeedL\Downloads\kraken\KrakenPro\src\components\tabs\LiveTradingTab2.tsx'
with open(new_file_path, 'w', encoding='utf-8') as f:
    f.write(new_content)

print('Success, wrote to LiveTradingTab2.tsx')
