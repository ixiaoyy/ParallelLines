"""本地与 S3 存储适配器，不导入论坛、空间、账号等业务服务。"""

from __future__ import annotations

import hashlib
import hmac
from datetime import UTC, datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit, urlunsplit
from urllib.request import Request as UrlRequest
from urllib.request import urlopen

from app.core.config import Settings
from app.core.exceptions import AppError, NotFoundError


class LocalUploadStorage:
    """Read and write upload objects on the configured local filesystem."""

    def __init__(self, settings: Settings) -> None:
        """Create a local storage adapter for one settings object.

        Key parameter is the loaded runtime settings. Return value is none. Side
        effect: stores settings for later path resolution.
        """
        self.settings = settings

    def write(self, key: str, content: bytes, media_type: str) -> None:
        """Persist one upload object under `key`.

        Key parameters are the relative object key, raw bytes, and media type for
        interface parity with S3. Return value is none. Side effect: creates parent
        directories and writes/replaces the local file.
        """
        path = self.path_for(key)
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
        except OSError as exc:
            raise storage_unavailable_error() from exc

    def read(self, key: str) -> bytes:
        """Load one upload object from local storage.

        Key parameter is the relative storage key. Return value is the file bytes.
        Side effect: validates path containment and raises `upload_not_found` when
        the object is missing.
        """
        path = self.path_for(key)
        if not path.is_file():
            raise NotFoundError("upload_not_found", "Upload not found")
        try:
            return path.read_bytes()
        except OSError as exc:
            raise storage_unavailable_error() from exc

    def delete(self, key: str) -> None:
        """Delete one local upload object when it exists.

        Key parameter is the relative storage key. Return value is none. Side effect:
        removes the file after validating it remains inside the upload root.
        """
        path = self.path_for(key)
        try:
            if path.exists():
                path.unlink()
        except OSError as exc:
            raise storage_unavailable_error() from exc

    def path_for(self, key: str) -> Path:
        """Resolve a relative object key to an absolute local path.

        Key parameter is a database `storage_key`. Return value is an absolute path
        inside the configured upload root. Side effect: raises `upload_not_found`
        when the key would escape the storage root.
        """
        root = self.root()
        path = (root / key).resolve()
        if root not in path.parents:
            raise NotFoundError("upload_not_found", "Upload not found")
        return path

    def root(self) -> Path:
        """Return the absolute local upload root.

        Key parameters: none. Return value is the resolved configured upload
        directory. Side effect: none.
        """
        root = Path(self.settings.upload_storage_path)
        if not root.is_absolute():
            root = Path.cwd() / root
        return root.resolve()


