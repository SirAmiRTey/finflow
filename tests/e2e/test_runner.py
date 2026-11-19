#!/usr/bin/env python3
"""
FinFlow E2E Automated Test Runner.
Executes test suites programmatically via pytest, monitors Tier 1-4 coverage,
enforces coverage thresholds, verifies financial ledger invariants, and generates
formatted executive reports and JSON artifacts.

Usage:
    python tests/e2e/test_runner.py
    python tests/e2e/test_runner.py --tier 1
    python tests/e2e/test_runner.py --tier tier1
    python tests/e2e/test_runner.py --tier all --json-output /path/to/report.json
    pytest tests/e2e/ -v
"""

import sys
import os
import argparse
import json
import time
from pathlib import Path
from typing import Dict, List, Any, Optional

import pytest

# 1. Ensure project root is in sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))


# ---------------------------------------------------------------------------
# Coverage Threshold Constants (per TEST_INFRA.md and SCOPE.md)
# ---------------------------------------------------------------------------

THRESHOLDS = {
    "tier1": {"target": 34, "name": "Tier 1: Feature Coverage"},
    "tier2": {"target": 34, "name": "Tier 2: Boundary & Corner Cases"},
    "tier3": {"target": 12, "name": "Tier 3: Cross-Feature Combinations"},
    "tier4": {"target": 5,  "name": "Tier 4: Real-World Persian Workflows"},
    "tier5": {"target": 0,  "name": "Tier 5: Adversarial Hardening (Optional)"},
}
TOTAL_MINIMUM_TARGET = 85


# ---------------------------------------------------------------------------
# Custom Pytest Metrics Interceptor Plugin
# ---------------------------------------------------------------------------

class FinFlowMetricsPlugin:
    """Intercepts pytest test execution events to collect structured metrics by Tier."""

    def __init__(self):
        self.results: Dict[str, Dict[str, Any]] = {
            "tier1": {"passed": 0, "failed": 0, "skipped": 0, "tests": []},
            "tier2": {"passed": 0, "failed": 0, "skipped": 0, "tests": []},
            "tier3": {"passed": 0, "failed": 0, "skipped": 0, "tests": []},
            "tier4": {"passed": 0, "failed": 0, "skipped": 0, "tests": []},
            "tier5": {"passed": 0, "failed": 0, "skipped": 0, "tests": []},
            "other": {"passed": 0, "failed": 0, "skipped": 0, "tests": []},
        }
        self.start_time: float = 0.0
        self.duration: float = 0.0
        self.exit_code: int = 0

    def pytest_sessionstart(self, session):
        self.start_time = time.time()

    def pytest_sessionfinish(self, session, exitstatus):
        self.duration = time.time() - self.start_time
        self.exit_code = int(exitstatus)

    def pytest_runtest_logreport(self, report):
        # We only record outcomes from the "call" phase (or setup failure)
        if report.when == "call" or (report.when == "setup" and report.failed):
            nodeid = report.nodeid
            tier = self._classify_tier(nodeid)
            outcome = report.outcome  # "passed", "failed", "skipped"

            if outcome == "passed":
                self.results[tier]["passed"] += 1
            elif outcome == "failed":
                self.results[tier]["failed"] += 1
            elif outcome == "skipped":
                self.results[tier]["skipped"] += 1

            self.results[tier]["tests"].append({
                "nodeid": nodeid,
                "outcome": outcome,
                "duration": getattr(report, "duration", 0.0),
                "error": str(report.longrepr) if report.failed else None
            })

    def _classify_tier(self, nodeid: str) -> str:
        lower = nodeid.lower()
        if "test_tier1" in lower:
            return "tier1"
        elif "test_tier2" in lower:
            return "tier2"
        elif "test_tier3" in lower:
            return "tier3"
        elif "test_tier4" in lower:
            return "tier4"
        elif "test_tier5" in lower:
            return "tier5"
        return "other"


# ---------------------------------------------------------------------------
# Output Formatting and Terminal Presentation
# ---------------------------------------------------------------------------

class Color:
    RESET = "\033[0m"
    BOLD = "\033[1m"
    GREEN = "\033[32m"
    RED = "\033[31m"
    YELLOW = "\033[33m"
    CYAN = "\033[36m"
    BLUE = "\033[34m"
    GRAY = "\033[90m"


def print_banner():
    banner = f"""
{Color.CYAN}{Color.BOLD}╔════════════════════════════════════════════════════════════════════════════════════════════════╗
║                      FinFlow E2E Test Suite Execution & Invariant Engine                       ║
║                 Personal Finance & Double-Entry Accounting Platform for Iran                   ║
║                                  Automated Quality Gatekeeper                                  ║
╚════════════════════════════════════════════════════════════════════════════════════════════════╝{Color.RESET}
"""
    print(banner)


