# ---------- Mutation: change the code in small ways, and see if a test fails ----------
# Each mutant is the module with one change, made on its syntax tree: a
# comparison, an arithmetic or a boolean operator swapped, a number one more,
# True and False swapped, a not removed, a returned value replaced by None.
# A mutant on a line no test runs cannot be caught, so it is not run. One
# that loops forever is stopped once its loops have jumped back far more
# often than the real code's did.
SWAPS = {ast.Lt: ast.LtE, ast.LtE: ast.Lt, ast.Gt: ast.GtE, ast.GtE: ast.Gt, ast.Eq: ast.NotEq,
         ast.NotEq: ast.Eq, ast.In: ast.NotIn, ast.NotIn: ast.In, ast.Is: ast.IsNot, ast.IsNot: ast.Is,
         ast.Add: ast.Sub, ast.Sub: ast.Add, ast.Mult: ast.Div, ast.Div: ast.Mult, ast.FloorDiv: ast.Mult,
         ast.Mod: ast.FloorDiv, ast.Pow: ast.Mult, ast.And: ast.Or, ast.Or: ast.And}
SYMBOLS = {ast.Lt: '<', ast.LtE: '<=', ast.Gt: '>', ast.GtE: '>=', ast.Eq: '==', ast.NotEq: '!=',
           ast.In: 'in', ast.NotIn: 'not in', ast.Is: 'is', ast.IsNot: 'is not', ast.Add: '+',
           ast.Sub: '-', ast.Mult: '*', ast.Div: '/', ast.FloorDiv: '//', ast.Mod: '%', ast.Pow: '**',
           ast.And: 'and', ast.Or: 'or'}
MAX_MUTANTS = 60

def mutants_of(src):
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return []
    text = src.split(chr(10))
    # Not mutated: docstrings, f-strings, and what runs only as a script
    skip = set()
    for n in ast.walk(tree):
        body = getattr(n, 'body', None)
        if isinstance(body, list) and body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant):
            skip.update(id(k) for k in ast.walk(body[0]))
        if isinstance(n, ast.JoinedStr):
            skip.update(id(k) for k in ast.walk(n))
        if isinstance(n, ast.If) and '__main__' in ast.unparse(n.test):
            skip.update(id(k) for k in ast.walk(n))
    parents = {}
    for n in ast.walk(tree):
        for c in ast.iter_child_nodes(n):
            parents[id(c)] = n
    def replace(node, new):
        parent = parents[id(node)]
        for field, value in ast.iter_fields(parent):
            if value is node:
                setattr(parent, field, new)
                return lambda: setattr(parent, field, node)
            if isinstance(value, list) and any(v is node for v in value):
                i = next(i for i, v in enumerate(value) if v is node)
                value[i] = new
                return lambda: value.__setitem__(i, node)
    def swap(obj, field, new):
        old = getattr(obj, field)
        setattr(obj, field, new)
        return lambda: setattr(obj, field, old)
    # Each change: where, what it does, how to make it (which returns how to
    # undo it), and for a swapped operator, the operands it sits between
    changes = []
    for n in ast.walk(tree):
        if id(n) in skip:
            continue
        if isinstance(n, ast.Compare):
            for i, op in enumerate(n.ops):
                if type(op) in SWAPS:
                    new = SWAPS[type(op)]
                    def make(n=n, i=i, new=new):
                        old = n.ops[i]
                        n.ops[i] = new()
                        return lambda: n.ops.__setitem__(i, old)
                    left = n.left if i == 0 else n.comparators[i - 1]
                    changes.append((n, SYMBOLS[type(op)] + ' → ' + SYMBOLS[new], make,
                                    [(left, n.comparators[i], SYMBOLS[type(op)], SYMBOLS[new])]))
        elif isinstance(n, (ast.BinOp, ast.AugAssign, ast.BoolOp)) and type(n.op) in SWAPS:
            new = SWAPS[type(n.op)]
            eq = '=' if isinstance(n, ast.AugAssign) else ''
            pairs = (list(zip(n.values, n.values[1:])) if isinstance(n, ast.BoolOp)
                     else [(n.target, n.value)] if isinstance(n, ast.AugAssign) else [(n.left, n.right)])
            changes.append((n, SYMBOLS[type(n.op)] + eq + ' → ' + SYMBOLS[new] + eq, lambda n=n, new=new: swap(n, 'op', new()),
                            [(a, b, SYMBOLS[type(n.op)] + eq, SYMBOLS[new] + eq) for a, b in pairs]))
        elif isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.Not) and id(n) in parents:
            changes.append((n, 'not removed', lambda n=n: replace(n, n.operand)))
        elif isinstance(n, ast.Constant) and id(n) in parents:
            if isinstance(n.value, bool):
                changes.append((n, str(n.value) + ' → ' + str(not n.value), lambda n=n: swap(n, 'value', not n.value)))
            elif isinstance(n.value, int):
                changes.append((n, str(n.value) + ' → ' + str(n.value + 1), lambda n=n: swap(n, 'value', n.value + 1)))
        elif isinstance(n, ast.Return) and n.value is not None and not (isinstance(n.value, ast.Constant) and n.value.value is None):
            changes.append((n, 'returns None', lambda n=n: swap(n, 'value', ast.Constant(None))))
    # The change written into the node's own lines, the rest of the file as it
    # is, so the code can show it (and a traceback names the lines as written):
    # kept only when it reads back as the very same mutant. A node over several
    # lines keeps them: a swapped operator is changed where it is written, and
    # anything else is written on the first, the others left blank.
    def chars(line, col):
        return len(line.encode()[:col].decode(errors='ignore'))
    starts = [0]
    for line in text:
        starts.append(starts[-1] + len(line) + 1)
    def at(lineno, col):
        return starts[lineno - 1] + chars(text[lineno - 1], col)
    def find_op(gap, sym):
        i = gap.find(sym)
        while i >= 0:
            before, after = gap[i - 1:i], gap[i + len(sym):i + len(sym) + 1]
            if sym[0].isalpha():
                ok = not any(c and (c.isalnum() or c == '_') for c in (before, after))
            else:
                ok = (not before or before not in '<>=!*/%+-') and (not after or after not in '<>=*/')
            if ok:
                return i
            i = gap.find(sym, i + 1)
        return -1
    def patched(node, edits, want):
        a0, b0, n = starts[node.lineno - 1], starts[node.end_lineno] - 1, node.end_lineno - node.lineno + 1
        region = src[a0:b0]
        for a, b, piece in reversed(edits):
            region = region[:a - a0] + piece + region[b - a0:]
        rows = region.split(chr(10))
        rows += [''] * (n - len(rows))
        if len(rows) != n:
            return None
        src2 = chr(10).join(text[:node.lineno - 1] + rows + text[node.end_lineno:])
        try:
            same = ast.dump(ast.parse(src2)) == want
        except SyntaxError:
            same = False
        return (chr(10).join(rows), src2) if same else None
    def edits_of(node, what, ops):
        if ops and node.lineno != node.end_lineno:
            out = []
            for left, right, old, new in ops:
                a, b = at(left.end_lineno, left.end_col_offset), at(right.lineno, right.col_offset)
                i = find_op(src[a:b], old)
                if i < 0:
                    break
                out.append((a + i, a + i + len(old), new))
            else:
                return out
        piece = ast.unparse(node.operand if what == 'not removed' else node)
        return [(at(node.lineno, node.col_offset), at(node.end_lineno, node.end_col_offset), piece)]
    original, seen, out = ast.unparse(tree), set(), []
    for node, what, make, *ops in sorted(changes, key=lambda c: (c[0].lineno, c[0].col_offset)):
        undo = make()
        try:
            ast.fix_missing_locations(tree)
            mutated, want = ast.unparse(tree), ast.dump(tree)
            patch = patched(node, edits_of(node, what, ops and ops[0]), want)
        finally:
            undo()
        if mutated == original or mutated in seen:
            continue
        seen.add(mutated)
        meta = {'id': len(out), 'line': node.lineno - 1, 'what': what, 'text': text[node.lineno - 1].strip()}
        if patch:
            meta['after'] = patch[0]
            mutated = patch[1]
        out.append((meta, mutated))
        if len(out) >= MAX_MUTANTS:
            break
    return out

