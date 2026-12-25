# Demo changes

## V0.6
Product SKU/variant stock, included items, optional purchases, order shipping and fee snapshots, product XLSX. Local simulation; product XLSX does not include shipping settings. Tests: syntax, quote and stock rejection.

## V0.7
Paid roster, automatic bib assignment, manual chip mapping, duplicate validation, XLSX roundtrip interface, registration export fields. Tests: syntax, auto numbering and duplicate rejection.

## V0.8
Roster-linked timing, split validation, XLSX Result/Split, publication, detailed pace and category/gender/age ranks. Age groups use decade bands and chip-time ranking; custom distances inferred from common codes only. Legacy import remains.

## V0.9
Per-event certificate background URL, title, color and field coordinates, preview, browser print/save PDF and QR link to local demo verification. Certificate is not a signed or authoritative document. QR library loaded from CDN. Tests: syntax, coordinate validation, certificate rendering.

## V0.9.1
Local role preview (owner/editor/viewer), full order-code lookup, certificate issue/reissue/revoke and token verification simulation. No real authentication, database or payment. Tests: syntax, token lifecycle and viewer write denial.

## V0.9.2
Dashboard totals and category capacity, owner-only fictional staff creation, Chinese role labels. Local simulation only.

## V0.9.3
Order search/status and pending cancellation simulation; cancelled orders release quota/stock. Existing group, bib and timing XLSX retained as demo references for formal backend.

V0.9.3 release: cache-busted local scripts, cancellation/viewer regression test in private CI. Public remains fictional and local.

## V0.9.4
Demo staff role changes/removal, cancellation reason, stock overview. No real authentication or payment.

## V0.9.5
Personal-data masking on public pages: results list and detail, order lookup, delivery address and certificate verification (name 戴x閔, phone 091xxxxx69, email ruxxxx@example.com, ID DExxxxxx23, birthday 1990-xx-xx, address prefix). Organizer screens, exports and the printed certificate keep complete data. Richer fictional seed: five events covering open, not-yet-open, closed and draft states; twelve orders across paid/pending/expired/cancelled, single and group, delivery and add-ons; a finished event with bibs, chips, splits, DNF and issued/revoked certificates; demo staff. Storage key bumped to v3 so visitors load the new seed. Tests: masking rules, masked public pages and seed validity.

## V0.9.6
Simulated service marketplace matching backend V1.0.16: fictional vendors, sign-up with 統一編號 check and simulated e-mail verification, platform review, services, quotes, award/revoke, category-scoped vendor data with access log, contact sheet, checklist, cancellation notice, two-way reviews. New online race (2027 線上跑步月) with simulated MW results matched by registration phone, including shared and unknown phones resolved manually. No real accounts, e-mail or MW API. Tests: marketplace flow in tests/demo.cjs.

## V0.9.7
Simulated account and personal-data features matching backend V1.0.17: 帳號與安全 page with login lockout (5 failures / 15 min, unknown e-mails alike), two-step verification with a simulated authenticator and recovery codes, password change, forgot/reset and staff invitation links in a simulated mailbox; 個資保存與刪除申請 page with retention period, preview/run and an immediate purge of a finished race (contact and identity data removed, results and race-day age kept); runner erasure requests from the footer, approved or rejected with a reason (name becomes 已刪除, certificates revoked). The simulated authenticator is not RFC 6238. Tests: accounts and personal data in tests/demo.cjs.

## V0.9.8
Simulated registration changes and awards matching backend V1.0.18: 報名異動 from the order page (contact details at once; category change and transfer wait for review; eligibility, capacity, bib and result checks; fee difference recorded, no money moved), 報名異動審核 with per-event deadline and transfer switch, 頒獎設定 (overall / gender / gender and age group, top N, ties, exclusive winners) and a public 得獎名單 with masked names linked from results. Tests: registration changes and awards in tests/demo.cjs.

