# ---------- Create: does a test you wrote catch what the example's own catches? ----------
# Both files run on the code and then on each mutant, every test to the end
# (failing, in runner.py), and a test with a name in the example's has to
# fail on every mutant the example's own test of that name fails on.
BRIEFS = {}

def brief(files, cover, mine, original, framework):
    theirs = 'brief_' + mine
    files[theirs] = original
    modules = write_files(files)
    if not MON:
        tell('brief', refused='unsupported')
        return
    key = (files[cover], original, framework)
    try:
        with mutating(cover, files[cover], modules):
            brief_mutants(files, cover, mine, theirs, framework, modules, key)
    finally:
        os.remove(theirs)

def brief_mutants(files, cover, mine, theirs, framework, modules, key):
    want, ran_t, jumps_t = baseline(theirs, framework, cover, modules)
    got, ran_m, jumps_m = baseline(mine, framework, cover, modules)
    if not want or not all(want.values()):
        tell('brief', refused='original')
        return
    if got is None:
        tell('brief', refused='mine')
        return
    mutants = [(m, src) for m, src in mutants_of(files[cover]) if m['line'] + 1 in ran_t | ran_m]
    known = BRIEFS.setdefault(key, {})
    limit(max(jumps_t, jumps_m))
    # The names that failed; every one when the module could not even be imported
    failed = lambda r, every: {n for n, ok in r.items() if not ok} if r is not None else set(every)
    caught_t, caught_m = {}, {}
    for i, (meta, src) in enumerate(mutants):
        tell('brief-progress', done=i, of=len(mutants))
        write(cover, src)
        if meta['id'] not in known:
            known[meta['id']] = failed(on_mutant(theirs, framework, modules), want)
        caught_t[meta['id']] = known[meta['id']]
        caught_m[meta['id']] = failed(on_mutant(mine, framework, modules), got)
    out = {}
    for name in want:
        need = [i for i, names in caught_t.items() if name in names]
        out[name] = {'written': name in got, 'passes': bool(got.get(name)),
                     'need': need, 'missed': [i for i in need if name not in caught_m[i]]}
    tell('brief', tests=out, mutants=[m for m, _ in mutants])
