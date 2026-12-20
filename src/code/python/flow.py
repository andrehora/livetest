# ---------- Flow: the control flow of each function with a branch ----------
# Read from the syntax tree, for the flow view. A function is a list of items:
# a block of plain statements (ending the flow when its last one returns,
# raises, breaks or continues), an if with its two arms, a loop with its body,
# a try with its handlers, or a match with its cases. Lines count from 0.
TRIES = (ast.Try,) + ((ast.TryStar,) if hasattr(ast, 'TryStar') else ())
BRANCHY = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.Match) + TRIES
TERMINAL = (ast.Return, ast.Raise, ast.Break, ast.Continue)

def flows_of(src):
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return []
    text = src.split(chr(10))
    first = lambda n: text[n.lineno - 1].strip()

    def seq(body):
        items = []
        def stmt(s):
            last = items[-1] if items else None
            if not (last and last['t'] == 'block' and not last['end']):
                last = {'t': 'block', 'lines': [], 'texts': [], 'end': False}
                items.append(last)
            last['lines'].append(s.lineno - 1)
            last['texts'].append(first(s))
            last['end'] = isinstance(s, TERMINAL)
        def add(stmts):
            for s in stmts:
                if isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant) and isinstance(s.value.value, str):
                    continue                                # a docstring
                if isinstance(s, ast.If):
                    word = 'elif' if first(s).startswith('elif') else 'if'
                    items.append({'t': 'if', 'line': s.lineno - 1, 'text': word + ' ' + ast.unparse(s.test),
                                  'then': seq(s.body), 'else': seq(s.orelse)})
                elif isinstance(s, (ast.For, ast.AsyncFor)):
                    items.append({'t': 'loop', 'line': s.lineno - 1, 'body': seq(s.body),
                                  'text': 'for ' + ast.unparse(s.target) + ' in ' + ast.unparse(s.iter)})
                    add(s.orelse)
                elif isinstance(s, ast.While):
                    items.append({'t': 'loop', 'line': s.lineno - 1, 'text': 'while ' + ast.unparse(s.test), 'body': seq(s.body)})
                    add(s.orelse)
                elif isinstance(s, TRIES):
                    items.append({'t': 'try', 'line': s.lineno - 1, 'text': 'try', 'body': seq(s.body + s.orelse),
                                  'handlers': [{'line': h.lineno - 1, 'body': seq(h.body),
                                                'text': 'except' + (' ' + ast.unparse(h.type) if h.type else '') + (' as ' + h.name if h.name else '')}
                                               for h in s.handlers]})
                    add(s.finalbody)
                elif isinstance(s, ast.Match):
                    items.append({'t': 'match', 'line': s.lineno - 1, 'text': 'match ' + ast.unparse(s.subject),
                                  'cases': [{'line': c.pattern.lineno - 1, 'body': seq(c.body),
                                             'text': 'case ' + ast.unparse(c.pattern) + (' if ' + ast.unparse(c.guard) if c.guard else '')}
                                            for c in s.cases]})
                elif isinstance(s, (ast.With, ast.AsyncWith)):
                    stmt(s)
                    add(s.body)
                else:
                    stmt(s)
        add(body)
        return items

    def branchy(fn):
        todo = list(fn.body)
        while todo:
            n = todo.pop()
            if isinstance(n, BRANCHY):
                return True
            if not isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
                todo.extend(ast.iter_child_nodes(n))
        return False

    out = []
    def visit(body, prefix):
        for n in body:
            if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                if branchy(n):
                    out.append({'name': prefix + n.name, 'line': n.lineno - 1,
                                'text': first(n).removesuffix(':'), 'body': seq(n.body)})
                visit(n.body, prefix + n.name + '.')
            elif isinstance(n, ast.ClassDef):
                visit(n.body, prefix + n.name + '.')
    visit(tree.body, '')
    return out
