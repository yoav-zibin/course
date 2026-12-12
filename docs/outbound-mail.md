# BuildPlay outbound email

Server sign-in codes, magic links, verification-cap alerts, player feedback, and owner approvals enqueue through `outbound_mail.OutboundMail`. The private Unix socket acknowledges a request after its database transaction commits. The worker sends all feedback correspondence, including reviewer and owner mail, through Resend using STARTTLS on port 587. These messages use `BuildPlay <admin@buildplay.fun>` and Reply-To `admin@buildplay.fun`, with no blind copies. The reviewer reads forwarded replies in the course Gmail account. The outbox records the thread reference for Resend receipts. Other automated messages use the course Gmail identity.

For Gmail the worker budgets 10 attempts per rolling 60 seconds and 450 per rolling 24 hours for the sending account. A message can have up to 450 envelope recipients including copies. Every Gmail delivery attempt, retry and capacity warning uses the budget. On startup and every minute the worker checks Gmail Sent for other use of the account. Capacity warnings go to the owner's personal Gmail when observed usage plus ready demand reaches 9 in a minute or 405 in a day. Warnings have priority, are coalesced by limit, and wait for capacity if the budget is already exhausted. A Google quota refusal pauses the account for 24 hours. Google documents the consumer thresholds in [Gmail Help](https://support.google.com/mail/answer/22839?hl=en).

The private SQLite database is `/var/lib/buildplay-mail/outbox.sqlite3`. Inspect it on the VM using the installed module:

```sh
python3 ~/.local/share/buildplay-feedback-runtime/outbound_mail.py status
python3 ~/.local/share/buildplay-feedback-runtime/outbound_mail.py recent
python3 ~/.local/share/buildplay-feedback-runtime/outbound_mail.py show MAIL_UUID
```

The `mail_history` view includes reason, recipient lists, subject, body, enqueue time, time to first attempt, elapsed time, completion status and result. The `attempts` table records each SMTP attempt, its envelope recipients, accepted/refused addresses, response classification, Message-ID and times. Authentication messages expire at their challenge lifetime and the worker redacts the code or token from completed audit bodies. Other message contents and attachments stay private in the ledger.

Known transient failures retry with backoff. A disconnect during SMTP DATA leaves an uncertain result. For Gmail, the worker checks Sent for the attempt's exact Message-ID. For Resend, inspect the private attempt and the provider delivery log. The ledger retains unresolved cases for inspection and avoids duplicate sends after an ambiguous acknowledgement. SMTP acceptance is recorded separately from any subsequent recipient-side bounce.

Provision the existing verified Resend SMTP password as a root-owned mode-0600 file at `/etc/buildplay/resend-key`. systemd exposes it to the worker via `LoadCredential`. On the production VM install `deploy/buildplay-outbound-mail.service` in `/etc/systemd/system`, reload systemd, and enable and start the unit. The service owns the private socket and database directories. Use `auth.email.provider = "gmail"` for production. Historical SMTP configuration is accepted during upgrades and routes through the queue. `log` remains available for development.
