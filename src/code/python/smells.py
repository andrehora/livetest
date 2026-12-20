# ---------- Test smells: what is wrong with the tests themselves ----------
# The four the site modes look for, read from the test file's syntax tree, and
# as quiet when unsure: a test with no check of its own (Unknown Test), one
# with more than ROULETTE (Assertion Roulette), tests that all open with the
# same lines (Duplication of Setup), and setup some test does without
# (General Fixture). Each finding is { smell, what, detail, line }, from 0.
ROULETTE = 5
NESTED = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)

def smells_of(src):
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return None
    text = src.split(chr(10))
    first = lambda n: text[n.lineno - 1].strip()
    same = lambda a, b: ast.dump(a) == ast.dump(b)
    def body_of(fn):
        b = fn.body
        if b and isinstance(b[0], ast.Expr) and isinstance(b[0].value, ast.Constant) and isinstance(b[0].value.value, str):
            b = b[1:]
        return b
    def walk(nodes):
        todo = list(nodes)
        while todo:
            n = todo.pop()
            yield n
            if not isinstance(n, NESTED):
                todo.extend(ast.iter_child_nodes(n))
    def callee(call):
        f = call.func
        return f.attr if isinstance(f, ast.Attribute) else f.id if isinstance(f, ast.Name) else ''
    def is_check(n, helpers):
        if isinstance(n, ast.Assert):
            return True
        if not isinstance(n, ast.Call):
            return False
        name = callee(n)
        if name.startswith('assert') or name == 'fail' or name in helpers:
            return True
        f = n.func
        return isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name) and f.value.id == 'pytest' and f.attr in ('raises', 'fail', 'warns')
    def uses(node, name):
        for n in ast.walk(node):
            if isinstance(n, ast.Name) and n.id == name:
                return True
            if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and n.value.id == 'self' and n.attr == name:
                return True
        return False
    # self.name = value, with what it sets, or None
    def sets_self(stmt):
        if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1:
            t = stmt.targets[0]
            if isinstance(t, ast.Attribute) and isinstance(t.value, ast.Name) and t.value.id == 'self':
                return t.attr
        return None

    # The tests, in groups that share their setup: each test class, and the
    # functions at the top level
    groups, helpers_fns, fixtures = [], [], {}
    top = []
    for n in tree.body:
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
            if n.name.startswith('test'):
                top.append(n)
            else:
                helpers_fns.append(n)
                for d in n.decorator_list:
                    d = d.func if isinstance(d, ast.Call) else d
                    if (isinstance(d, ast.Attribute) and d.attr == 'fixture') or (isinstance(d, ast.Name) and d.id == 'fixture'):
                        fixtures[n.name] = n
        elif isinstance(n, ast.ClassDef):
            based = any('TestCase' in ast.unparse(b) for b in n.bases)
            if not (n.name.startswith('Test') or based):
                continue
            methods = [m for m in n.body if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef))]
            helpers_fns += [m for m in methods if not m.name.startswith('test')]
            groups.append((n, [m for m in methods if m.name.startswith('test')], next((m for m in methods if m.name == 'setUp'), None)))
    if top:
        groups.append((None, top, None))
    # A helper of the file's that checks counts as a check where it is called
    helpers = set()
    for _ in range(3):
        for h in helpers_fns:
            if h.name not in helpers and any(is_check(x, helpers) for x in walk(h.body)):
                helpers.add(h.name)
    tests = [t for _, ts, _ in groups for t in ts]
    items = []

    for t in tests:
        checks = sum(1 for x in walk(body_of(t)) if is_check(x, helpers))
        if not checks:
            items.append({'smell': 'unknown-test', 'what': t.name, 'detail': 'runs its code and checks nothing', 'line': t.lineno - 1})
        if checks > ROULETTE:
            items.append({'smell': 'assertion-roulette', 'what': t.name, 'detail': str(checks) + ' checks in one test', 'line': t.lineno - 1})

    for cls, ts, setup in groups:
        bodies = [body_of(t) for t in ts]
        if len(ts) >= 2:
            n = 0
            while all(n < len(b) for b in bodies) and all(same(b[n], bodies[0][n]) for b in bodies):
                n += 1
            # A check is the test, not its setup
            for stmt in bodies[0][:n]:
                if any(is_check(x, helpers) for x in ast.walk(stmt)):
                    break
                items.append({'smell': 'duplication-of-setup', 'what': first(stmt),
                              'detail': 'at the start of all ' + str(len(ts)) + ' tests' + (' in ' + cls.name if cls else ''),
                              'line': stmt.lineno - 1})
        # General Fixture: setUp sets self.x and a test does without it, by
        # setting it again before anything could use it, or by never using it
        # (nor anything setUp built from it). A test that calls another method
        # of its own, or hands self on, might use anything: it is not counted.
        # Nor is an attribute tearDown or the rest of setUp does more with.
        if setup:
            steps = body_of(setup)
            ends = [m for m in cls.body if isinstance(m, (ast.FunctionDef, ast.AsyncFunctionDef)) and m.name == 'tearDown']
            sets = {sets_self(a): a for a in steps if sets_self(a)}
            built = {k: {o for o in sets if o != k and uses(v.value, o)} for k, v in sets.items()}
            def needs(names):
                out, todo = set(), list(names)
                while todo:
                    n = todo.pop()
                    if n not in out:
                        out.add(n)
                        todo.extend(built.get(n, ()))
                return out
            def reads(body):
                attrs, bare = set(), 0
                for node in (x for stmt in body for x in ast.walk(stmt)):
                    if isinstance(node, ast.Name) and node.id == 'self':
                        bare += 1
                    elif isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id == 'self':
                        attrs.add(node.attr)
                        bare -= 1
                    if (isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name)
                            and node.func.value.id == 'self' and not node.func.attr.startswith('assert')
                            and node.func.attr not in ('fail', 'subTest', 'skipTest')):
                        return None
                return attrs if bare == 0 else None
            for name, stmt in sets.items():
                others = [a for a in steps if not sets_self(a)] + ends
                if any(uses(o, name) for o in others):
                    continue
                k = 0
                for b in bodies:
                    r = reads(b)
                    if r is None:
                        continue
                    if b and sets_self(b[0]) == name and not uses(b[0].value, name) and not same(b[0].value, stmt.value):
                        r = r - {name}
                    if name not in needs(r):
                        k += 1
                if k:
                    items.append({'smell': 'general-fixture', 'what': first(stmt), 'line': stmt.lineno - 1,
                                  'detail': 'used by no test' if k == len(ts) else 'not used by ' + str(k) + ' of ' + str(len(ts)) + ' tests'})
    # pytest: a fixture that makes a value, given to a test that replaces it in
    # its first line or never uses it (one asked for its side effect is fine)
    for name, fx in fixtures.items():
        if not any(isinstance(x, (ast.Return, ast.Yield)) and x.value is not None for x in ast.walk(fx)):
            continue
        given = [t for t in tests if any(a.arg == name for a in t.args.args)]
        k = 0
        for t in given:
            b = body_of(t)
            replaced = (b and isinstance(b[0], ast.Assign) and len(b[0].targets) == 1 and isinstance(b[0].targets[0], ast.Name)
                        and b[0].targets[0].id == name and not uses(b[0].value, name))
            mentioned = any(isinstance(x, ast.Name) and x.id == name for stmt in b for x in ast.walk(stmt))
            if replaced or not mentioned:
                k += 1
        if k:
            items.append({'smell': 'general-fixture', 'what': first(fx), 'line': fx.lineno - 1,
                          'detail': 'used by no test given it' if k == len(given) else 'not used by ' + str(k) + ' of ' + str(len(given)) + ' tests given it'})
    return {'tests': len(tests), 'items': items}

# example, when given, says which file it was: the All examples list reads them all
def list_smells(src, example=None):
    tell('smells', report=smells_of(src), example=example)
