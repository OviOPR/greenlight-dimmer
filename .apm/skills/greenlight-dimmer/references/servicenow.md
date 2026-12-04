# Reading AI usage from ServiceNow

Now Assist and AI agents log every model call in the Generative AI log. Read sums, not records.

## Access

- A read-only integration user: `snc_read_only` plus web service access, and read on the tables below. Basic auth or OAuth over HTTPS.
- Keep the password out of files, chat and command lines: a secrets store (macOS Keychain, Windows Credential Manager, a vault) or an environment variable set by the user.

## Tables (checked on the Australia release)

| Table | What it holds | Fields to use |
|---|---|---|
| `sys_gen_ai_log_metadata` | One row per model call | `sys_created_on`, `model_name`, `skill_config_id`, `prompt_token_count`, `response_token_count`, `reasoning_token_count`, `status` |
| `sys_gen_ai_usage_log` | One row per assist (no tokens) | `started_at`, `feature`, `skill_config_id`, `assists`, `status` |

Do not read `additional_data`, `output_metadata`, `user` or `caller`: they can hold prompt text or personal data. If the table names differ on another release, list `sys_db_object` rows whose name contains `gen_ai`.

## Daily sums with the Aggregate API

One request per day, grouped by skill and model:

```
GET https://<instance>.service-now.com/api/now/stats/sys_gen_ai_log_metadata
  ?sysparm_query=sys_created_on>=2026-12-01 00:00:00^sys_created_on<2026-12-02 00:00:00
  &sysparm_count=true
  &sysparm_sum_fields=prompt_token_count,response_token_count,reasoning_token_count
  &sysparm_group_by=skill_config_id,model_name
  &sysparm_display_value=true
```

Each result has `groupby_fields` (skill and model names) and `stats` (`count`, `sum`). Write one row per day and skill to the usage CSV: `calls` = count, `tokens_in` = prompt tokens, `tokens_out` = response + reasoning tokens, `platform` = ServiceNow.

## Model class and provider

ServiceNow logs a model name, not a size. Map it:

- **large**: gpt_large, gpt-4.1, gpt-4o, gpt-5.x, claude_large, claude-sonnet, gemini-2.5-pro, gemini_large, llm_generic_large_v2, and any unknown name
- **medium**: gpt_oss_120b, apriel / NowLLM, text2flow, gemma
- **small**: names with mini, small, flash or nano; rerankers; question_answering

Provider for market-based CO₂e: GPT on Microsoft Azure, Gemini and Gemma on Google Cloud, Claude on AWS, the rest (NowLLM, llm_generic, rerankers, unlabelled calls) on ServiceNow.

## Region

An instance does not expose its data centre, and an internal 10.x address says nothing about location. Ask the ServiceNow admin (the instance's data centre pair is in the ServiceNow support portal); until then assume EU-West and say it is assumed.

## Quality and ESG (optional)

From the same log, group by skill and `status` (failures), `feedback` (Accepted, Rejected, Cancelled…; an enumeration, not free text) and average `time_taken`. From `sn_aia_execution_plan` count runs by `state` (terminated = waste); from `sn_aia_execution_task` count steps by `type`. Per agent: group plans by `agent,state` and steps by `execution_plan.agent,status` (error or cancelled = failed step); score E = 100 − 2 × failed-step %, G from terminated runs. Never read `objective`, `context`, `output` or `metadata`. Waste = tokens of failed, rejected or cancelled calls ÷ all tokens. Owner and EU AI Act risk class are not stored on the instance: flag them as governance gaps.
