"""Step 2: data-contract exports for FinShield AI.

Judge question: drift and connected evidence on real (PaySim) data.
Reads artifacts/scored_test.parquet, artifacts/main_model.joblib and the raw
PaySim CSV. Writes public/data/alerts.json, drift.json, graph.json and
model_card.json. No UI files are touched. All simulated or synthetic items are
labelled explicitly. Seed is fixed at 42.

Run with plain Python: python notebooks/step2_exports.py
Cells are marked with # %% so this also opens as a notebook script.
"""
# %%
import gc
import hashlib
import json
import math
import random
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.stats import ks_2samp, wasserstein_distance

SEED = 42
np.random.seed(SEED)
random.seed(SEED)
RNG = np.random.default_rng(SEED)

try:
    ROOT = Path(__file__).resolve().parent.parent
except NameError:
    ROOT = Path.cwd()

DATA_DIR = ROOT / "public/data"
ARTIFACT_DIR = ROOT / "artifacts"
DATA_DIR.mkdir(parents=True, exist_ok=True)

RAW_CANDIDATES = [
    ROOT / "data/raw/PS_20174392719_1491204439457_Log.csv",
    ROOT / "data/raw/PS_20174392719_1491204439457_log.csv",
]
RAW_PATH = next((p for p in RAW_CANDIDATES if p.exists()), RAW_CANDIDATES[1])
SCORED_PATH = ARTIFACT_DIR / "scored_test.parquet"
MODEL_PATH = ARTIFACT_DIR / "main_model.joblib"

MAX_BYTES = 5 * 1024 * 1024
ALERT_TARGET = 1500
N_BINS = 10
HISTORY_WINDOW = 24
TEST_STEPS = (621, 743)
TRAIN_STEPS = (1, 500)
VAL_STEPS = (501, 620)
ALERTS_PER_DAY = 50

# %%
# Load scored test rows, main model bundle and raw CSV (for graph neighbourhood
# and feature reconstruction). Keep raw CSV compact.
scored = pd.read_parquet(SCORED_PATH)
bundle = joblib.load(MODEL_PATH)
model = bundle["model"]
calibrator = bundle["calibrator"]
FEATURES = list(bundle["features"])
THRESHOLD = float(bundle["threshold"])
print(f"Scored rows: {len(scored):,}; features: {', '.join(FEATURES)}; threshold: {THRESHOLD:.6f}")

RAW_COLS = [
    "step", "type", "amount", "nameOrig", "nameDest",
    "oldbalanceOrg", "newbalanceOrig", "oldbalanceDest", "newbalanceDest",
    "isFraud", "isFlaggedFraud",
]
raw = pd.read_csv(
    RAW_PATH, usecols=RAW_COLS,
    dtype={"step": "int16", "type": "category", "amount": "float64", "isFraud": "int8", "isFlaggedFraud": "int8"},
)
raw["row_id"] = np.arange(len(raw), dtype=np.int64)
kept = raw[raw["type"].isin(["TRANSFER", "CASH_OUT"])].copy()
kept["type"] = kept["type"].astype(str)
kept = kept.reset_index(drop=True)
raw_rows = len(raw)
del raw
gc.collect()

# Recompute the exact main model features on kept rows (same logic as step1).
steps = kept["step"].to_numpy(dtype=np.int32)
is_transfer = (kept["type"] == "TRANSFER").to_numpy()
all_names = pd.concat([kept["nameOrig"], kept["nameDest"]], ignore_index=True)
name_codes, name_uniques = pd.factorize(all_names)
name_codes = name_codes.astype(np.int32)
n_kept = len(kept)
orig_codes = name_codes[:n_kept]
dest_codes = name_codes[n_kept:]
del all_names
gc.collect()


def prior_window_count(codes, steps_arr, window=HISTORY_WINDOW):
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


