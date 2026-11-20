"""End-to-end check of role requests and staff invitations against a running API.

    python tests/e2e_roles.py            (API on http://localhost:4000, freshly seeded)
"""
import sys
import time

import httpx

B = "http://localhost:4000/api"
c = httpx.Client(timeout=30)
failed = 0


def check(ok: bool, msg: str):
    global failed
    print(("PASS  " if ok else "FAIL  ") + msg)
    failed += (not ok)


def login(email, pw="password123"):
    r = c.post(f"{B}/auth/login", json={"email": email, "password": pw}).json()
    return r["token"], r["user"]


H = lambda t: {"Authorization": f"Bearer {t}"}
run = int(time.time())

admin, _ = login("admin@eventora.test")
organizer, _ = login("organizer@eventora.test")
sam, _ = login("staff@eventora.test")
customer, _ = login("customer@eventora.test")

# a brand new customer to promote
reg = c.post(f"{B}/auth/register", json={"name": "Nora New", "email": f"nora{run}@example.com", "password": "password123"}).json()
nora, nora_user = reg["token"], reg["user"]
check(nora_user["role"] == "CUSTOMER", "new sign-ups are customers")

# --- customer -> organizer -------------------------------------------------
check(c.post(f"{B}/organizer/events", json={}, headers=H(nora)).status_code == 403, "customer cannot use organizer tools yet")
r = c.post(f"{B}/roles/requests", json={"message": "I run a club"}, headers=H(nora))
check(r.status_code == 201 and r.json()["status"] == "PENDING", "customer can apply to become an organizer")
check(c.post(f"{B}/roles/requests", json={"message": "again"}, headers=H(nora)).status_code == 409, "a second pending request is refused")
check(c.post(f"{B}/roles/requests", json={}, headers=H(organizer)).status_code == 403, "an organizer cannot apply")
req_id = r.json()["request_id"]

pending = c.get(f"{B}/admin/role-requests?status=PENDING", headers=H(admin)).json()
check(any(x["request_id"] == req_id and x["email"].startswith("nora") for x in pending), "admin sees the pending request")
check(c.get(f"{B}/admin/role-requests", headers=H(customer)).status_code == 403, "customers cannot see the request queue")
check(c.get(f"{B}/admin/stats", headers=H(admin)).json()["pending_requests"] >= 1, "admin stats count pending requests")

check(c.post(f"{B}/admin/role-requests/{req_id}/approve", json={"note": "Welcome!"}, headers=H(customer)).status_code == 403, "a customer cannot approve")
check(c.post(f"{B}/admin/role-requests/{req_id}/approve", json={"note": "Welcome!"}, headers=H(admin)).status_code == 200, "admin approves")
check(c.post(f"{B}/admin/role-requests/{req_id}/approve", json={}, headers=H(admin)).status_code == 404, "a request can only be decided once")

# the OLD token already carries the new role because roles are read from the database
check(c.get(f"{B}/organizer/stats", headers=H(nora)).status_code == 200, "promotion takes effect immediately (same token)")
check(c.get(f"{B}/auth/me", headers=H(nora)).json()["role"] == "ORGANIZER", "/auth/me shows ORGANIZER")
mine = c.get(f"{B}/roles/requests/mine", headers=H(nora)).json()
check(mine[0]["status"] == "APPROVED" and mine[0]["decision_note"] == "Welcome!", "applicant sees the decision and note")

# rejection path with a second user
reg2 = c.post(f"{B}/auth/register", json={"name": "Rex Reject", "email": f"rex{run}@example.com", "password": "password123"}).json()
rex = reg2["token"]
rid2 = c.post(f"{B}/roles/requests", json={}, headers=H(rex)).json()["request_id"]
c.post(f"{B}/admin/role-requests/{rid2}/reject", json={"note": "Not yet"}, headers=H(admin))
check(c.get(f"{B}/auth/me", headers=H(rex)).json()["role"] == "CUSTOMER", "a rejected applicant stays a customer")
check(c.post(f"{B}/roles/requests", json={}, headers=H(rex)).status_code == 201, "a rejected applicant can apply again")

# --- organizer invites staff -----------------------------------------------
check(c.post(f"{B}/organizer/staff/invitations", json={"email": "customer@eventora.test"}, headers=H(customer)).status_code == 403, "customers cannot invite")
check(c.post(f"{B}/organizer/staff/invitations", json={"email": "nobody@example.com"}, headers=H(organizer)).status_code == 404, "inviting an unknown email says so")
check(c.post(f"{B}/organizer/staff/invitations", json={"email": "admin@eventora.test"}, headers=H(organizer)).status_code == 400, "admins cannot be invited as staff")
inv = c.post(f"{B}/organizer/staff/invitations", json={"email": "customer@eventora.test", "message": "Join us"}, headers=H(organizer))
check(inv.status_code == 201, "organizer invites a customer")
check(c.post(f"{B}/organizer/staff/invitations", json={"email": "customer@eventora.test"}, headers=H(organizer)).status_code == 409, "duplicate pending invitation is refused")
inv_id = inv.json()["invitation_id"]

mine_inv = c.get(f"{B}/roles/invitations", headers=H(customer)).json()
check(len(mine_inv) == 1 and mine_inv[0]["organizer_name"] == "Olivia Organizer", "invitee sees the invitation")
check(c.post(f"{B}/roles/invitations/{inv_id}/accept", headers=H(rex)).status_code == 404, "someone else cannot answer it")