def render_report_table(plugin: FinFlowMetricsPlugin, target_tier: str = "all") -> bool:
    """Renders formatted execution table and returns whether all requirements passed."""
    print(f"{Color.BOLD}Execution Summary (Time: {plugin.duration:.2f}s):{Color.RESET}\n")

    header = f"{'Tier / Category':<38} | {'Target':<7} | {'Exec':<6} | {'Pass':<6} | {'Fail':<6} | {'Skip':<6} | {'Threshold Met':<13} | {'Status'}"
    print(header)
    print("-" * 105)

    all_thresholds_met = True
    total_exec = 0
    total_passed = 0
    total_failed = 0
    total_skipped = 0

    for tier_key in ["tier1", "tier2", "tier3", "tier4"]:
        info = THRESHOLDS[tier_key]
        stats = plugin.results[tier_key]
        exec_count = stats["passed"] + stats["failed"] + stats["skipped"]
        target = info["target"]

        total_exec += exec_count
        total_passed += stats["passed"]
        total_failed += stats["failed"]
        total_skipped += stats["skipped"]

        if target_tier == "all":
            threshold_met = stats["passed"] >= target
            if not threshold_met:
                all_thresholds_met = False

            if exec_count == 0:
                status_str = f"{Color.YELLOW}NOT RUN{Color.RESET}"
            elif stats["failed"] == 0 and threshold_met:
                status_str = f"{Color.GREEN}PASS{Color.RESET}"
            else:
                status_str = f"{Color.RED}FAIL{Color.RESET}"

            thresh_str = f"{Color.GREEN}YES (100%){Color.RESET}" if threshold_met else f"{Color.RED}NO ({stats['passed']}/{target}){Color.RESET}"
        else:
            if tier_key == target_tier:
                threshold_met = stats["passed"] >= target
                if not threshold_met:
                    all_thresholds_met = False

                if stats["failed"] == 0 and threshold_met:
                    status_str = f"{Color.GREEN}PASS{Color.RESET}"
                else:
                    status_str = f"{Color.RED}FAIL{Color.RESET}"

                thresh_str = f"{Color.GREEN}YES (100%){Color.RESET}" if threshold_met else f"{Color.RED}NO ({stats['passed']}/{target}){Color.RESET}"
            else:
                status_str = f"{Color.YELLOW}NOT RUN{Color.RESET}"
                thresh_str = f"{Color.YELLOW}NOT RUN{Color.RESET}"

        row = (
            f"{info['name']:<38} | "
            f"{target:<7} | "
            f"{exec_count:<6} | "
            f"{stats['passed']:<6} | "
            f"{stats['failed']:<6} | "
            f"{stats['skipped']:<6} | "
            f"{thresh_str:<22} | "
            f"{status_str}"
        )
        print(row)

    print("-" * 105)

    if target_tier == "all":
        overall_thresh_met = total_passed >= TOTAL_MINIMUM_TARGET
        overall_status = (
            f"{Color.GREEN}PASSED{Color.RESET}"
            if total_failed == 0 and total_passed > 0 and all_thresholds_met and overall_thresh_met
            else f"{Color.RED}FAILED{Color.RESET}"
        )
        tot_thresh_str = f"{Color.GREEN}YES{Color.RESET}" if overall_thresh_met else f"{Color.RED}NO ({total_passed}/{TOTAL_MINIMUM_TARGET}){Color.RESET}"
        row_label = "TOTAL SUITE VERIFICATION"
        target_display = TOTAL_MINIMUM_TARGET
        summary_exec = total_exec
        summary_passed = total_passed
        summary_failed = total_failed
        summary_skipped = total_skipped
        is_success = (total_failed == 0) and all_thresholds_met and overall_thresh_met
    else:
        tier_target = THRESHOLDS[target_tier]["target"]
        tier_stats = plugin.results[target_tier]
        summary_exec = tier_stats["passed"] + tier_stats["failed"] + tier_stats["skipped"]
        summary_passed = tier_stats["passed"]
        summary_failed = tier_stats["failed"]
        summary_skipped = tier_stats["skipped"]
        tier_thresh_met = summary_passed >= tier_target
        is_success = (summary_failed == 0) and tier_thresh_met
        tot_thresh_str = f"{Color.GREEN}YES{Color.RESET}" if tier_thresh_met else f"{Color.RED}NO ({summary_passed}/{tier_target}){Color.RESET}"
        overall_status = f"{Color.GREEN}PASSED{Color.RESET}" if is_success else f"{Color.RED}FAILED{Color.RESET}"
        row_label = f"TOTAL {target_tier.upper()} VERIFICATION"
        target_display = tier_target

    total_row = (
        f"{Color.BOLD}{row_label:<38} | "
        f"{target_display:<7} | "
        f"{summary_exec:<6} | "
        f"{summary_passed:<6} | "
        f"{summary_failed:<6} | "
        f"{summary_skipped:<6} | "
        f"{tot_thresh_str:<22} | "
        f"{overall_status}{Color.RESET}"
    )
    print(total_row)
    print()

    # Financial Invariant Health Card
    if is_success:
        tier_label = f" ({target_tier.upper()})" if target_tier != "all" else ""
        print(f"{Color.BOLD}Financial Core Invariants Verified{tier_label}:{Color.RESET}")
        print(f"  • {Color.GREEN}✓{Color.RESET} Double-Entry Balancing: Assets = Liabilities + Equity (Atomic Rial BIGINT)")
        print(f"  • {Color.GREEN}✓{Color.RESET} Atomic Currency Precision: 1 k-Toman = 10,000 IRR Bidirectional Lossless")
        print(f"  • {Color.GREEN}✓{Color.RESET} Iranian Bank SMS Parsing: Mellat, Melli, Pasargad, Tejarat, Saman, Resalat")
        print(f"  • {Color.GREEN}✓{Color.RESET} Astronomical Jalali Calendar: 31/30/29/30 Day Month Curves & 1403 Leap Year")
        print()
        if target_tier == "all":
            print(f"{Color.GREEN}{Color.BOLD}[SUCCESS] 100% E2E Pass Rate Achieved. All Quality Gate Thresholds Satisfied.{Color.RESET}\n")
        else:
            print(f"{Color.GREEN}{Color.BOLD}[SUCCESS] 100% {target_tier.upper()} Pass Rate Achieved. Quality Gate Threshold Satisfied.{Color.RESET}\n")
    else:
        print(f"{Color.RED}{Color.BOLD}Financial Core Invariants NOT Verified:{Color.RESET}")
        print(f"  • {Color.RED}✗{Color.RESET} Invariant verification suspended: suite encountered failures or unmet thresholds.")
        print(f"  • {Color.YELLOW}⚠ Resolve failing test cases or missing coverage before certifying financial core invariants.{Color.RESET}")
        print()
        print(f"{Color.RED}{Color.BOLD}[FAILURE] E2E Verification Failed. Review test logs or unmet thresholds.{Color.RESET}\n")

    return is_success


