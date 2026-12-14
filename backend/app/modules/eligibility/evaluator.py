from typing import Any
from app.db.models import EligibilityRule, EligibilityRuleSet

ELIGIBLE_MESSAGE = (
    "Potentially eligible — this is a preliminary screening result, not an approval. "
    "Your application will be reviewed by an authorized officer."
)
NOT_ELIGIBLE_MESSAGE = (
    "Not eligible under the current scheme criteria. Review the conditions below for details."
)


def _evaluate_rule(rule: EligibilityRule, inputs: dict[str, Any]) -> bool:
    val = inputs.get(rule.field_key)
    expected = rule.expected_value_json
    op = rule.operator

    if op == "is_true":
        return bool(val) is True
    if op == "is_false":
        return val is False or (val is not None and bool(val) is False)
    if op == "non_empty":
        return val is not None and str(val).strip() != ""

    if val is None:
        return False

    try:
        if op == "eq":
            return val == expected
        if op == "lte":
            return float(val) <= float(expected)
        if op == "lt":
            return float(val) < float(expected)
        if op == "gte":
            return float(val) >= float(expected)
        if op == "gt":
            return float(val) > float(expected)
    except (TypeError, ValueError):
        return False

    return False


def evaluate_rule_set(rule_set: EligibilityRuleSet, inputs: dict[str, Any]) -> dict[str, Any]:
    """Deterministically evaluate all rules in an active EligibilityRuleSet."""
    passed: list[dict[str, Any]] = []
    failed: list[dict[str, Any]] = []

    for rule in sorted(rule_set.rules, key=lambda r: r.sort_order):
        ok = _evaluate_rule(rule, inputs)
        entry = {
            "rule_key": rule.rule_key,
            "field_key": rule.field_key,
            "actual_value": inputs.get(rule.field_key),
            "expected_value": rule.expected_value_json,
            "operator": rule.operator,
            "message": rule.pass_message if ok else rule.failure_message,
        }
        if ok:
            passed.append(entry)
        else:
            failed.append(entry)

    eligible = len(failed) == 0
    return {
        "eligible": eligible,
        "rule_set_id": rule_set.id,
        "rule_set_version": rule_set.version,
        "passed_conditions": passed,
        "failed_conditions": failed,
        "reasons": [item["message"] for item in failed],
        "result_message": ELIGIBLE_MESSAGE if eligible else NOT_ELIGIBLE_MESSAGE,
        "fictional_demo_rule": True,
    }
