from __future__ import annotations

import math


def selection_class(alpha: float, beta: float, p_value: float | None, threshold: float = 0.1) -> str:
    if p_value is None or p_value > threshold:
        return "neutral"
    if beta > alpha:
        return "diversifying"
    if alpha > beta:
        return "purifying"
    return "neutral"


def omega(alpha: float, beta: float) -> float | None:
    if alpha <= 0:
        return None if beta <= 0 else math.inf
    return beta / alpha


def finite_omega(alpha: float, beta: float, cap: float = 999.0) -> float:
    value = omega(alpha, beta)
    if value is None:
        return 0.0
    if math.isinf(value):
        return cap
    return value
