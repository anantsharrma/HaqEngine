from scripts.evaluate import evaluate
import pytest


def case(i, prediction, eligible):
    return dict(case_id=str(i), scheme="test", evidence="https://test.invalid/",
                reviewed_on="2026-12-18", independent=True, prediction=prediction,
                eligible=eligible)


def test_holdout_coverage():
    result = evaluate([case(1,"possible",True), case(2,"review",True),
                       case(3,"excluded",False), case(4,"possible",False)])["overall"]
    assert result["accuracy"] == result["precision"] == result["recall"] == .5
    assert result["missed"] == result["unresolved"] == 1
    assert 0 < result["accuracy_lower_95"] < .5


def test_never_count_duplicates_or_unreviewed_cases():
    item = case(1,"possible",True)
    for rows in [[], [item, item], [dict(item, independent=False)]]:
        with pytest.raises(ValueError):
            evaluate(rows)
