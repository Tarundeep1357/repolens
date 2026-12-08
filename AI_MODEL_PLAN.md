# TrustPull model status

TrustPull now includes an experimental TF-IDF/logistic-regression model trained from a pinned snapshot of the Open Malicious-Code Benchmark. It provides a separate repository-level signal for Python and JavaScript-family text files; it cannot prove a repository is malicious or safe.

Training commands, corpus provenance, held-out metrics, and known limitations are documented in [MODEL_TRAINING.md](MODEL_TRAINING.md). The model is deliberately not used to suppress deterministic findings or to make automatic allow/block decisions.

Before using the score to make consequential decisions, evaluate it on an independent, time-separated dataset and on repositories outside the training benchmark. Expand language and file-type coverage only with labeled data and a repeatable benchmark. Keep dependency advisories, source evidence, and human review separate from model output.
