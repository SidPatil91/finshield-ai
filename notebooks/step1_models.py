"""Step 1: ML scoring models for FinShield AI.

Judge question: where is ML used, and how is precision found?
ML is used only for Detect scoring (ranking transactions for human review).
Precision is TP / (TP + FP) on held-out test steps 621-743 at the stated
threshold; PR-AUC is average precision. History features use earlier steps
only. Balance columns and isFlaggedFraud are excluded from the main model
and appear only in the labelled leakage comparison and rule baselines.

Run with plain Python:  python notebooks/step1_models.py
Cells are marked with # %% so this also opens as a notebook script.
"""
# %%
import gc
import json
import random
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, precision_recall_curve
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", category=UserWarning)

SEED = 42
np.random.seed(SEED)
random.seed(SEED)

ALERTS_PER_DAY = 50
TRAIN_STEPS = (1, 500)
VAL_STEPS = (501, 620)
TEST_STEPS = (621, 743)
HISTORY_STEPS = 24
NEG_RATIO = 20
BOOTSTRAP_RESAMPLES = 200

try:
    ROOT = Path(__file__).resolve().parent.parent
except NameError:
    ROOT = Path.cwd()

RAW_CANDIDATES = [
    ROOT / "data/raw/PS_20174392719_1491204439457_Log.csv",
    ROOT / "data/raw/PS_20174392719_1491204439457_log.csv",
]
RAW_PATH = next((p for p in RAW_CANDIDATES if p.exists()), RAW_CANDIDATES[1])
METRICS_PATH = ROOT / "public/data/metrics.json"
ARTIFACT_DIR = ROOT / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
METRICS_PATH.parent.mkdir(parents=True, exist_ok=True)
print(f"Reading {RAW_PATH.name}")

# %%
# Load only needed columns with small dtypes. PaySim has no row id, so keep
# the original CSV row number as a stable id before filtering.
READ_COLS = [
    "step", "type", "amount", "nameOrig", "nameDest",
    "oldbalanceOrg", "newbalanceOrig", "oldbalanceDest", "newbalanceDest",
    "isFraud", "isFlaggedFraud",
]
DTYPES = {
    "step": "int16", "type": "category", "amount": "float64",
    "isFraud": "int8", "isFlaggedFraud": "int8",
}
raw = pd.read_csv(RAW_PATH, usecols=READ_COLS, dtype=DTYPES)
raw_rows = len(raw)
raw["row_id"] = np.arange(raw_rows, dtype=np.int64)
df = raw[raw["type"].isin(["TRANSFER", "CASH_OUT"])].copy()
del raw
gc.collect()
df["type"] = df["type"].astype(str)
df = df.reset_index(drop=True)
print(f"Kept {len(df):,} of {raw_rows:,} rows (TRANSFER and CASH_OUT)")

# %%
# History features are built from strictly earlier steps only. Accounts are
# turned into integer codes so lookups stay compact.
steps = df["step"].to_numpy(dtype=np.int32)
is_transfer = (df["type"] == "TRANSFER").to_numpy()
all_names = pd.concat([df["nameOrig"], df["nameDest"]], ignore_index=True)
name_codes, _uniques = pd.factorize(all_names)
name_codes = name_codes.astype(np.int32)
n_rows = len(df)
orig_codes = name_codes[:n_rows]
dest_codes = name_codes[n_rows:]
del all_names, name_codes, _uniques
gc.collect()


def prior_window_count(codes, steps_arr, window=HISTORY_STEPS):
    """Count rows in previous `window` steps for the same account code.

    Window is steps [s - window, s - 1]: same-step rows are never counted.
    """
    ev = pd.DataFrame({"acct": codes, "step": steps_arr})
    agg = ev.groupby(["acct", "step"], sort=False).size().rename("cnt").reset_index()
    agg = agg.sort_values(["acct", "step"], kind="mergesort").reset_index(drop=True)
    agg["cum_after"] = agg.groupby("acct", sort=False)["cnt"].cumsum()
    agg["cum_before"] = agg["cum_after"] - agg["cnt"]
    left = agg[["acct", "step", "cum_before"]].copy()
    left["target"] = left["step"] - (window + 1)
    right = agg[["acct", "step", "cum_after"]].rename(
        columns={"step": "r_step", "cum_after": "prior_cum"}
    )
    merged = pd.merge_asof(
        left.sort_values("target", kind="mergesort"),
        right.sort_values("r_step", kind="mergesort"),
        left_on="target", right_on="r_step", by="acct", direction="backward",
    )
    merged["prior_cum"] = merged["prior_cum"].fillna(0.0)
    merged["win_count"] = merged["cum_before"] - merged["prior_cum"]
    rows = pd.DataFrame({"acct": codes, "step": steps_arr})
    out = rows.merge(merged[["acct", "step", "win_count"]], on=["acct", "step"], how="left")
    return out["win_count"].fillna(0).to_numpy(dtype=np.int32)


