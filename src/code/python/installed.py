# ---------- Installed code: a Real world example's function, in its package ----------
# The code file is one function of a package Pyodide installed ("rich.text:
# Text.truncate"), or a few of its functions and statements, comma separated
# ("calendar:monthrange,isleap,mdays"), unindented and in the module's order,
# and the tests import the package. So the code file is put back in the
# package's own file, each part in its place, indented as it was, and a map
# says which line of the code file each of those lines is; set per job.
# The standard library is in a zip, which cannot be written: its module is
# copied to SHADOW, ahead of it on the path, and the copy removed after.
# Each module's file and source are read once, as installed: a module already
# imported would name the copy.
VIEW, PRISTINE, SHADOW = [None], {}, '/installed'

def view(spec=None, cover=None):
    VIEW[0] = None
    for path, src in PRISTINE.values():             # as installed, for the next job
        if path.startswith(SHADOW + '/'):
            if os.path.exists(path):
                os.remove(path)
        else:
            write(path, src)
    importlib.invalidate_caches()
    if not spec:
        return
    module, qualname = spec.split(':')
    if module not in PRISTINE:
        found = importlib.util.find_spec(module)
        path = found.origin
        # A frozen module (posixpath, os) is built in and found before any copy
        if found.origin == 'frozen' or found.loader.get_source(module) is None:
            raise ValueError(f'{module} is built into this Python, so its code cannot be changed. Choose another module.')
        if not os.path.isfile(path):
            # a package's copy would hide its other modules (html.entities)
            if found.submodule_search_locations is not None:
                raise ValueError(f'{module} is a package of the standard library, so its code cannot be changed here. Choose a module.')
            path = os.path.join(SHADOW, *module.split('.')) + '.py'
            os.makedirs(os.path.dirname(path), exist_ok=True)
        PRISTINE[module] = (path, found.loader.get_source(module))
    path, src = PRISTINE[module]
    if path.startswith(SHADOW + '/') and SHADOW not in sys.path:
        sys.path.insert(0, SHADOW)
    lines, parts = src.split(chr(10)), []
    for name in qualname.split(','):
        node = find_part(ast.parse(src), name)
        if node is None:
            raise ValueError(f'{name} is not in the installed {module}. Update the example to match it.')
        start = min([node.lineno] + [d.lineno for d in getattr(node, 'decorator_list', [])])
        # with the comment right above it, as one part
        while start > 1 and lines[start - 2].strip().startswith('#'):
            start -= 1
        parts.append((start, node.end_lineno, ' ' * node.col_offset))
    VIEW[0] = {'name': cover, 'path': path, 'lines': lines, 'parts': sorted(parts),
               'package': module.split('.')[0], 'map': {}}

# A def, a class or an assignment, by its name: "Class.method" in a class
def find_part(node, name):
    for word in name.split('.'):
        node = next((n for n in node.body if (isinstance(n, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == word)
                     or (isinstance(n, (ast.Assign, ast.AnnAssign)) and word in {t.id for t in getattr(n, 'targets', [getattr(n, 'target', None)]) if isinstance(t, ast.Name)})), None)
        if node is None:
            return None
    return node

# The code file's parts: each starts at the left edge after a blank line,
# as (its first line in the code file, its lines)
def parts_of(src):
    rows, out = src.rstrip(chr(10)).split(chr(10)), []
    for i, row in enumerate(rows):
        if row.strip() and not row[0].isspace() and (i == 0 or not rows[i - 1].strip()) or not out:
            out.append((i, []))
        out[-1][1].append(row)
    for _, part in out:
        while part and not part[-1].strip():
            part.pop()
    return out

# The package's file with each part of the code file in its place, and the map
# from its lines (from 1) to the code file's (from 0)
def spliced(src):
    v = VIEW[0]
    chunks = [(0, src.rstrip(chr(10)).split(chr(10)))] if len(v['parts']) == 1 else parts_of(src)
    if len(chunks) != len(v['parts']):
        raise ValueError(f"The code has {len(v['parts'])} parts, each starting at the left edge after a blank line. Keep them so, or press Reset.")
    out, at, v['map'] = [], 0, {}
    for (start, end, indent), (first, rows) in zip(v['parts'], chunks):
        out += v['lines'][at:start - 1]
        for i, row in enumerate(rows):
            v['map'][len(out) + 1] = first + i
            out.append(indent + row if row.strip() else row)
        at = end
    return chr(10).join(out + v['lines'][at:])

# Where the code under test runs from, which coverage watches
def watched(cover):
    v = VIEW[0]
    return v['path'] if v and cover == v['name'] else os.path.abspath(cover)

# The files of a job, written where the runners import them from; the names of
# their modules, which each run forgets so it imports them afresh
def write_files(files):
    FILES.clear()
    for name, src in files.items():
        write(name, src)
        FILES.add(name)
        if VIEW[0] and name == VIEW[0]['name']:
            write(VIEW[0]['path'], spliced(src))
            importlib.invalidate_caches()
    return [n.removesuffix('.py') for n in files]

# Forgetting the modules, and the whole installed package the code is put in
def forget(modules):
    for m in modules:
        sys.modules.pop(m, None)
    if VIEW[0]:
        p = VIEW[0]['package']
        for m in [m for m in sys.modules if m == p or m.startswith(p + '.')]:
            del sys.modules[m]

def frames(pairs):
    out, v = [], VIEW[0]
    for path, lineno in pairs:
        name = os.path.basename(str(path))
        if v and lineno and os.path.abspath(str(path)) == v['path']:
            if lineno in v['map']:
                out.append({'file': v['name'], 'line': v['map'][lineno]})
        elif name in FILES and lineno:
            out.append({'file': name, 'line': lineno - 1})
    return out
