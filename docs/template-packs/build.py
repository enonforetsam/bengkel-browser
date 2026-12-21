"""Build the offline pack library from the Bengkel workshop with native kit support."""
import base64, json, re, subprocess, sys
from pathlib import Path
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
read = lambda f: (HERE/f).read_text(encoding='utf-8')
raw = Path(sys.argv[1]).read_text(encoding='utf-8') if len(sys.argv)>1 else read('../workshop-architecture.html')
out = Path(sys.argv[2]) if len(sys.argv)>2 else HERE.parent / 'template-packs.html'
packs = json.loads(read('learning.json')) | json.loads(read('business.json'))
keys = 'student teacher tutor builder shop small entrepreneur freelance'.split()
data = {k:packs[k] for k in keys}
scenes = subprocess.check_output(['node',str(HERE/'dither.cjs')], text=True)
# Both standalone packs and the workshop use local stills, with no runtime requests.
for name,source in [('pond', HERE/'pond.webp'), ('lake', HERE/'lake-night.webp')]:
    image = base64.b64encode(source.read_bytes()).decode('ascii')
    scenes += f':root{{--bk-{name}:url("data:image/webp;base64,{image}")}}\n'
art = json.loads(read('art.json'))
dumps = lambda value: json.dumps(value,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
for k,pack in data.items():
    assert k in art and len(pack['templates'])==6
    assert all(len(t['steps'])==3 and 4<=len(t['fields'])<=6 for t in pack['templates'])
    assert k+':'+json.dumps([t['module'] for t in pack['templates']],separators=(',',':')).replace('"',"'") in raw
    assert len(re.findall('(<script|<foreignObject|javascript:|\\son\\w+=|href=)',art[k],re.I))==0

# Embed only trusted, self-contained artwork from the emoji release. The
# standalone workshops must work without the hosted gallery or a network.
def badge_catalog():
    result = []
    with ZipFile(HERE.parent / 'emoji-packs/release/Bengkel-Emojis.zip') as archive:
        for item in json.loads(archive.read('manifest.json')):
            style, key = item['style'], item['id']
            if style not in ('professional','fun','pixel','plain') or not re.fullmatch('[a-z-]+',key):
                raise ValueError('Unexpected badge key')
            svg = archive.read(item['svg']).decode('utf-8').strip()
            if not svg.startswith('<svg ') or '</script' in svg.lower():
                raise ValueError('Unexpected badge artwork')
            result.append(dict(key=style+':'+key, style=style, name=item['name'], pack=item['pack'],
                               search=' '.join([key,item['name'],item['pack'],item['tags']]).lower(),svg=svg))
    if len({item['key'] for item in result})!=len(result):
        raise ValueError('Duplicate command centre emoji')
    return result

badges = dumps(badge_catalog())

def build(raw, entry):
    page = raw
    def patch(old, new):
        nonlocal page
        if page.count(old)!=1: raise ValueError('Check workshop hook '+repr(old[:80]))
        page=page.replace(old,new)
    # Inline the same pre-paint code as the browser planner, including in offline exports.
    boot=read('../../web/theme.js')
    appearance=read('../../web/appearance.css')
    if '</script' in boot.lower() or '</style' in appearance.lower():
        raise ValueError('Unexpected embedded markup in the theme assets')
    start,end='<!-- appearance-start -->','<!-- appearance-end -->'
    embedded=start+'\n<script>\n'+boot+'</script>\n<style>\n'+appearance+'</style>\n'+end
    if start in page:
        patch(page[page.index(start):page.index(end)+len(end)],embedded)
    else:
        patch('</head>',embedded+'\n</head>')
    # A workshop already carrying these hooks only needs its embedded assets refreshed.
    widget_files=('student','teacher','tutor','commerce','studio','counter','system','layout','badge-picker','personalise','pages','sidebar','page-actions')
    def widgets(ext):
        return '\n'.join(read('../widgets/'+name+'.'+ext) for name in widget_files)
    if 'const render=key.startsWith' not in raw or 'widgetDeck(cols,counter)' not in raw:
        raise ValueError('Use the workshop with the modular dashboard hooks.')
    stylesheet='/* pack-styles-start */\n'+scenes+read('packs.css')+widgets('css')+'/* pack-styles-end */'
    script=read('packs.js').replace('__PACK_ENTRY__',dumps(entry)).replace('__PACK_DATA__',dumps(data)).replace('__PACK_ART__',dumps(art))
    script='/* pack-source-start */\n'+script+'\n'+widgets('js')+'/* pack-source-end */'
    script=script.replace('__BADGE_CATALOG__',badges)
    if 'function checkedKit(' not in raw:
        raise ValueError('Use the workshop with Data & kits (workspace version 3).')
    if entry:
        # Keep each standalone file's offline store separate from all other workshops.
        ns = 'bengkel.packs.'+entry
        patch("'bengkel.workshop.v3'", repr(ns+'.v3'))
        patch("'bengkel-workshop'",repr(ns))
        for key in ('bengkel.workspaces.v2','bengkel.desk.v1.','bengkel.desk.v2.','bengkel.current.v2'):
            page=page.replace("'"+key+"'", "'"+ns+"."+key+"'")
        patch('<title>Bengkel · Command centre</title>', '<title>Bengkel · '+(data[entry]['name'] if entry in data else 'Template packs')+'</title>')
    # The rail moves into the manual setup preview. Reuse its static background.
    page=re.sub(r'(<div class="rail-art" aria-hidden="true">)<svg .*?</svg>\s*</div>',r'\1</div>',page,count=1,flags=re.S)
    if 'class="bk-identity"' not in page and 'centreHeading(' not in page:
        patch('<div><h1>${draft?', '<div class="bk-identity">${draft?\'\':packUI.badge()}<div><h1>${draft?')
        patch('</p></div>\n      <div class="actions">${draft?', '</p></div></div>\n      <div class="actions">${draft?')
    if '/* pack-source-start */' in raw:
        for label,content in [('styles',stylesheet),('source',script)]:
            start='/* pack-'+label+'-start */'
            end='/* pack-'+label+'-end */'
            patch(page[page.index(start):page.index(end)+len(end)], content)
        return page
    patch('</style>',stylesheet+'\n</style>')
    patch("const quick=initial?examples.map", "const quick=initial?button('pk-browse','',icon('layers')+'Template packs','talk-choice pk-launch')+examples.map")
    patch("if('obSkip' in d)return skipSetup();", "if('pkBrowse' in d)return packUI.open();\n    if('obSkip' in d)return skipSetup();")
    patch("modal('New workspace',button('setup'", "modal('New workspace',button('pk-browse','',icon('layers')+'Browse template packs'+icon('arrow'),'ob-guide')+button('setup'")
    patch("page('All work','module','layers',-1,screen==='records'&&p.active<0)+","page('All work','module','layers',-1,screen==='records'&&p.active<0)+page('Template packs','pk-browse','layers')+")
    patch("  function render(){\n    editing=null;", "  function render(){\n    root.classList.toggle('pk-gallery',screen==='packs');\n    editing=null;")
    patch("    if(screen==='dashboard')dashboard();","    if(screen==='packs')packUI.draw();\n    if(screen==='dashboard')dashboard();")
    patch("    if(hash==='onboarding'||", "    if(packUI.launch(hash,remembered))return;\n    if(hash==='onboarding'||")
    patch("summaryBar()+lifeActions()", "summaryBar()+packUI.shortcuts()+lifeActions()")
    patch("const actions=p.kits.flatMap((k,i)=>k.actions.map(", "const actions=p.kits.flatMap((k,i)=>packUI.isPack(k)?[]:k.actions.map(")
    patch("      (p.rules.calendar&&rows.length?", "      packUI.moduleButton()+(p.rules.calendar&&rows.length?")
    patch("return {id:r.id,title:r.title,mod,stage:r.stage,", "return {id:r.id,title:r.title,mod,...(r.sheet?{sheet:packUI.cleanSheet(r.sheet,r.source)}:{}),stage:r.stage,")
    patch("  function openRecord(id,mod,day){","  function openRecord(id,mod,day){\n    const record=id&&find(id);\n    if(record?.sheet&&p.live)return packUI.editor(p.sources[record.mod],record);")
    patch("if('newin' in d)return openRecord(null,moduleIndex(d.newin));","if('newin' in d)return packUI.canStart(d.newin)?packUI.editor(d.newin):openRecord(null,moduleIndex(d.newin));")
    patch("(p&&!p.live?'Example workspace · ':'')+lifeStorage()", "(screen==='packs'?'':p&&!p.live?'Example workspace · ':'')+lifeStorage()")
    patch("if(screen==='packs')packUI.draw();","if(screen==='packs'){packUI.draw();lifeStatus();}")
    patch("if(screen==='dashboard')dashboard();","if(screen==='dashboard'){dashboard();lifeStatus();}")
    patch("    const kits=lifeExamples.map(", "    const kits=button('pk-browse','',icon('layers')+'Template packs'+icon('right'),'wide-link')+lifeExamples.map(")
    patch("  function menu(){",script+"\n  function menu(){")
    return page

if __name__=='__main__':
    if '--integrated' in sys.argv:
        out.write_text(build(raw,''),encoding='utf-8')
    else:
        out.write_text(build(raw,'gallery'),encoding='utf-8')
        if '--all' in sys.argv:
            target=out.parent/'centres'
            target.mkdir(exist_ok=True)
            for key,pack in data.items():
                (target/(pack['name']+'.html')).write_text(build(raw,key),encoding='utf-8')
