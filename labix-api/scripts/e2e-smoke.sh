#!/usr/bin/env bash
# End-to-end smoke test against a running LABIX API (default http://localhost:3000/api).
# Reads the Super Admin password from .env — prints no secrets.
# Idempotent-ish: uses a unique lab code per run via the timestamp arg.
set -euo pipefail

B="${API:-http://localhost:3000/api}"
ENV_FILE="$(dirname "$0")/../.env"
SA_PW="$(grep '^SUPER_ADMIN_PASSWORD=' "$ENV_FILE" | sed 's/^SUPER_ADMIN_PASSWORD=//; s/^"//; s/"$//')"
SA_EMAIL="$(grep '^SUPER_ADMIN_EMAIL=' "$ENV_FILE" | sed 's/^SUPER_ADMIN_EMAIL=//; s/^"//; s/"$//')"
CODE="${1:-E2E$(date +%H%M%S)}"

jq_val() { python3 -c "import sys,json;print(json.load(sys.stdin)$1)"; }
pass() { echo "  ✅ $1"; }
fail() { echo "  ❌ $1"; echo "     $2"; exit 1; }

echo "▶ Auth"
SATOK=$(curl -s -X POST "$B/auth/login/admin" -H 'Content-Type: application/json' \
  --data-raw "{\"email\":\"$SA_EMAIL\",\"password\":\"$SA_PW\"}" | jq_val '["data"]["token"]') || fail "super admin login" "see above"
pass "Super Admin login"

echo "▶ Tenant onboarding (mandatory admin)"
NOADMIN=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/tenants" -H "Authorization: Bearer $SATOK" \
  -H 'Content-Type: application/json' -d "{\"name\":\"No Admin Lab\",\"code\":\"NA$CODE\"}")
[ "$NOADMIN" = "400" ] && pass "Tenant WITHOUT admin rejected (400)" || fail "mandatory admin not enforced" "got $NOADMIN"

TENANT=$(curl -s -X POST "$B/tenants" -H "Authorization: Bearer $SATOK" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Vizag Diagnostics\",\"code\":\"$CODE\",\"city\":\"Visakhapatnam\",\"admin\":{\"name\":\"Ravi Admin\",\"mobile\":\"9000000001\",\"pin\":\"1234\"}}")
echo "$TENANT" | jq_val '["data"]["code"]' >/dev/null || fail "tenant create" "$TENANT"
pass "Tenant created with first Admin"

echo "▶ Lab login (mobile + PIN)"
LATOK=$(curl -s -X POST "$B/auth/login" -H 'Content-Type: application/json' \
  -d "{\"tenantCode\":\"$CODE\",\"mobile\":\"9000000001\",\"pin\":\"1234\"}" | jq_val '["data"]["token"]') || fail "lab login" ""
AUTH="Authorization: Bearer $LATOK"
pass "Lab Admin login"

echo "▶ Master test catalog (enable + price)"
MT=$(curl -s "$B/master-tests/enabled" -H "$AUTH")  # initially empty
CBC=$(curl -s "$B/master-tests/catalog" -H "$AUTH" | python3 -c 'import sys,json;d=json.load(sys.stdin)["data"];print([t["masterTestId"] for t in d if t["code"]=="CBC"][0])')
curl -s -o /dev/null -X PUT "$B/master-tests/catalog/$CBC" -H "$AUTH" -H 'Content-Type: application/json' -d '{"enabled":true,"price":35000}'
TSH=$(curl -s "$B/master-tests/catalog" -H "$AUTH" | python3 -c 'import sys,json;d=json.load(sys.stdin)["data"];print([t["masterTestId"] for t in d if t["code"]=="TSH"][0])')
curl -s -o /dev/null -X PUT "$B/master-tests/catalog/$TSH" -H "$AUTH" -H 'Content-Type: application/json' -d '{"enabled":true,"price":25000}'
EN=$(curl -s "$B/master-tests/enabled" -H "$AUTH" | jq_val '["data"].__len__()')
[ "$EN" -ge 2 ] && pass "Enabled $EN tests (CBC, TSH)" || fail "enable test" "$EN enabled"

echo "▶ Patient registration (by mobile)"
PID=$(curl -s -X POST "$B/patients" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"name":"Sita Kumari","mobile":"9111100001","gender":"FEMALE","age":34}' | jq_val '["data"]["id"]') || fail "patient" ""
pass "Patient registered"

echo "▶ Invoice (subtotal 600, discount 50 → total 550)"
INV=$(curl -s -X POST "$B/invoices" -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"patientId\":\"$PID\",\"items\":[{\"masterTestId\":\"$CBC\"},{\"masterTestId\":\"$TSH\"}],\"discount\":5000}")
IID=$(echo "$INV" | jq_val '["data"]["id"]')
TOTAL=$(echo "$INV" | jq_val '["data"]["total"]')
[ "$TOTAL" = "55000" ] && pass "Invoice total ₹550.00 ($TOTAL paise)" || fail "invoice total" "$TOTAL"

