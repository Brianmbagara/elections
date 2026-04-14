import os
import uuid
import hashlib
from pathlib import Path
from typing import Optional

from fastapi import UploadFile, HTTPException, status

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "uploads/candidates"))


class PhotoStorageService:
    """
    Handles candidate photo uploads.
    Stores to local filesystem by default.
    Interface is S3-compatible — swap backend by overriding _write / _read / _delete.
    """

    def __init__(self):
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    async def save_photo(self, file: UploadFile, candidate_id: str) -> tuple[str, str]:
        """
        Validate and store candidate photo.
        Returns (photo_key, photo_url).
        """
        # Validate content type
        if file.content_type not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Photo must be JPEG, PNG or WebP. Got: {file.content_type}",
            )

        content = await file.read()

        # Validate file size
        if len(content) > MAX_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Photo must be under 5 MB. Got: {len(content) // 1024} KB",
            )

        # Validate magic bytes (JPEG: FF D8, PNG: 89 50, WebP: 52 49 46 46)
        if not self._valid_image_magic(content):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File content does not match a valid image",
            )

        # Deterministic key: sha256 of content + candidate_id
        content_hash = hashlib.sha256(f"{candidate_id}{content[:64].hex()}".encode()).hexdigest()[:16]
        ext = self._ext_from_mime(file.content_type)
        photo_key = f"candidates/{candidate_id}/{content_hash}{ext}"
        file_path = UPLOAD_DIR / f"{candidate_id}_{content_hash}{ext}"

        # Write to filesystem
        file_path.write_bytes(content)

        # Build URL (served by Nginx /uploads/ location or CDN in production)
        photo_url = f"/uploads/candidates/{candidate_id}_{content_hash}{ext}"

        return photo_key, photo_url

    async def delete_photo(self, photo_key: str) -> bool:
        """Remove a stored photo. Returns True if deleted, False if not found."""
        # Derive filename from key
        filename = photo_key.split("/")[-1]
        parts = photo_key.split("/")
        if len(parts) >= 3:
            candidate_id = parts[1]
            filename = f"{candidate_id}_{parts[2]}"

        file_path = UPLOAD_DIR / filename
        if file_path.exists():
            file_path.unlink()
            return True
        return False

    def _valid_image_magic(self, data: bytes) -> bool:
        if len(data) < 4:
            return False
        # JPEG: FF D8 FF
        if data[:3] == b"\xff\xd8\xff":
            return True
        # PNG: 89 50 4E 47
        if data[:4] == b"\x89PNG":
            return True
        # WebP: RIFF....WEBP
        if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            return True
        return False

    def _ext_from_mime(self, mime: str) -> str:
        return {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
        }.get(mime, ".jpg")
