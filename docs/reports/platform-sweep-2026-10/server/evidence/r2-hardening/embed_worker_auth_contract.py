# PS-SEC-INFRA-045 contract check without fastapi: extract _check_auth and the
# route functions from the worker source by AST, run _check_auth with a stub
# HTTPException, and prove every route except /health calls it first.
import ast, hmac, sys
src = open(sys.argv[1]).read()
tree = ast.parse(src)
fns = {n.name: n for n in tree.body if isinstance(n, ast.FunctionDef)}
class HTTPException(Exception):
    def __init__(self, status_code, detail=None): self.status_code = status_code
results = []
def run(token_env, header):
    ns = {"HTTPException": HTTPException, "hmac": hmac, "Optional": __import__("typing").Optional, "AUTH_TOKEN": token_env}
    exec(compile(ast.Module(body=[fns["_check_auth"]], type_ignores=[]), "x", "exec"), ns)
    try: ns["_check_auth"](header); return "ok"
    except HTTPException as e: return e.status_code
cases = [("", None, 503), ("", "Bearer anything", 503), ("tok", None, 401), ("tok", "Bearer nope", 403), ("tok", "Bearer tok", "ok"), ("tok", "tok", "ok"), ("tok", "Bearer tok ", "ok"), ("tok", "Bearer tokx", 403)]
for env, hdr, want in cases:
    got = run(env, hdr); results.append((env != "", hdr is not None, want, got)); assert got == want, (env, hdr, want, got)
routes = []
for n in tree.body:
    if isinstance(n, ast.FunctionDef):
        for d in n.decorator_list:
            if isinstance(d, ast.Call) and isinstance(d.func, ast.Attribute) and getattr(d.func.value, "id", None) == "app" and d.func.attr in ("get", "post", "put", "patch", "delete") and d.args:
                path = d.args[0].value
                first_calls = [c for c in ast.walk(n) if isinstance(c, ast.Call) and getattr(c.func, "id", None) == "_check_auth"]
                routes.append((path, bool(first_calls)))
for path, guarded in routes:
    if path == "/health": assert not guarded
    else: assert guarded, path
print(f"_check_auth cases {len(cases)}/{len(cases)}; routes {len(routes)}: every route except /health calls _check_auth ->", sorted(p for p, g in routes if g))
