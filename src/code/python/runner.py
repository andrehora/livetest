# ---------- Python mode's runner: run first of the files worker.js runs ----------
# worker.js runs runner, installed, cover, flow, mutate, smells and create, in
# that order, in one namespace: a name of one is the others' too. The jobs it
# calls are run, check, measure, mutate, list_mutants, list_smells, brief and view.
#
# Each run writes the files again and forgets the modules a previous run
# imported, or the tests would run against the code as it was. No bytecode is
# written, so an edit inside the same second cannot be served from a stale .pyc.
import ast, contextlib, dis, importlib, importlib.util, inspect, io, json, os, re, sys, time, traceback, types, unittest, pytest
sys.dont_write_bytecode = True
os.makedirs('/work', exist_ok=True)
os.chdir('/work')
if '/work' not in sys.path:
    sys.path.insert(0, '/work')
FILES = set()

def tell(kind, **data):
    emit(json.dumps({'type': kind, **data}))

def write(name, src):
    with open(name, 'w') as f:
        f.write(src)

# ---------- pytest: a plugin reports each test ----------
def crash(report):
    lr = report.longrepr
    if isinstance(lr, tuple):                       # a skip: (path, lineno, reason)
        return {'message': lr[2].removeprefix('Skipped: '), 'frames': []}
    rc = getattr(lr, 'reprcrash', None)
    entries = getattr(getattr(lr, 'reprtraceback', None), 'reprentries', None) or []
    pairs = [(e.reprfileloc.path, e.reprfileloc.lineno) for e in entries if getattr(e, 'reprfileloc', None)]
    if rc:
        return {'message': rc.message, 'frames': frames(pairs or [(rc.path, rc.lineno)])}
    text = str(lr or '').strip()
    return {'message': text.splitlines()[-1] if text else '',
            'frames': frames((p, int(n)) for p, n in re.findall(r'^(\S+\.py):(\d+)', text, re.M))}

class Reporter:
    def pytest_collection_finish(self, session):
        tell('collected', tests=[{'id': i.nodeid, 'name': i.name, 'line': i.location[1] or 0} for i in session.items])

    def pytest_collectreport(self, report):
        if report.failed:
            tell('collect-error', **crash(report))

    def pytest_runtest_logstart(self, nodeid, location):
        tell('start', id=nodeid)

    # The call decides a test, unless its setup failed or skipped it, or its
    # teardown failed after it passed
    def pytest_runtest_logreport(self, report):
        if report.when == 'call' or report.outcome != 'passed':
            outcome = 'error' if report.failed and report.when != 'call' else report.outcome
            info = crash(report) if outcome != 'passed' else {}
            tell('result', id=report.nodeid, outcome=outcome, ms=round(report.duration * 1000), **info)

def run_pytest(target):
    args = [target, '-v', '-rP', '--color=no', '--capture=sys', '-p', 'no:cacheprovider']
    return int(pytest.main(args, plugins=[Reporter()]))

# ---------- unittest: a result class reports each test ----------
def uid(test):
    module, cls, method = test.id().rsplit('.', 2)
    return f'{module}.py::{cls}::{method}'

def real(test):
    return isinstance(test, unittest.TestCase) and type(test).__name__ != '_FailedTest'

def tests_in(suite):
    for t in suite:
        if isinstance(t, unittest.TestSuite):
            yield from tests_in(t)
        else:
            yield t

def line_of(test):
    try:
        return inspect.getsourcelines(getattr(test, test._testMethodName))[1] - 1
    except Exception:
        return 0

def failure(err):
    return {'message': traceback.format_exception_only(err[0], err[1])[-1].strip(),
            'frames': frames((f.filename, f.lineno) for f in traceback.extract_tb(err[2]))}

class Result(unittest.TextTestResult):
    def startTest(self, test):
        super().startTest(test)
        self.t0 = time.perf_counter()
        if real(test):
            tell('start', id=uid(test))

    def end(self, test, outcome, info=None):
        if not real(test):                          # the file did not import
            tell('collect-error', **(info or {}))
            return
        ms = round((time.perf_counter() - self.t0) * 1000)
        tell('result', id=uid(test), outcome=outcome, ms=ms, **(info or {}))

    def addSuccess(self, test):
        super().addSuccess(test)
        self.end(test, 'passed')

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.end(test, 'failed', failure(err))

    def addError(self, test, err):
        super().addError(test, err)
        self.end(test, 'error', failure(err))

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.end(test, 'skipped', {'message': reason, 'frames': []})

    # A failing subTest fails its test, which then reports once, as failed
    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self.sub_failed = failure(err)

    def stopTest(self, test):
        sub = getattr(self, 'sub_failed', None)
        if sub and real(test):
            self.end(test, 'failed', sub)
        self.sub_failed = None
        super().stopTest(test)

def run_unittest(target):
    file, *rest = target.split('::')
    name = '.'.join([file.removesuffix('.py'), *rest])
    suite = unittest.TestLoader().loadTestsFromName(name)
    tell('collected', tests=[{'id': uid(t), 'name': t._testMethodName, 'line': line_of(t)}
                             for t in tests_in(suite) if real(t)])
    result = unittest.TextTestRunner(stream=sys.stdout, verbosity=2, resultclass=Result).run(suite)
    if not result.testsRun:
        return 5
    return 0 if result.wasSuccessful() else 1

# ---------- Quiet runs: which tests failed, by name ----------
# Every test runs to the end, and what is kept is the names of the tests that
# failed, for Mutation, Create, Coverage of every example and GitHub pairs.
# Names, not ids, so the class you put a test in is yours to choose; a
# parametrized test fails when any of its cases does. None when the file did
# not load.
def failing(target, framework, modules):
    forget(modules)
    sink, names, bad = io.StringIO(), set(), set()
    with contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
        if framework == 'pytest':
            class Collect:
                def pytest_runtest_logreport(self, report):
                    name = report.nodeid.split('::')[-1].split('[')[0]
                    names.add(name)
                    if report.failed:
                        bad.add(name)
            code = int(pytest.main([target, '-q', '--color=no', '--capture=sys', '-p', 'no:cacheprovider'], plugins=[Collect()]))
            if code not in (0, 1, 5):
                return None
        else:
            try:
                suite = unittest.TestLoader().loadTestsFromName(target.removesuffix('.py'))
            except Exception:
                return None
            tests = [t for t in tests_in(suite)]
            if any(not real(t) for t in tests):
                return None
            names.update(t._testMethodName for t in tests)
            result = unittest.TestResult()
            suite.run(result)
            for t, _ in result.failures + result.errors:
                bad.add(getattr(t, 'test_case', t)._testMethodName)
    return {n: n not in bad for n in names}

# What the example's own tests catch, kept while the code and they stay the same
# run quietly, then its files are taken away again, so no pair imports
# another's. Each test's name and whether it passed; None when it did not load.
def check(files, target, framework, example):
    modules = write_files(files)
    try:
        results = failing(target, framework, modules)
    except BaseException:
        results = None
    finally:
        forget(modules)
        for name in files:
            try:
                os.remove(name)
            except OSError:
                pass
            FILES.discard(name)
    tell('checked', example=example, results=results)

def run(files, target, framework, cover=None):
    forget(write_files(files))
    tests = lambda: run_pytest(target) if framework == 'pytest' else run_unittest(target)
    if not (MON and cover in files):
        return tests()
    try:
        with coverage_on(cover):
            return tests()
    finally:
        lines, hit, branches = covered(files[cover])
        tell('coverage', file=cover, lines=lines, hit=hit, branches=branches, flows=flows_of(files[cover]))