## V0.9.9
Simulated race-day check-in, waitlist and promo codes matching backend V1.0.19: 報到 QR code page for paid orders (check-in code shown as text; the backend shows a scannable QR code), 現場報到 desk with search by code, bib or name, proxy collector, size handed out, undo for owners/editors and a no-show list with CSV, plus a 現場報到人員 role that sees only the desk; 候補名單 for full categories (new 菁英邀請組 with two places) with positions, 48-hour held offers, expiry and withdrawal; 優惠碼 and 團體折扣 per event, never stacked. Tests: check-in, waitlist and promo codes in tests/demo.cjs.

## V0.10.0
Organizer and vendor sign-in, simulated in the browser: 賽事單位 sign up (tax ID, e-mail verification, platform review), log in with e-mail and password, reset or change the password, and see only their own events, orders, staff, notifications, certificates, erasure requests and exports; URLs, CSV and Excel imports of another organizer's event are refused. Vendors set a password at sign-up and log in; demo organizer and demo vendors stay one click away. Event form: county picker (vendor matching needs it), category fields instead of comma-separated text with per-category errors, registration period required to publish, registration must end by race day, no new race in the past, working event-code check. Editing an event keeps its group discount. Errors appear next to the form that caused them; 新增賽事 is at the top of the organizer page; Taiwan time in notifications; Chinese order statuses; tax ID 00000000 refused. Still a simulation: accounts live in LocalStorage and are not real authentication or tenant isolation. Tests: sign-in, scope and event checks in tests/demo.cjs.

## V0.10.1
Event list layout: the cover shows the race date instead of an oversized RUN / year that wrapped, cards in a row have equal heights with the button at the bottom, categories are chips, status tags differ by colour (open, not yet open, closed, cancelled), the registration opening or closing date is shown, and events that are not open get a secondary 查看賽事資訊 button. A single search result keeps its column width.

## V0.11.0
Announcements and simulated notification mail: organizers publish on the event page, by e-mail or both, with templates, pinning, recipients by payment status and category, and a scheduled time. Published announcements can be corrected or withdrawn without mailing again; cancelling an event stops waiting ones and shows the notice on the event page. No mail is really sent: messages are listed in the simulated mail queue.

