"""Exécution du code des élèves dans Pyodide (éditeur Python du site, voir python.worker.ts).

Chargé une seule fois dans le worker ; le worker appelle ensuite `uranus_run` pour chaque exécution.
"""

import ast
import io
import json
import linecache
import math
import sys
import traceback
import types
from contextlib import redirect_stdout

# Nom de fichier affiché dans les messages d'erreur, comme dans un éditeur classique (Thonny…).
CODE_FILE = "main.py"
PRELUDE_FILE = "<prelude>"
TEST_FILE = "<test>"

# Tableau de suivi : nombre d'étapes enregistrées au plus, longueur des valeurs et des affichages.
TRACE_MAX_STEPS = 500
TRACE_VALUE_MAX = 60
TRACE_OUTPUT_MAX = 200


def _register_source(filename: str, source: str) -> None:
    """Permet aux traceback d'afficher la ligne fautive (le code n'existe pas sur disque)."""
    linecache.cache[filename] = (len(source), None, source.splitlines(keepends=True), filename)


def _describe(exc: BaseException, in_prelude: bool) -> dict:
    """Décrit une exception, avec un traceback limité au code de l'élève."""
    line = None
    if isinstance(exc, SyntaxError) and exc.filename == CODE_FILE:
        line = exc.lineno
    else:
        for frame in traceback.extract_tb(exc.__traceback__):
            if frame.filename == CODE_FILE:
                line = frame.lineno

    summary = traceback.TracebackException.from_exception(exc)
    user_frames = [frame for frame in summary.stack if frame.filename in (CODE_FILE, PRELUDE_FILE)]
    summary.stack = traceback.StackSummary.from_list(user_frames)

    return {
        "type": type(exc).__name__,
        "bases": [cls.__name__ for cls in type(exc).__mro__[1:]],
        "message": str(exc),
        "line": line,
        "traceback": "".join(summary.format(chain=False)),
        "inPrelude": in_prelude,
    }


def _evaluate(node: ast.expr, namespace: dict):
    expression = ast.fix_missing_locations(ast.Expression(body=node))
    return eval(compile(expression, TEST_FILE, "eval"), namespace)


def _equal(got, expected) -> bool:
    """Égalité, avec une tolérance pour les flottants (0.1 + 0.2 == 0.3)."""
    numbers = (int, float)
    if (
        isinstance(got, numbers)
        and isinstance(expected, numbers)
        and not isinstance(got, bool)
        and not isinstance(expected, bool)
        and (isinstance(got, float) or isinstance(expected, float))
    ):
        return math.isclose(got, expected, rel_tol=1e-9, abs_tol=1e-12)
    return got == expected


def _run_test(expr: str, namespace: dict) -> dict:
    result = {"expr": expr, "ok": False}
    # Ce qu'affichent les fonctions testées ne doit pas se mêler à la sortie du programme.
    with redirect_stdout(io.StringIO()):
        try:
            node = ast.parse(expr, mode="eval").body
            if isinstance(node, ast.Compare) and len(node.ops) == 1 and isinstance(node.ops[0], ast.Eq):
                got = _evaluate(node.left, namespace)
                expected = _evaluate(node.comparators[0], namespace)
                result.update(ok=_equal(got, expected), got=repr(got), expected=repr(expected))
            else:
                result["ok"] = bool(_evaluate(node, namespace))
        except KeyboardInterrupt:
            raise
        except BaseException as exc:  # noqa: BLE001 - toute erreur fait échouer le test
            result["error"] = f"{type(exc).__name__}: {exc}"
    return result


