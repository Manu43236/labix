#!/usr/bin/env bash
# Verifies every login path returns the correct role. Reads Super Admin mobile/PIN
# from .env — never prints secrets. Tenant role PINs below are local dev fixtures.
set -euo pipefail

B="${API:-http://localhost:3000/api}"
ENV_FILE="$(dirname "$0")/../.env"
SA_MOBILE="$(grep '^SUPER_ADMIN_MOBILE=' "$ENV_FILE" | sed 's/^SUPER_ADMIN_MOBILE=//; s/^"//; s/"$//')"
SA_PIN="$(grep '^SUPER_ADMIN_PIN=' "$ENV_FILE" | sed 's/^SUPER_ADMIN_PIN=//; s/^"//; s/"$//')"
CODE="ROLE$(date +%H%M%S)"

jq() { python3 -c "import sys,json;print(json.load(sys.stdin)$1)"; }
pass() { echo "  ✅ $1"; }
fail() { echo "  ❌ $1 — $2"; exit 1; }

login_role() { # code mobile pin  → prints role
  curl -s -X POST "$B/auth/login" -H 'Content-Type: application/json' \
    -d "{\"tenantCode\":\"$1\",\"mobile\":\"$2\",\"pin\":\"$3\"}" | jq '["data"]["user"]["role"]'
}

echo "▶ Super Admin via reserved code 000000"
R=$(login_role "000000" "$SA_MOBILE" "$SA_PIN") || fail "super admin login" ""
[ "$R" = "SUPER_ADMIN" ] && pass "000000 → SUPER_ADMIN" || fail "super admin role" "$R"
WRONG=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/auth/login" -H 'Content-Type: application/json' -d "{\"tenantCode\":\"000000\",\"mobile\":\"$SA_MOBILE\",\"pin\":\"0001\"}")
[ "$WRONG" = "401" ] && pass "wrong Super Admin PIN rejected (401)" || fail "wrong pin" "$WRONG"

echo "▶ Onboard a lab (Admin created with it)"
SATOK=$(curl -s -X POST "$B/auth/login" -H 'Content-Type: application/json' -d "{\"tenantCode\":\"000000\",\"mobile\":\"$SA_MOBILE\",\"pin\":\"$SA_PIN\"}" | jq '["data"]["token"]')
curl -s -o /dev/null -X POST "$B/tenants" -H "Authorization: Bearer $SATOK" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Role Test Lab\",\"code\":\"$CODE\",\"admin\":{\"name\":\"Admin User\",\"mobile\":\"9100000001\",\"pin\":\"1111\"}}"
R=$(login_role "$CODE" "9100000001" "1111"); [ "$R" = "ADMIN" ] && pass "Admin login → ADMIN" || fail "admin" "$R"
ATOK=$(curl -s -X POST "$B/auth/login" -H 'Content-Type: application/json' -d "{\"tenantCode\":\"$CODE\",\"mobile\":\"9100000001\",\"pin\":\"1111\"}" | jq '["data"]["token"]')

echo "▶ Admin adds the other tenant roles"
add_user() { # role mobile pin name
  curl -s -o /dev/null -X POST "$B/users" -H "Authorization: Bearer $ATOK" -H 'Content-Type: application/json' \
    -d "{\"name\":\"$4\",\"role\":\"$1\",\"mobile\":\"$2\",\"pin\":\"$3\"}"
}
add_user MANAGER      9100000002 2222 "Manager User"
add_user RECEPTIONIST 9100000003 3333 "Reception User"
add_user COLLECTOR    9100000004 4444 "Collector User"
add_user TECHNICIAN   9100000005 5555 "Technician User"
add_user PATHOLOGIST  9100000006 6666 "Pathologist User"

echo "▶ Each role logs in with its own code+mobile+PIN"
for spec in "MANAGER:9100000002:2222" "RECEPTIONIST:9100000003:3333" "COLLECTOR:9100000004:4444" "TECHNICIAN:9100000005:5555" "PATHOLOGIST:9100000006:6666"; do
  ROLE="${spec%%:*}"; rest="${spec#*:}"; MOB="${rest%%:*}"; PIN="${rest##*:}"
  GOT=$(login_role "$CODE" "$MOB" "$PIN")
  [ "$GOT" = "$ROLE" ] && pass "$ROLE login → $GOT" || fail "$ROLE login" "$GOT"
done

echo "▶ Wrong tenant PIN rejected"
WT=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/auth/login" -H 'Content-Type: application/json' -d "{\"tenantCode\":\"$CODE\",\"mobile\":\"9100000002\",\"pin\":\"0000\"}")
[ "$WT" = "401" ] && pass "wrong tenant PIN rejected (401)" || fail "wrong tenant pin" "$WT"

echo ""
echo "🎉 ALL ROLE LOGINS VERIFIED (lab: $CODE)"
