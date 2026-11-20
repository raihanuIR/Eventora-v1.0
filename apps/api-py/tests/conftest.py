import pytest

from app import auth


@pytest.fixture(autouse=True)
def fake_roles(monkeypatch):
    """Roles normally come from the database; in these DB-free tests every token holder is a CUSTOMER
    unless the test says otherwise (user id 99 = ADMIN)."""
    async def role_for(user_id: int):
        return "ADMIN" if user_id == 99 else "CUSTOMER"

    monkeypatch.setattr(auth, "current_role", role_for)
