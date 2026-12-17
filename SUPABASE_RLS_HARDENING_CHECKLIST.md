# Supabase Row Level Security (RLS) Hardening Checklist

**Status**: Critical security gate to verify before considering site hardening complete.

---

## Overview

The public Supabase `anonKey` in [index_24/site-config.json](index_24/site-config.json) is intentionally public. It is **not a secret** by design — the real security layer is **Row Level Security (RLS)** enforced at the database level.

If RLS is not properly configured, the database is unprotected despite correct deployment headers.

---

## Access the Supabase Dashboard

1. Go to [https://app.supabase.com](https://app.supabase.com)
2. Log in with your Supabase account
3. Select the Frontline Hardware project
4. Navigate to **Authentication** > **Policies** (or **SQL Editor** for manual verification)

---

## Phase 1: Verify RLS is Enabled on Core Tables

### Step 1.1: Check that RLS is ON for each table

Go to **Editor** > **Tables** and confirm each table has RLS enabled:

- [ ] `public.products` — RLS enabled (toggle ON, right panel)
- [ ] `public.offers` — RLS enabled
- [ ] `public.leads` — RLS enabled

**If RLS is not enabled**, click the **Edit** button for the table and toggle "Enable RLS" ON.

---

## Phase 2: Apply Core RLS Policies

### Step 2.1: Run the RLS policy script

1. Go to **SQL Editor** in the Supabase dashboard
2. Copy the entire contents of [index_24/rls_policies.sql](index_24/rls_policies.sql)
3. Paste into a new SQL query
4. Click **Run**

**Expected output:**
```
Query executed successfully
```

This script creates:
- **products**: Public read, staff/manager insert/update, admin delete
- **offers**: Public read, staff/manager insert/update, admin delete
- **leads**: Public insert (with validation), admin/manager read/delete
- **Products API grants**: Public read and authenticated write privileges, still constrained by RLS; the product ID sequence is granted only when one exists

---

## Phase 3: Apply Security Hardening Policies

### Step 3.1: Run the security hardening script

1. Go to **SQL Editor** again
2. Copy the entire contents of [admin2/security_hardening.sql](admin2/security_hardening.sql)
3. Replace `YOUR_ADMIN_EMAIL` with the email used to sign in to the admin panel
4. Paste into a new SQL query
5. Click **Run**

**Expected output:**
```
Query executed successfully
```

This script creates:
- **Admin app metadata role**: Sets the admin login's `role` to `admin`
- **admin_audit_logs**: Audit trail table for admin actions
- **Media bucket policies**: Restrict upload/delete to authenticated staff
- **Storage API grants**: Public read and authenticated write privileges for Storage objects, still constrained by RLS

---

## Phase 4: Verify Policies are Installed

### Step 4.1: Check policies exist via dashboard

1. Go to **Authentication** > **Policies**
2. For each table, expand the section and verify all expected policies are present:

| Table | Expected Policies |
|-------|------------------|
| `products` | `products_public_read`, `products_staff_insert`, `products_staff_update`, `products_admin_delete` |
| `offers` | `offers_public_read`, `offers_staff_insert`, `offers_staff_update`, `offers_admin_delete` |
| `leads` | `leads_public_insert`, `leads_admin_read`, `leads_admin_delete` |

**Check each policy** by clicking on it and verifying:
- The condition matches the SQL file
- The correct roles are referenced (admin, manager, staff)
- No typos or missing conditions

### Step 4.2: Verify policies in SQL Editor (optional but recommended)

Run this query to list all active RLS policies:

```sql
select
  schemaname,
  tablename,
  policyname,
  permissive,
  cmd,
  roles,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

Check that the `products_staff_insert` and `products_staff_update` policies allow the `authenticated` database role, and that there are no unexpected **RESTRICTIVE** policies blocking products writes.

Check the PostgREST table privileges separately; RLS policies do not grant SQL privileges:

```sql
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'products'
  and grantee in ('anon', 'authenticated')
order by grantee, privilege_type;
```

Expected: `anon` has `SELECT`; `authenticated` has `SELECT`, `INSERT`, `UPDATE`, and `DELETE`. RLS continues to restrict which authenticated writes succeed.

---

## Phase 5: Test Access Control (Optional but Recommended)

### Step 5.1: Test public read access

Using your browser console or curl:

```javascript
// This should succeed (anon key has public read)
const { data, error } = await supabase
  .from('products')
  .select('*')
  .limit(1);

console.log(data, error);  // Should show 1 product, no error
```

### Step 5.2: Test public write rejection

Using your browser console:

```javascript
// This should FAIL (anon key cannot write)
const { data, error } = await supabase
  .from('products')
  .insert([{ name: 'Hacked Product', price: 0.01 }]);

console.log(error.message);  // Should show "new row violates row-level security policy"
```

### Step 5.3: Test authenticated write access

1. Create a test admin user in Supabase **Authentication** > **Users**
2. Log in as that user
3. Run the insert again with the authenticated session
4. It should **succeed** (assuming the user has role='admin' in custom claims)

---

## Phase 6: Configure Admin User Roles

### Step 6.1: Set the role in App Metadata

For each admin/manager user, add the role to their custom claims:

1. Go to **Authentication** > **Users**
2. Click on an admin user
3. Under **App Metadata**, add or edit:

```json
{
  "role": "admin"
}
```

For managers, use:
```json
{
  "role": "manager"
}
```

For staff, use:
```json
{
  "role": "staff"
}
```

4. Click **Save**.
5. Have that user **log out and sign in again** so Supabase issues a JWT containing the updated App Metadata.

Do not set this in **User Metadata**. User Metadata is user-editable and is not trusted by the RLS policies in this project. Both the dashboard and database policies read `app_metadata.role`.

**Repeat for every account that needs dashboard write access.**

---

## Phase 7: Final Verification Checklist

- [ ] RLS is enabled on `products`, `offers`, `leads`
- [ ] All 13+ policies are installed and visible in the dashboard
- [ ] Public read queries work (SELECT)
- [ ] Public write queries fail (INSERT, UPDATE, DELETE)
- [ ] Authenticated admin users have `role: "admin"` in metadata
- [ ] All admin/manager users have appropriate role set
- [ ] No errors in SQL Editor when running policies
- [ ] Admin audit log table exists and can be queried by admin/manager

---

## Security Model Summary

| Table | Anon (Public) | Authenticated (with role) |
|-------|--------------|--------------------------|
| **products** | READ only | READ, INSERT (staff+), UPDATE (staff+), DELETE (admin+) |
| **offers** | READ only | READ, INSERT (staff+), UPDATE (staff+), DELETE (admin+) |
| **leads** | INSERT only (validated fields) | READ (admin/manager), DELETE (admin/manager) |
| **admin_audit_logs** | — | INSERT (any staff), READ (admin/manager) |

---

## Troubleshooting

### Issue: "new row violates row-level security policy"
✅ **Expected** when public users try to write. This is the RLS gate working.

### Issue: Admin user can't insert products
❌ **Problem**: Product writes and photo uploads are allowed only by the configured RLS policies for authenticated users with an `app_metadata.role` of `admin`, `manager`, or `staff`.
- [ ] In **Authentication** > **Users**, verify the account has the correct `role` in **App Metadata** (not User Metadata).
- [ ] In **SQL Editor**, run [admin2/rls_policies.sql](admin2/rls_policies.sql) to allow staff-role product inserts and updates.
- [ ] Run [admin2/security_hardening.sql](admin2/security_hardening.sql) to create the `product-photos` bucket and its staff upload policies.
- [ ] Check **Authentication** > **Policies** and confirm `products_staff_insert`, `products_staff_update`, `media_staff_insert`, and `media_staff_update` exist.
- [ ] Verify API grants as well as policies. PostgREST needs both; the updated policy scripts install the required limited grants.
- [ ] Have the user log out and sign in again to refresh the JWT, then retry saving the product.
- [ ] If it still fails, read the dashboard's **Signed-in role**, Supabase error, code, and hint. Run the policy and grant queries in Phase 4.2 against this same project. A missing/wrong role indicates stale or incorrect App Metadata; a restrictive policy or missing grant indicates database setup drift.

### Issue: Policies don't appear in dashboard
❌ **Problem**: Script may have failed.
- [ ] Go to **SQL Editor**
- [ ] Run the applicable policy script again: [admin2/rls_policies.sql](admin2/rls_policies.sql) for table access or [admin2/security_hardening.sql](admin2/security_hardening.sql) for Storage access
- [ ] Check for error messages at the bottom

### Issue: Can read/write public data but don't see new rows
❌ **Problem**: May be a caching issue.
- [ ] Clear browser cache (Ctrl+Shift+Delete)
- [ ] Open an incognito/private window
- [ ] Verify in SQL Editor: `select count(*) from products;`

---

## Deployment Confirmation

Once ALL checks in Phase 7 pass:

1. ✅ The site is protected by both:
   - Browser security headers (in [netlify.toml](netlify.toml))
   - Database-level access control (RLS in Supabase)

2. ✅ Public users can browse products/offers but cannot modify data
3. ✅ Admin area requires authentication + role check
4. ✅ All writes are logged in admin_audit_logs

**Site hardening is complete and verified.**

---

## Next Steps

If issues arise:
1. Check the Supabase logs: **Logs** > **Query Performance** or **Auth**
2. Run diagnostic SQL queries from the SQL Editor
3. Review error messages in browser console (F12)
4. Contact Supabase support if policies fail to apply
