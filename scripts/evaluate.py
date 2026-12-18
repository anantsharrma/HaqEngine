"""Score held-out, independently reviewed outcomes from stdin. Print aggregates only."""
from collections import Counter, defaultdict
import json
import math
import sys


def lower(correct, n):
    """Lower endpoint of a two-sided 95% Wilson score interval."""
    if not n:
        return None
    z = 1.95996398454
    p = correct / n
    return (p + z*z/(2*n) - z*math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n)


def metrics(c):
    size = c.total()
    tp, tn, fp, fn, missed = (c[k] for k in ("tp","tn","fp","fn","unresolved_positive"))
    ratio = lambda x, n: x/n if n else None
    return dict(cases=size, correct=tp+tn, false_matches=fp, missed=fn+missed,
                unresolved=size-tp-tn-fp-fn, accuracy=ratio(tp+tn,size),
                precision=ratio(tp,tp+fp), recall=ratio(tp,tp+fn+missed),
                accuracy_lower_95=lower(tp+tn,size))


def evaluate(rows):
    groups = defaultdict(Counter)
    seen = set()
    for r in rows:
        key = (r["case_id"], r["scheme"])
        if (key in seen or not all(isinstance(v,str) and v for v in key)
                or not r["evidence"].startswith("https://")
                or not r["reviewed_on"] or r["independent"] is not True
                or type(r["eligible"]) is not bool):
            raise ValueError("duplicate or incomplete reference case")
        seen.add(key)
        prediction, truth = r["prediction"], r["eligible"]
        if prediction == "possible":
            outcome = "tp" if truth else "fp"
        elif prediction == "excluded":
            outcome = "fn" if truth else "tn"
        elif prediction in {"missing","review"}:
            outcome = "unresolved_positive" if truth else "unresolved_negative"
        else:
            raise ValueError("unknown prediction")
        groups[key[1]][outcome] += 1
    if not groups:
        raise ValueError("no reference cases")
    return {"overall":metrics(sum(groups.values(),Counter())),
            "schemes":{k:metrics(c) for k,c in groups.items()}}


if __name__ == "__main__":
    print(json.dumps(evaluate(json.loads(line) for line in sys.stdin),indent=2))