def _shorten(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _is_data(name: str, value) -> bool:
    """Variable à montrer dans le tableau : ni nom interne, ni module, fonction ou classe."""
    return not name.startswith("_") and not isinstance(
        value, (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, type)
    )


class _OutputTee:
    """Remplace sys.stdout pendant le suivi : transmet l'affichage et le note pour la colonne « Affichage »."""

    def __init__(self, target, tracer: "_Tracer"):
        self._target = target
        self._tracer = tracer

    def write(self, text: str) -> int:
        self._tracer.output += text
        return self._target.write(text)

    def __getattr__(self, name: str):
        return getattr(self._target, name)


class _Tracer:
    """Tableau de suivi des variables : une étape par instruction exécutée dans le code de l'élève.

    L'événement « line » est émis AVANT l'exécution d'une ligne : l'étape d'une ligne est donc
    enregistrée à l'événement suivant du même cadre (ligne suivante ou fin de la fonction),
    avec les valeurs obtenues APRÈS son exécution, comme dans un tableau de suivi fait à la main.
    """

    def __init__(self, hidden: set):
        self.steps: list = []
        self.truncated = False
        self.output = ""
        self._hidden = hidden  # Noms définis par le code caché (prelude).
        self._pending: dict = {}  # cadre -> ligne en cours d'exécution

    def _record(self, frame: types.FrameType, line: int) -> bool:
        if len(self.steps) >= TRACE_MAX_STEPS:
            self.truncated = True
            sys.settrace(None)
            return False
        in_module = frame.f_code.co_name == "<module>"
        hidden = self._hidden if in_module else ()
        values = {
            name: _shorten(repr(value), TRACE_VALUE_MAX)
            for name, value in frame.f_locals.items()
            if name not in hidden and _is_data(name, value)
        }
        self.steps.append({
            "line": line,
            "scope": None if in_module else frame.f_code.co_name,
            "values": values,
            "output": _shorten(self.output, TRACE_OUTPUT_MAX),
        })
        self.output = ""
        return True

    def global_trace(self, frame: types.FrameType, event: str, arg):
        code = frame.f_code
        # Seulement le code de l'élève, sans les lambdas ni les expressions génératrices.
        if code.co_filename != CODE_FILE or (code.co_name.startswith("<") and code.co_name != "<module>"):
            return None
        return self.local_trace

    def local_trace(self, frame: types.FrameType, event: str, arg):
        if event in ("line", "return"):
            previous = self._pending.pop(frame, None)
            if previous is not None and not self._record(frame, previous):
                return None
            if event == "line":
                self._pending[frame] = frame.f_lineno
        return self.local_trace

    def table(self) -> dict:
        return {"steps": self.steps, "truncated": self.truncated}


def _execute_user_code(code: str, namespace: dict, tracer: "_Tracer | None") -> None:
    compiled = compile(code, CODE_FILE, "exec")
    if tracer is None:
        exec(compiled, namespace)
        return
    stdout = sys.stdout
    sys.stdout = _OutputTee(stdout, tracer)
    sys.settrace(tracer.global_trace)
    try:
        exec(compiled, namespace)
    finally:
        sys.settrace(None)
        sys.stdout = stdout


def _run_program(code: str, prelude: str, tests: list, trace: bool, result: dict) -> None:
    """Exécute le code caché, le code de l'élève puis les tests ; remplit `result`."""
    namespace = {"__name__": "__main__"}

    if prelude:
        _register_source(PRELUDE_FILE, prelude)
        try:
            exec(compile(prelude, PRELUDE_FILE, "exec"), namespace)
        except Exception as exc:  # noqa: BLE001
            result["error"] = _describe(exc, in_prelude=True)
            return

    _register_source(CODE_FILE, code)
    tracer = _Tracer(hidden=set(namespace)) if trace else None
    try:
        _execute_user_code(code, namespace, tracer)
    except SystemExit:
        pass  # exit() ou sys.exit() : fin normale du programme.
    except KeyboardInterrupt:
        result["interrupted"] = True
        return
    except BaseException as exc:  # noqa: BLE001
        result["error"] = _describe(exc, in_prelude=False)
        return
    finally:
        # Tableau rendu même si le programme s'arrête sur une erreur : il montre où et avec quelles valeurs.
        if tracer is not None:
            result["trace"] = tracer.table()

    if tests:
        try:
            result["tests"] = [_run_test(expr, namespace) for expr in tests]
        except KeyboardInterrupt:
            result["interrupted"] = True


def uranus_run(code: str, prelude: str, tests_json: str, trace: bool = False) -> str:
    """Exécute le code de l'élève dans un espace de noms neuf ; renvoie le résultat en JSON.

    Avec `trace`, le résultat contient aussi le tableau de suivi des variables (même en cas d'erreur).
    """
    result = {"error": None, "tests": None, "interrupted": False, "trace": None}
    tests = json.loads(tests_json)

    try:
        _run_program(code, prelude, tests, trace, result)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
    return json.dumps(result)
