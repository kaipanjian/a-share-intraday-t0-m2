"""Python reference inference and causality verification package for A-share Intraday T+0 M2 v7."""

from .common import (
    DEFAULT_ASSET_DIR,
    SLOT_TIME_STRS,
    SignalEvent,
    causal_sigma_30m_series_dyn,
    check_ex_date_jump,
    extract_code6,
    get_board,
    get_board_limit,
    is_star_symbol,
    reconstruct_golden_case_inputs,
    slot_to_end_ms,
)
from .layer1_pool import compute_single_day_dna
from .layer2_regime import (
    compute_layer2_slot_features,
    compute_layer2_stock_series,
    load_market_breadth_from_csv,
    load_market_breadth_from_dataframe,
    load_market_breadth_from_json,
)
from .m2_engine_v7 import M2V7Engine, load_v7_engine

__all__ = [
    "DEFAULT_ASSET_DIR",
    "SLOT_TIME_STRS",
    "SignalEvent",
    "M2V7Engine",
    "load_v7_engine",
    "causal_sigma_30m_series_dyn",
    "check_ex_date_jump",
    "extract_code6",
    "get_board",
    "get_board_limit",
    "is_star_symbol",
    "reconstruct_golden_case_inputs",
    "slot_to_end_ms",
    "compute_single_day_dna",
    "compute_layer2_slot_features",
    "compute_layer2_stock_series",
    "load_market_breadth_from_csv",
    "load_market_breadth_from_dataframe",
    "load_market_breadth_from_json",
]
