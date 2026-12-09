# Keystone Moulding Tracker

## Install through GitHub and Cloudflare

1. On GitHub, create a private repository named `keystone-moulding-tracker` and initialize it with a README. Open the repository, select **Add file → Upload files**, and drag in the contents of the extracted `moulding-tracker-web` folder. Keep the subfolders intact. Commit to `main`. The repository root should show `wrangler.jsonc`, `package.json`, `public/`, `src/`, `scripts/`, and `drawing-packs/`.
2. In Cloudflare, create a **D1 SQL Database** named `keystone-moulding-tracker` and copy its database ID. In **Zero Trust → Access controls → Applications**, create a **Self-hosted** application for the full hostname you want to use, such as `moulding.yourcompany.com`. Add an **Allow** policy that includes your setup email and any authorized shop staff. Copy the Access team domain and the application's audience tag from **Edit → Additional settings**.
3. On GitHub, open `wrangler.jsonc`, click the pencil icon, and enter the D1 ID under `database_id`. Enter the Access team hostname (without `https://`), audience tag, setup email, and the exact hostname from the Access application in the `routes` entry. Commit the change.
4. In **Cloudflare → Workers & Pages → Create application**, choose GitHub and select the repository. Set the Worker name to `keystone-moulding-tracker`, the branch to `main`, and the root directory to `/`. Use `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Select **Save and Deploy**. The build unpacks the profile drawings into static assets.
5. Open the custom hostname and sign in with the email used in `TRACKER_SETUP_EMAIL`. Choose the initial tracking JSON in the setup form and click **Import tracking data**. Use the supplied Nov. 18 import or a newer export if the shop has made additional changes. The setup import creates the tables and loads the data once. The form disappears after a successful import. Keep the tracking JSON outside GitHub.
6. If you used the supplied Nov. 18 import, check **Already Run** for moulding **4002**, order **487827**, quantity **4**. If you used a newer export saved before strikethrough detection, re-import both report PDFs in the tracker to classify crossed-off rows.

## Daily use

Upload the MFG and Order Entry PDFs and select **Generate**. The browser reads the PDFs and saves the parsed schedule. Crossed-off rows stay off new requests and appear under **Already Run**. Saves are shared among signed-in operators. If someone saves first, review the refreshed list and repeat your intended action. Use one operator for the physical printing of each run.

## Cloudflare documentation

- [D1 database setup](https://developers.cloudflare.com/d1/configuration/data-location/)
- [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)
- [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)


## Rough sizes and recovery

Open **Moulding Admin** in the tracker header, or `/admin.html`. The existing
`TRACKER_SETUP_EMAIL` account has admin access. Enter rough rip width, minimum
thickness to the moulder, and sticks per pass. Inches accept fractions or decimals.
Click **Import worksheet sizes** to save the 24 complete numeric entries from
`Moulding_Dimensions(1).xlsx` in one operation. Existing catalogue entries are skipped
and legacy sticks-per-pass settings are preserved. Imports are safe to retry.
Variable widths, TBD/Flag/? values, and the unconfirmed 5095 ID are excluded.
Other worksheet suggestions prefill the form; **Save sizes** activates those entries. Existing legacy overrides are retained and can prefill sticks.

Choose **Use each order's width** for variable profiles. Enter the rough-width
allowance explicitly (0 means use the order width unchanged). Thickness is still
required. If a sizing note or some pieces lack an order width, the batch stays
paused; enter a fixed width or correct the source report.

After importing, the parsed schedule is saved even when sizes are missing. Missing
sizes for actionable work due within six workdays (or pending To Run/To Pull work)
block scheduling and printing. Already handled/archived work does not require
retroactive dimensions. The warning links to the relevant admin entry. Return
from admin or choose **Check sizes again** to continue. The backend also checks
new scheduling and sent reports, and regular operators cannot change the catalogue.
Printed pages show rough rip width and minimum thickness in large, separate fields.
Saved reports retain the dimensions used when the report was prepared.

Every import/status/report change automatically saves to D1. Before sending it,
the browser keeps a recovery draft in IndexedDB, scoped to the signed-in email.
Failed saves keep the working data instead of rolling it back. Retry save resumes
it; reloading restores unsaved data, selected checkboxes and pending print state.
Admin form edits have their own browser draft and close warning. Admin-only
revision changes can be rebased automatically; other shared-work conflicts keep
the draft and offer a recovery download rather than overwrite shared work.
Browser recovery is a fallback on that browser, not another shared database.
Do not clear browser storage while an unsaved draft is present. If recovery
storage is unavailable, the page says so and asks you to stay until saving succeeds.
A successful server save is always the shared source of truth.

## Validate this change

`node --test test/rough-sizes.test.mjs`

Tests cover dimension validation, variable-width coverage, the server-side gate,
admin permissions, revision conflicts, and preservation of existing work.
No D1 migration or re-import is required for rough sizes: the catalogue lives in
existing tracker state. Deploy through the existing GitHub/Cloudflare workflow.

## Admin PDF match bypass

Open Moulding Admin and choose PDF match bypass. Select an affected order/profile,
enter the confirmed quantities and lengths (include variable widths), and choose
Approve sizing & bypass match warning. Use 8′ for all pieces is an explicit shortcut.
The approval edits only that saved snapshot row and records the signed-in admin.
Its existing row key, batch, statuses and history are retained. Quantity and rough-size
warnings remain enforced. No PDF re-import or Generate is needed.
Unsaved sizing entries have a browser draft and closing warning. Failed saves keep
the editor; revision conflicts require checking the latest warning list.

## Reprint saved moulder paperwork

Choose Batch history, open a date, then choose Saved paperwork. Use Reprint / Save PDF
on a saved report. The browser print dialog can print or Save as PDF; keep 100% /
Actual Size, no margins, and headers/footers off for drawing scale. Saved paperwork
is also available for the current batch. Reprinting does not update statuses, create
reports, archive batches, or change the active print confirmation. Copies use the
saved report rows, stock targets, rough sizes and overrides. They use the current
drawing files and current print layout. Earlier reports without saved dimensions
are labelled and do not borrow today's admin dimensions. Only reports actually
saved in tracker history appear; original PDF bytes are not stored.
