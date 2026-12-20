# ---------- Coverage: which lines of the code under test ran ----------
# Not coverage.py, only its idea. sys.monitoring reports a line the first time
# it runs and the callback then switches that line off, so a loop costs
# nothing after its first pass. The lines that could run are those the
# compiled module and every function in it have instructions on.
#
# Branches the same way (Python 3.14): each branch point of a code object
# (co_branches) has two ways out, and BRANCH_LEFT/RIGHT report the one taken.
# They are counted per statement (statement_branches): an if, an elif, a for
# or a while loop, two ways each; a ternary or an "and" outside one does not.
MON = getattr(sys, 'monitoring', None)
HIT, TAKEN, WATCH = set(), set(), ['']
BRANCHING = bool(MON) and hasattr(MON.events, 'BRANCH_LEFT') and hasattr(types.CodeType, 'co_branches')
if MON:
    MON.use_tool_id(MON.COVERAGE_ID, 'livetest')
    def on_line(code, line):
        if code.co_filename == WATCH[0]:
            HIT.add(line)
        return MON.DISABLE
    MON.register_callback(MON.COVERAGE_ID, MON.events.LINE, on_line)
    if BRANCHING:
        def on_branch(code, src, dest):
            if code.co_filename == WATCH[0]:
                TAKEN.add((code.co_qualname, code.co_firstlineno, src, dest))
            return MON.DISABLE
        MON.register_callback(MON.COVERAGE_ID, MON.events.BRANCH_LEFT, on_branch)
        MON.register_callback(MON.COVERAGE_ID, MON.events.BRANCH_RIGHT, on_branch)

# Coverage on while a block runs: which lines of the code file ran (HIT) and,
# with branches, which way each branch went (TAKEN)
@contextlib.contextmanager
def coverage_on(cover, branches=True):
    HIT.clear()
    TAKEN.clear()
    WATCH[0] = watched(cover)
    MON.restart_events()
    events = MON.events.LINE
    if branches and BRANCHING:
        events |= MON.events.BRANCH_LEFT | MON.events.BRANCH_RIGHT
    MON.set_events(MON.COVERAGE_ID, events)
    try:
        yield
    finally:
        MON.set_events(MON.COVERAGE_ID, 0)

# The lines holding code, and each branch as (line, way out, way out): a way
# out is named the way on_branch names a branch taken, so the two compare
def code_map(src, name):
    try:
        todo = [compile(src, name, 'exec')]
    except SyntaxError:
        return set(), []
    lines, branches = set(), []
    while todo:
        c = todo.pop()
        at = {}
        for start, end, line in c.co_lines():
            if line:
                lines.add(line)
                for off in range(start, end, 2):
                    at[off] = line
        if BRANCHING:
            jumps, ends, loops, backs = returns_of(c)
            for src_off, left, right in c.co_branches():
                if src_off in at:
                    key = (c.co_qualname, c.co_firstlineno, src_off)
                    def line(dest):
                        if dest in ends and (src_off in loops or ends[dest] == jumps.get(src_off)):
                            return None
                        return at.get(backs.get(dest, dest))
                    branches.append((at[src_off], [(key + (left,), line(left)), (key + (right,), line(right))]))
        # Annotations (Python 3.14) are code of their own, run only when asked
        # for, so a signature's lines would never seem to run
        todo.extend(k for k in c.co_consts if isinstance(k, types.CodeType) and k.co_name != '__annotate__')
    return lines, branches

# What a run measured of the code file, from 0: the lines holding code, those
# that ran, and the branches. Installed code is measured in its package's
# file, and only its own lines are kept, as the code file counts them.
def covered(src):
    v = VIEW[0]
    if not v or WATCH[0] != v['path']:
        lines, points = code_map(src, WATCH[0])
        return (sorted(n - 1 for n in lines), sorted(n - 1 for n in HIT & lines),
                statement_branches(src, points, HIT) if BRANCHING else None)
    full = spliced(src)
    at = v['map']
    lines, points = code_map(full, WATCH[0])
    lines = {n for n in lines if n in at}
    branches = [[at[l + 1], w, t] for l, w, t in statement_branches(full, points, HIT) if l + 1 in at] if BRANCHING else None
    return sorted(at[n] for n in lines), sorted(at[n] for n in HIT & lines), branches

# An if that ends its function with no else jumps, when false, to a copy of
# the function's "return None" that the compiler gives the jump's own place,
# so its line says the jump stayed in the condition. Such a landing is named
# None (a way out) when it sits exactly where the jump does. Offset -> place,
# of the jumps and of every "return None". A for that ends its function runs
# out onto that "return None" too, on the for line, so for a loop (its offsets)
# any such landing is a way out. An if that ends a loop's body jumps, when
# false, to a jump back to the loop's head that has the if's line: such a
# landing is named by where that jump goes (backs: offset -> offset).
def returns_of(c):
    ins = list(dis.get_instructions(c))
    jumps = {i.offset: i.positions for i in ins if i.opname.startswith('POP_JUMP')}
    ends = {a.offset: a.positions for a, b in zip(ins, ins[1:])
            if a.opname == 'LOAD_CONST' and a.argval is None and b.opname == 'RETURN_VALUE'}
    loops = {i.offset for i in ins if i.opname == 'FOR_ITER'}
    backs = {i.offset: i.argval for i in ins if i.opname.startswith('JUMP_BACKWARD')}
    return jumps, ends, loops, backs

# A branch is a statement's, as in JS/TS: each if, elif, while and for has two
# ways, into its body or not, however many jumps its condition makes. Where a
# jump lands does not say which way it is (a for's next item lands on the for
# line, to set its name; "if not a <= b <= c" lands on its own line before the
# body), so the true way is the body's first line having run (hit), and the
# false way a jump taken out of the condition's lines to anywhere but the
# body. A body on the condition's own line cannot be told by its line, so
# there a jump within the line stands for it. Branches of no such statement
# (an "and" in a return, a comprehension's loop) do not count.
# Per statement: [line, 2, ways taken], lines from 0.
def statement_branches(src, points, hit):
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return []
    out = []
    for n in ast.walk(tree):
        if isinstance(n, (ast.If, ast.While)):
            head = n.test
        elif isinstance(n, (ast.For, ast.AsyncFor)):
            head = n.iter
        else:
            continue
        test, into = set(range(n.lineno, head.end_lineno + 1)), n.body[0].lineno
        ways = [w for line, pair in points if line in test for w in pair]
        if not ways:
            continue
        taken = [dest for key, dest in ways if key in TAKEN]
        yes = into in hit if into not in test else any(d in test for d in taken)
        no = any(d is None or (d not in test and d != into) for d in taken)
        out.append([n.lineno - 1, 2, yes + no])
    return sorted(out)

# ---------- Coverage of every example: one example's tests, quietly ----------
# What run measures, without telling how each test went or printing anything:
# { type: 'measured', example, file, lines, hit, branches }, lines None when
# this Python cannot measure. The example is passed back as it was sent.
def measure(files, target, framework, cover, example):
    modules = write_files(files)
    if not MON:
        tell('measured', example=example, file=cover, lines=None)
        return
    try:
        with coverage_on(cover):
            failing(target, framework, modules)
    finally:
        forget(modules)
    lines, hit, branches = covered(files[cover])
    tell('measured', example=example, file=cover, lines=lines, hit=hit, branches=branches)

# Whether a GitHub repo's pair passes as it is (code/github.js): its tests