## V0.12.0
Batch certificates per event and category with a preview of who is skipped and why, simulated certificate mail (runner's address, otherwise the order contact; optional), also for single issues, and certificate links on the order page. Revoked certificates only come back through a single issue. Tests: plan, category filter, mail recipients, no duplicates, revoke, permissions.

## V0.13.0
Operations report per event: registration trend chart, income, categories, gender and age, shirt sizes, products, discounts, check-ins and finishers, with Excel download. Read-only role can open it. Copying an event now keeps its award rules. Tests: totals of every event, periods, permissions, no personal data.

## V0.14.0
Cancellation and refund of paid orders: refund rules per event, runner request with the expected amount, organizer approval, direct cancellation, payout record, and refund totals in the operations report. Tests: tiers and dates, amounts, released places, permissions.

## V0.15.0
Cancelling some runners of a group order (paid with refund, or unpaid), with each runner's share of the fee, and corrections of runner details by the organizer with a reason and a log of field names. Tests: shares and totals, places and gifts, check-in positions, erasure, eligibility, permissions.

## V0.16.0
Audit log (操作紀錄) for the organizer owner and for the platform, with filters and CSV. To-do card on the organizer and platform pages, counted from the records, and simulated reminder mail for new applications and refund requests. The log shows roles instead of accounts and keeps the latest 500 entries in this browser. Tests: refused, nested and vendor actions, counts, filters, roles and organizer scope.

## V0.17.0
Event search by keyword, county, month, type, format, period and open registration, kept in the address. Upload of event covers and certificate backgrounds, made smaller and stored in this browser only; a full browser store keeps the last saved state. Tests: every filter, escaping, accepted picture data, spreadsheet export without pictures, full storage.

## V0.18.0
Refund rules as large races write them: a fixed last day, a share for a cancelled race, special reasons with proof until race day, one transfer per place, and three presets. The sample events now follow the rules written on their pages. Data already stored in a browser keeps its old rules until it is reset. Tests: the last minute, special reasons, proof, second transfer, presets, limits.

## V0.19.0
Refund floor of ordinary running events: the kind of race, the shipping date, rules below the floor cannot be saved, the fee shrinks to what the floor leaves, special reasons after the race, who is responsible for a cancellation, and postponement as a step of its own. The sample running events follow the guideline; the city marathon keeps its own rules. Data already stored in a browser keeps its old rules until it is reset. Tests: last days of each period, minimum on approval, did not start, both causes, orders placed after the notice.

## V0.20.0
Payments recorded by the organizer: single entries, undo with a reason, late payments of expired orders, Excel reconciliation with a preview, and payment instructions per event. Simulated mail for a new registration, one payment reminder, a received payment, a corrected payment, and the order links again by e-mail. Orders without a price are complete at once. Paid sample orders get a matching record. Tests: entry checks, undo limits, full categories, reminder times, Excel rows, permissions, erasure.

## V0.21.0
Runners report a transfer on their order page; the organizer confirms it in one step or returns it with a reason, and the first report keeps the place for up to 72 hours. Category changes on paid orders leave a fee difference that is collected, paid back or waived, can be undone, and becomes part of the order total. Simulated mail when an unpaid order expires. Tests: entry checks, extra time, replaced reports, late reports, later changes, undone payments, refunds, permissions, erasure.

## V0.22.0
Registration entered by the organizer for walk-ins, phone calls and sponsored places: source, waived entry fee, extra places in a full category, payment recorded at once, and an order link to hand over when there is no e-mail. The source appears in the order list and the report. Runners report the transfer for a category-change difference and the organizer confirms or returns it. Tests: entry checks, closed registration, full categories, stock, waived fees, permissions, reported, replaced and void differences.

## V0.23.0
Consent of a legal guardian for runners under 18, per event: in the registration form, the desk form and transfers, filled in later on the order page, or recorded by the organizer. Questions about results from the order page, answered by the organizer with a corrected result or a reason; the finished sample event stays open for questions and starts with one waiting. Export of registrations with chosen columns, categories and payment status, a purpose for personal details, and a list of past exports; it replaces the fixed CSV and XLSX of all fields. The warning about batches that would replace corrected results exists in the backend only. Tests: age limits, consent states, permissions, result checks, periods, erasure, column and purpose checks.

## V0.24.0
Checklist after a postponement: runners above the age limit, registration, change and refund deadlines, the shipping date, the refund floor, texts with the old date, open tasks and vendors; an item goes away once it is fixed, or can be confirmed until its facts change. Parcels of delivery orders: carrier, tracking number and date, singly or by XLSX with a preview, delivered, returned, undone one step at a time, shown on the order page with simulated mail; no carrier is contacted. Two sample orders of the city marathon are now deliveries. Results corrected after a question are kept when a later batch is published, unless the organizer decides otherwise. Tests: entry checks, states, mail, permissions, file rows, erasure, date recognition, lapsed confirmations, kept and replaced results.

## V0.25.0
Start waves per category: start time, capacity and expected finishing time, automatic placement with a preview, moving runners by hand, publication with simulated mail; shown on the order page, at check-in, in the bib list and in the export. Proof of payment for paid orders with an optional payer and tax number, refunds and net amount, printed or saved as PDF by the browser; marked as demo data. Reminder for a missing guardian consent, sent by the organizer or once by itself in the last 14 days, and listed in the to-do list.

## V0.26.0
Team results: teams by club name or by group order, the fastest runners of each team scored by time or by place, rules per category and gender with a minimum number of women, merging of different spellings of a club, preview, XLSX, publication on the results page with masked names; the finished sample event starts with two teams. Calendar file for paid orders of coming events, with start time and published wave. Security headers and database backups exist in the backend only. Tests: scoring, ties, names, rules, permissions, publication, file format.