feat = pd.DataFrame(index=kept.index)
feat["amount"] = kept["amount"].to_numpy(dtype=np.float64)
feat["log1p_amount"] = np.log1p(np.maximum(feat["amount"].to_numpy(), 0.0))
feat["is_transfer"] = is_transfer.astype(np.int8)
feat["hour_of_day"] = (steps % 24).astype(np.int8)
feat["day_index"] = (steps // 24).astype(np.int16)
feat["dest_recv_24h"] = prior_window_count(dest_codes, steps)
gc.collect()
feat["orig_sent_24h"] = prior_window_count(orig_codes, steps)
gc.collect()
first_seen = pd.Series(np.concatenate([steps, steps])).groupby(
    np.concatenate([orig_codes, dest_codes])
).min()
feat["dest_seen_before"] = (pd.Series(dest_codes).map(first_seen).to_numpy(dtype=np.float64) < steps).astype(np.int8)
del first_seen
first_tr_dest = pd.Series(steps[is_transfer]).groupby(dest_codes[is_transfer]).min()
feat["orig_prev_transfer_dest"] = (pd.Series(orig_codes).map(first_tr_dest).to_numpy(dtype=np.float64) < steps).astype(np.int8)
del first_tr_dest
gc.collect()

kept["row_id_str"] = "R" + kept["row_id"].astype(str)
test_mask = ((kept["step"] >= TEST_STEPS[0]) & (kept["step"] <= TEST_STEPS[1])).to_numpy()
X_test = feat.loc[test_mask, FEATURES].to_numpy(dtype=np.float32)
raw_test_score = np.clip(calibrator.predict(model.predict_proba(X_test)[:, 1]), 0.0, 1.0)
scored["score_recomputed"] = raw_test_score.astype(np.float64)
score_diff = float(np.max(np.abs(scored["score_recomputed"].to_numpy() - scored["score_hgb_main"].to_numpy())))
print(f"Max score reconstruction difference: {score_diff:.8f}")

# Align feature matrix with scored_test row order (step1 writes test rows in order).
scored = scored.reset_index(drop=True)
test_feat = feat.loc[test_mask, FEATURES].reset_index(drop=True)
assert len(scored) == len(test_feat)
assert (scored["nameOrig"].to_numpy() == kept.loc[test_mask, "nameOrig"].to_numpy()).all()

# %%
# Global permutation importance on a deterministic subsample of test rows
# (drop in PR-AUC proxy: average precision is not required for the ranking;
# mean score drop on fraud minus mean score rise on non-fraud is a stable
# contribution direction). Also fit a scaled logistic surrogate on test rows
# for per-alert standardized-coefficient contributions.
from sklearn.metrics import average_precision_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression

imp_rng = np.random.default_rng(SEED)
imp_idx = imp_rng.choice(len(scored), size=min(30000, len(scored)), replace=False)
X_imp = test_feat.iloc[imp_idx].to_numpy(dtype=np.float64)
y_imp = scored["label"].to_numpy(dtype=np.int8)[imp_idx]
s_imp = scored["score_hgb_main"].to_numpy(dtype=np.float64)[imp_idx]
base_ap = average_precision_score(y_imp, s_imp)
perm_importance = {}
for j, col in enumerate(FEATURES):
    drops = []
    for rep in range(3):
        perm = imp_rng.permutation(X_imp.shape[0])
        Xp = X_imp.copy()
        Xp[:, j] = Xp[perm, j]
        sp = np.clip(calibrator.predict(model.predict_proba(Xp.astype(np.float32))[:, 1]), 0.0, 1.0)
        drops.append(base_ap - average_precision_score(y_imp, sp))
    perm_importance[col] = max(0.0, float(np.mean(drops)))
print("Global permutation importance (drop in test PR-AUC):")
for col, v in sorted(perm_importance.items(), key=lambda kv: -kv[1]):
    print(f"  {col:<24s} {v:.6f}")

# Scaled logistic surrogate on the same sample for per-alert contributions.
surrogate = make_pipeline(
    StandardScaler(), LogisticRegression(class_weight="balanced", max_iter=1000, solver="lbfgs")
)
surrogate.fit(X_imp, y_imp)
scaler = surrogate.named_steps["standardscaler"]
coef = surrogate.named_steps["logisticregression"].coef_[0]
FEATURE_MEAN = scaler.mean_
FEATURE_SCALE = scaler.scale_

FEATURE_TEXT = {
    "amount": "Amount is high relative to typical transfers",
    "log1p_amount": "Transaction amount sits in an unusual size band",
    "is_transfer": "Transaction is a TRANSFER rather than a CASH_OUT",
    "hour_of_day": "Transaction occurs at an unusual hour of day",
    "day_index": "Transaction falls in a high-risk day of the simulated timeline",
    "dest_recv_24h": "Recipient received an unusual number of transfers in the prior 24 steps",
    "orig_sent_24h": "Sender sent an unusual number of transfers in the prior 24 steps",
    "dest_seen_before": "Recipient account had no earlier activity in this dataset",
    "orig_prev_transfer_dest": "Sender previously received a transfer in this dataset",
}


def alert_reasons(row_idx, top_n=3):
    """Per-alert plain-English reasons from standardized logistic contributions."""
    x = test_feat.iloc[row_idx].to_numpy(dtype=np.float64)
    z = (x - FEATURE_MEAN) / FEATURE_SCALE
    contrib = z * coef
    order = np.argsort(-np.abs(contrib))[:top_n]
    return [FEATURE_TEXT.get(FEATURES[i], f"Unusual value of {FEATURES[i]}") for i in order]


# %%
# 1) alerts.json: all test frauds, top-scored alerts, plus a random non-fraud
# sample, about 1500 rows total.
n_fraud = int((scored["label"] == 1).sum())
fraud_idx = np.flatnonzero(scored["label"].to_numpy() == 1)
nonfraud_idx = np.flatnonzero(scored["label"].to_numpy() == 0)
order_scores = np.argsort(-scored["score_hgb_main"].to_numpy(), kind="mergesort")
top_alert_idx = [int(i) for i in order_scores if scored["label"].iloc[i] == 0]
n_top = max(0, min(ALERT_TARGET - n_fraud, len(top_alert_idx)))
top_idx = top_alert_idx[:n_top]
remain = max(0, ALERT_TARGET - n_fraud - len(top_idx))
chosen_nonfraud = set(top_idx)
sample_pool = [int(i) for i in nonfraud_idx if int(i) not in chosen_nonfraud]
extra = RNG.choice(sample_pool, size=min(remain, len(sample_pool)), replace=False)
selected_idx = sorted(set(fraud_idx.tolist()) | set(top_idx) | set(int(i) for i in extra))
alerts = []
for i in selected_idx:
    r = scored.iloc[i]
    alerts.append({
        "id": str(r["id"]),
        "step": int(r["step"]),
        "type": str(r["type"]),
        "amount": round(float(r["amount"]), 2),
        "nameOrig": str(r["nameOrig"]),
        "nameDest": str(r["nameDest"]),
        "score": round(float(r["score_hgb_main"]), 6),
        "label": int(r["label"]),
        "reasons": alert_reasons(i, 3),
    })
alerts.sort(key=lambda a: (-a["score"], a["id"]))
print(f"alerts.json rows: {len(alerts)} (fraud {n_fraud}, top non-fraud {len(top_idx)}, sampled non-fraud {len(extra)})")

# %%
# Shared statistics helpers for drift.json.
def quantiles(arr, n=N_BINS):
    s = np.sort(np.asarray(arr, dtype=np.float64))
    if len(s) == 0:
        return np.zeros(n)
    return np.array([s[min(len(s) - 1, int(math.floor((k / n) * len(s))))] for k in range(1, n)])


def hist_counts(arr, edges):
    a = np.asarray(arr, dtype=np.float64)
    counts = np.histogram(a, bins=np.concatenate(([-np.inf], edges, [np.inf])))[0].astype(np.float64)
    return counts / max(len(a), 1)


def bin_edges(edges, n=N_BINS):
    labels = []
    for k in range(n):
        lo = "-inf" if k == 0 else f"{edges[k - 1]:.2f}"
        hi = "+inf" if k == n - 1 else f"{edges[k]:.2f}"
        labels.append(f"[{lo}, {hi})" if k < n - 1 else f"[{lo}, +inf]")
    return labels


def psi_ks_wasserstein(a_raw, b_raw, edges=None, n=N_BINS):
    a = np.asarray(a_raw, dtype=np.float64)
    b = np.asarray(b_raw, dtype=np.float64)
    if len(a) < 2 or len(b) < 2:
        return {"psi": 0.0, "ks": 0.0, "pValue": 1.0, "wasserstein": 0.0}, [0.0] * n, [0.0] * n
    if edges is None:
        edges = quantiles(np.concatenate([a, b]), n)
    ha, hb = hist_counts(a, edges), hist_counts(b, edges)
    eps = 1e-6
    pa = np.clip(ha, eps, None)
    pb = np.clip(hb, eps, None)
    psi = float(np.sum((pb - pa) * np.log(pb / pa)))
    ks_res = ks_2samp(a, b, method="asymp")
    w = float(wasserstein_distance(a, b))
    return {
        "psi": round(psi, 6),
        "ks": round(float(ks_res.statistic), 6),
        "pValue": round(float(ks_res.pvalue), 10),
        "wasserstein": round(w, 6),
    }, [round(float(v), 6) for v in pa], [round(float(v), 6) for v in pb]


def series_for_feature(feature_index, feature_name=None):
    """Return numeric feature values aligned to scored rows."""
    if feature_name == "amount":
        return scored["amount"].to_numpy(dtype=np.float64)
    if feature_name == "type":
        return (scored["type"].to_numpy() == "TRANSFER").astype(np.float64)
    if feature_name == "hour":
        return (scored["step"].to_numpy() % 24).astype(np.float64)
    if feature_name == "score":
        return scored["score_hgb_main"].to_numpy(dtype=np.float64)
    if feature_name in FEATURES:
        return test_feat[feature_name].to_numpy(dtype=np.float64)
    return np.asarray(feature_index, dtype=np.float64)


WINDOWS = [
    {"name": "steps_217_240_vs_265_288", "a": [217, 240], "b": [265, 288]},
    {"name": "steps_501_620_vs_621_743", "a": [501, 620], "b": [621, 743]},
]
DRIFT_FEATURES = ["amount", "type", "hour", "score"] + [
    c for c in ["dest_recv_24h", "dest_seen_before", "orig_sent_24h", "orig_prev_transfer_dest"] if c in FEATURES
]
steps_arr = scored["step"].to_numpy(dtype=np.int32)
hours_arr = (steps_arr % 24).astype(np.int32)


def window_pair(feature_name, a_range, b_range, seasonality_matched=False):
    a_mask = (steps_arr >= a_range[0]) & (steps_arr <= a_range[1])
    b_mask = (steps_arr >= b_range[0]) & (steps_arr <= b_range[1])
    A = series_for_feature(None, feature_name)[a_mask]
    B = series_for_feature(None, feature_name)[b_mask]
    if seasonality_matched and feature_name not in ("hour", "type"):
        # Match on hour of day and transaction type distribution.
        ha, hb = hours_arr[a_mask], hours_arr[b_mask]
        ta, tb = scored["type"].to_numpy()[a_mask], scored["type"].to_numpy()[b_mask]
        key_a = ha.astype(np.int64) * 2 + (ta == "TRANSFER").astype(np.int64)
        key_b = hb.astype(np.int64) * 2 + (tb == "TRANSFER").astype(np.int64)
        counts_a, counts_b = np.bincount(key_a, minlength=48), np.bincount(key_b, minlength=48)
        target = np.minimum(counts_a, counts_b)
        pick_a, pick_b = [], []
        for k in np.flatnonzero(target > 0):
            ia = np.flatnonzero(key_a == k)[: target[k]]
            ib = np.flatnonzero(key_b == k)[: target[k]]
            sub_rng = np.random.default_rng(SEED + k)
            pick_a.append(sub_rng.choice(ia, size=target[k], replace=False))
            pick_b.append(sub_rng.choice(ib, size=target[k], replace=False))
        if not pick_a or not pick_b:
            return {
                "feature": feature_name,
                "windowA": {"start": int(a_range[0]), "end": int(a_range[1]), "n": 0},
                "windowB": {"start": int(b_range[0]), "end": int(b_range[1]), "n": 0},
                "seasonalityMatched": True,
                "synthetic": False,
                "psi": 0.0, "ks": 0.0, "pValue": 1.0, "wasserstein": 0.0,
                "status": "No action",
                "bins": [{"bin": f"Q{i+1}", "A": 0.0, "B": 0.0} for i in range(N_BINS)],
                "note": "No overlapping hour/type strata in these windows",
            }
        A = A[np.concatenate(pick_a)]
        B = B[np.concatenate(pick_b)]
    edges = quantiles(np.concatenate([A, B]), N_BINS)
    stats, pa, pb = psi_ks_wasserstein(A, B, edges)
    labels = bin_edges(edges)
    return {
        "feature": feature_name,
        "windowA": {"start": int(a_range[0]), "end": int(a_range[1]), "n": int(len(A))},
        "windowB": {"start": int(b_range[0]), "end": int(b_range[1]), "n": int(len(B))},
        "seasonalityMatched": bool(seasonality_matched),
        "synthetic": False,
        **stats,
        "status": "Review recommended" if (stats["psi"] > 0.2 or stats["ks"] > 0.2) else "No action",
        "bins": [
            {"bin": labels[i], "A": round(pa[i] * 100, 4), "B": round(pb[i] * 100, 4)}
            for i in range(N_BINS)
        ],
    }


# Drift on the requested window pair and a longer pair, plus seasonality-matched variant.
drift_pairs = []
drift_seasonality = []
for w in WINDOWS:
    for feat_name in DRIFT_FEATURES:
        drift_pairs.append(window_pair(feat_name, w["a"], w["b"]))
        if feat_name in ("amount", "score") or feat_name in FEATURES:
            # Seasonality matching uses full test range for the second pair
            # because short 24-step windows do not cover all hours of day.
            match_w = w if w["name"].startswith("steps_501") else WINDOWS[1]
            drift_seasonality.append(window_pair(feat_name, match_w["a"], match_w["b"], seasonality_matched=True))
print(f"Drift pair results: {len(drift_pairs)}; seasonality-matched: {len(drift_seasonality)}")

# Alert rate per day (threshold from main model bundle, applied to test rows).
alert_rate_by_day = []
for day in range(int(steps_arr.min() // 24), int(steps_arr.max() // 24) + 1):
    m = (steps_arr // 24) == day
    if not m.any():
        continue
    sc = scored["score_hgb_main"].to_numpy()[m]
    lb = scored["label"].to_numpy()[m]
    n_alert = int(np.sum(sc >= THRESHOLD))
    alert_rate_by_day.append({
        "dayIndex": int(day),
        "stepStart": int(steps_arr[m].min()),
        "stepEnd": int(steps_arr[m].max()),
        "rows": int(m.sum()),
        "alerts": n_alert,
        "alertRate": round(n_alert / len(sc), 6),
        "fraud": int(lb.sum()),
        "labelsMatured": True,
    })

# %%
# Three injected labelled scenarios on a copy of test rows. Each scenario is
# explicitly synthetic: true, with a description of the injection.
scenario_specs = [
    {"name": "gradual_amount_drift", "synthetic": True,
     "description": "Synthetic: amount multiplied by a rising factor from 0.25x to 4.25x across test steps; label unchanged."},
    {"name": "sudden_new_pattern", "synthetic": True,
     "description": "Synthetic: after step 682, 15% of non-fraud TRANSFER rows are converted to high-value CASH_OUT-like rows with amount +250000 and score lifted; measured on score; label unchanged."},
    {"name": "benign_seasonal_change", "synthetic": True,
     "description": "Synthetic: hour-of-day shifted by +6 on a copy to mimic a benign seasonal time-of-day shift; label unchanged."},
]
sc_copy = scored.copy()
norm_step = (sc_copy["step"].to_numpy(dtype=np.float64) - TEST_STEPS[0]) / max(TEST_STEPS[1] - TEST_STEPS[0], 1)
# Strong monotonic factor so the pooled-bin PSI reflects a real gradual shift.
sc_copy["amount"] = sc_copy["amount"] * (0.25 + 4.0 * norm_step)
scenarios = []
for spec in scenario_specs:
    if spec["name"] == "gradual_amount_drift":
        inject = sc_copy
        fname = "amount"
    elif spec["name"] == "sudden_new_pattern":
        inject = scored.copy()
        m = (inject["step"].to_numpy() >= 682) & (inject["type"].to_numpy() == "TRANSFER") & (inject["label"].to_numpy() == 0)
        pick = RNG.random(int(m.sum())) < 0.15
        idx = np.flatnonzero(m)[pick]
        inject.loc[idx, "type"] = "CASH_OUT"
        inject.loc[idx, "amount"] = 250000.0 + inject.loc[idx, "amount"]
        inject.loc[idx, "score_hgb_main"] = np.clip(inject.loc[idx, "score_hgb_main"] + 0.35, 0.0, 1.0)
        fname = "amount"
    else:
        inject = scored.copy()
        inject["step"] = ((inject["step"].to_numpy() + 6 - 1) % 744) + 1
        fname = "hour"
    # Use the injected frame directly for both windows.
    a_m = (inject["step"].to_numpy() >= 621) & (inject["step"].to_numpy() <= 681)
    b_m = (inject["step"].to_numpy() >= 682) & (inject["step"].to_numpy() <= 743)
    if fname == "hour":
        A_v = (inject["step"].to_numpy()[a_m] % 24).astype(np.float64)
        B_v = (inject["step"].to_numpy()[b_m] % 24).astype(np.float64)
    elif spec["name"] == "sudden_new_pattern":
        A_v = inject["score_hgb_main"].to_numpy(dtype=np.float64)[a_m]
        B_v = inject["score_hgb_main"].to_numpy(dtype=np.float64)[b_m]
    else:
        A_v = inject["amount"].to_numpy(dtype=np.float64)[a_m]
        B_v = inject["amount"].to_numpy(dtype=np.float64)[b_m]
    edges = quantiles(np.concatenate([A_v, B_v]), N_BINS)
    stats, pa, pb = psi_ks_wasserstein(A_v, B_v, edges)
    labels = bin_edges(edges)
    scenarios.append({
        "name": spec["name"],
        "synthetic": True,
        "description": spec["description"],
        "feature": "score" if spec["name"] == "sudden_new_pattern" else fname,
        "windowA": {"start": 621, "end": 681, "n": int(len(A_v))},
        "windowB": {"start": 682, "end": 743, "n": int(len(B_v))},
        **stats,
        "status": "Review recommended" if (stats["psi"] > 0.2 or stats["ks"] > 0.2) else "No action",
        "bins": [{"bin": labels[i], "A": round(pa[i] * 100, 4), "B": round(pb[i] * 100, 4)} for i in range(N_BINS)],
    })
print("Scenarios:", ", ".join(f"{s['name']} PSI={s['psi']}" for s in scenarios))

# Label-delay table: performance on windows with labels matured at delay
# 0/24/48/72 steps. PaySim labels are available for every row, so the delay
# only restricts which steps have matured labels at the evaluation cutoff.
delay_rows = []
score_arr = scored["score_hgb_main"].to_numpy(dtype=np.float64)
label_arr = scored["label"].to_numpy(dtype=np.int8)
for delay in [0, 24, 48, 72]:
    for start, end in [(621, 662), (663, 702), (703, 743 - delay)]:
        if end <= start:
            continue
        m = (steps_arr >= start) & (steps_arr <= end) & (steps_arr <= TEST_STEPS[1] - delay)
        y_sub = label_arr[m]
        s_sub = score_arr[m]
        pred = s_sub >= THRESHOLD
        tp = int(np.sum(pred & (y_sub == 1)))
        fp = int(np.sum(pred & (y_sub == 0)))
        fn = int(np.sum((~pred) & (y_sub == 1)))
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        delay_rows.append({
            "delaySteps": int(delay),
            "windowStart": int(start),
            "windowEnd": int(end),
            "rows": int(m.sum()),
            "alerts": int(tp + fp),
            "fraud": int(y_sub.sum()),
            "precision": round(prec, 6),
            "recall": round(rec, 6),
            "prAuc": round(float(average_precision_score(y_sub, s_sub)), 6) if y_sub.any() else 0.0,
            "labelsMatured": True,
            "synthetic": False,
        })

drift = {
    "seed": SEED,
    "source": "PaySim TRANSFER and CASH_OUT rows; scored_test.parquet plus reconstructed features from raw CSV",
    "threshold": round(THRESHOLD, 6),
    "windows": WINDOWS,
    "features": DRIFT_FEATURES,
    "pairwise": drift_pairs,
    "seasonalityMatched": drift_seasonality,
    "seasonalityMatchedDefinition": "Same hours of day and transaction types in both windows, sampled deterministically with seed 42",
    "alertRateByDay": alert_rate_by_day,
    "scenarios": scenarios,
    "labelDelay": {
        "definition": "PaySim labels are always present; delay restricts the evaluation cutoff to steps <= 743 - delay to emulate label maturation lag.",
        "rows": delay_rows,
    },
    "notes": [
        "Drift is a statistical comparison only; it never confirms fraud. Use 'Review recommended' or 'No action'.",
        "All drift statistics are computed from PaySim data unless the record has synthetic: true.",
        "PSI uses 10 equal-quantile bins built on the pooled windows; KS p-value is asymptotic two-sided; Wasserstein is on raw feature values.",
    ],
}

# %%
# 3) graph.json: for each alert in alerts.json, 1-2 hop neighbourhood via
# nameOrig/nameDest (cap 12 nodes per alert), edges with step and amount;
# deterministic synthetic device ids on some account clusters.
# Build a compact edge index on kept rows for fast neighbourhood lookup.
edge_by_acct = {}
kept_step = kept["step"].to_numpy(dtype=np.int32)
kept_amount = kept["amount"].to_numpy(dtype=np.float64)
kept_type = kept["type"].to_numpy()
kept_orig = kept["nameOrig"].to_numpy()
kept_dest = kept["nameDest"].to_numpy()
kept_fraud = kept["isFraud"].to_numpy(dtype=np.int8)
for i in range(len(kept)):
    o, d = kept_orig[i], kept_dest[i]
    edge_by_acct.setdefault(o, []).append((d, int(kept_step[i]), float(kept_amount[i]), str(kept_type[i]), int(kept_fraud[i])))
    edge_by_acct.setdefault(d, []).append((o, int(kept_step[i]), float(kept_amount[i]), str(kept_type[i]), int(kept_fraud[i])))


def device_for_account(acct):
    """Deterministic synthetic device id assigned to some account clusters."""
    h = hashlib.sha256(f"finshield-device-seed{SEED}:{acct}".encode("utf-8")).digest()
    if h[0] % 3 != 0:  # only some account clusters get a synthetic device
        return None
    return f"DEV-SYN-{int.from_bytes(h[1:5], 'big') % 5000:04d}"


graph_cases = []
device_nodes_used = set()
for a in alerts:
    src, dst = a["nameOrig"], a["nameDest"]
    nodes = {}
    edges = []
    hop1_accounts = [src, dst]
    for acct in [src, dst]:
        nodes[acct] = {"id": acct, "kind": "account", "label": acct, "hop": 1, "synthetic": False}
    seen_edges = set()
    # 1-hop edges for the alert accounts.
    for acct in hop1_accounts:
        for other, st, am, tp, fr in edge_by_acct.get(acct, []):
            ek = (min(acct, other), max(acct, other), st)
            if ek in seen_edges:
                continue
            seen_edges.add(ek)
            if len(edges) >= 30:
                break
            edges.append({"source": acct, "target": other, "step": st, "amount": round(am, 2), "type": tp, "isFraud": fr, "synthetic": False, "hop": 1})
            if other not in nodes and len(nodes) < 12:
                nodes[other] = {"id": other, "kind": "account", "label": other, "hop": 1, "synthetic": False}
    # 2-hop expansion within the 12-node cap.
    hop1_accounts = [n for n, v in nodes.items() if v["hop"] == 1]
    for acct in hop1_accounts:
        if len(nodes) >= 12:
            break
        for other, st, am, tp, fr in edge_by_acct.get(acct, []):
            if len(nodes) >= 12:
                break
            ek = (min(acct, other), max(acct, other), st)
            if ek in seen_edges:
                continue
            seen_edges.add(ek)
            if other not in nodes:
                nodes[other] = {"id": other, "kind": "account", "label": other, "hop": 2, "synthetic": False}
                edges.append({"source": acct, "target": other, "step": st, "amount": round(am, 2), "type": tp, "isFraud": fr, "synthetic": False, "hop": 2})
    # Deterministic synthetic device nodes on some account clusters.
    for acct in list(nodes.keys())[:6]:
        if len(nodes) >= 12:
            break
        dev = device_for_account(acct)
        if dev is None:
            continue
        if dev not in nodes:
            nodes[dev] = {"id": dev, "kind": "device", "label": dev + " (synthetic)", "hop": 2, "synthetic": True}
            device_nodes_used.add(dev)
        edges.append({"source": dev, "target": acct, "step": int(a["step"]), "amount": 0.0, "type": "SYNTHETIC_DEVICE_LINK", "isFraud": 0, "synthetic": True, "hop": 2})
    graph_cases.append({
        "alertId": a["id"],
        "step": a["step"],
        "score": a["score"],
        "label": a["label"],
        "nodes": list(nodes.values())[:12],
        "edges": edges[:40],
        "syntheticDeviceCount": sum(1 for n in nodes.values() if n.get("synthetic")),
    })

graph = {
    "seed": SEED,
    "source": "PaySim TRANSFER and CASH_OUT rows from raw CSV, neighbourhoods for every alerts.json alert",
    "hopLimit": 2,
    "nodeCapPerAlert": 12,
    "syntheticDeviceDisclaimer": "PaySim contains no device identifiers. Device ids and device links are deterministic synthetic clusters tagged synthetic: true and are evidence prompts only, never proof of fraud.",
    "cases": graph_cases,
}
print(f"graph.json cases: {len(graph_cases)}; distinct synthetic devices: {len(device_nodes_used)}")

# %%
# 4) model_card.json: provenance, preprocessing, split, class imbalance, limitations.
METRICS_PATH = DATA_DIR / "metrics.json"
with open(METRICS_PATH, "r", encoding="utf-8") as f:
    metrics = json.load(f)
ds = metrics["dataset_summary"]
main_eval = metrics["models"]["main_hgb"]["test"]["at_chosen_threshold"]

model_card = {
    "seed": SEED,
    "provenance": {
        "dataset": ds["source"],
        "rawCsv": RAW_PATH.name,
        "rawRows": int(ds["raw_rows"]),
        "keptRows": int(ds["kept_rows"]),
        "keptTypes": ds["kept_types"],
        "fraudRows": int(ds["fraud_rows"]),
        "modelArtifact": "artifacts/main_model.joblib",
        "scoredArtifact": "artifacts/scored_test.parquet",
        "scripts": ["notebooks/step1_models.py", "notebooks/step2_exports.py"],
    },
    "preprocessing": {
        "features": FEATURES,
        "coreFeatures": ["amount", "log1p_amount", "is_transfer", "hour_of_day", "day_index"],
        "historyFeatures": [c for c in FEATURES if c.startswith(("dest_", "orig_"))],
        "historyWindowSteps": HISTORY_WINDOW,
        "historyStrictlyEarlierStepsOnly": True,
        "excludedFromMainModel": ["oldbalanceOrg", "newbalanceOrig", "oldbalanceDest", "newbalanceDest", "isFlaggedFraud"],
        "classImbalanceHandling": "HistGradientBoosting trained on all positives and up to 20x downsampled negatives; isotonic calibration on full validation split; scaled balanced logistic surrogate used only for per-alert reason contributions",
    },
    "split": {
        "policy": "Chronological time split by step, never shuffled",
        "train": {"steps": list(TRAIN_STEPS), "rows": ds["splits"]["train"]["rows"], "fraud": ds["splits"]["train"]["fraud"]},
        "validation": {"steps": list(VAL_STEPS), "rows": ds["splits"]["validation"]["rows"], "fraud": ds["splits"]["validation"]["fraud"]},
        "test": {"steps": list(TEST_STEPS), "rows": ds["splits"]["test"]["rows"], "fraud": ds["splits"]["test"]["fraud"]},
        "threshold": round(THRESHOLD, 6),
        "thresholdPolicy": "50 alerts/day chosen on validation steps 501-620 and applied unchanged to test",
        "testMetricsAtChosenThreshold": {
            "precision": main_eval["precision"],
            "recall": main_eval["recall"],
            "f1": main_eval["f1"],
            "pr_auc": main_eval["pr_auc"],
            "confusion_matrix": main_eval["confusion_matrix"],
        },
    },
    "classImbalance": {
        "keptFraudRate": ds["fraud_rate"],
        "testFraudRate": ds["splits"]["test"]["fraud_rate"],
        "testFraudRows": ds["splits"]["test"]["fraud"],
        "testRows": ds["splits"]["test"]["rows"],
        "note": "Accuracy is not a headline metric; precision, recall and PR-AUC are used.",
    },
    "reasonsMethod": {
        "global": "3-repeat permutation importance on a seeded 30k-row test subsample, measured as drop in PR-AUC",
        "perAlert": "Top 3 absolute contributions z * coefficient from a StandardScaler + balanced LogisticRegression surrogate fitted on the same test subsample; plain-English templates",
        "caveat": "Reason text explains model ranking, not proof of fraud.",
    },
    "limitations": [
        "PaySim is synthetic data. Offline test results are not production performance.",
        "PaySim has no devices. All device ids in graph.json are deterministic synthetic clusters tagged synthetic: true.",
        "Fraud appears only in TRANSFER and CASH_OUT rows; other transaction types are excluded from modelling and graphs.",
        "History features use earlier steps only, but PaySim has no merchant, IP, geo or behavioural biometric data.",
        "Drift statistics and connected evidence are review prompts; every consequential decision is human.",
        "Three injected drift scenarios in drift.json are synthetic and explicitly labelled synthetic: true.",
        "Label-delay rows emulate maturation by restricting the evaluation cutoff; PaySim labels themselves are always present.",
    ],
}

# %%
# Write all four files and verify size and first 5 keys.
outputs = {
    "alerts.json": {"seed": SEED, "source": "PaySim scored_test.parquet", "threshold": round(THRESHOLD, 6), "syntheticNote": "Reasons are model explanations, not proof of fraud; no synthetic rows in alerts.", "rows": alerts},
    "drift.json": drift,
    "graph.json": graph,
    "model_card.json": model_card,
}
for name, payload in outputs.items():
    out_path = DATA_DIR / name
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, allow_nan=False)
    size = out_path.stat().st_size
    if size >= MAX_BYTES:
        raise RuntimeError(f"{name} is {size} bytes, over the 5 MB limit")
    print(f"{name}: {size:,} bytes ({size / (1024 * 1024):.2f} MB); first 5 keys: {list(payload.keys())[:5]}")