# Counting the jumps back of the module's loops, to stop a mutant that never ends
JUMPS, LIMIT, STOPPED = [0], [0], [False]
if MON:
    MON.use_tool_id(MON.PROFILER_ID, 'livetest-loops')
    def on_jump(code, src, dest):
        if code.co_filename != WATCH[0]:
            return MON.DISABLE
        JUMPS[0] += 1
        if LIMIT[0] and JUMPS[0] > LIMIT[0]:
            # counted again from nothing, so the tests after this one run as usual
            JUMPS[0], STOPPED[0] = 0, True
            raise TimeoutError('The code ran on and on, so it was stopped')
    MON.register_callback(MON.PROFILER_ID, MON.events.JUMP, on_jump)

# While mutants run: the jumps counted, and when the block ends, however it
# ends, the count off, the code file as it was, and its modules forgotten.
# The block sets LIMIT once the tests as they are have run.
@contextlib.contextmanager
def mutating(cover, src, modules):
    JUMPS[0], LIMIT[0] = 0, 0
    MON.set_events(MON.PROFILER_ID, MON.events.JUMP)
    try:
        yield
    finally:
        MON.set_events(MON.PROFILER_ID, 0)
        LIMIT[0] = 0
        write(cover, src)
        for m in modules:
            sys.modules.pop(m, None)

# The tests as they are: which failed, the lines of the code they ran, and how
# often its loops jumped back, for LIMIT
def baseline(target, framework, cover, modules):
    JUMPS[0] = 0
    with coverage_on(cover, branches=False):
        results = failing(target, framework, modules)
    return results, set(HIT), JUMPS[0]

# The tests on the mutant written, with the jumps counted from nothing
def on_mutant(target, framework, modules):
    JUMPS[0], STOPPED[0] = 0, False
    MON.restart_events()
    return failing(target, framework, modules)

def limit(jumps):
    LIMIT[0] = max(100 * jumps, 100000)

# What mutate would try, without running anything: for the tab, before a run
def list_mutants(src):
    tell('mutants', mutants=[m for m, _ in mutants_of(src)])

# only, a mutant's id, runs that one alone
def mutate(files, target, framework, cover, only=None):
    modules = write_files(files)
    mutants = mutants_of(files[cover])
    tell('mutants', mutants=[m for m, _ in mutants])
    if not MON:
        tell('mutation-refused', reason='unsupported')
        return
    with mutating(cover, files[cover], modules):
        # First the tests as they are: they must pass, and they say which lines run
        base, ran, jumps = baseline(target, framework, cover, modules)
        if not base or not all(base.values()):
            tell('mutation-refused', reason='none' if base == {} else 'failing')
            return
        limit(jumps)
        for meta, src in mutants:
            if only is not None and meta['id'] != only:
                continue
            if meta['line'] + 1 not in ran:
                tell('mutant', id=meta['id'], outcome='unrun')
                continue
            write(cover, src)
            r = on_mutant(target, framework, modules)
            tell('mutant', id=meta['id'], outcome='escaped' if r and all(r.values()) else 'caught', timeout=STOPPED[0])
