from datetime import datetime, timedelta, timezone
import unittest

import jwt

from app.core.config import settings
from app.core.security import (
    ACCESS_TOKEN_TYPE,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


class TestSecurityConfig(unittest.TestCase):
    def test_settings_values_and_secret_masking(self) -> None:
        self.assertEqual(settings.JWT_ALGORITHM, "HS256")
        self.assertEqual(settings.ACCESS_TOKEN_EXPIRE_MINUTES, 30)
        self.assertGreaterEqual(len(settings.JWT_SECRET.get_secret_value()), 32)
        self.assertNotIn(
            settings.JWT_SECRET.get_secret_value(),
            repr(settings.JWT_SECRET),
        )


class TestPasswordHashing(unittest.TestCase):
    def test_hash_and_verify_correct_and_incorrect_password(self) -> None:
        raw_password = "CorrectHorseBatteryStaple!99"
        hashed = hash_password(raw_password)

        self.assertTrue(hashed.startswith("$argon2"))
        self.assertLessEqual(len(hashed), 255)
        self.assertNotIn(raw_password, hashed)
        self.assertTrue(verify_password(raw_password, hashed))
        self.assertFalse(verify_password("WrongPassword!99", hashed))
        self.assertFalse(verify_password("", hashed))
        self.assertFalse(verify_password(raw_password, "invalid-hash-format"))

    def test_same_password_generates_different_salted_hashes(self) -> None:
        raw_password = "SamePasswordDifferentSalt#1"
        hash_one = hash_password(raw_password)
        hash_two = hash_password(raw_password)

        self.assertNotEqual(hash_one, hash_two)
        self.assertTrue(verify_password(raw_password, hash_one))
        self.assertTrue(verify_password(raw_password, hash_two))


class TestJWTSecurity(unittest.TestCase):
    def test_generate_and_decode_valid_token(self) -> None:
        token = create_access_token(subject="42")
        payload = decode_access_token(token)

        self.assertEqual(payload["sub"], "42")
        self.assertEqual(payload["type"], ACCESS_TOKEN_TYPE)
        self.assertIn("iat", payload)
        self.assertIn("exp", payload)
        self.assertNotIn("email", payload)
        self.assertNotIn("password", payload)
        self.assertNotIn("password_hash", payload)

        expected_delta = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        actual_delta = timedelta(seconds=payload["exp"] - payload["iat"])
        self.assertEqual(actual_delta, expected_delta)

    def test_reject_expired_token(self) -> None:
        expired_token = create_access_token(
            subject="42",
            expires_delta=timedelta(seconds=-10),
        )
        with self.assertRaises(jwt.ExpiredSignatureError):
            decode_access_token(expired_token)

    def test_reject_tampered_token(self) -> None:
        token = create_access_token(subject="42")
        header, payload, signature = token.split(".")
        tampered_sig = ("A" if signature[0] != "A" else "B") + signature[1:]
        tampered_token = f"{header}.{payload}.{tampered_sig}"

        with self.assertRaises(jwt.InvalidSignatureError):
            decode_access_token(tampered_token)

    def test_reject_malformed_and_empty_tokens(self) -> None:
        for bad_token in ["", "   ", "not.a.jwt", "abc"]:
            with self.assertRaises(jwt.InvalidTokenError):
                decode_access_token(bad_token)

    def test_reject_token_signed_with_other_secret(self) -> None:
        now = datetime.now(timezone.utc)
        other_token = jwt.encode(
            {
                "sub": "42",
                "iat": now,
                "exp": now + timedelta(minutes=15),
                "type": ACCESS_TOKEN_TYPE,
            },
            "a-completely-different-secret-key-at-least-32-chars",
            algorithm="HS256",
        )
        with self.assertRaises(jwt.InvalidSignatureError):
            decode_access_token(other_token)

    def test_reject_token_signed_with_disallowed_algorithm(self) -> None:
        now = datetime.now(timezone.utc)
        none_alg_token = jwt.encode(
            {
                "sub": "42",
                "iat": now,
                "exp": now + timedelta(minutes=15),
                "type": ACCESS_TOKEN_TYPE,
            },
            "",
            algorithm="none",
        )
        with self.assertRaises(jwt.InvalidAlgorithmError):
            decode_access_token(none_alg_token)

    def test_reject_missing_required_claims_and_empty_subject(self) -> None:
        now = datetime.now(timezone.utc)
        secret = settings.JWT_SECRET.get_secret_value()

        missing_sub = jwt.encode(
            {"iat": now, "exp": now + timedelta(minutes=15), "type": ACCESS_TOKEN_TYPE},
            secret,
            algorithm="HS256",
        )
        missing_iat = jwt.encode(
            {"sub": "42", "exp": now + timedelta(minutes=15), "type": ACCESS_TOKEN_TYPE},
            secret,
            algorithm="HS256",
        )
        missing_exp = jwt.encode(
            {"sub": "42", "iat": now, "type": ACCESS_TOKEN_TYPE},
            secret,
            algorithm="HS256",
        )
        empty_sub = jwt.encode(
            {
                "sub": "   ",
                "iat": now,
                "exp": now + timedelta(minutes=15),
                "type": ACCESS_TOKEN_TYPE,
            },
            secret,
            algorithm="HS256",
        )

        for claim_name in (missing_sub, missing_iat, missing_exp):
            with self.assertRaises(jwt.MissingRequiredClaimError):
                decode_access_token(claim_name)

        with self.assertRaises(jwt.InvalidTokenError):
            decode_access_token(empty_sub)

    def test_reject_wrong_token_type(self) -> None:
        now = datetime.now(timezone.utc)
        secret = settings.JWT_SECRET.get_secret_value()

        refresh_token = jwt.encode(
            {
                "sub": "42",
                "iat": now,
                "exp": now + timedelta(minutes=15),
                "type": "refresh",
            },
            secret,
            algorithm="HS256",
        )
        missing_type = jwt.encode(
            {
                "sub": "42",
                "iat": now,
                "exp": now + timedelta(minutes=15),
            },
            secret,
            algorithm="HS256",
        )

        for bad_type_token in (refresh_token, missing_type):
            with self.assertRaises(jwt.InvalidTokenError):
                decode_access_token(bad_type_token)


if __name__ == "__main__":
    unittest.main()
