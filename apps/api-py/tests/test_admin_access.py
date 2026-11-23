"""New admin endpoints are admin-only. No database: the checks stop at the login/role guard."""
from fastapi.testclient import TestClient

from app.auth import sign_token
from app.main import app

client = TestClient(app)
CUSTOMER = {"Authorization": f"Bearer {sign_token(5, 'CUSTOMER')}"}
ORGANIZER = {"Authorization": f"Bearer {sign_token(6, 'ORGANIZER')}"}

CALLS = [
    ("get", "/api/admin/activity", None),
    ("post", "/api/admin/users/3/suspend", {"confirm": True}),
    ("post", "/api/admin/users/3/unsuspend", {"confirm": True}),
    ("patch", "/api/admin/users/3/role", {"role": "ADMIN", "confirm": True}),
    ("get", "/api/admin/stats?days=7", None),
    ("get", "/api/admin/reports/sales?days=7", None),
]


def _call(method, url, body, headers=None):
    kwargs = {"headers": headers or {}}
    if body is not None:
        kwargs["json"] = body
    return getattr(client, method)(url, **kwargs)


def test_admin_endpoints_need_login_and_the_admin_role():
    for method, url, body in CALLS:
        assert _call(method, url, body).status_code == 401, url
        assert _call(method, url, body, CUSTOMER).status_code == 403, url
        assert _call(method, url, body, ORGANIZER).status_code == 403, url
