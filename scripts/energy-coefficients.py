#!/usr/bin/env python3
"""Write data/coefficients.json: the energy models the dashboard can use, side by side.

  baseline   Wh per 1,000 tokens (input + output) by model class, fitted to the simulated data.
             This is what the dashboard, the simulator and the import use today.
  ecologits  Wh per 1,000 output tokens by model class, from the EcoLogits LLM inference
             methodology (https://ecologits.ai/latest/methodology/llm_inference/):
               GPU energy per output token  f_E(P, B) = a · e^(b·B) · P_active + c   (Wh, P in billions)
               a = 1.17e-6, b = -1.12e-2, c = 4.05e-5, batch B = 64
               GPUs   = 1.2 × P_total × 16 bit / 8 / 80 GB, rounded up to a power of two
               server = latency × 1.2 kW × GPUs / 8 / B, latency per token
                        f_L(P) = 6.78e-4·P_active + 3.12e-4·B + 1.94e-2 s   (EcoLogits fallback)
             PUE is applied by the dashboard (1.2 for both models, so only the coefficient differs).

The representative model sizes per class are assumptions; change them below and rerun.
Usage:  python3 scripts/energy-coefficients.py
"""
import json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUE = 1.2
B = 64

# Representative models per class: total and active parameters, in billions.
# large: GPT-4-Turbo class as estimated by EcoLogits (880B total, 88-264B active, midpoint 176B).
CLASSES = {
    "small":  {"example": "8B dense model",                 "total": 8,   "active": 8},
    "medium": {"example": "70B dense model",                "total": 70,  "active": 70},
    "large":  {"example": "GPT-4-Turbo class MoE (EcoLogits estimate)", "total": 880, "active": 176},
}

# Model class of each simulated agent, read from the coefficient its data was built with.
AGENT_CLASS = {
    "ServiceNow KB AI": "large", "ServiceNow LEAP": "medium", "ServiceNow Duplicate Incidents": "small",
    "Claude – Code Review": "large", "Claude – Customer Q&A": "medium",
    "GPT – Reporting": "large", "Copilot – M365 Summaries": "large",
}


def gpus(total):
    n = math.ceil(1.2 * total * 16 / 8 / 80)
    return 1 << max(0, (n - 1).bit_length())


def wh_per_out_token(total, active):
    g = gpus(total)
    gpu = (1.17e-6 * math.exp(-1.12e-2 * B) * active + 4.05e-5) * g
    latency = 6.78e-4 * active + 3.12e-4 * B + 1.94e-2
    server = latency * 1200 / 3600 * g / 8 / B
    return gpu + server, g


eco = {}
for cls, m in CLASSES.items():
    wh, g = wh_per_out_token(m["total"], m["active"])
    eco[cls] = {"wh_per_1k_out": round(wh * 1000, 4), "gpus": g, **m}

out = {
    "pue": PUE,
    "default": "baseline",
    "agent_class": AGENT_CLASS,
    "models": [
        {"id": "baseline", "name": "Baseline (fitted)", "basis": "input + output tokens",
         "wh_per_1k": {"large": 0.16, "medium": 0.065, "small": 0.053},
         "source": "Fitted to the simulated data; about 0.32 Wh per request, between Google's 0.24 Wh and OpenAI's 0.34 Wh."},
        {"id": "ecologits", "name": "EcoLogits", "basis": "output tokens",
         "wh_per_1k": {c: v["wh_per_1k_out"] for c, v in eco.items()},
         "classes": eco,
         "source": "EcoLogits LLM inference methodology: GPU energy from active parameters, plus server overhead, on H100 servers."},
    ],
}
(ROOT / "data/coefficients.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
for c, v in eco.items():
    print(f"{c:6}  {v['wh_per_1k_out']:8.4f} Wh / 1k output tokens  ({v['gpus']} GPUs)")