echo "▶ Partial payment → report stays LOCKED"
curl -s -o /dev/null -X POST "$B/invoices/$IID/payments" -H "$AUTH" -H 'Content-Type: application/json' -d '{"amount":20000,"mode":"CASH"}'
ST=$(curl -s "$B/invoices/$IID" -H "$AUTH" | jq_val '["data"]["status"]')
LOCKED=$(curl -s "$B/reports/invoice/$IID" -H "$AUTH" | jq_val '["data"]["locked"]')
[ "$ST" = "PARTIAL" ] && [ "$LOCKED" = "True" ] && pass "Status PARTIAL, report locked" || fail "partial/lock" "status=$ST locked=$LOCKED"

echo "▶ Full payment → report UNLOCKS, token minted"
curl -s -o /dev/null -X POST "$B/invoices/$IID/payments" -H "$AUTH" -H 'Content-Type: application/json' -d '{"amount":35000,"mode":"UPI"}'
PAIDINV=$(curl -s "$B/invoices/$IID" -H "$AUTH")
ST=$(echo "$PAIDINV" | jq_val '["data"]["status"]')
TOKEN=$(echo "$PAIDINV" | jq_val '["data"]["reportToken"]')
[ "$ST" = "PAID" ] && [ -n "$TOKEN" ] && [ "$TOKEN" != "None" ] && pass "Status PAID, report token minted" || fail "full pay" "status=$ST"

echo "▶ Collection workflow (collect → receive → result → verify)"
Q0=$(curl -s "$B/workflow/collection" -H "$AUTH")
ITEM=$(echo "$Q0" | jq_val '["data"][0]["id"]')
# enriched queue carries patient + invoice context for the mobile collect screen
echo "$Q0" | python3 -c 'import sys,json;d=json.load(sys.stdin)["data"][0];assert d["patientName"] and d["invoiceNumber"] and "balance" in d and d["sampleType"]' \
  && pass "Queue carries patient/invoice/sample fields" || fail "queue fields" "$Q0"
# collect with capture metadata
curl -s -o /dev/null -X POST "$B/workflow/items/$ITEM/collect" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"barcode":"TUBE-001","sampleCondition":"Good","remarks":"home visit"}'
# idempotent replay (offline queue retry) must NOT error
IDEM=$(curl -s -X POST "$B/workflow/items/$ITEM/collect" -H "$AUTH" -H 'Content-Type: application/json' -d '{"barcode":"TUBE-001"}' | jq_val '["data"]["idempotent"]')
[ "$IDEM" = "True" ] && pass "Duplicate collect is idempotent (offline-safe)" || fail "idempotency" "$IDEM"
curl -s -o /dev/null -X POST "$B/workflow/items/$ITEM/receive" -H "$AUTH"
curl -s -o /dev/null -X PUT "$B/workflow/items/$ITEM/result" -H "$AUTH" -H 'Content-Type: application/json' -d '{"resultValue":"13.5","resultUnit":"g/dL","refRange":"12-16","resultFlag":"N"}'
curl -s -o /dev/null -X POST "$B/workflow/items/$ITEM/verify" -H "$AUTH"
VSTAT=$(curl -s "$B/invoices/$IID" -H "$AUTH" | python3 -c "import sys,json;d=json.load(sys.stdin)['data'];print([i['status'] for i in d['items'] if i['id']=='$ITEM'][0])")
[ "$VSTAT" = "VERIFIED" ] && pass "Item moved to VERIFIED" || fail "workflow" "$VSTAT"

echo "▶ Public report via token (paid → accessible)"
PUB=$(curl -s -o /dev/null -w '%{http_code}' "$B/reports/public/$TOKEN")
[ "$PUB" = "200" ] && pass "Public report accessible (200)" || fail "public report" "got $PUB"

echo "▶ Patient update (edit)"
UPD=$(curl -s -X PATCH "$B/patients/$PID" -H "$AUTH" -H 'Content-Type: application/json' -d '{"age":35,"address":"MVP Colony"}' | jq_val '["data"]["age"]')
[ "$UPD" = "35" ] && pass "Patient edited (age→35)" || fail "patient update" "$UPD"

echo "▶ Invoice cancel (unpaid)"
INV2=$(curl -s -X POST "$B/invoices" -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"patientId\":\"$PID\",\"items\":[{\"masterTestId\":\"$TSH\"}]}" | jq_val '["data"]["id"]')
CST=$(curl -s -X POST "$B/invoices/$INV2/cancel" -H "$AUTH" | jq_val '["data"]["status"]')
[ "$CST" = "CANCELLED" ] && pass "Unpaid invoice cancelled" || fail "cancel" "$CST"

echo ""
echo "🎉 ALL E2E CHECKS PASSED (lab code: $CODE)"