# the customer buys a ticket for an event of Olivia (event 1) so we can test scanning
seats = c.get(f"{B}/events/1/seats").json()
ids = [s["event_seat_id"] for s in seats if s["status"] == "AVAILABLE"][:2]
b = c.post(f"{B}/bookings", json={"event_id": 1, "event_seat_ids": ids}, headers=H(customer)).json()
c.post(f"{B}/payments/{b['booking_id']}/sandbox-pay", json={"success": True}, headers=H(customer))
tickets = c.get(f"{B}/tickets/mine", headers=H(customer)).json()
qr1, qr2 = tickets[0]["qr_code"], tickets[1]["qr_code"]
check(c.post(f"{B}/tickets/validate", json={"qr_code": qr1}, headers=H(customer)).status_code == 403, "an unassigned customer cannot scan")

acc = c.post(f"{B}/roles/invitations/{inv_id}/accept", headers=H(customer))
check(acc.status_code == 200 and acc.json()["user"]["role"] == "STAFF", "accepting makes the customer staff")
check(c.get(f"{B}/roles/invitations", headers=H(customer)).json() == [], "the invitation is gone from the inbox")

# --- staff scope -------------------------------------------------------------
r = c.post(f"{B}/tickets/validate", json={"qr_code": qr1}, headers=H(customer))
check(r.status_code == 200 and r.json()["valid"], "new staff can scan a ticket for the inviting organizer's event")
check(c.post(f"{B}/tickets/validate", json={"qr_code": qr1}, headers=H(customer)).status_code == 409, "a second scan is rejected")

# an event owned by someone else (Nora, now an organizer)
venue = c.post(f"{B}/organizer/venues", json={"name": f"Nora Hall {run}", "city": "Dhaka", "sections": [{"section": "A", "rows": 1, "seats_per_row": 4, "seat_type": "REGULAR"}]}, headers=H(nora)).json()
ev = c.post(f"{B}/organizer/events", json={"venue_id": venue["venue_id"], "title": "Nora Show", "event_date": "2027-02-01", "start_time": "19:00", "prices": {"REGULAR": 100}, "publish": True}, headers=H(nora)).json()
seat = [s for s in c.get(f"{B}/events/{ev['event_id']}/seats").json()][0]["event_seat_id"]
b2 = c.post(f"{B}/bookings", json={"event_id": ev["event_id"], "event_seat_ids": [seat]}, headers=H(sam)).json() if False else None
cust2 = c.post(f"{B}/bookings", json={"event_id": ev["event_id"], "event_seat_ids": [seat]}, headers=H(rex)).json()
c.post(f"{B}/payments/{cust2['booking_id']}/sandbox-pay", json={"success": True}, headers=H(rex))
qr_nora = c.get(f"{B}/tickets/mine", headers=H(rex)).json()[0]["qr_code"]
r = c.post(f"{B}/tickets/validate", json={"qr_code": qr_nora}, headers=H(customer))
check(r.status_code == 403, "staff cannot scan tickets of an organizer who did not invite them")
check(c.post(f"{B}/tickets/validate", json={"qr_code": qr_nora}, headers=H(admin)).status_code == 200, "admin can scan any ticket")

# seeded Sam works for Olivia; admin-created staff are global
check(c.post(f"{B}/tickets/validate", json={"qr_code": qr2}, headers=H(sam)).status_code == 200, "seeded staff (assigned to Olivia) can scan her tickets")

# --- team management -----------------------------------------------------------
team = c.get(f"{B}/organizer/staff", headers=H(organizer)).json()
names = {s["email"] for s in team["staff"]}
check({"customer@eventora.test", "staff@eventora.test"} <= names, "organizer sees the team")
cust_id = next(s["user_id"] for s in team["staff"] if s["email"] == "customer@eventora.test")
check(c.delete(f"{B}/organizer/staff/{cust_id}", headers=H(nora)).status_code == 404, "an organizer cannot remove another organizer's staff")
check(c.delete(f"{B}/organizer/staff/{cust_id}", headers=H(organizer)).status_code == 200, "organizer removes a staff member")
check(c.get(f"{B}/auth/me", headers=H(customer)).json()["role"] == "CUSTOMER", "removing the last assignment makes them a customer again")
check(c.post(f"{B}/tickets/validate", json={"qr_code": qr_nora}, headers=H(customer)).status_code == 403, "and they can no longer scan")

# decline / cancel
inv2 = c.post(f"{B}/organizer/staff/invitations", json={"email": "customer@eventora.test"}, headers=H(organizer)).json()
check(c.post(f"{B}/roles/invitations/{inv2['invitation_id']}/decline", headers=H(customer)).status_code == 200, "invitee can decline")
inv3 = c.post(f"{B}/organizer/staff/invitations", json={"email": "customer@eventora.test"}, headers=H(organizer)).json()
check(c.post(f"{B}/organizer/staff/invitations/{inv3['invitation_id']}/cancel", headers=H(organizer)).status_code == 200, "organizer can cancel a pending invitation")

# admin-set staff are global
users = c.get(f"{B}/admin/users", headers=H(admin)).json()
rex_id = next(u["user_id"] for u in users if u["email"].startswith("rex"))
c.patch(f"{B}/admin/users/{rex_id}/role", json={"role": "STAFF"}, headers=H(admin))
check(c.post(f"{B}/tickets/validate", json={"qr_code": qr_nora}, headers=H(rex)).status_code == 409, "admin-created staff can scan any event (ticket already used above)")
c.patch(f"{B}/admin/users/{rex_id}/role", json={"role": "CUSTOMER"}, headers=H(admin))
check(c.post(f"{B}/tickets/validate", json={"qr_code": qr_nora}, headers=H(rex)).status_code == 403, "demoting staff removes their access at once")

print("\nALL PASSED" if not failed else f"\n{failed} CHECK(S) FAILED")
sys.exit(1 if failed else 0)
