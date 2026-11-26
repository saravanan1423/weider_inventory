# Accounts and quotation approvals

## Roles

New quotations use `YYYYMMDD01`, `YYYYMMDD02`, and so on, based on the quotation date. The sequence restarts for each date and is reserved atomically when saving. The draft number is an estimate until saved. Existing quotation numbers, including older `QT-...` numbers, remain unchanged when edited. The approval popup heading displays the current quotation number.

- **Admin:** manages accounts, sees all quotations and pending requests, edits quotations, approves them, and previews or prints PDFs.
- **User:** sees and edits their own quotations. Saving submits a pending request. Preview and Print / PDF are enabled only after approval. Unsaved changes block user preview; saving any changes requires fresh approval.
- Approval requests show the submitting account name, customer, product names, quantities, unit prices, and total. The notification count refreshes every 30 seconds, and immediately after saves and approvals.
- **Approval Management** in the sidebar has Pending, Approved and Rejected tabs with counts and search. Admins see all quotations and can approve or reject pending revisions; users see only their own. Rejected quotations stay blocked from preview/PDF until edited, resubmitted and approved. Approved rows provide a Preview / PDF action. Pending requests also appear in a popup when an administrator first opens the app.
- Approval and quotation ownership are checked by Flask. Requests cannot approve themselves by changing JSON fields. The preview API checks approval again, and user printing rechecks the approved revision.
- Users can still view the quotation form and their own submitted details while awaiting approval. The application blocks its preview/PDF actions; it cannot prevent someone copying information they are authorized to see.

## Update the Ubuntu server

From `/opt/weider_inventory`, using the root account selected for your existing services:

```bash
systemctl stop weider-frontend weider-backend
git pull --ff-only origin main
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
.venv/bin/python backend/manage_db.py init
.venv/bin/python backend/manage_users.py create-admin --username admin --name "Administrator"
systemctl start weider-backend weider-frontend
```

If Git reports an ownership warning because the previous setup made `weider-app` the repository owner, run Git through that account instead: `runuser -u weider-app -- git -C /opt/weider_inventory pull --ff-only origin main`.

The administrator command prompts twice for a password of 8–128 characters. Passwords are hashed; there is no default account or shared password. Run `create-admin` only once for each new admin username. Use `create-user --username USERNAME --name "Display Name"` to create a regular user from the terminal. Existing administrators can create users and additional admins in **Accounts** after signing in. Editing an account supports changing its role, disabling it, or resetting its password; existing sessions for that account are invalidated. The final active admin cannot be disabled or demoted through the application.

The database initialization adds account, session, login-limit, approval and daily quotation sequence tables. It preserves the existing quotation table and its records. Historical quotations without ownership are visible only to administrators and start pending approval. Back up the MySQL database before updating the deployed server.

Open the frontend on port 5173 and sign in. Keep the backend bound to localhost as configured in the existing Gunicorn service. Frontend and backend must use the same browser origin through the existing Vite `/api` proxy.

## Local Windows setup

```powershell
.venv\Scripts\python backend/manage_db.py init
.venv\Scripts\python backend/manage_users.py create-admin --username admin --name "Administrator"
.venv\Scripts\python backend/app.py
```

Run `npm run dev` in another terminal, then open `http://localhost:5173`.

## Customer Master

Open **Master → Customer Master** in the sidebar. All signed-in accounts can view shared customers and create new records; administrators can edit existing master records. Customer details include billing address, city, district, state, PIN, GST and contacts.

In **Bill To**, type a customer name or use the dropdown arrow. Choose a saved result to fill every billing field. A new typed customer is added to the master only when the quotation is successfully saved/submitted. Matching normalized name, contact number and GST reuse an existing record rather than create duplicates. Selecting an existing customer links the quotation to it while keeping an independent billing snapshot. Changes in a quotation never silently overwrite master details; use Customer Master to edit those details explicitly.

Run `backend/manage_db.py init` after updating the backend. It creates the customer table and imports usable historical Bill To records, adding a customer link while preserving quotation numbers, amounts, approval status and address snapshots. Re-running initialization does not duplicate previously linked customers. Incomplete historical billing details are skipped and reported.

## Password recovery

Use the server terminal:

```bash
.venv/bin/python backend/manage_users.py reset-password --username admin
```

This prompts for a replacement password and invalidates the account's sessions.

## Sessions and transport

Sessions expire after eight hours and are stored server-side with hashed session tokens. Cookies use HttpOnly and SameSite=Lax; changing requests also require a CSRF token. Ten failed sign-in attempts for a username and source IP trigger a 15-minute wait.

The current port-5173 HTTP development setup does not encrypt passwords or quotations in transit. Use it over a trusted network/VPN. For HTTPS deployments, set `AUTH_COOKIE_SECURE=true` in the server `.env` and restart the backend. Do not enable secure cookies on an HTTP-only URL, because the browser will not send them. `USER_CAN_PRINT_APPROVED=true` is the default agreed policy.

Vite remains a development server. These changes do not turn the frontend service into production hosting.