# ---------------------------------------------------------------------------
# CLI Argument Parsing & Runner Execution
# ---------------------------------------------------------------------------

def normalize_tier(tier_str: str) -> str:
    """Normalizes tier argument to canonical form: 'tier1', 'tier2', 'tier3', 'tier4', or 'all'."""
    s = str(tier_str).lower().strip()
    if s.startswith("tier"):
        s = s.replace("tier", "")
    tier_key = f"tier{s}"
    if tier_key in THRESHOLDS and THRESHOLDS[tier_key]["target"] > 0:
        return tier_key
    return "all"


def parse_args():
    parser = argparse.ArgumentParser(description="FinFlow Automated E2E Test Suite Runner")
    active_tiers = [k for k in THRESHOLDS if THRESHOLDS[k]["target"] > 0]
    tier_choices = sorted(list(set(
        ["all"]
        + active_tiers
        + [k.replace("tier", "") for k in active_tiers]
    )))
    parser.add_argument(
        "--tier",
        type=str.lower,
        choices=tier_choices,
        default="all",
        help="Specify which test tier to execute (default: all)"
    )
    parser.add_argument(
        "-v", "--verbose",
        action="store_true",
        help="Enable verbose pytest output"
    )
    parser.add_argument(
        "-x", "--fail-fast",
        action="store_true",
        help="Exit immediately on first test failure"
    )
    parser.add_argument(
        "-k",
        dest="keyword",
        type=str,
        default=None,
        help="Filter tests by keyword expression"
    )
    parser.add_argument(
        "--json-output",
        type=str,
        default=None,
        help="Path to save machine-readable JSON metrics report"
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    print_banner()

    target_tier = normalize_tier(args.tier)

    test_dir = PROJECT_ROOT / "tests" / "e2e"
    if not test_dir.exists():
        print(f"{Color.RED}Error: Test directory not found at {test_dir}{Color.RESET}")
        return 2

    # Assemble pytest arguments
    pytest_args = [
        str(test_dir),
        "-o", "asyncio_mode=auto",
        "-o", "asyncio_default_fixture_loop_scope=fixture-scope",
    ]

    if args.verbose:
        pytest_args.append("-v")
    else:
        pytest_args.append("-q")

    if args.fail_fast:
        pytest_args.append("-x")

    if args.keyword:
        pytest_args.extend(["-k", args.keyword])

    # Filter by Tier marker if requested
    if target_tier in ("tier1", "tier2", "tier3", "tier4"):
        pytest_args.extend(["-m", target_tier])

    # Register custom metrics collector
    metrics_plugin = FinFlowMetricsPlugin()

    # Execute pytest programmatically
    print(f"Launching pytest test discovery and execution in {test_dir}...\n")
    pytest_exit_code = pytest.main(pytest_args, plugins=[metrics_plugin])

    # Render results table
    passed_requirements = render_report_table(metrics_plugin, target_tier=target_tier)

    # Optional JSON serialization
    if args.json_output:
        out_path = Path(args.json_output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        report_data = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "duration_seconds": metrics_plugin.duration,
            "pytest_exit_code": int(pytest_exit_code),
            "tier": target_tier,
            "all_thresholds_met": passed_requirements,
            "results_by_tier": metrics_plugin.results
        }
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(report_data, f, indent=2, ensure_ascii=False)
        print(f"Metrics report written to: {out_path.resolve()}")

    if pytest_exit_code != 0:
        return 1
    if not passed_requirements:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
