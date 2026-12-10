import importlib.util
import json
from pathlib import Path
import unittest

SPEC = importlib.util.spec_from_file_location(
    "reconcile_subsite_accounts",
    Path(__file__).resolve().parents[1] / "reconcile_subsite_accounts.py",
)
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


class ReconcileTests(unittest.TestCase):
    def setup_case(self, sources=None, matrix=None):
        self.sources = sources or {"2": True, "19": True}
        self.new_api = {"2": "present", "19": "missing"}
        self.matrix = matrix or {"2": "missing", "19": "missing"}
        self.calls = []

    def invoke(self, argv, payload=None):
        self.calls.append((argv, payload))
        if argv == ["main"]:
            return "\n".join(json.dumps({"subject": s}) for s in self.sources)
        if argv[:2] == ["main", "--subject"]:
            subject = argv[2]
            result = {"eligible": self.sources[subject]}
            if "--profile" in argv and result["eligible"]:
                result.update(subject=subject, username="example", email="example@example.invalid")
            return json.dumps(result)
        target = self.new_api if argv[0] == "new" else self.matrix
        self.assertEqual(set(payload), {"subject", "username", "email"} if argv[0] == "new" else {"subject"})
        subject = payload["subject"]
        if "--apply" in argv:
            self.assertEqual(target[subject], "missing")
            target[subject] = "present"
            return '{"status":"created"}'
        return json.dumps({"status": target[subject]})

    def reconcile(self, **kwargs):
        return module.reconcile(["main"], {"new_api": ["new"], "tavern": ["matrix"]}, invoke=self.invoke, **kwargs)

    def test_default_only_previews_and_reports_no_profiles_or_subjects(self):
        self.setup_case()
        result = self.reconcile()
        self.assertEqual(result["eligible"], 2)
        self.assertEqual(result["targets"]["new_api"], {"present": 1, "missing": 1})
        self.assertEqual(result["targets"]["tavern"], {"missing": 2})
        self.assertNotIn("example", json.dumps(result))
        self.assertFalse(any("--apply" in call for call, _ in self.calls))

    def test_repeated_apply_is_idempotent(self):
        self.setup_case()
        self.assertEqual(self.reconcile(apply=True)["targets"]["new_api"], {"present": 1, "created": 1})
        self.assertEqual(self.reconcile(apply=True)["targets"]["tavern"], {"present": 2})
        self.assertEqual(sum("--apply" in call for call, _ in self.calls), 3)

    def test_phone_only_profile_projects_same_subject_without_email(self):
        self.setup_case()
        original = self.invoke

        def invoke(argv, payload=None):
            if argv == ["main", "--subject", "19", "--profile"]:
                return '{"eligible":true,"subject":"19","username":"PhoneOnly","email":null}'
            if argv[0] == "new":
                self.assertIsNone(payload["email"])
            return original(argv, payload)

        self.invoke = invoke
        targets = self.reconcile(apply=True, only_subject="19")["targets"]
        self.assertEqual(targets["new_api"], {"created": 1})
        self.assertEqual(targets["tavern"], {"created": 1})

    def test_subject_with_conflict_does_not_receive_other_new_mapping(self):
        self.setup_case(matrix={"2": "missing", "19": "conflict"})
        results = self.reconcile(apply=True)["targets"]
        self.assertEqual(results["new_api"], {"present": 1, "skipped_conflict": 1})
        self.assertEqual(results["tavern"], {"created": 1, "conflict": 1})

    def test_failed_provider_preview_stops_before_all_writes(self):
        self.setup_case(matrix={"2": "unknown", "19": "missing"})
        with self.assertRaises(module.ProtocolError):
            self.reconcile(apply=True)
        self.assertFalse(any("--apply" in call for call, _ in self.calls))

    def test_ineligible_after_inventory_gets_no_new_mapping(self):
        self.setup_case(sources={"2": True, "19": False})
        self.reconcile(apply=True)
        self.assertFalse(any("--apply" in call and payload["subject"] == "19" for call, payload in self.calls))

    def test_uncertain_write_is_not_retried_and_stops_other_mapping_for_subject(self):
        self.setup_case()
        original = self.invoke
        def invoke(argv, payload=None):
            if argv == ["new", "--apply"]:
                self.calls.append((argv, payload))
                raise module.ProtocolError("operator_command_failed")
            return original(argv, payload)
        self.invoke = invoke
        result = self.reconcile(apply=True)["targets"]
        self.assertEqual(result["new_api"]["write_unconfirmed"], 1)
        self.assertEqual(result["tavern"]["skipped_conflict"], 1)

    def test_one_subject_uses_the_same_safeguards_without_scanning(self):
        self.setup_case()
        result = self.reconcile(apply=True, only_subject="19")
        self.assertEqual(result["eligible"], 1)
        self.assertEqual(result["targets"]["tavern"], {"created": 1})
        self.assertFalse(any(argv == ["main"] for argv, _ in self.calls))

    def test_queue_claim_runs_exact_subject_and_acks_with_the_same_owner(self):
        self.setup_case()
        claim = []
        original = self.invoke
        def invoke(argv, payload=None):
            if argv[:2] == ["queue", "claim"]:
                if claim:
                    return '{"job":null}'
                claim.append(argv[3])
                return '{"job":"98","subject":"19"}'
            if argv[:2] == ["queue", "finish"]:
                self.assertEqual(argv[3:], [claim[0], "--job", "98", "--outcome", "success"])
                return '{"finished":true}'
            return original(argv, payload)
        self.assertEqual(module.drain(["queue"], ["main"], {"new_api": ["new"], "tavern": ["matrix"]},
                                     invoke=invoke)["jobs"], {"success": 1})
        self.assertFalse(any(argv == ["main"] for argv, _ in self.calls))

    def test_new_signup_retries_only_missing_accounts_and_confirms_gift(self):
        state = {"chat": "missing", "new": "missing", "matrix": "missing"}
        writes = []
        attempts = []
        def invoke(argv, record=None):
            if argv[0] == "main":
                result = {"eligible": True}
                if "--profile" in argv:
                    result.update(subject="19", username="main", email=None)
                    if "--include-name" in argv:
                        result["display_name"] = "主站显示名"
                return json.dumps(result)
            who = argv[0]
            self.assertEqual("--signup-credit" in argv, who == "new")
            self.assertEqual("display_name" in record, who == "new")
            self.assertEqual("email" in record, who != "matrix")
            if who == "matrix" and not attempts:
                attempts.append(1)
                raise module.ProtocolError("temporary")
            if "--apply" in argv:
                writes.append(who)
                if state[who] == "missing":
                    state[who] = "present"
                    return '{"status":"created"}'
            return json.dumps({"status": state[who]})
        adapters = {"chat":["chat"], "new_api":["new"], "tavern":["matrix"]}
        self.assertEqual(module.signup_outcome(["main"], adapters, "19", invoke), "retry")
        self.assertEqual(module.signup_outcome(["main"], adapters, "19", invoke), "success")
        self.assertEqual(writes, ["chat","new","new","matrix"])
        self.assertEqual(set(state.values()), {"present"})

    def test_signup_drain_records_partial_receipt_and_supports_legacy_queue(self):
        for capable in (True, False):
            with self.subTest(capable=capable):
                finishes = []
                effects = {"chat": 0, "new_api": 0, "tavern": 0}

                def invoke(argv, record=None):
                    if argv[:2] == ["queue", "capabilities"]:
                        if not capable:
                            raise module.ProtocolError("operator_command_failed")
                        return '{"signup_receipts_v1":true}'
                    if argv[:2] == ["queue", "claim"]:
                        return '{"job":"98","subject":"19","signup_v1":true}'
                    if argv[:2] == ["queue", "finish"]:
                        finishes.append(argv)
                        return '{"finished":true}'
                    if argv[0] == "main":
                        profile = {"eligible": True}
                        if "--profile" in argv:
                            profile.update(subject="19", username="private", email=None)
                            if "--include-name" in argv:
                                profile["display_name"] = "Private profile"
                        return json.dumps(profile)
                    target = argv[0]
                    if target == "tavern" and not finishes:
                        raise module.ProtocolError("private details must not enter the receipt")
                    if "--apply" in argv and effects[target] == 0:
                        effects[target] += 1
                        return '{"status":"created"}'
                    return json.dumps({"status": "present" if effects[target] else "missing"})

                adapters = {name: [name] for name in ("chat", "new_api", "tavern")}
                for outcome in ("retry", "success"):
                    self.assertEqual(
                        module.drain(["queue"], ["main"], adapters, invoke=invoke, max_jobs=1)["jobs"],
                        {outcome: 1},
                    )
                self.assertEqual(effects, {"chat": 1, "new_api": 1, "tavern": 1})
                if capable:
                    self.assertEqual(
                        [json.loads(call[-1]) for call in finishes],
                        [
                            {"chat": "confirmed", "new_api": "confirmed", "tavern": "retry"},
                            {"chat": "confirmed", "new_api": "confirmed", "tavern": "confirmed"},
                        ],
                    )
                else:
                    self.assertEqual([call[-2:] for call in finishes], [
                        ["--outcome", "retry"], ["--outcome", "success"],
                    ])

    def test_noncanonical_or_duplicate_subjects_are_rejected(self):
        for text in ('{"subject":"02"}', '{"subject":"2"}\n{"subject":"2"}', '{"subject":2}'):
            with self.subTest(text=text), self.assertRaises(module.ProtocolError):
                module.inventory(text)


if __name__ == "__main__":
    unittest.main()