# 1) recipient received count in previous 24 steps
df["dest_recv_24h"] = prior_window_count(dest_codes, steps)
gc.collect()
# 2) sender sent count in previous 24 steps
df["orig_sent_24h"] = prior_window_count(orig_codes, steps)
gc.collect()

# 3) recipient account seen in any earlier step (as sender or recipient)
first_seen = pd.Series(np.concatenate([steps, steps])).groupby(
    np.concatenate([orig_codes, dest_codes])
).min()
dest_first = pd.Series(dest_codes).map(first_seen).to_numpy(dtype=np.float64)
df["dest_seen_before"] = (dest_first < steps).astype(np.int8)
del first_seen, dest_first
gc.collect()

# 4) sender account appeared earlier as the destination of a TRANSFER
first_tr_dest = pd.Series(steps[is_transfer]).groupby(dest_codes[is_transfer]).min()
orig_as_tr_dest = pd.Series(orig_codes).map(first_tr_dest).to_numpy(dtype=np.float64)
df["orig_prev_transfer_dest"] = (orig_as_tr_dest < steps).astype(np.int8)
del first_tr_dest, orig_as_tr_dest
gc.collect()

# %%
# Shared model and metric helpers.
def fit_hgb(X_tr, y_tr, seed=SEED):
    """Train gradient boosting with all positives and ~1:20 negatives."""
    pos_idx = np.flatnonzero(y_tr == 1)
    neg_idx = np.flatnonzero(y_tr == 0)
    rng = np.random.default_rng(seed)
    n_neg = min(len(neg_idx), NEG_RATIO * max(len(pos_idx), 1))
    sampled_neg = rng.choice(neg_idx, size=n_neg, replace=False) if n_neg else np.array([], dtype=np.int64)
    idx = np.sort(np.concatenate([pos_idx, sampled_neg.astype(np.int64)]))
    clf = HistGradientBoostingClassifier(
        max_iter=200, learning_rate=0.06, max_leaf_nodes=31,
        min_samples_leaf=20, l2_regularization=1.0,
        early_stopping=False, random_state=seed,
    )
    clf.fit(X_tr[idx], y_tr[idx])
    return clf


def choose_threshold(scores, target_alerts):
    """Pick the score of the Kth highest validation row (ties may add alerts)."""
    scores = np.asarray(scores, dtype=np.float64)
    k = max(1, min(int(target_alerts), len(scores)))
    return float(np.partition(scores, -k)[-k])


def bootstrap_ci(y_bool, pred_bool, n_resamples=BOOTSTRAP_RESAMPLES, seed=SEED, chunk=20):
    """Vectorised bootstrap 95% CI for precision and recall on test rows."""
    tp_mask = y_bool & pred_bool
    fp_mask = (~y_bool) & pred_bool
    fn_mask = y_bool & (~pred_bool)
    n = len(y_bool)
    rng = np.random.default_rng(seed)
    tps, fps, fns = [], [], []
    remaining = n_resamples
    while remaining > 0:
        b = min(chunk, remaining)
        idx = rng.integers(0, n, size=(b, n), dtype=np.int32)
        tps.append(tp_mask[idx].sum(axis=1))
        fps.append(fp_mask[idx].sum(axis=1))
        fns.append(fn_mask[idx].sum(axis=1))
        remaining -= b
    tp = np.concatenate(tps).astype(np.float64)
    fp = np.concatenate(fps).astype(np.float64)
    fn = np.concatenate(fns).astype(np.float64)
    prec = np.divide(tp, tp + fp, out=np.zeros_like(tp), where=(tp + fp) > 0)
    rec = np.divide(tp, tp + fn, out=np.zeros_like(tp), where=(tp + fn) > 0)
    return {
        "resamples": int(n_resamples),
        "precision_ci95": [round(float(np.percentile(prec, 2.5)), 6), round(float(np.percentile(prec, 97.5)), 6)],
        "recall_ci95": [round(float(np.percentile(rec, 2.5)), 6), round(float(np.percentile(rec, 97.5)), 6)],
    }


