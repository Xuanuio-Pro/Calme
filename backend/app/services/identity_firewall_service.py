"""Only decoded, re-encoded raster images may enter report storage.
No original filename or metadata is persisted. Caller owns the DB transaction.
"""
import asyncio
import hashlib
import io
import uuid
import warnings
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError
from fastapi import HTTPException, UploadFile
from app.core.config import get_settings
from app.models.file import File

settings = get_settings()
FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


def sanitize_image(content: bytes, declared_type: str | None) -> bytes:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(content)) as source:
                if source.format not in FORMATS or declared_type != FORMATS[source.format]:
                    raise HTTPException(415, "Chỉ nhận ảnh JPEG, PNG hoặc WebP")
                if source.width * source.height > settings.MAX_IMAGE_PIXELS:
                    raise HTTPException(413, "Ảnh có độ phân giải quá lớn")
                if getattr(source, "n_frames", 1) != 1:
                    raise HTTPException(415, "Chưa hỗ trợ ảnh động")
                source.load()
                rotated = ImageOps.exif_transpose(source).convert("RGB")
                clean = Image.new("RGB", rotated.size)
                clean.paste(rotated)
                output = io.BytesIO()
                clean.save(output, format="JPEG", quality=90)
                data = output.getvalue()
                if len(data) > settings.MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "Ảnh vượt giới hạn dung lượng")
                return data
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(415, "Tệp ảnh bị hỏng hoặc không an toàn")


class IdentityFirewallService:
    def __init__(self, session):
        self.session = session
        self.created_paths: list[Path] = []

    def cleanup(self):
        for path in self.created_paths:
            path.unlink(missing_ok=True)
        self.created_paths.clear()

    async def process_attachments(self, upload_files: list[UploadFile]):
        if len(upload_files) > settings.MAX_ATTACHMENTS:
            raise HTTPException(413, "Quá nhiều ảnh đính kèm")
        results = []
        try:
            for upload in upload_files:
                content = await upload.read(settings.MAX_UPLOAD_BYTES + 1)
                if len(content) > settings.MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "Ảnh đính kèm vượt giới hạn dung lượng")
                clean = await asyncio.to_thread(sanitize_image, content, upload.content_type)
                name = uuid.uuid4().hex + ".jpg"
                folder = Path(settings.STORAGE_DIR).resolve() / "anonymized"
                folder.mkdir(parents=True, exist_ok=True)
                path = folder / name
                self.created_paths.append(path)
                await asyncio.to_thread(path.write_bytes, clean)
                record = File(original_filename=name, storage_path=str(path), anonymized_path=str(path),
                    mime_type="image/jpeg", size_bytes=len(clean), is_anonymized=True,
                    checksum=hashlib.sha256(clean).hexdigest(), owner_user_id=None)
                self.session.add(record)
                await self.session.flush()
                results.append((record, "IMAGE"))
            return results
        except BaseException:
            self.cleanup()
            await self.session.rollback()
            raise
