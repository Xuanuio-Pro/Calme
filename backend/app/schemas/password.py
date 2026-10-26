"""bcrypt accepts at most 72 UTF-8 bytes, not 72 Unicode characters."""
from typing import Annotated
from pydantic import AfterValidator, Field


def validate_password(value: str) -> str:
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Mat khau khong duoc vuot qua 72 byte UTF-8")
    return value


NewPassword = Annotated[str, Field(min_length=8, max_length=72), AfterValidator(validate_password)]