def eval_scores(y_true, scores, threshold, k, days, inclusive=True, bootstrap=False):
    """All thresholded metrics for held-out test rows only."""
    y_b = np.asarray(y_true).astype(bool)
    sc = np.asarray(scores, dtype=np.float64)
    pred = (sc >= threshold) if inclusive else (sc > threshold)
    tp = int(np.sum(pred & y_b))
    fp = int(np.sum(pred & ~y_b))
    fn = int(np.sum(~pred & y_b))
    tn = int(np.sum(~pred & ~y_b))
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
    pr_auc = float(average_precision_score(y_true, sc)) if y_b.any() else 0.0
    k_eff = int(min(k, len(sc)))
    if k_eff > 0:
        order = np.argsort(-sc, kind="mergesort")[:k_eff]
        hits = int(y_b[order].sum())
        p_at_k = hits / k_eff
        r_at_k = hits / int(y_b.sum()) if y_b.sum() else 0.0
    else:
        p_at_k = r_at_k = 0.0
    alerts = int(pred.sum())
    res = {
        "threshold": float(threshold),
        "alerts": alerts,
        "alerts_per_day": round(alerts / days, 3),
        "precision": round(float(precision), 6),
        "recall": round(float(recall), 6),
        "f1": round(float(f1), 6),
        "pr_auc": round(pr_auc, 6),
        "k": int(k_eff),
        "precision_at_k": round(float(p_at_k), 6),
        "recall_at_k": round(float(r_at_k), 6),
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    }
    if bootstrap:
        res["bootstrap_ci_95"] = bootstrap_ci(y_b, pred)
    return res

# %%
# Core features. Main model never uses balances or isFlaggedFraud.
CORE_FEATURES = ["amount", "log1p_amount", "is_transfer", "hour_of_day", "day_index"]
HISTORY_FEATURES = ["dest_recv_24h", "orig_sent_24h", "dest_seen_before", "orig_prev_transfer_dest"]
BALANCE_COLS = ["oldbalanceOrg", "newbalanceOrig", "oldbalanceDest", "newbalanceDest"]

