# CI connector byte clarification (append-only)

The retained `logs/pr175-attempt1-original.log` is the originally supplied PM copy, 735350 bytes, SHA-256 `0003ec3730541c0dc546ae691bddf0f801715ba1b4f6c0f8ed76019145f0c658`. It has exactly **one extra trailing LF** compared with the connector content. The earlier report’s “original log retained unchanged” describes preservation of that supplied copy; it must not be read as claiming exact connector bytes. No log content was removed or otherwise changed.

The appended [exact connector log](logs/pr175-attempt1-exact-connector.log) is 735349 bytes, SHA-256 `c241ee8e0803e1c5471b4687a81af78fcebabb1c963f48ba9ac06cc2e5c33891`. It is byte-identical to UTF-8 encoding the `content` string of the supplied [decoded connector JSON](logs/pr175-attempt1-exact-connector-decoded.json), source `GitHub decoded workflow job logs`, job `142766935589`, and to the restored PM log. Exact byte comparison proves `old_copy == exact_connector + b"\n"`.

[Machine-readable checks and hashes](connector-byte-clarification.json) record this correction and the prior file hashes. The earlier log, report and manifest remain unchanged; these appended files supplement that manifest. Failure counts, diagnostics and conclusions are unaffected. This was record-only work: no product tests or UI were rerun.