class S3UploadStorage:
    """Minimal S3-compatible upload storage client for Cloudflare R2."""

    def __init__(self, settings: Settings) -> None:
        """Create an S3-compatible storage adapter for one settings object.

        Key parameter is the loaded runtime settings. Return value is none. Side
        effect: validates required R2/S3 configuration without making a network call.
        """
        self.settings = settings
        self.bucket = self._require_config("UPLOAD_S3_BUCKET", settings.upload_s3_bucket)
        self.region = settings.upload_s3_region or "auto"
        self.endpoint_url = self._require_config(
            "UPLOAD_S3_ENDPOINT_URL",
            settings.upload_s3_endpoint_url,
        ).rstrip("/")
        self.access_key = self._require_config(
            "UPLOAD_S3_ACCESS_KEY_ID",
            settings.upload_s3_access_key_id,
        )
        self.secret_key = self._require_config(
            "UPLOAD_S3_SECRET_ACCESS_KEY",
            settings.upload_s3_secret_access_key,
        )
        self.timeout = settings.upload_s3_request_timeout_seconds
        self.endpoint = urlsplit(self.endpoint_url)
        if (
            not self.endpoint.scheme
            or not self.endpoint.netloc
            or self.endpoint.query
            or self.endpoint.fragment
        ):
            raise AppError(
                "upload_storage_backend_unavailable",
                "Upload storage backend is not configured",
                status_code=503,
            )

    def write(self, key: str, content: bytes, media_type: str) -> None:
        """Persist one object through an S3-compatible PUT request.

        Key parameters are the storage key, raw bytes, and media type. Return value
        is none. Side effect: sends a signed PUT request to the configured bucket.
        """
        self._request("PUT", key, body=content, content_type=media_type)

    def read(self, key: str) -> bytes:
        """Load one object through an S3-compatible GET request.

        Key parameter is the storage key. Return value is the object bytes. Side
        effect: sends a signed GET request and maps 404 to `upload_not_found`.
        """
        return self._request("GET", key)

    def delete(self, key: str) -> None:
        """Delete one object through an S3-compatible DELETE request.

        Key parameter is the storage key. Return value is none. Side effect: sends a
        signed DELETE request; missing objects are treated as already deleted.
        """
        self._request("DELETE", key)

    def _request(
        self,
        method: str,
        key: str,
        *,
        body: bytes = b"",
        content_type: str | None = None,
    ) -> bytes:
        """Send one signed S3 request and return the response body.

        Key parameters are the HTTP method, object key, optional request body, and
        optional content type. Return value is response bytes. Side effect: performs
        blocking network I/O with a bounded timeout.
        """
        url = self._object_url(key)
        headers = self._signed_headers(method, url, body, content_type=content_type)
        request = UrlRequest(
            url,
            data=body if method in {"PUT", "POST"} else None,
            headers=headers,
            method=method,
        )
        try:
            with urlopen(request, timeout=self.timeout) as response:
                return response.read()
        except HTTPError as exc:
            if exc.code == 404:
                if method == "DELETE":
                    return b""
                raise NotFoundError("upload_not_found", "Upload not found") from exc
            raise storage_unavailable_error({"status_code": exc.code}) from exc
        except (TimeoutError, URLError, OSError) as exc:
            raise storage_unavailable_error() from exc

    def _object_url(self, key: str) -> str:
        """Build a path-style object URL for the configured bucket.

        Key parameter is the storage key. Return value is a fully qualified URL.
        Side effect: none.
        """
        base_path = self.endpoint.path.rstrip("/")
        bucket = quote(self.bucket, safe="")
        object_key = quote(key, safe="/-_.~")
        object_path = f"{base_path}/{bucket}/{object_key}"
        return urlunsplit((self.endpoint.scheme, self.endpoint.netloc, object_path, "", ""))

    def _signed_headers(
        self,
        method: str,
        url: str,
        body: bytes,
        *,
        content_type: str | None,
    ) -> dict[str, str]:
        """Create AWS SigV4 headers for one S3-compatible request.

        Key parameters are the method, URL, request body, and optional content type.
        Return value is the signed HTTP header mapping. Side effect: none.
        """
        parsed = urlsplit(url)
        payload_hash = hashlib.sha256(body).hexdigest()
        now = datetime.now(UTC)
        amz_date = now.strftime("%Y%m%dT%H%M%SZ")
        date_stamp = now.strftime("%Y%m%d")
        canonical_headers = {
            "host": parsed.netloc,
            "x-amz-content-sha256": payload_hash,
            "x-amz-date": amz_date,
        }
        if content_type:
            canonical_headers["content-type"] = content_type
        signed_header_names = sorted(canonical_headers)
        canonical_header_text = "".join(
            f"{name}:{canonical_headers[name].strip()}\n" for name in signed_header_names
        )
        signed_headers = ";".join(signed_header_names)
        canonical_request = "\n".join(
            [
                method,
                parsed.path or "/",
                parsed.query,
                canonical_header_text,
                signed_headers,
                payload_hash,
            ]
        )
        credential_scope = f"{date_stamp}/{self.region}/s3/aws4_request"
        string_to_sign = "\n".join(
            [
                "AWS4-HMAC-SHA256",
                amz_date,
                credential_scope,
                hashlib.sha256(canonical_request.encode()).hexdigest(),
            ]
        )
        signature = hmac.new(
            self._signing_key(date_stamp),
            string_to_sign.encode(),
            hashlib.sha256,
        ).hexdigest()
        authorization = (
            "AWS4-HMAC-SHA256 "
            f"Credential={self.access_key}/{credential_scope}, "
            f"SignedHeaders={signed_headers}, "
            f"Signature={signature}"
        )
        return {
            "Authorization": authorization,
            "Host": parsed.netloc,
            "X-Amz-Content-Sha256": payload_hash,
            "X-Amz-Date": amz_date,
            **({"Content-Type": content_type} if content_type else {}),
        }

    def _signing_key(self, date_stamp: str) -> bytes:
        """Derive the AWS SigV4 signing key for one date.

        Key parameter is the YYYYMMDD date stamp. Return value is raw HMAC key
        bytes. Side effect: none.
        """
        date_key = hmac.new(
            f"AWS4{self.secret_key}".encode(),
            date_stamp.encode(),
            hashlib.sha256,
        ).digest()
        region_key = hmac.new(date_key, self.region.encode(), hashlib.sha256).digest()
        service_key = hmac.new(region_key, b"s3", hashlib.sha256).digest()
        return hmac.new(service_key, b"aws4_request", hashlib.sha256).digest()

    def _require_config(self, env_name: str, value: str | None) -> str:
        """Return a required S3 config value or raise a safe service error.

        Key parameters are the environment variable name and loaded value. Return
        value is the non-empty string. Side effect: raises without exposing secrets.
        """
        if value:
            return value
        raise AppError(
            "upload_storage_backend_unavailable",
            "Upload storage backend is not configured",
            status_code=503,
            details={"missing": env_name},
        )


def storage_unavailable_error(details: dict[str, object] | None = None) -> AppError:
    """Build a safe storage service error without leaking provider credentials.

    Key parameter is optional non-secret diagnostic details. Return value is an
    `AppError` suitable for API responses. Side effect: none.
    """
    return AppError(
        "upload_storage_unavailable",
        "Upload storage is temporarily unavailable",
        status_code=503,
        details=details,
    )