df["log1p_amount"] = np.log1p(np.maximum(df["amount"].to_numpy(dtype=np.float64), 0.0))
df["is_transfer"] = is_transfer.astype(np.int8)
df["hour_of_day"] = (steps % 24).astype(np.int8)
df["day_index"] = (steps // 24).astype(np.int16)

# Print coverage of every history feature before any modelling choice.
coverage = {col: float(np.mean(df[col].to_numpy() != 0)) for col in HISTORY_FEATURES}
print("History feature coverage (non-zero share of kept rows):")
for col in HISTORY_FEATURES:
    print(f"  {col:<24s} {coverage[col] * 100:6.2f}%")

y = df["isFraud"].to_numpy(dtype=np.int8)
train_mask = ((df["step"] >= TRAIN_STEPS[0]) & (df["step"] <= TRAIN_STEPS[1])).to_numpy()
val_mask = ((df["step"] >= VAL_STEPS[0]) & (df["step"] <= VAL_STEPS[1])).to_numpy()
test_mask = ((df["step"] >= TEST_STEPS[0]) & (df["step"] <= TEST_STEPS[1])).to_numpy()


def quick_val_ap(cols):
    """Uncalibrated HGB validation PR-AUC for a candidate feature set."""
    X = df[cols].to_numpy(dtype=np.float32)
    clf = fit_hgb(X[train_mask], y[train_mask])
    raw_val = clf.predict_proba(X[val_mask])[:, 1]
    return float(average_precision_score(y[val_mask], raw_val))


low_cov = [c for c in HISTORY_FEATURES if coverage[c] < 0.01]
high_cov = [c for c in HISTORY_FEATURES if coverage[c] >= 0.01]
kept_history = list(high_cov)
coverage_decision = {
    c: {
        "coverage_nonzero": round(coverage[c], 6),
        "kept": c in high_cov,
        "reason": "coverage >= 1%" if c in high_cov else "",
    }
    for c in HISTORY_FEATURES
}
if low_cov:
    base_cols = CORE_FEATURES + high_cov
    base_ap = quick_val_ap(base_cols)
    print(f"Low-coverage history check (under 1% non-zero; baseline val PR-AUC {base_ap:.4f}):")
    for col in low_cov:
        cand_ap = quick_val_ap(base_cols + [col])
        keep = bool(cand_ap > base_ap)
        if keep:
            kept_history.append(col)
            note = f"kept: val PR-AUC {base_ap:.4f} -> {cand_ap:.4f}"
        else:
            note = f"dropped: val PR-AUC {base_ap:.4f} -> {cand_ap:.4f} (no improvement)"
        coverage_decision[col] = {
            "coverage_nonzero": round(coverage[col], 6),
            "kept": keep,
            "reason": note,
        }
        print(f"  {col:<24s} {note}")
kept_history = [c for c in HISTORY_FEATURES if c in kept_history]
main_features = CORE_FEATURES + kept_history
print("Main features:", ", ".join(main_features))

# %%
# Time split: train steps 1-500, validation 501-620, test 621-743.
# Rows are never shuffled and steps are never mixed across splits.
y_train = y[train_mask]
y_val = y[val_mask]
y_test = y[test_mask]
X_train_main = df.loc[train_mask, main_features].to_numpy(dtype=np.float32)
X_val_main = df.loc[val_mask, main_features].to_numpy(dtype=np.float32)
X_test_main = df.loc[test_mask, main_features].to_numpy(dtype=np.float32)

# Scaled logistic regression (balanced class weights), full training split.
lr_model = make_pipeline(
    StandardScaler(),
    LogisticRegression(class_weight="balanced", max_iter=1000, solver="lbfgs"),
)
lr_model.fit(X_train_main, y_train)
val_score_lr = lr_model.predict_proba(X_val_main)[:, 1]
test_score_lr = lr_model.predict_proba(X_test_main)[:, 1]

# Main model: gradient boosting on 1:20 downsampled training negatives.
# Isotonic calibration is fitted on full validation rows, never on test.
hgb_main = fit_hgb(X_train_main, y_train, seed=SEED)
raw_val_main = hgb_main.predict_proba(X_val_main)[:, 1]
iso_main = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip")
iso_main.fit(raw_val_main, y_val)
val_score_main = np.clip(iso_main.predict(raw_val_main), 0.0, 1.0)
raw_test_main = hgb_main.predict_proba(X_test_main)[:, 1]
test_score_main = np.clip(iso_main.predict(raw_test_main), 0.0, 1.0)

# Leakage comparison: same HGB setup plus the four balance columns only.
leak_features = main_features + BALANCE_COLS
X_train_leak = df.loc[train_mask, leak_features].to_numpy(dtype=np.float32)
X_val_leak = df.loc[val_mask, leak_features].to_numpy(dtype=np.float32)
X_test_leak = df.loc[test_mask, leak_features].to_numpy(dtype=np.float32)
hgb_leak = fit_hgb(X_train_leak, y_train, seed=SEED)
raw_val_leak = hgb_leak.predict_proba(X_val_leak)[:, 1]
iso_leak = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip")
iso_leak.fit(raw_val_leak, y_val)
val_score_leak = np.clip(iso_leak.predict(raw_val_leak), 0.0, 1.0)
raw_test_leak = hgb_leak.predict_proba(X_test_leak)[:, 1]
test_score_leak = np.clip(iso_leak.predict(raw_test_leak), 0.0, 1.0)

# Rule baselines. Amount rule cutoff is the 95th percentile of TRAIN amounts.
train_amount = df.loc[train_mask, "amount"].to_numpy(dtype=np.float64)
train_p95_amount = float(np.percentile(train_amount, 95))
flag_test_score = df.loc[test_mask, "isFlaggedFraud"].to_numpy(dtype=np.float64)
amount_test_score = df.loc[test_mask, "amount"].to_numpy(dtype=np.float64)

# Threshold policy: 50 alerts per day, chosen on validation by taking the
# Kth highest validation score; applied unchanged to test. 0.5 is also shown.
VAL_DAYS = (VAL_STEPS[1] - VAL_STEPS[0] + 1) / 24.0
TEST_DAYS = (TEST_STEPS[1] - TEST_STEPS[0] + 1) / 24.0
VAL_TARGET_ALERTS = int(round(ALERTS_PER_DAY * VAL_DAYS))
TEST_K = int(round(ALERTS_PER_DAY * TEST_DAYS))
t_lr = choose_threshold(val_score_lr, VAL_TARGET_ALERTS)
t_main = choose_threshold(val_score_main, VAL_TARGET_ALERTS)
t_leak = choose_threshold(val_score_leak, VAL_TARGET_ALERTS)
print(f"Validation target alerts: {VAL_TARGET_ALERTS} over {VAL_DAYS:.2f} days; test K={TEST_K} over {TEST_DAYS:.3f} days")

# %%
# Test-only metrics (steps 621-743). No threshold or feature choice uses test.
eval_lr_50 = eval_scores(y_test, test_score_lr, t_lr, TEST_K, TEST_DAYS, bootstrap=True)
eval_lr_05 = eval_scores(y_test, test_score_lr, 0.5, TEST_K, TEST_DAYS, bootstrap=True)
eval_main_50 = eval_scores(y_test, test_score_main, t_main, TEST_K, TEST_DAYS, bootstrap=True)
eval_main_05 = eval_scores(y_test, test_score_main, 0.5, TEST_K, TEST_DAYS, bootstrap=True)
eval_leak_50 = eval_scores(y_test, test_score_leak, t_leak, TEST_K, TEST_DAYS, bootstrap=True)
eval_leak_05 = eval_scores(y_test, test_score_leak, 0.5, TEST_K, TEST_DAYS, bootstrap=True)
eval_flag = eval_scores(y_test, flag_test_score, 0.5, TEST_K, TEST_DAYS, inclusive=True, bootstrap=False)
eval_amt = eval_scores(y_test, amount_test_score, train_p95_amount, TEST_K, TEST_DAYS, inclusive=False, bootstrap=False)

# Main model PR curve on test, downsampled to about 200 points.
prec_c, rec_c, thr_c = precision_recall_curve(y_test, test_score_main)
curve_idx = np.unique(np.linspace(0, len(prec_c) - 1, 200).astype(int))[:200]
pr_points = []
for i in curve_idx:
    th = float(thr_c[i]) if i < len(thr_c) else 1.0
    pr_points.append({
        "threshold": round(th, 6),
        "precision": round(float(prec_c[i]), 6),
        "recall": round(float(rec_c[i]), 6),
    })

# One compact results table.
table_rows = [
    ("LR (scaled, balanced)", t_lr, eval_lr_50),
    ("LR @0.50", 0.5, eval_lr_05),
    ("HGB main (isotonic)", t_main, eval_main_50),
    ("HGB main @0.50", 0.5, eval_main_05),
    ("Rule isFlaggedFraud=1", 0.5, eval_flag),
    ("Rule amount>train p95", train_p95_amount, eval_amt),
    ("Leak HGB (with balances)", t_leak, eval_leak_50),
    ("Leak HGB @0.50", 0.5, eval_leak_05),
]
header = (
    f"{'model':<24} {'thr':>8} {'alerts/d':>8} {'tn/fp/fn/tp':>19} "
    f"{'prec':>6} {'rec':>6} {'F1':>6} {'PR-AUC':>6} {'P@K':>6} {'R@K':>6} "
    f"{'prec 95% CI':>15} {'rec 95% CI':>15}"
)
print(header)
print("-" * len(header))
for name, thr, m in table_rows:
    cm = m["confusion_matrix"]
    cm_text = f"{cm['tn']}/{cm['fp']}/{cm['fn']}/{cm['tp']}"
    ci = m.get("bootstrap_ci_95")
    pci = f"[{ci['precision_ci95'][0]:.3f},{ci['precision_ci95'][1]:.3f}]" if ci else "-"
    rci = f"[{ci['recall_ci95'][0]:.3f},{ci['recall_ci95'][1]:.3f}]" if ci else "-"
    print(
        f"{name:<24} {thr:>8.4f} {m['alerts_per_day']:>8.1f} {cm_text:>19} "
        f"{m['precision']:>6.3f} {m['recall']:>6.3f} {m['f1']:>6.3f} "
        f"{m['pr_auc']:>6.3f} {m['precision_at_k']:>6.3f} {m['recall_at_k']:>6.3f} "
        f"{pci:>15} {rci:>15}"
    )
print(f"Test rows: {len(y_test):,}; fraud: {int(y_test.sum()):,}. Precision = TP/(TP+FP) on test at each row's threshold; PR-AUC = average precision; CI = 200 bootstrap resamples of test rows.")
print(f"K = {TEST_K} top-scored test rows ({ALERTS_PER_DAY}/day x {TEST_DAYS:.3f} days). P@K and R@K use top-K by score; ties broken by row order.")

# %%
# Assemble metrics.json for public/data. All test values come only from test.
split_summary = {}
for name, mask in [("train", train_mask), ("validation", val_mask), ("test", test_mask)]:
    st = df.loc[mask, "step"]
    ys = y[mask]
    split_summary[name] = {
        "steps": [int(st.min()), int(st.max())],
        "rows": int(mask.sum()),
        "fraud": int(ys.sum()),
        "fraud_rate": round(float(ys.mean()), 6),
    }
type_summary = {}
for t in ["TRANSFER", "CASH_OUT"]:
    tm = (df["type"] == t).to_numpy()
    type_summary[t] = {"rows": int(tm.sum()), "fraud": int(y[tm].sum())}

dataset_summary = {
    "source": "PaySim synthetic transactions (Kaggle ealaxi/paysim1)",
    "raw_rows": int(raw_rows),
    "kept_rows": int(len(df)),
    "kept_types": ["TRANSFER", "CASH_OUT"],
    "types_kept": type_summary,
    "fraud_rows": int(y.sum()),
    "fraud_rate": round(float(y.mean()), 6),
    "splits": split_summary,
    "alert_budget": {
        "alerts_per_day": ALERTS_PER_DAY,
        "validation_days": VAL_DAYS,
        "validation_target_alerts": VAL_TARGET_ALERTS,
        "test_days": round(TEST_DAYS, 6),
        "test_k": TEST_K,
    },
    "history_window_steps": HISTORY_STEPS,
}

models_json = {
    "logistic_regression": {
        "description": "StandardScaler + LogisticRegression(class_weight=balanced)",
        "features": main_features,
        "test": {
            "pr_auc": eval_lr_50["pr_auc"],
            "validation_threshold_for_50_per_day": t_lr,
            "at_chosen_threshold": eval_lr_50,
            "at_0_5": eval_lr_05,
        },
    },
    "main_hgb": {
        "description": "HistGradientBoosting, negatives downsampled 1:20, isotonic calibrated on full validation",
        "features": main_features,
        "uses_balance_columns": False,
        "uses_isFlaggedFraud": False,
        "test": {
            "pr_auc": eval_main_50["pr_auc"],
            "validation_threshold_for_50_per_day": t_main,
            "at_chosen_threshold": eval_main_50,
            "at_0_5": eval_main_05,
        },
    },
    "rules": {
        "isFlaggedFraud": {
            "description": "Alert when isFlaggedFraud == 1; score is the binary flag",
            "test": eval_flag,
        },
        "amount_above_train_p95": {
            "description": "Alert when amount > 95th percentile of train amounts; score is amount",
            "train_p95_amount": train_p95_amount,
            "test": eval_amt,
        },
    },
}

leakage_json = {
    "description": "Labelled leakage comparison only: same HGB setup plus the four balance columns. Main model never uses these.",
    "balance_columns_added": BALANCE_COLS,
    "features": leak_features,
    "uses_isFlaggedFraud": False,
    "validation_threshold_for_50_per_day": t_leak,
    "test": {
        "pr_auc": eval_leak_50["pr_auc"],
        "at_chosen_threshold": eval_leak_50,
        "at_0_5": eval_leak_05,
    },
    "comparison": {
        "main_pr_auc": eval_main_50["pr_auc"],
        "with_balances_pr_auc": eval_leak_50["pr_auc"],
        "pr_auc_difference": round(eval_leak_50["pr_auc"] - eval_main_50["pr_auc"], 6),
    },
}

feature_coverage = {
    "history_features": coverage_decision,
    "main_features": main_features,
    "selection_metric": "validation PR-AUC (average precision) from uncalibrated HGB; test never used",
}

metrics = {
    "dataset_summary": dataset_summary,
    "models": models_json,
    "pr_curve": {
        "model": "main_hgb",
        "points": pr_points,
    },
    "leakage": leakage_json,
    "feature_coverage": feature_coverage,
    "threshold_policy": {
        "alerts_per_day": ALERTS_PER_DAY,
        "chosen_on": "validation steps 501-620",
        "applied_to": "test steps 621-743 without retuning",
        "reported_at_0_5": True,
    },
    "notes": [
        "ML is used for Detect scoring only (ranking transactions for human review); Connect, Monitor, Feedback and Trust Gate decisions are not ML.",
        "Precision = TP / (TP + FP) on held-out test steps 621-743 at the stated threshold; recall = TP / (TP + FN); PR-AUC = average precision. Accuracy is not a headline metric.",
        "Thresholds for main, logistic regression and leakage are chosen on validation to target 50 alerts/day; 0.5 is also reported. Rule baselines use their natural cutoffs.",
        "History features use strictly earlier steps only (24-step window). Main model excludes balance columns and isFlaggedFraud; balances appear only in the labelled leakage comparison.",
        "PaySim is synthetic data. These are offline test results, not production performance.",
    ],
}

with open(METRICS_PATH, "w", encoding="utf-8") as f:
    json.dump(metrics, f, indent=2, allow_nan=False)
print(f"Saved {METRICS_PATH}")

# %%
# Save the trained main model artifact (base HGB + isotonic calibrator).
main_artifact = {
    "model": hgb_main,
    "calibrator": iso_main,
    "features": main_features,
    "threshold": float(t_main),
    "threshold_policy": {
        "alerts_per_day": ALERTS_PER_DAY,
        "chosen_on": "validation steps 501-620",
        "validation_target_alerts": VAL_TARGET_ALERTS,
    },
    "calibration": "isotonic fitted on full validation split",
    "score_function": "clip(calibrator.predict(model.predict_proba(X)[:, 1]), 0, 1)",
    "notes": "Main model excludes balance columns and isFlaggedFraud; history features use earlier steps only.",
}
joblib.dump(main_artifact, ARTIFACT_DIR / "main_model.joblib")
print(f"Saved {ARTIFACT_DIR / 'main_model.joblib'}")

# Save per-row test scores for inspection and downstream tooling.
test_idx = np.flatnonzero(test_mask)
row_ids = df["row_id"].iloc[test_idx].astype(str)
scored_test = pd.DataFrame({
    "id": ("R" + row_ids).to_numpy(),
    "step": df["step"].iloc[test_idx].to_numpy(dtype=np.int16),
    "type": df["type"].iloc[test_idx].astype(str).to_numpy(),
    "amount": df["amount"].iloc[test_idx].to_numpy(dtype=np.float64),
    "nameOrig": df["nameOrig"].iloc[test_idx].to_numpy(),
    "nameDest": df["nameDest"].iloc[test_idx].to_numpy(),
    "score_logistic_regression": test_score_lr.astype(np.float32),
    "score_hgb_main": test_score_main.astype(np.float32),
    "score_hgb_leakage": test_score_leak.astype(np.float32),
    "score_rule_isFlaggedFraud": flag_test_score.astype(np.float32),
    "score_rule_amount": amount_test_score.astype(np.float32),
    "label": y_test.astype(np.int8),
})
scored_test.to_parquet(ARTIFACT_DIR / "scored_test.parquet", index=False)
print(f"Saved {ARTIFACT_DIR / 'scored_test.parquet'} ({len(scored_test):,} test rows)")
