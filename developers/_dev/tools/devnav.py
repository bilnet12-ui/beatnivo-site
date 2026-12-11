"""Rebuild the navigation of the Beatnivo developer portal.

Reads each page from git HEAD (so the script can be re-run safely), rewrites the
header, sidebar, breadcrumbs and pager, and writes a search index.
Usage: python3 -I devnav.py /path/to/beatnivo-site
"""
import html
import json
import re
import subprocess
import sys

ROOT = sys.argv[1]
BASE = '/developers/'

PAGES = [  # order = reading order (pager)
    ('', 'Overview', 'start'),
    ('quickstart/', 'Quickstart', 'start'),
    ('sdk/', 'SDK reference', 'build'),
    ('test-bench/', 'Test bench', 'test'),
    ('requirements/', 'Requirements', 'publish'),
    ('submit/', 'Submit a game', 'publish'),
    ('faq/', 'FAQ', 'help'),
]
GROUPS = [
    ('start', '1', 'Start here'),
    ('build', '2', 'Add the SDK'),
    ('test', '3', 'Test'),
    ('publish', '4', 'Publish'),
    ('help', '?', 'Help'),
]
GROUP_NAME = {g: n for g, _, n in GROUPS}


def svg(paths):
    return ('<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + paths + '</svg>')


ICON_SEARCH = svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')
ICON_CHEV = svg('<path d="m9 6 6 6-6 6"/>')
ICON_MENU = svg('<path d="M4 6h16M4 12h16M4 18h16"/>')
ICON_SEND = svg('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>')
ICON_ARROW = svg('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>')


def git_show(rel):
    return subprocess.run(['git', '-C', ROOT, 'show', 'HEAD:' + rel], check=True,
                          capture_output=True, text=True).stdout


def strip(s):
    s = re.sub(r'<a class="anchor".*?</a>', '', s)
    s = re.sub(r'</(?:p|li|h\d|div|td|th|tr|b|summary|em|span)>|<br\s*/?>', ' ', s)
    s = html.unescape(re.sub(r'<[^>]+>', '', s))
    return re.sub(r'\s+', ' ', s).strip()


SRC = {slug: git_show('developers/' + slug + 'index.html') for slug, _, _ in PAGES}

# icons from the old sidebar, keyed by href
ICONS = dict(re.findall(r'<a href="(/[^"]*)"[^>]*>(<svg class="i".*?</svg>)', re.search(
    r'<nav class="side[^"]*" id="side".*?</nav>', SRC['sdk/'], re.S).group(0)))
# short labels the old sidebar used for SDK sections
OLD_SUB = dict(re.findall(r'<a href="/developers/sdk/#([\w-]+)">([^<]+)</a>', SRC['sdk/']))


def add_api_ids(src):
    seen = set()

    def rep(m):
        name = re.match(r'(BN(?:\.\w+)*)', strip(m.group(2)))
        if not name:
            return m.group(0)
        i = name.group(1).lower().replace('.', '-')
        while i in seen:
            i += '-2'
        seen.add(i)
        return '<div class="api" id="%s">%s' % (i, m.group(1))
    return re.sub(r'<div class="api">(<div class="api__head"><span class="api__sig">(.*?)</span>)', rep, src)


SRC['sdk/'] = add_api_ids(SRC['sdk/'])

LANDING_EXTRA = [('paths', 'Choose your path')]


def sections(slug):
    src = SRC[slug]
    out = []
    for m in re.finditer(r'<h2 id="([\w-]+)"([^>]*)>(.*?)</h2>', src, re.S):
        hid, attrs, text = m.groups()
        toc = re.search(r'data-toc="([^"]+)"', attrs)
        label = OLD_SUB.get(hid) if slug == 'sdk/' else None
        out.append((hid, label or (html.unescape(toc.group(1)) if toc else strip(text))))
    if slug == '':
        out = LANDING_EXTRA + out
    return out


def sidebar(cur):
    h = ['<nav class="side" id="side" aria-label="Developer docs">']
    for g, num, name in GROUPS:
        h.append('<div class="side__grp">')
        h.append('<div class="side__h"><span class="side__n%s" aria-hidden="true">%s</span>%s</div>' % (
            ' side__n--help' if g == 'help' else '', num, name))
        for slug, title, pg in PAGES:
            if pg != g:
                continue
            url = BASE + slug
            subs = sections(slug)
            here = slug == cur
            sid = 'sub-' + (slug.strip('/') or 'overview')
            h.append('<div class="side__item%s">' % (' is-open' if here else ''))
            h.append('<div class="side__row"><a href="%s"%s>%s<span>%s</span></a>' % (
                url, ' aria-current="page"' if here else '', ICONS.get(url, ''), title))
            if subs:
                h.append('<button class="side__tog" type="button" aria-expanded="%s" aria-controls="%s" aria-label="Sections in %s">%s</button>' % (
                    'true' if here else 'false', sid, title, ICON_CHEV))
            h.append('</div>')
            if subs:
                h.append('<div class="side__sub" id="%s"%s>' % (sid, '' if here else ' hidden'))
                for hid, label in subs:
                    h.append('<a href="%s#%s">%s</a>' % (url if not here else '', hid, html.escape(label, False)))
                h.append('</div>')
            h.append('</div>')
        h.append('</div>')
    h.append('<div class="side__grp side__grp--site"><div class="side__h">Beatnivo</div>')
    h.append('<div class="side__row"><a href="/">%s<span>Play games</span></a></div>' % ICONS.get('/', ''))
    h.append('<div class="side__row"><a href="/about/">%s<span>About Beatnivo</span></a></div>' % ICONS.get('/about/', ''))
    h.append('</div></nav>')
    return ''.join(h)


def header(cur):
    games = re.search(r'<a class="top__games".*?</a>', SRC[''], re.S).group(0)
    return (
        '<header class="top">'
        '<button class="menubtn" id="menuBtn" type="button" aria-controls="side" aria-expanded="false" aria-label="Open menu">' + ICON_MENU + '</button>'
        '<a class="logo" href="/developers/" aria-label="Beatnivo Developers home"><img src="/developers/_dev/logo.png" width="32" height="32" alt=""><span class="logo__name">Beatnivo</span><span class="logo__dev">Developers</span></a>'
        '<div class="search" id="search" role="search" hidden>' + ICON_SEARCH +
        '<input id="q" type="search" placeholder="Search the docs" aria-label="Search the docs" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-controls="qres" aria-expanded="false">'
        '<kbd aria-hidden="true">/</kbd><div class="search__res" id="qres" role="listbox" aria-label="Search results" hidden></div></div>'
        '<div class="top__end">'
        '<button class="top__icon" id="searchBtn" type="button" aria-label="Search the docs" hidden>' + ICON_SEARCH + '</button>'
        '<a class="top__link" href="/developers/quickstart/"%s>Get started</a>' % (' aria-current="page"' if cur == 'quickstart/' else '') +
        '<a class="top__cta" href="/developers/submit/"%s>' % (' aria-current="page"' if cur == 'submit/' else '') + ICON_SEND + '<span>Submit a game</span></a>'
        + games + '</div></header>')


def crumbs(cur):
    title = [t for s, t, _ in PAGES if s == cur][0]
    g = [p for s, _, p in PAGES if s == cur][0]
    num = [n for gg, n, _ in GROUPS if gg == g][0]
    step = ('Step %s: %s' % (num, GROUP_NAME[g])) if g != 'help' else GROUP_NAME[g]
    return ('<nav class="crumbs" aria-label="Breadcrumb"><a href="/developers/">Developers</a><span aria-hidden="true">/</span>'
            '<span>%s</span><span aria-hidden="true">/</span><span aria-current="page">%s</span></nav>' % (step, title))


def pager(cur):
    idx = [s for s, _, _ in PAGES].index(cur)
    parts = ['<nav class="pager" aria-label="Next and previous">']
    if idx > 0:
        s, t, _ = PAGES[idx - 1]
        parts.append('<a href="%s%s"><small>Previous</small>%s</a>' % (BASE, s, t))
    if idx < len(PAGES) - 1:
        s, t, g = PAGES[idx + 1]
        label = 'Next step' if g != PAGES[idx][2] and g != 'help' else 'Next'
        parts.append('<a class="nx" href="%s%s"><small>%s</small>%s</a>' % (BASE, s, label, t))
    parts.append('</nav>')
    return ''.join(parts)


PATHS = '''
<section class="section" aria-labelledby="paths">
  <h2 id="paths">Choose your path</h2>
  <div class="paths">
    <a class="path" href="/developers/quickstart/"><span class="path__n">1</span><span class="path__who">New to Beatnivo?</span><b>Follow the quickstart</b><span>Add the SDK to a small game and see it run, in about ten minutes.</span><em>Start here%(arrow)s</em></a>
    <a class="path" href="/developers/requirements/#checklist"><span class="path__n path__n--mint">2</span><span class="path__who">Game almost done?</span><b>Check the requirements</b><span>One checklist for size, loading, input, sound and content.</span><em>Open the checklist%(arrow)s</em></a>
    <a class="path" href="/developers/submit/"><span class="path__n path__n--coral">3</span><span class="path__who">Ready to publish?</span><b>Submit your game</b><span>Fill in the manifest builder and send your build for review.</span><em>Submit a game%(arrow)s</em></a>
  </div>
</section>
''' % {'arrow': ICON_ARROW}

STEP_LINKS = [('Build', '/developers/quickstart/'), ('Add the SDK', '/developers/sdk/'),
              ('Test it', '/developers/test-bench/'), ('Submit', '/developers/submit/')]


def landing(src):
    src = re.sub(r'<nav class="side side--m".*?</nav><main id="main" class="landing">',
                 lambda m: '<div class="shell shell--wide">' + sidebar('') + '<main id="main" class="main landing">', src, flags=re.S)
    src = src.replace('</div>\n</main>', '</div>\n</main></div>', 1)
    assert '</main></div>' in src
    src = src.replace('<section class="section" aria-labelledby="how">', PATHS.strip() + '\n\n<section class="section" aria-labelledby="how">', 1)
    for name, url in STEP_LINKS:
        src = src.replace('<li><b>%s</b>' % name, '<li><a class="steps__a" href="%s"><b>%s</b></a>' % (url, name), 1)
    return src


def build(slug):
    src = SRC[slug]
    src = re.sub(r'<header class="top">.*?</header>', lambda m: header(slug), src, count=1, flags=re.S)
    if slug == '':
        src = landing(src)
    else:
        src = re.sub(r'<nav class="side" id="side".*?</nav>', lambda m: sidebar(slug), src, count=1, flags=re.S)
        src = re.sub(r'<p class="eyebrow">.*?</p>', lambda m: crumbs(slug), src, count=1, flags=re.S)
        if '<nav class="pager"' in src:
            src = re.sub(r'<nav class="pager".*?</nav>', lambda m: pager(slug), src, count=1, flags=re.S)
        else:
            src = src.replace('</article></main>', pager(slug) + '\n</article></main>', 1)
    src = src.replace('<script src="/developers/_dev/dev.js" defer></script>',
                      '<script src="/developers/_dev/search-index.js" defer></script>\n<script src="/developers/_dev/dev.js" defer></script>', 1)
    return src


def index_entries():
    out = []
    for slug, title, g in PAGES:
        src = SRC[slug]
        url = BASE + slug
        lead = re.search(r'<p class="lead">(.*?)</p>', src, re.S)
        out.append({'t': title, 'p': GROUP_NAME[g], 'u': url, 'x': strip(lead.group(1))[:220] if lead else ''})
        heads = list(re.finditer(r'<h([23]) id="([\w-]+)"[^>]*>(.*?)</h\1>', src, re.S))
        for i, m in enumerate(heads):
            end = heads[i + 1].start() if i + 1 < len(heads) else len(src)
            body = strip(re.sub(r'<pre.*?</pre>', ' ', src[m.end():end], flags=re.S))
            out.append({'t': strip(m.group(3)), 'p': title, 'u': url + '#' + m.group(2), 'x': re.sub(r'\s+', ' ', body)[:220]})
        for m in re.finditer(r'<details id="([\w-]+)"><summary>(.*?)</summary>(.*?)</details>', src, re.S):
            out.append({'t': strip(m.group(2)), 'p': 'FAQ', 'u': url + '#' + m.group(1), 'x': re.sub(r'\s+', ' ', strip(m.group(3)))[:220]})
        for m in re.finditer(r'<div class="api" id="([\w-]+)"><div class="api__head"><span class="api__sig">(.*?)</span>.*?<div class="api__body"><p>(.*?)</p>', src, re.S):
            out.append({'t': strip(m.group(2)), 'p': 'SDK reference', 'u': url + '#' + m.group(1), 'x': strip(m.group(3))[:220], 'c': 1})
    return out


for slug, _, _ in PAGES:
    with open('%s/developers/%sindex.html' % (ROOT, slug), 'w') as f:
        f.write(build(slug))

with open(ROOT + '/developers/_dev/search-index.js', 'w') as f:
    f.write('/* Generated: search index for the Beatnivo Developers portal. */\nwindow.BNDEV_INDEX = ')
    f.write(json.dumps(index_entries(), ensure_ascii=False, separators=(',', ':')))
    f.write(';\n')
print('ok')
